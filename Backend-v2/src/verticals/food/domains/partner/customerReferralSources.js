import mongoose from 'mongoose';
import { creditWallet } from '../../../../core/wallet/wallet.js';
import { postEntries } from '../../../../core/ledger/ledger.js';
import { inviteLinkFor, inviterSummary, readProgramSettings } from '../../../../core/referrals/program.js';
import { FoodRestaurant } from '../restaurants/restaurant.model.js';
import { FoodDeliveryPartner } from '../delivery/deliveryPartner.model.js';
import { ensureReferralCode } from './restaurantReferral.js';
import { joinInvites } from '../../../../core/referrals/joinReferral.js';
import { inviteApps } from '../../../../core/referrals/apps.js';
import { FoodReferralLog, referralSettings, writeFoodReferralSettings } from '../customer/referral.js';
import { riderRewardRule } from '../rider/riderReferral.js';

/**
 * Food's partners and riders as inviters in the app-wide referral program (core/referrals/program.js): a customer who signs up
 * with a restaurant's or a rider's code earns that restaurant / rider the admin's reward on their first delivered order. The same
 * codes they already share with other restaurants / riders are used. Paid from the platform into the earnings wallet, with a
 * balanced ledger posting.
 */
const VERTICAL = 'food';
const oid = (v) => new mongoose.Types.ObjectId(String(v));

const payInto = (ownerType, account) => async (id, paise, { key, reason, meta }) => {
    if (!(paise > 0)) return;
    await creditWallet(ownerType, oid(id), paise, { key, reason });
    await postEntries(key, 'referral.customer', [
        { account: 'platform', accountId: null, direction: 'debit', amountPaise: paise },
        { account, accountId: oid(id), direction: 'credit', amountPaise: paise },
    ], { meta: { ...meta, vertical: VERTICAL } });
};

export const foodPartnerReferrerSource = {
    kind: 'partner', vertical: VERTICAL, label: 'Restaurant',
    find: async (code) => {
        const r = await FoodRestaurant.findOne({ referralCode: code, status: 'approved', deletedAt: null }).select('_id restaurantName ownerPhoneLast10').lean();
        return r ? { id: r._id, name: r.restaurantName || '', phone: r.ownerPhoneLast10 || '' } : null;
    },
    isActive: async (id) => Boolean(await FoodRestaurant.exists({ _id: oid(id), status: 'approved', deletedAt: null })),
    pay: payInto('RESTAURANT', 'restaurant'),
};

export const foodDriverReferrerSource = {
    kind: 'driver', vertical: VERTICAL, label: 'Delivery partner',
    find: async (code) => {
        const p = await FoodDeliveryPartner.findOne({ referralCode: code, status: 'approved', deletedAt: null }).select('_id name phone').lean();
        return p ? { id: p._id, name: p.name || '', phone: p.phone || '' } : null;
    },
    isActive: async (id) => Boolean(await FoodDeliveryPartner.exists({ _id: oid(id), status: 'approved', deletedAt: null })),
    pay: payInto('DELIVERY_PARTNER', 'rider'),
};

/** What can be joined here, whoever invites: the admin's amount and cap for a new restaurant and a new rider. */
export const foodJoinTargets = [
    {
        role: 'RESTAURANT', vertical: VERTICAL, label: 'Restaurant', Model: FoodRestaurant, Log: FoodReferralLog, nameField: 'restaurantName',
        offer: async () => { const s = await referralSettings(); return { reward: Number(s.referralRewardRestaurant) || 0, limit: Number(s.referralLimitRestaurant) || 0, deliveries: s.referralRestaurantOrdersRequired }; },
        save: (b) => writeFoodReferralSettings({ referralRewardRestaurant: b.reward, referralLimitRestaurant: b.limit, referralRestaurantOrdersRequired: b.orders }),
    },
    {
        role: 'DELIVERY_PARTNER', vertical: VERTICAL, label: 'Delivery partner', Model: FoodDeliveryPartner, Log: FoodReferralLog, nameField: 'name',
        offer: async () => { const s = await referralSettings(); return { reward: Number(s.referralRewardDelivery) || 0, limit: Number(s.referralLimitDelivery) || 0, ...riderRewardRule(s) }; },
        save: (b) => writeFoodReferralSettings({ referralRewardDelivery: b.reward, referralLimitDelivery: b.limit, referralDeliveriesRequired: b.orders }),
    },
];

/** What an inviter's app shows: their code and link, what the admin pays and when, and the customers they brought. */
const invitePage = async (kind, id, code) => {
    const own = { role: kind === 'partner' ? 'RESTAURANT' : 'DELIVERY_PARTNER', vertical: VERTICAL };
    const [s, summary, joins, apps] = await Promise.all([readProgramSettings(), inviterSummary(kind, id), joinInvites(kind, id, { own }), inviteApps(code)]);
    const rules = s[kind];
    return {
        code: code || '', link: inviteLinkFor(code), enabled: rules.enabled && rules.reward > 0 && rules.limit > 0,
        reward: rules.reward, limit: rules.limit, rewardOn: 'first_order', ...summary, apps, joins, // apps: what each app pays and its link; joins: new restaurants, stores and riders this one can bring
    };
};

export const restaurantCustomerInvites = async (restaurantId) => invitePage('partner', restaurantId, await ensureReferralCode(restaurantId));

export const riderCustomerInvites = async (riderId) => {
    const p = await FoodDeliveryPartner.findById(oid(riderId)).select('referralCode').lean();
    return invitePage('driver', riderId, p?.referralCode || '');
};
