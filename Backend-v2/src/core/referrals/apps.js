import { z } from 'zod';
import { readProgramSettings, writeProgramSettings, inviteLinkFor } from './program.js';
import { joinTargets } from './joinReferral.js';

/**
 * What a referral pays, by the APP that was referred. Who refers never matters: a customer, a restaurant, a store and a rider all earn
 * the same for the same app.
 *
 *   customer  someone new orders      paid on their first delivered order
 *   partner   a new restaurant/store  paid after its first delivered order(s)
 *   rider     a new delivery partner  paid after their first delivery / deliveries
 *
 * One set of amounts for every module: saving writes the partner and rider amounts into each module's own settings (where the reward is
 * decided). An amount or a limit of 0 switches that app's referral off.
 */
export const APPS = Object.freeze(['customer', 'partner', 'rider']);
const ROLE = { partner: 'RESTAURANT', rider: 'DELIVERY_PARTNER' };

const money = z.coerce.number().finite().min(0).max(100000);
const limit = z.coerce.number().int().min(0).max(100000);
const orders = z.coerce.number().int().min(1).max(100);
const joinBody = z.object({ reward: money.optional(), limit: limit.optional(), orders: orders.optional() }).strict();
export const appsBody = z.object({
    customer: z.object({ reward: money.optional(), limit: limit.optional(), friendReward: money.optional() }).strict().optional(),
    partner: joinBody.optional(),
    rider: joinBody.optional(),
}).strict();

const joinOf = async (app) => {
    const all = await Promise.all(joinTargets().filter((t) => t.role === ROLE[app]).map((t) => t.offer()));
    const o = all.find((x) => x.reward > 0 && x.limit > 0) || all[0] || {};
    return { reward: Number(o.reward) || 0, limit: Number(o.limit) || 0, orders: Number(o.deliveries) || 1 };
};

/** The amounts in force: { customer: { reward, limit, friendReward, orders: 1 }, partner: { reward, limit, orders }, rider: { ... } }. */
export const readApps = async () => {
    const [s, partner, rider] = await Promise.all([readProgramSettings(), joinOf('partner'), joinOf('rider')]);
    const c = s.customer;
    return { customer: { reward: c.enabled ? c.reward : 0, limit: c.limit, friendReward: c.enabled ? c.friendReward : 0, orders: 1 }, partner, rider };
};

/** Save any of the three (validated with `appsBody`). */
export const writeApps = async (patch = {}) => {
    if (patch.customer) await writeProgramSettings({ customer: { ...patch.customer, enabled: true } });
    for (const app of ['partner', 'rider']) {
        if (!patch[app]) continue;
        for (const t of joinTargets().filter((x) => x.role === ROLE[app])) await t.save(patch[app]);
    }
    return readApps();
};

/** For the referral screens: what each app pays now (0 = off) and the link to share for it. */
export const inviteApps = async (code) => {
    const a = await readApps();
    const link = inviteLinkFor(code);
    return Object.fromEntries(APPS.map((k) => [k, { reward: a[k].limit > 0 ? a[k].reward : 0, orders: a[k].orders, link: link ? `${link}?as=${k}` : '' }]));
};
