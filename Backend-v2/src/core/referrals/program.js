import mongoose from 'mongoose';
import { logger } from '../../platform/logger/logger.js';
import { events as defaultEvents, EVENTS } from '../realtime/events.js';
import { Customer } from '../customers/customer.model.js';
import { credit as creditCustomerWallet, addReferralEarnings } from '../wallet/customerWallet.js';
import { get as getSetting } from '../settings/resolver.js';
import { claimFirstAccount, hasOwnDevice, FIRST_ACCOUNT_REASON } from './firstAccount.js';

/**
 * The app-wide referral program: ONE program for the whole customer account, whatever module the customer uses (Food,
 * Quick Commerce, and any added later). Who can invite a new customer:
 *
 *   customer  an existing customer's code       the new friend can get a welcome reward too
 *   partner   a restaurant's / store's code
 *   driver    a delivery partner's code
 *
 * Whoever brings a new customer earns the same amount, on that customer's first delivered order. (What a new restaurant, store or
 * rider pays is set beside it: apps.js.)
 *
 * A code arrives at sign-up (typed, or read from the Play Store install link by the app). It is resolved here: customer
 * codes first, then every registered source (verticals register their partners and riders: core never imports a vertical).
 * One decision per new customer (log unique on refereeId), one reward per phone number ever (legacy food/qc logs counted
 * too), the inviter's cap claimed atomically (counter doc), self-invites refused, and nothing here ever fails a sign-in
 * or an order. Money: customers into their wallet; partners / riders through the source's own `pay` (earnings wallet + ledger).
 */
const ObjectId = mongoose.Schema.Types.ObjectId;
export const KINDS = Object.freeze(['customer', 'partner', 'driver']);
// Every invite pays on the new customer's first delivered order, never on sign-up ('signup' stays readable for old rows).
export const REWARD_ON = Object.freeze(['signup', 'first_order']);
const FIRST_ORDER = 'first_order';
const MAX_REWARD = 100000;
const MAX_LIMIT = 100000;

const kindSchema = (extra = {}) => new mongoose.Schema({
    enabled: { type: Boolean, default: true },
    reward: { type: Number, min: 0, max: MAX_REWARD, default: 0 },
    limit: { type: Number, min: 0, max: MAX_LIMIT, default: 0 }, // rewards per inviter; 0 = none paid
    ...extra,
}, { _id: false });

const settingsSchema = new mongoose.Schema({
    key: { type: String, default: 'default', unique: true },
    customer: { type: kindSchema({ friendReward: { type: Number, min: 0, max: MAX_REWARD, default: 0 }, rewardOn: { type: String, enum: REWARD_ON, default: FIRST_ORDER } }), default: () => ({}) },
    partner: { type: kindSchema(), default: () => ({}) },
    driver: { type: kindSchema(), default: () => ({}) },
}, { collection: 'referral_program_settings', timestamps: true });

const logSchema = new mongoose.Schema({
    refereeId: { type: ObjectId, ref: 'Customer', required: true, unique: true },
    refereePhone: { type: String, default: '', index: true },
    kind: { type: String, enum: KINDS, required: true, index: true },
    referrerId: { type: ObjectId, required: true },
    vertical: { type: String, default: '' }, // the partner's / rider's module ('food', 'quickCommerce'); '' for a customer
    referrerName: { type: String, default: '' },
    code: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'credited', 'rejected'], default: 'pending', index: true },
    reason: { type: String, default: '' },
    trigger: { type: String, enum: REWARD_ON, default: FIRST_ORDER },
    rewardAmount: { type: Number, min: 0, default: 0 },
    friendRewardAmount: { type: Number, min: 0, default: 0 },
    order: { vertical: { type: String, default: '' }, orderId: { type: String, default: '' } },
    decidedAt: { type: Date, default: null },
}, { collection: 'referral_program_logs', timestamps: true });
logSchema.index({ kind: 1, referrerId: 1, createdAt: -1 });

const counterSchema = new mongoose.Schema({
    kind: { type: String, required: true },
    referrerId: { type: ObjectId, required: true },
    count: { type: Number, default: 0, min: 0 },
}, { collection: 'referral_program_counters' });
counterSchema.index({ kind: 1, referrerId: 1 }, { unique: true });

