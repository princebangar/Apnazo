import mongoose from 'mongoose';
import { logger } from '../../platform/logger/logger.js';
import { credit as creditCustomerWallet, addReferralEarnings } from '../wallet/customerWallet.js';
import { claimSlot, giveSlotBack, referrerActive, resolveReferralCode, sourceOf } from './program.js';

/**
 * Anyone brings a new PARTNER: a customer, a restaurant / store or a rider of any module invites a new restaurant, store or rider.
 *
 * Inside one module a restaurant bringing a restaurant (and a rider bringing a rider) is the older rule and stays in that module
 * (`referredBy`). Every other pair is stored on the new account as `invitedBy` and decided by the SAME code at the same moment, with
 * the amount and the cap the admin set for "a new restaurant / store / rider" in the module that is joined. Nobody is paid on approval:
 * the reward is due after the new partner's first delivered order(s), as many as the admin asks for. This file supplies what
 * differs: who the code belongs to, the inviter's cap, and paying an inviter that lives elsewhere.
 */
const last10 = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);
const oid = (v) => new mongoose.Types.ObjectId(String(v));

/** Put on every account that can be invited to join (restaurant, store, rider). */
export const invitedByField = () => ({
    type: new mongoose.Schema({
        kind: { type: String, enum: ['customer', 'partner', 'driver'] },
        id: { type: mongoose.Schema.Types.ObjectId },
        vertical: { type: String, default: '' }, // the inviter's module; '' for a customer
        code: { type: String, default: '' },
        name: { type: String, default: '' },
        at: { type: Date },
    }, { _id: false }),
    default: undefined,
});

/**
 * A code typed on a partner's sign-up form that is not of the same module and kind. null = no such code; otherwise { invitedBy },
 * undefined when it is the applicant's own (accepted, but nobody is paid for inviting themselves).
 */
export const resolveJoinInviter = async (code, { phone } = {}) => {
    const who = await resolveReferralCode(code);
    if (!who) return null;
    if (who.phone && last10(who.phone) === last10(phone)) return { invitedBy: undefined };
    return { invitedBy: { kind: who.kind, id: oid(who.id), vertical: who.vertical, code: who.code, name: who.name, at: new Date() } };
};

const capKey = (inviter, role, vertical) => `join:${vertical}:${role}:${inviter.kind}`;

/** Take one of the inviter's places under the admin's cap: { claimed, reason }. */
export const claimJoinReward = async (inviter, { role, vertical, limit }) => {
    if (!(await referrerActive({ kind: inviter.kind, vertical: inviter.vertical, referrerId: inviter.id }))) return { claimed: false, reason: 'referrer_not_active' };
    const claimed = await claimSlot(capKey(inviter, role, vertical), inviter.id, limit);
    return { claimed, reason: claimed ? '' : 'limit_reached' };
};
export const releaseJoinReward = (inviter, { role, vertical }) => giveSlotBack(capKey(inviter, role, vertical), inviter.id);

/** Pay the inviter: a customer into their wallet, a partner / rider into their earnings wallet (with the ledger posting). Keyed: a repeat pays nothing. */
export const payJoinReward = async (inviter, amount, { key, meta = {} }) => {
    if (inviter.kind === 'customer') {
        const moved = await creditCustomerWallet(String(inviter.id), amount, {
            referenceKey: key, description: 'Referral reward', title: 'Referral reward', metadata: { source: 'referral_reward', ...meta },
        });
        if (moved?.applied !== false) await addReferralEarnings(String(inviter.id), amount);
        return;
    }
    const s = sourceOf(inviter.kind, inviter.vertical);
    if (!s) throw new Error(`no ${inviter.kind} source for ${inviter.vertical}`);
    await s.pay(String(inviter.id), Math.round(amount * 100), { key, reason: 'Referral bonus', meta });
};

/**
 * For the admin's lists: who brought each applicant ({ referrer: { id, kind, vertical, name, phone, code } }), so it is on screen before
 * approving. Same-module inviters are read from `Model`; the others were kept with the application.
 */
export const withReferrers = async (rows, { Model, kind, vertical, nameField, phoneField }) => {
    const ids = [...new Set(rows.map((x) => String(x.referredBy || '')).filter(Boolean))];
    const refs = ids.length ? await Model.find({ _id: { $in: ids } }).select(`${nameField} ${phoneField} ownerName referralCode`).lean() : [];
    const by = new Map(refs.map((x) => [String(x._id), { id: String(x._id), kind, vertical, name: x[nameField] || '', ownerName: x.ownerName || '', phone: x[phoneField] || '', code: x.referralCode || '' }]));
    return rows.map((x) => {
        if (x.referredBy) { const referrer = by.get(String(x.referredBy)); return referrer ? { ...x, referrer } : x; }
        const i = x.invitedBy;
        return i?.id ? { ...x, referrer: { id: String(i.id), kind: i.kind, vertical: i.vertical || '', name: i.name || '', code: i.code || '' } } : x;
    });
};

/**
 * A rider who asked for both businesses is one sign-up with a copy on the other business, and only the original keeps who brought them (so
 * one reward can be paid, not two). For the copy's admin list the inviter is read from the original, found by phone.
 */
