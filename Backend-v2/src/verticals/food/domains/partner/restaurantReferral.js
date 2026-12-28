import mongoose from 'mongoose';
import { logger } from '../../../../platform/logger/logger.js';
import { creditWallet } from '../../../../core/wallet/wallet.js';
import { postEntries, toPaise, fromPaise } from '../../../../core/ledger/ledger.js';
import { FoodRestaurant } from '../restaurants/restaurant.model.js';
import { FoodReferralLog, referralSettings } from '../customer/referral.js';
import { claimJoinReward, payJoinReward, releaseJoinReward } from '../../../../core/referrals/joinReferral.js';
import { FoodOrder } from '../../../../engines/commerce/orders/order.model.js';
import { events as defaultEvents, EVENTS } from '../../../../core/realtime/events.js';
import { makeReferralCode } from '../../../../core/referrals/referralCode.js';

/**
 * Restaurant-to-restaurant referral: owner A shares a code, owner B types it at sign-up (stored as B.referredBy), and A is paid when
 * B, approved, has had referralRestaurantOrdersRequired orders delivered (1 = the first order). Approval alone pays nothing. The same rules as the rider referral:
 *   - amount and cap: referralSettings().referralRewardRestaurant / referralLimitRestaurant (set by the admin; 0 means the reward is off);
 *   - one decision per referred restaurant (log unique on refereeId + role) and one reward per phone number ever;
 *   - the referrer's cap is claimed with one conditional update, so parallel deliveries cannot run past it;
 *   - the referrer must still be an approved, open restaurant, and cannot refer their own phone;
 *   - every decision is logged (credited or rejected with a reason); never throws (a delivery must not fail).
 * Paid into the referrer's restaurant wallet with a keyed credit and a balanced ledger posting (the platform pays).
 */
const last10 = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const JOIN = { role: 'RESTAURANT', vertical: 'food' };
const makeCode = () => makeReferralCode('R');

/** The restaurant's own referral code, made on first use. One owner phone shares one code across all its outlets (the first outlet's). */
export const ensureReferralCode = async (rid, { Restaurant = FoodRestaurant } = {}) => {
    const me = await Restaurant.findOne({ _id: oid(rid), deletedAt: null }).select('referralCode ownerPhoneLast10').lean();
    if (!me) return null;
    if (me.referralCode) return me.referralCode;
    if (me.ownerPhoneLast10) {
        const sibling = await Restaurant.findOne({ ownerPhoneLast10: me.ownerPhoneLast10, deletedAt: null, referralCode: { $exists: true, $ne: '' } }).select('referralCode').lean();
        if (sibling) { await Restaurant.updateOne({ _id: me._id, referralCode: { $in: [null, ''] } }, { $set: { referralCode: sibling.referralCode } }).catch(() => {}); return sibling.referralCode; }
    }
    for (let i = 0; i < 8; i += 1) {
        const code = makeCode();
        try {
            const r = await Restaurant.updateOne({ _id: me._id, $or: [{ referralCode: { $exists: false } }, { referralCode: null }, { referralCode: '' }] }, { $set: { referralCode: code } });
            if (!r.matchedCount) return (await Restaurant.findById(me._id).select('referralCode').lean())?.referralCode || null;
            return code;
        } catch (err) { if (err?.code !== 11000) throw err; }
    }
    return null;
};

/** The restaurant a code belongs to, or null. A code is matched ignoring case and stray spaces. */
export const findReferrer = (code, { Restaurant = FoodRestaurant } = {}) => {
    const c = String(code || '').trim().toUpperCase();
    return c ? Restaurant.findOne({ referralCode: c, deletedAt: null }).select('_id ownerPhoneLast10 status restaurantName').lean() : null;
};