export const ReferralProgramSettings = mongoose.models.ReferralProgramSettings || mongoose.model('ReferralProgramSettings', settingsSchema);
export const ReferralProgramLog = mongoose.models.ReferralProgramLog || mongoose.model('ReferralProgramLog', logSchema);
export const ReferralProgramCounter = mongoose.models.ReferralProgramCounter || mongoose.model('ReferralProgramCounter', counterSchema);

const num = (v, max = MAX_REWARD) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n * 100) / 100) : 0; };
const last10 = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const isId = (v) => /^[a-f\d]{24}$/i.test(String(v ?? ''));
const db = () => mongoose.connection;

// ---------------------------------------------------------------------------------------------------------- settings
// One amount for a new customer, whoever brings them: `partner` and `driver` (the inviter's kind) always read as the customer rule.
const shape = (d = {}) => {
    const rule = { enabled: d.customer?.enabled !== false, reward: num(d.customer?.reward), limit: num(d.customer?.limit, MAX_LIMIT), rewardOn: FIRST_ORDER };
    return { customer: { ...rule, friendReward: num(d.customer?.friendReward) }, partner: { ...rule }, driver: { ...rule } };
};

/**
 * The program's settings. The first read seeds the customer part from what the Food panel paid until now (food_referral_settings),
 * so switching to the app-wide program changes nobody's reward on the day it ships.
 */
export const readProgramSettings = async () => withMaster(await readOwnSettings());

/** The program's own stored values (what the admin page edits), without the Master overrides. */
export const readOwnSettings = async () => {
    let doc = await ReferralProgramSettings.findOne({ key: 'default' }).lean();
    if (!doc) {
        let legacy = null;
        try { legacy = await db().collection('food_referral_settings').findOne({ isActive: true }, { sort: { createdAt: -1 } }); } catch { legacy = null; }
        const seed = { key: 'default', customer: { reward: num(legacy?.referralRewardUser), friendReward: num(legacy?.referralRewardFriend), limit: num(legacy?.referralLimitUser, MAX_LIMIT), rewardOn: FIRST_ORDER, enabled: true } };
        await ReferralProgramSettings.updateOne({ key: 'default' }, { $setOnInsert: seed }, { upsert: true }).catch((err) => { if (err?.code !== 11000) throw err; });
        doc = await ReferralProgramSettings.findOne({ key: 'default' }).lean();
    }
    return shape(doc || {});
};

/**
 * The Master panel's customer-referral values (referral.customerReward / friendReward / customerLimit), when an admin set them there,
 * win over this program's own: the same precedence the per-module rewards had. Unset keys leave the program's values alone.
 */
const withMaster = async (s) => {
    const master = async (key) => {
        try {
            const r = await getSetting(key, {});
            return r && !r.isDefault && r.value !== null && r.value !== undefined && Number.isFinite(Number(r.value)) ? Number(r.value) : null;
        } catch { return null; }
    };
    const [reward, friendReward, limit] = await Promise.all(['referral.customerReward', 'referral.friendReward', 'referral.customerLimit'].map(master));
    const over = { ...(reward !== null ? { reward: num(reward) } : {}), ...(limit !== null ? { limit: num(limit, MAX_LIMIT) } : {}) };
    return {
        customer: { ...s.customer, ...over, ...(friendReward !== null ? { friendReward: num(friendReward) } : {}) },
        partner: { ...s.partner, ...over },
        driver: { ...s.driver, ...over },
        master: { reward: reward !== null, friendReward: friendReward !== null, limit: limit !== null },
    };
};

/** Save the new-customer rule: { customer: { enabled, reward, friendReward, limit } } (validated by the caller). */
export const writeProgramSettings = async (patch = {}) => {
    if (patch.customer) {
        const next = shape({ customer: { ...(await readOwnSettings()).customer, ...patch.customer } });
        const { rewardOn: _p, ...partner } = next.partner;
        const { rewardOn: _d, ...driver } = next.driver;
        await ReferralProgramSettings.updateOne({ key: 'default' }, { $set: { customer: next.customer, partner, driver } }, { upsert: true });
    }
    return readProgramSettings();
};

// ---------------------------------------------------------------------------------------------------------- referrer sources
/**
 * A vertical's partners or riders, registered at start-up:
 *   { kind: 'partner'|'driver', vertical, label, find(code) -> { id, name, phone } | null, isActive(id) -> boolean,
 *     pay(id, paise, { key, reason, meta }) -> Promise, codeFor(id) -> code | null }
 */