export const withOtherAccountReferrers = async (rows, { model, kind, vertical, nameField, phoneField }) => {
    const missing = rows.filter((x) => !x.referrer && x[phoneField]).map((x) => x[phoneField]);
    const Model = mongoose.models[model]; // by name: core never imports a vertical
    if (!missing.length || !Model) return rows;
    const originals = await Model.find({ [phoneField]: { $in: missing }, deletedAt: null, $or: [{ referredBy: { $ne: null } }, { 'invitedBy.id': { $exists: true } }] })
        .select(`${phoneField} referredBy invitedBy`).lean();
    if (!originals.length) return rows;
    const by = new Map((await withReferrers(originals, { Model, kind, vertical, nameField, phoneField })).map((o) => [o[phoneField], o.referrer]));
    return rows.map((x) => (!x.referrer && by.get(x[phoneField]) ? { ...x, referrer: by.get(x[phoneField]) } : x));
};

// ---------------------------------------------------------------------------------------------------------- what inviters see
/**
 * What can be joined, registered by each module at start-up:
 *   { role: 'RESTAURANT'|'DELIVERY_PARTNER', vertical, label, Model, Log, nameField, offer() -> { reward, limit, on, deliveries }, save({ reward, limit, orders }) }
 */
const targets = [];
export const registerJoinTarget = (t) => {
    const i = targets.findIndex((x) => x.role === t.role && x.vertical === t.vertical);
    if (i >= 0) targets.splice(i, 1, t); else targets.push(t);
};
export const joinTargets = () => [...targets];

/**
 * For the Master panel's one list: every new restaurant, store and rider that came with a code, newest first, whichever module they joined
 * and whoever brought them. `role` and `kind` (who invited) narrow it.
 */
export const joinReferralList = async ({ role = '', kind = '', limit = 200 } = {}) => {
    const lists = await Promise.all(targets.filter((t) => !role || t.role === role).map(async (t) => {
        const ownKind = t.role === 'RESTAURANT' ? 'partner' : 'driver';
        const phoneField = t.role === 'RESTAURANT' ? 'ownerPhone' : 'phone';
        const cameWith = [];
        if (!kind || kind === ownKind) cameWith.push({ referredBy: { $ne: null } });
        cameWith.push(kind ? { 'invitedBy.kind': kind } : { 'invitedBy.id': { $exists: true } });
        const rows = await t.Model.find({ $or: cameWith }).select(`${t.nameField} ${phoneField} status createdAt referredBy invitedBy`).sort({ createdAt: -1 }).limit(limit).lean();
        if (!rows.length) return [];
        const [named, logs] = await Promise.all([
            withReferrers(rows, { Model: t.Model, kind: ownKind, vertical: t.vertical, nameField: t.nameField, phoneField }),
            t.Log.find({ role: t.role, refereeId: { $in: rows.map((x) => x._id) } }).select('refereeId status reason rewardAmount').lean(),
        ]);
        const by = new Map(logs.map((l) => [String(l.refereeId), l]));
        return named.map((x) => {
            const l = by.get(String(x._id));
            return {
                id: String(x._id), role: t.role, vertical: t.vertical, label: t.label, name: x[t.nameField] || '', phone: x[phoneField] || '',
                referrerName: x.referrer?.name || '', referrerKind: x.referrer?.kind || ownKind, referrerVertical: x.referrer?.vertical || '', code: x.referrer?.code || '',
                // waiting = not approved yet; pending = approved, the first orders are still to come
                status: l?.status || (x.status === 'approved' ? 'pending' : 'waiting'), reason: l?.status === 'rejected' ? l.reason || '' : '',
                rewardAmount: l?.status === 'credited' ? l.rewardAmount : 0, createdAt: x.createdAt,
            };
        });
    }));
    return lists.flat().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit);
};

/**
 * For an inviter's referral screen: what each kind of new partner pays, and the partners they brought. `own` ({ role, vertical }) is
 * left out of the offers: that pair has its own screen (and its own list) already.
 */
export const joinInvites = async (kind, id, { own = null } = {}) => {
    const offers = []; const people = [];
    for (const t of targets) {
        try {
            const mine = own && own.role === t.role && own.vertical === t.vertical;
            const [o, rows] = await Promise.all([
                mine ? null : t.offer(),
                t.Model.find({ 'invitedBy.id': oid(id), 'invitedBy.kind': kind, deletedAt: null }).select(`${t.nameField} status createdAt`).sort({ createdAt: -1 }).limit(100).lean(),
            ]);
            if (o) offers.push({ role: t.role, vertical: t.vertical, label: t.label, reward: o.reward > 0 && o.limit > 0 ? o.reward : 0, limit: o.limit, on: 'delivery', deliveries: o.deliveries || 1 });
            const logs = rows.length ? await t.Log.find({ role: t.role, refereeId: { $in: rows.map((r) => r._id) } }).lean() : [];
            const by = new Map(logs.map((l) => [String(l.refereeId), l]));
            for (const r of rows) {
                const l = by.get(String(r._id));
                // waiting = not approved yet; pending = approved, the first orders are still to come
                people.push({
                    id: String(r._id), role: t.role, vertical: t.vertical, label: t.label, name: String(r[t.nameField] || '').trim() || t.label,
                    status: l?.status || (r.status === 'approved' ? 'pending' : 'waiting'), reason: l?.status === 'rejected' ? l.reason || '' : '', earnedAmount: l?.status === 'credited' ? l.rewardAmount : 0, invitedAt: r.createdAt,
                });
            }
        } catch (err) { logger.warn(`partner invites of ${t.vertical}/${t.role} not read: ${err?.message || err}`); }
    }
    people.sort((a, b) => new Date(b.invitedAt) - new Date(a.invitedAt));
    return {
        offers, people, invited: people.length, rewarded: people.filter((p) => p.status === 'credited').length,
        earned: Math.round(people.reduce((n, p) => n + p.earnedAmount, 0) * 100) / 100,
    };
};