export const rewardRestaurantReferral = async (refereeId, { Restaurant = FoodRestaurant, Log = FoodReferralLog, Order = FoodOrder, settings = referralSettings, log = logger } = {}) => {
    try {
        const referee = await Restaurant.findById(oid(refereeId)).select('referredBy invitedBy ownerPhone ownerPhoneLast10 status').lean();
        // brought by a customer, a rider or a partner of another module: the same decision, only the cap and the wallet are elsewhere
        const other = !referee?.referredBy && referee?.invitedBy?.id ? referee.invitedBy : null;
        const referrerId = other ? other.id : referee?.referredBy;
        if (!referrerId || referee.status !== 'approved' || String(referrerId) === String(refereeId)) return { status: 'skipped' };
        if (await Log.exists({ refereeId: referee._id, role: 'RESTAURANT' })) return { status: 'duplicate' };

        const s = await settings();
        const required = Math.max(1, num(s.referralRestaurantOrdersRequired));
        const done = await Order.countDocuments({ restaurantId: referee._id, orderStatus: 'delivered' });
        if (done < required) return { status: 'pending', ordersDone: done, ordersRequired: required };
        const reward = num(s.referralRewardRestaurant);
        const limit = num(s.referralLimitRestaurant);
        const phone = last10(referee.ownerPhone);
        const referrer = other ? null : await Restaurant.findById(referrerId).select('ownerPhoneLast10').lean();
        let reason = '';
        if (referrer && phone && referrer.ownerPhoneLast10 === phone) reason = 'same_owner';
        else if (phone && await Log.exists({ refereePhone: phone, role: 'RESTAURANT', status: 'credited' })) reason = 'phone_already_rewarded';
        else if (reward <= 0) reason = 'reward_disabled';
        else if (limit <= 0) reason = 'limit_disabled';

        let claimed = false;
        if (!reason && other) {
            ({ claimed, reason } = await claimJoinReward(other, { ...JOIN, limit }));
        } else if (!reason) {
            const r = await Restaurant.updateOne(
                { _id: referrerId, status: 'approved', deletedAt: null, $or: [{ referralCount: { $lt: limit } }, { referralCount: { $exists: false } }] },
                { $inc: { referralCount: 1 } },
            );
            claimed = r.modifiedCount === 1;
            if (!claimed) reason = (await Restaurant.exists({ _id: referrerId, status: 'approved', deletedAt: null })) ? 'limit_reached' : 'referrer_not_active';
        }

        let row;
        try {
            row = await Log.create({ referrerId, refereeId: referee._id, role: 'RESTAURANT', rewardAmount: reward, status: claimed ? 'credited' : 'rejected', refereePhone: phone, reason, ...(other ? { referrerKind: other.kind, referrerVertical: other.vertical || '' } : {}) });
        } catch (err) {
            if (err?.code !== 11000) throw err;
            if (claimed && other) await releaseJoinReward(other, JOIN);
            else if (claimed) await Restaurant.updateOne({ _id: referrerId, referralCount: { $gt: 0 } }, { $inc: { referralCount: -1 } }); // decided by a parallel delivery
            return { status: 'duplicate' };
        }
        if (!claimed) return { status: 'rejected', reason };

        const paise = toPaise(reward);
        const key = `referral:RESTAURANT:${referee._id}`;
        if (other) {
            await payJoinReward(other, reward, { key, meta: { refereeId: String(referee._id), referralLogId: String(row._id), role: 'RESTAURANT' } });
            return { status: 'credited', amount: fromPaise(paise) };
        }
        await creditWallet('RESTAURANT', referrerId, paise, { key, reason: 'Referral bonus' });
        await postEntries(key, 'restaurant.referral', [
            { account: 'platform', accountId: null, direction: 'debit', amountPaise: paise },
            { account: 'restaurant', accountId: referrerId, direction: 'credit', amountPaise: paise },
        ], { meta: { refereeId: String(referee._id), referralLogId: String(row._id) } });
        return { status: 'credited', amount: fromPaise(paise) };
    } catch (err) {
        log.warn(`restaurant referral reward failed for ${refereeId}: ${err?.message || err}`);
        return { status: 'error' };
    }
};

/** Check a brought restaurant whenever one of its orders is delivered (another module's id is simply not found here). One subscription per bus. */
const subscribed = new WeakMap();
export const startRestaurantReferralOnOrder = ({ bus = defaultEvents, reward = rewardRestaurantReferral } = {}) => {
    if (subscribed.has(bus)) return subscribed.get(bus);
    const off = bus.subscribe(async (event) => {
        if (event.type === EVENTS.ORDER_STATUS_CHANGED && event.payload?.to === 'delivered' && event.payload.restaurantId) await reward(event.payload.restaurantId);
    });
    const stop = () => { subscribed.delete(bus); off(); };
    subscribed.set(bus, stop);
    return stop;
};

/** GET /referral: the owner's code, what an invite pays, and who they invited. */
export const createPartnerReferral = ({ Restaurant = FoodRestaurant, Log = FoodReferralLog, settings = referralSettings } = {}) => {
    const get = async (rid) => {
        const code = await ensureReferralCode(rid, { Restaurant });
        const me = await Restaurant.findById(oid(rid)).select('ownerPhoneLast10 referralCode').lean();
        const siblings = me?.ownerPhoneLast10 ? await Restaurant.find({ ownerPhoneLast10: me.ownerPhoneLast10, deletedAt: null }).select('_id').lean() : [me];
        const ids = siblings.map((x) => x._id);
        const [s, invited, logs] = await Promise.all([
            settings(),
            Restaurant.find({ referredBy: { $in: ids }, deletedAt: null }).select('restaurantName status createdAt').sort({ createdAt: -1 }).limit(100).lean(),
            Log.find({ referrerId: { $in: ids }, role: 'RESTAURANT' }).lean(),
        ]);
        const by = new Map(logs.map((l) => [String(l.refereeId), l]));
        const rows = invited.map((r) => {
            const l = by.get(String(r._id));
            return { id: String(r._id), name: r.restaurantName, status: r.status, date: r.createdAt, reward: l?.status === 'credited' ? l.rewardAmount : 0, rewardStatus: l ? l.status : (r.status === 'approved' ? 'pending' : 'waiting'), reason: l?.status === 'rejected' ? l.reason : '' };
        });
        return {
            code,
            reward: num(s.referralRewardRestaurant), limit: num(s.referralLimitRestaurant), ordersRequired: Math.max(1, num(s.referralRestaurantOrdersRequired)),
            stats: { invited: rows.length, approved: rows.filter((r) => r.status === 'approved').length, earned: rows.reduce((a, r) => a + r.reward, 0) },
            referrals: rows,
        };
    };
    return { get };
};