const sources = [];
export const registerReferrerSource = (src) => {
    if (!src || !KINDS.includes(src.kind) || src.kind === 'customer') throw new Error('a referrer source needs kind partner or driver');
    const i = sources.findIndex((s) => s.kind === src.kind && s.vertical === src.vertical);
    if (i >= 0) sources.splice(i, 1, src); else sources.push(src);
};
export const referrerSources = () => [...sources];
export const clearReferrerSources = () => { sources.length = 0; };
export const sourceOf = (kind, vertical) => sources.find((s) => s.kind === kind && s.vertical === vertical) || null;

/** A typed code -> who it belongs to: { kind, vertical, id, name, phone, code } or null. Customer codes are tried first. */
export const resolveReferralCode = async (raw) => {
    const code = String(raw || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,20}$/.test(code)) return null;
    const c = await Customer.findOne({ referralCode: code, isActive: { $ne: false }, deletedAt: null }).select('_id name phone').lean();
    if (c) return { kind: 'customer', vertical: '', id: String(c._id), name: String(c.name || ''), phone: c.phone || '', code };
    for (const s of sources) {
        try {
            const hit = await s.find(code);
            if (hit?.id) return { kind: s.kind, vertical: s.vertical, id: String(hit.id), name: String(hit.name || ''), phone: hit.phone || '', code };
        } catch (err) { logger.warn(`referral code lookup failed in ${s.kind}/${s.vertical}: ${err?.message || err}`); }
    }
    return null;
};

// ---------------------------------------------------------------------------------------------------------- deciding
/** Has this phone ever earned someone a customer referral reward (this program, or the old per-module ones)? */
const phoneRewardedBefore = async (phone) => {
    if (!phone) return false;
    if (await ReferralProgramLog.exists({ refereePhone: phone, status: 'credited' })) return true;
    for (const name of ['food_referral_logs', 'qc_referral_logs']) {
        try { if (await db().collection(name).findOne({ refereePhone: phone, role: 'USER', status: 'credited' }, { projection: { _id: 1 } })) return true; } catch { /* missing collection */ }
    }
    return false;
};

export const referrerActive = async (log) => {
    if (log.kind === 'customer') return Boolean(await Customer.exists({ _id: log.referrerId, isActive: { $ne: false }, deletedAt: null }));
    const s = sourceOf(log.kind, log.vertical);
    return s ? Boolean(await s.isActive(String(log.referrerId))) : false;
};

/** Take one of the inviter's capped slots; false when the cap is reached. Atomic: the counter only rises below the cap. */
export const claimSlot = async (kind, referrerId, limit) => {
    try {
        const r = await ReferralProgramCounter.updateOne({ kind, referrerId, count: { $lt: limit } }, { $inc: { count: 1 } }, { upsert: true });
        return r.modifiedCount === 1 || r.upsertedCount === 1;
    } catch (err) {
        if (err?.code === 11000) return false; // the counter exists and is at the cap: the upsert collided with it
        throw err;
    }
};
export const giveSlotBack = (kind, referrerId) => ReferralProgramCounter.updateOne({ kind, referrerId, count: { $gt: 0 } }, { $inc: { count: -1 } });

const payReferrer = async (log, amount) => {
    const key = `referral-program:${log.kind}:${log.refereeId}`;
    if (log.kind === 'customer') {
        const moved = await creditCustomerWallet(String(log.referrerId), amount, {
            referenceKey: key, description: 'Referral reward', title: 'Referral reward',
            metadata: { source: 'referral_reward', role: 'USER', refereeId: String(log.refereeId), referralLogId: String(log._id) },
        });
        if (moved?.applied !== false) await addReferralEarnings(String(log.referrerId), amount);
        return;
    }
    const s = sourceOf(log.kind, log.vertical);
    if (!s) throw new Error(`no ${log.kind} source for ${log.vertical}`);
    await s.pay(String(log.referrerId), Math.round(amount * 100), { key, reason: 'Customer referral bonus', meta: { refereeId: String(log.refereeId), referralLogId: String(log._id) } });
};

