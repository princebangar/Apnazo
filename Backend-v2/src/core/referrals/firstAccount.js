import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { logger } from '../../platform/logger/logger.js';

/**
 * A referral pays for a NEW person only: the first account ever on a phone (the device) and on a phone number, per app. Uninstalling,
 * deleting the account or signing up again with another number does not make someone new.
 *
 *   referral_first_accounts   { _id: 'customer:device:<hash>', owner, at }   whoever was there first, for good
 *
 * The apps send the device's id in the `x-device-id` header (Android's own id: it survives an uninstall). Only a hash is kept. A browser
 * has no such id: there the phone number alone decides.
 */
export const FIRST_ACCOUNT_REASON = 'not_first_account';
const rows = () => mongoose.connection.collection('referral_first_accounts');
const hash = (v) => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 40);
const NO_ID = new Set(['9774d56d682e549c', '0000000000000000']); // the same on many old phones: says nothing

/** The device id a request carries, or ''. */
export const deviceIdOf = (req) => {
    const id = String(req?.headers?.['x-device-id'] || '').trim().toLowerCase();
    return /^[a-z0-9-]{12,64}$/.test(id) && !NO_ID.has(id) ? id : '';
};

let indexed = null; // `owner` is looked up by hasOwnDevice; made once per process
const claim = async (key, owner) => {
    indexed ??= rows().createIndex({ owner: 1 }).catch(() => { indexed = null; });
    const now = new Date();
    try { await rows().updateOne({ _id: key }, { $setOnInsert: { owner, at: now } }, { upsert: true }); } catch (err) { if (err?.code !== 11000) throw err; }
    return (await rows().findOne({ _id: key }))?.owner === owner;
};

/**
 * Note that this account was here. True when it is the first one of this app on the device and on the number.
 * @param app 'customer' | 'partner' | 'rider'
 */
export const claimFirstAccount = async (app, accountId, { deviceId = '', phone = '' } = {}) => {
    const owner = String(accountId);
    const number = String(phone || '').replace(/\D/g, '').slice(-10);
    const keys = [...(deviceId ? [`${app}:device:${hash(deviceId)}`] : []), ...(number.length === 10 ? [`${app}:phone:${hash(number)}`] : [])];
    return (await Promise.all(keys.map((k) => claim(k, owner)))).every(Boolean);
};

/** Is this account already known as the first one of some device? (Then signing in on a friend's phone changes nothing.) */
export const hasOwnDevice = async (app, accountId) => Boolean(await rows().findOne({ owner: String(accountId), _id: { $regex: `^${app}:device:` } }));

/**
 * A restaurant, store or rider applied. When it is not the first account on this phone or number, its invite is closed now (a 'rejected' row
 * in the module's referral log), so its first order pays nobody. Never throws: an application does not fail over a referral.
 */
export const settleFirstJoin = async ({ app, role, Log, doc, phone, deviceId }) => {
    try {
        const first = await claimFirstAccount(app, doc._id, { deviceId, phone });
        const other = !doc.referredBy && doc.invitedBy?.id ? doc.invitedBy : null;
        const referrerId = doc.referredBy || other?.id;
        if (first || !referrerId) return first;
        await Log.create({
            referrerId, refereeId: doc._id, role, rewardAmount: 0, status: 'rejected', reason: FIRST_ACCOUNT_REASON,
            refereePhone: String(phone || '').replace(/\D/g, '').slice(-10), ...(other ? { referrerKind: other.kind, referrerVertical: other.vertical || '' } : {}),
        }).catch((err) => { if (err?.code !== 11000) throw err; });
        return false;
    } catch (err) {
        logger.error(`first-account check failed for ${app} ${doc?._id}: ${err?.message || err}`);
        return true;
    }
};
