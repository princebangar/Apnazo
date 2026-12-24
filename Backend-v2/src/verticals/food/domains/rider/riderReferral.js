import mongoose from 'mongoose';
import { logger } from '../../../../platform/logger/logger.js';
import { creditWallet } from '../../../../core/wallet/wallet.js';
import { postEntries, toPaise, fromPaise } from '../../../../core/ledger/ledger.js';
import { events as defaultEvents, EVENTS } from '../../../../core/realtime/events.js';
import { FoodOrder } from '../../../../engines/commerce/orders/order.model.js';
import { FoodDeliveryPartner } from '../delivery/deliveryPartner.model.js';
import { FoodReferralLog, referralSettings } from '../customer/referral.js';

/**
 * The rider referral reward: rider A's code was used by rider B at sign-up (stored as B.referredBy). WHEN A is paid is the
 * admin's choice on the Referral Settings page (referralDeliveryRewardOn):
 *   - 'approval' (default, the old rule): when an admin APPROVES B. An application that is never approved pays nothing.
 *   - 'delivery': when B, approved, has finished referralDeliveriesRequired deliveries (1 = the first delivery). At approval a
 *     'pending' log row holds B's place; each delivered order of B checks it again until the count is reached.
 *     A pending row is also decided at B's next delivery if the admin switches back to 'approval' meanwhile, so nobody who
 *     was approved under one rule is left out by a switch.
 *
 * Same rules as the customer referral (customer/referral.js, whose settings and log this shares):
 *   - amount and cap: referralSettings().referralRewardDelivery / referralLimitDelivery (Master wins when set);
 *     both are read when the reward is DECIDED, not when B was approved;
 *   - one decision per referred account (log unique on refereeId + role) and one reward per phone number ever;
 *   - the referrer's cap is claimed with one conditional update, so parallel approvals/deliveries cannot run past it;
 *   - the referrer must still be an approved, open account (checked at decision time);
 *   - every decision is logged (credited or rejected with a reason); never throws (approval / delivery must not fail).
 * Paid into the referrer's earnings wallet with a keyed credit and a balanced ledger posting (platform pays rider).
 */
const ROLE = 'DELIVERY_PARTNER';
const last10 = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const validId = (v) => mongoose.Types.ObjectId.isValid(String(v ?? '')) && /^[a-f\d]{24}$/i.test(String(v));

/** The admin's choice, normalised: { on: 'approval'|'delivery', deliveries: 1..100 }. */
export const riderRewardRule = (s) => ({
    on: s?.referralDeliveryRewardOn === 'delivery' ? 'delivery' : 'approval',
    deliveries: Math.min(100, Math.max(1, Math.floor(Number(s?.referralDeliveriesRequired) || 1))),
});

/**
 * @param refereeId the referred rider (B)
 * @param opts.event 'approval' (the admin approved B) or 'delivery' (B finished an order)
 */