/** Decide a pending row now: credited (and paid) or rejected with a reason. */
const decide = async (log, { trigger, order = null } = {}) => {
    const s = await readProgramSettings();
    const rules = s[log.kind];
    const reward = rules.reward;
    let reason = '';
    if (!rules.enabled) reason = 'program_off';
    else if (await phoneRewardedBefore(log.refereePhone)) reason = 'phone_already_rewarded';
    else if (reward <= 0) reason = 'reward_disabled';
    else if (rules.limit <= 0) reason = 'limit_disabled';
    else if (!(await referrerActive(log))) reason = 'referrer_not_active';

    let claimed = false;
    if (!reason) {
        claimed = await claimSlot(log.kind, log.referrerId, rules.limit);
        if (!claimed) reason = 'limit_reached';
    }
    // the welcome reward for the new customer: only for a friend's (customer) invite, once per phone, whatever the inviter's cap
    const friendPay = log.kind === 'customer' && rules.enabled && reason !== 'phone_already_rewarded' && rules.friendReward > 0 ? rules.friendReward : 0;
    const status = claimed ? 'credited' : 'rejected';
    const r = await ReferralProgramLog.updateOne({ _id: log._id, status: 'pending' }, {
        $set: { status, reason, trigger, rewardAmount: claimed ? reward : 0, friendRewardAmount: friendPay, decidedAt: new Date(), ...(order ? { order } : {}) },
    });
    if (r.modifiedCount !== 1) { if (claimed) await giveSlotBack(log.kind, log.referrerId); return { status: 'duplicate' }; }

    if (friendPay > 0) {
        await creditCustomerWallet(String(log.refereeId), friendPay, {
            referenceKey: `referral-program:friend:${log.refereeId}`, description: 'Welcome reward: you joined with an invite', title: 'Welcome reward',
            metadata: { source: 'referral_friend_reward', role: 'USER', referrerId: String(log.referrerId), referralLogId: String(log._id) },
        }).catch((err) => logger.warn(`friend referral reward failed for ${log.refereeId}: ${err?.message || err}`));
    }
    if (!claimed) return { status: 'rejected', reason, friendReward: friendPay };
    try {
        await payReferrer(log, reward);
    } catch (err) {
        // The decision stands (keyed payments make a retry safe); the failure is loud so it can be paid by hand.
        logger.error(`[CRITICAL] referral reward of ${reward} for ${log.kind} ${log.referrerId} not paid: ${err?.message || err}`);
        return { status: 'credited', amount: reward, paid: false };
    }
    return { status: 'credited', amount: reward, friendReward: friendPay };
};

/**
 * A new customer account was created with an invite code. Records who invited them (on the customer and in the log) and,
 * leaves the row pending: the first delivered order decides it. Someone who already had an account on this phone or number is not
 * new: their row is closed at once and pays nobody. Never throws. Returns the outcome for logs and tests.
 */
export const recordSignupReferral = async ({ customerId, phone, code, deviceId = '' }) => {
    try {
        if (!isId(customerId) || !code) return { status: 'skipped' };
        const who = await resolveReferralCode(code);
        if (!who) return { status: 'skipped', reason: 'unknown_code' };
        const refereePhone = last10(phone);
        if (who.id === String(customerId) || (who.phone && last10(who.phone) === refereePhone)) return { status: 'skipped', reason: 'self_referral' };
        const first = await claimFirstAccount('customer', customerId, { deviceId, phone });
        const invitedBy = { kind: who.kind, id: oid(who.id), vertical: who.vertical, code: who.code, at: new Date() };
        await Customer.updateOne({ _id: oid(customerId) }, { $set: { invitedBy, ...(who.kind === 'customer' ? { referredBy: oid(who.id) } : {}) } });
        try {
            await ReferralProgramLog.create({
                refereeId: oid(customerId), refereePhone, kind: who.kind, referrerId: oid(who.id), vertical: who.vertical, referrerName: who.name, code: who.code,
                trigger: FIRST_ORDER, ...(first ? { status: 'pending' } : { status: 'rejected', reason: FIRST_ACCOUNT_REASON, decidedAt: new Date() }),
            });
        } catch (err) {
            if (err?.code === 11000) return { status: 'duplicate' };
            throw err;
        }
        return first ? { status: 'pending', kind: who.kind } : { status: 'rejected', reason: FIRST_ACCOUNT_REASON, kind: who.kind };
    } catch (err) {
        logger.warn(`referral at sign-up failed for ${customerId}: ${err?.message || err}`);
        return { status: 'error' };
    }
};

/**
 * A customer signed in: remember them as the first account of this phone and number (when they are). An invite still waiting is closed when
 * its customer, who never had a phone of their own here (they signed up on the website), turns out to use one that had an account before.
 */
export const noteCustomerSignIn = async ({ customerId, phone, deviceId = '' }) => {
    try {
        if (await claimFirstAccount('customer', customerId, { deviceId, phone }) || !deviceId) return;
        if (!(await ReferralProgramLog.exists({ refereeId: oid(customerId), status: 'pending' })) || await hasOwnDevice('customer', customerId)) return;
        await ReferralProgramLog.updateOne({ refereeId: oid(customerId), status: 'pending' }, { $set: { status: 'rejected', reason: FIRST_ACCOUNT_REASON, decidedAt: new Date() } });
    } catch (err) {
        logger.warn(`first-account check failed for ${customerId}: ${err?.message || err}`);
    }
};

/** The customer's order was delivered: settle a waiting invite (the first delivered order is the one that pays). Never throws. */
export const recordFirstOrderReferral = async ({ customerId, vertical = '', orderId = '' }) => {
    try {
        if (!isId(customerId)) return { status: 'skipped' };
        const log = await ReferralProgramLog.findOne({ refereeId: oid(customerId), status: 'pending' }).lean();
        if (!log) return { status: 'skipped' };
        return decide(log, { trigger: 'first_order', order: { vertical: String(vertical || ''), orderId: String(orderId || '') } });
    } catch (err) {
        logger.warn(`referral on first order failed for ${customerId}: ${err?.message || err}`);
        return { status: 'error' };
    }
};

/** Listen for delivered orders on the shared bus (every commerce vertical announces there). One subscription per bus. */
const subscribed = new WeakMap();
export const startReferralProgram = ({ bus = defaultEvents, record = recordFirstOrderReferral } = {}) => {
    if (subscribed.has(bus)) return subscribed.get(bus);
    const off = bus.subscribe(async (event) => {
        if (event.type === EVENTS.ORDER_STATUS_CHANGED && event.payload?.to === 'delivered' && event.payload.userId) {
            await record({ customerId: event.payload.userId, vertical: event.payload.vertical || '', orderId: event.payload.orderMongoId || '' });
        }
    });
    const stop = () => { subscribed.delete(bus); off(); };
    subscribed.set(bus, stop);
    return stop;
};

// ---------------------------------------------------------------------------------------------------------- what people see
const maskPhone = (p) => { const d = last10(p); return d.length === 10 ? `${d.slice(0, 2)}******${d.slice(-2)}` : ''; };

/**
 * An inviter's view: totals and the customers they brought ({ invited, pending, rewarded, rejected, earned, friends }). The friends
 * are named by first name with a masked phone: an inviter never sees a customer's number.
 */
export const inviterSummary = async (kind, referrerId, { limit = 100 } = {}) => {
    if (!KINDS.includes(kind) || !isId(referrerId)) return { invited: 0, pending: 0, rewarded: 0, rejected: 0, earned: 0, friends: [] };
    const logs = await ReferralProgramLog.find({ kind, referrerId: oid(referrerId) }).sort({ createdAt: -1 }).limit(limit).lean();
    const people = logs.length ? await Customer.find({ _id: { $in: logs.map((l) => l.refereeId) } }).select('name phone profileImage').lean() : [];
    const by = new Map(people.map((p) => [String(p._id), p]));
    const friends = logs.map((l) => {
        const p = by.get(String(l.refereeId));
        return {
            id: String(l._id), refereeId: String(l.refereeId), name: String(p?.name || '').trim().split(' ')[0] || 'Customer', phone: maskPhone(p?.phone),
            profileImage: p?.profileImage || '', status: l.status, reason: l.reason || '', earnedAmount: l.status === 'credited' ? l.rewardAmount : 0, invitedAt: l.createdAt,
        };
    });
    const count = (st) => logs.filter((l) => l.status === st).length;
    const [agg] = await ReferralProgramLog.aggregate([{ $match: { kind, referrerId: oid(referrerId), status: 'credited' } }, { $group: { _id: null, n: { $sum: 1 }, total: { $sum: '$rewardAmount' } } }]);
    return { invited: logs.length, pending: count('pending'), rewarded: agg?.n || 0, rejected: count('rejected'), earned: Math.round((agg?.total || 0) * 100) / 100, friends };
};

/** The public invite link for a code: {PUBLIC_WEB_URL}/referral/CODE (the website sends phones on to the store with the code). */
export const inviteLinkFor = (code) => {
    const base = String(process.env.PUBLIC_WEB_URL || process.env.FRONTEND_URL || 'https://apnazo.com').split(',')[0].trim().replace(/\/+$/, '');
    return code ? `${base}/referral/${encodeURIComponent(code)}` : '';
};