export const rewardRiderReferral = async (refereeId, { event = 'approval', Partner = FoodDeliveryPartner, Log = FoodReferralLog, Order = FoodOrder, settings = referralSettings, log = logger } = {}) => {
    try {
        if (!validId(refereeId)) return { status: 'skipped' };
        const id = oid(refereeId);
        const prior = await Log.findOne({ refereeId: id, role: ROLE }).select('_id status').lean();
        if (prior && prior.status !== 'pending') return { status: 'duplicate' };
        // A delivery only matters for a rider whose reward is waiting; every other delivery stops at the one indexed lookup above.
        if (event === 'delivery' && !prior) return { status: 'skipped' };

        const referee = await Partner.findById(id).select('referredBy phone status').lean();
        if (!referee?.referredBy || referee.status !== 'approved' || String(referee.referredBy) === String(id)) return { status: 'skipped' };
        const referrerId = referee.referredBy;
        const phone = last10(referee.phone);

        const s = await settings();
        const rule = riderRewardRule(s);
        if (rule.on === 'delivery') {
            if (!prior) {
                // Approved under "pay on delivery": hold the place and wait for the deliveries.
                try {
                    await Log.create({ referrerId, refereeId: id, role: ROLE, rewardAmount: 0, status: 'pending', refereePhone: phone, reason: 'awaiting_deliveries' });
                } catch (err) {
                    if (err?.code !== 11000) throw err;
                    return { status: 'duplicate' };
                }
                return { status: 'pending', deliveriesRequired: rule.deliveries };
            }
            const done = await Order.countDocuments({ 'dispatch.deliveryPartnerId': id, orderStatus: 'delivered' });
            if (done < rule.deliveries) return { status: 'pending', deliveriesDone: done, deliveriesRequired: rule.deliveries };
        }

        const reward = num(s.referralRewardDelivery);
        const limit = num(s.referralLimitDelivery);
        let reason = '';
        if (phone && await Log.exists({ refereePhone: phone, role: ROLE, status: 'credited' })) reason = 'phone_already_rewarded';
        else if (reward <= 0) reason = 'reward_disabled';
        else if (limit <= 0) reason = 'limit_disabled';

        let claimed = false;
        if (!reason) {
            const r = await Partner.updateOne(
                { _id: referrerId, status: 'approved', deletedAt: null, $or: [{ referralCount: { $lt: limit } }, { referralCount: { $exists: false } }] },
                { $inc: { referralCount: 1 } },
            );
            claimed = r.modifiedCount === 1;
            if (!claimed) reason = (await Partner.exists({ _id: referrerId, status: 'approved', deletedAt: null })) ? 'limit_reached' : 'referrer_not_active';
        }
        const giveBack = () => (claimed ? Partner.updateOne({ _id: referrerId, referralCount: { $gt: 0 } }, { $inc: { referralCount: -1 } }) : null);

        const decision = { referrerId, rewardAmount: reward, status: claimed ? 'credited' : 'rejected', refereePhone: phone, reason };
        let rowId;
        if (prior) {
            // Decide the waiting row; a parallel delivery that got there first wins and this one gives its claim back.
            const r = await Log.updateOne({ _id: prior._id, status: 'pending' }, { $set: decision });
            if (r.modifiedCount !== 1) { await giveBack(); return { status: 'duplicate' }; }
            rowId = prior._id;
        } else {
            try {
                rowId = (await Log.create({ ...decision, refereeId: id, role: ROLE }))._id;
            } catch (err) {
                if (err?.code !== 11000) throw err;
                await giveBack(); // decided by a parallel approval
                return { status: 'duplicate' };
            }
        }
        if (!claimed) return { status: 'rejected', reason };

        const paise = toPaise(reward);
        const key = `referral:DELIVERY_PARTNER:${id}`;
        await creditWallet(ROLE, referrerId, paise, { key, reason: 'Referral bonus' });
        await postEntries(key, 'rider.referral', [
            { account: 'platform', accountId: null, direction: 'debit', amountPaise: paise },
            { account: 'rider', accountId: referrerId, direction: 'credit', amountPaise: paise },
        ], { meta: { refereeId: String(id), referralLogId: String(rowId), on: event } });
        return { status: 'credited', amount: fromPaise(paise) };
    } catch (err) {
        log.warn(`rider referral reward failed for ${refereeId}: ${err?.message || err}`);
        return { status: 'error' };
    }
};

/**
 * Check a waiting rider referral whenever an order is delivered. The bus carries every vertical's orders: a rider id of
 * another vertical simply has no pending row here. One subscription per bus; returns the unsubscribe.
 */
const subscribed = new WeakMap();
export const startRiderReferralOnDelivery = ({ bus = defaultEvents, reward = rewardRiderReferral } = {}) => {
    if (subscribed.has(bus)) return subscribed.get(bus);
    const off = bus.subscribe(async (event) => {
        if (event.type === EVENTS.ORDER_STATUS_CHANGED && event.payload?.to === 'delivered' && event.payload.riderId) {
            await reward(event.payload.riderId, { event: 'delivery' });
        }
    });
    const stop = () => { subscribed.delete(bus); off(); };
    subscribed.set(bus, stop);
    return stop;
};

/** For the rider's referral screen: how many they referred were rewarded, what it paid, and how many still wait for deliveries. */
export const riderReferralTotals = async (partnerId, { Log = FoodReferralLog } = {}) => {
    const rows = await Log.aggregate([
        { $match: { referrerId: oid(partnerId), role: ROLE, status: { $in: ['credited', 'pending'] } } },
        { $group: { _id: '$status', count: { $sum: 1 }, total: { $sum: '$rewardAmount' } } },
    ]);
    const credited = rows.find((r) => r._id === 'credited');
    const pending = rows.find((r) => r._id === 'pending');
    return { rewardedReferrals: credited?.count || 0, totalReferralEarnings: Math.round((credited?.total || 0) * 100) / 100, pendingReferrals: pending?.count || 0 };
};
