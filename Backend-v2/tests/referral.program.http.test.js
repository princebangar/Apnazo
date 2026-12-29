import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import { makeRestaurant } from './helpers/foodFactories.js';
import { walletBalance } from './helpers/wallet.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { Customer } from '../src/core/customers/customer.model.js';
import { CustomerWallet } from '../src/core/wallet/wallet.model.js';
import { getBalancePaise, WalletTransaction } from '../src/core/wallet/wallet.js';
import { LedgerEntry } from '../src/core/ledger/ledger.js';
import { events, EVENTS } from '../src/core/realtime/events.js';
import { FoodDeliveryPartner } from '../src/verticals/food/domains/delivery/deliveryPartner.model.js';
import { FoodReferralSettings } from '../src/verticals/food/domains/customer/referral.js';
import { createCustomerAuth } from '../src/verticals/food/domains/customer/customerAuth.service.js';
import { QCSeller } from '../src/verticals/quickCommerce/domains/restaurants/restaurant.model.js';
import {
    ReferralProgramLog, ReferralProgramSettings, ReferralProgramCounter, writeProgramSettings, recordFirstOrderReferral, resolveReferralCode,
} from '../src/core/referrals/program.js';

const otp = { request: async () => ({}), verify: async (_p, phone) => ({ phone: String(phone) }) };
const auth = createCustomerAuth({ otp, sessions: { issue: async () => ({ accessToken: 'a', refreshToken: 'r' }) } });
const signUp = (phone, ref) => auth.verifyOtp(phone, '1234', { name: 'New Friend', ref });
const waitFor = async (check, ms = 3000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return true; await new Promise((r) => setTimeout(r, 40)); }
    return check();
};
const deliver = (userId) => events.publish(EVENTS.ORDER_STATUS_CHANGED, { to: 'delivered', from: 'picked_up', userId: String(userId), orderMongoId: '64b000000000000000000099' });

describe('the app-wide referral program: customers, restaurants / stores and riders invite customers (real app, real replica set)', () => {
    let app; let sa; let asha; let ashaToken; let restaurant; let rtoken; let rider; let ptoken;
    before(async () => {
        app = await startAdminApp();
        await Promise.all([Customer.init(), CustomerWallet.init(), ReferralProgramLog.init(), ReferralProgramSettings.init(), ReferralProgramCounter.init(), FoodDeliveryPartner.init()]);
    }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => {
        await app.db.clear();
        sa = await app.superAdmin();
        asha = await Customer.create({ phone: '9300000001', name: 'Asha', referralCode: 'ASHA1234' });
        ashaToken = signAccessToken({ userId: String(asha._id), role: 'USER' });
        restaurant = await makeRestaurant({ restaurantName: 'Spice Route', referralCode: 'RSPICE12', ownerPhone: '9800011111' });
        rtoken = signAccessToken({ userId: String(restaurant._id), role: 'RESTAURANT' });
        rider = await FoodDeliveryPartner.create({ phone: '9877100001', name: 'Imran Khan', status: 'approved', referralCode: 'DPIMRAN1' });
        ptoken = signAccessToken({ userId: String(rider._id), role: 'DELIVERY_PARTNER' });
    });
    const admin = (method, path, body, base = '/food/admin') => app.call(method, `${base}${path}`, { token: sa.token, body });

    test('first read takes the Food panel\'s old customer reward, so nothing changes on the day it ships; the admin edits one set of rules for both panels', async () => {
        await FoodReferralSettings.create({ referralRewardUser: 30, referralRewardFriend: 10, referralLimitUser: 4, isActive: true });
        const first = await admin('GET', '/referral-program');
        assert.equal(first.status, 200, first.text);
        assert.deepEqual(first.body.data.program, { customer: { reward: 30, friendReward: 10, limit: 4, orders: 1 }, partner: { reward: 0, limit: 0, orders: 1 }, rider: { reward: 0, limit: 0, orders: 1 } });

        const saved = await admin('PUT', '/referral-program', { partner: { reward: 250, limit: 50 }, rider: { reward: 120, limit: 20, orders: 2 } });
        assert.equal(saved.status, 200, saved.text);
        const fromQuick = (await admin('GET', '/referral-program', undefined, '/qc/admin')).body.data.program;
        assert.deepEqual(fromQuick, { customer: { reward: 30, friendReward: 10, limit: 4, orders: 1 }, partner: { reward: 250, limit: 50, orders: 1 }, rider: { reward: 120, limit: 20, orders: 2 } }, 'the Quick panel sees the same program');
        const [food, quick] = await Promise.all(['/food/admin', '/qc/admin'].map(async (b) => (await admin('GET', '/referral-settings', undefined, b)).body.data.referralSettings));
        for (const s of [food, quick]) assert.deepEqual([s.referralRewardRestaurant, s.referralLimitRestaurant, s.referralRewardDelivery, s.referralDeliveriesRequired], [250, 50, 120, 2], 'one amount for restaurants and stores, one for riders of both');
        for (const bad of [{}, { customer: { reward: -1 } }, { customer: { rewardOn: 'signup' } }, { partner: { limit: 1.5 } }, { driver: { reward: 5 } }, { rider: { orders: 0 } }]) {
            assert.equal((await admin('PUT', '/referral-program', bad)).status, 400, JSON.stringify(bad));
        }
        assert.equal((await app.call('PUT', '/food/admin/referral-program', { token: rtoken, body: { partner: { reward: 999 } } })).status, 403);
    });

    test('a friend\'s code: nothing on sign-up (also when an old panel asks for it), both paid on the first delivered order, shown in the customer\'s stats with the invite link', async () => {
        await writeProgramSettings({ customer: { reward: 40, friendReward: 20, limit: 5, rewardOn: 'signup' } });
        const r = await signUp('9311111111', 'asha1234');
        assert.equal(r.isNewUser, true);
        const friend = await Customer.findOne({ phone: '9311111111' }).lean();
        assert.deepEqual([friend.invitedBy.kind, String(friend.invitedBy.id), String(friend.referredBy)], ['customer', String(asha._id), String(asha._id)]);
        assert.deepEqual([await walletBalance(asha._id), await walletBalance(friend._id)], [0, 0], 'nobody is paid on sign-up');
        deliver(friend._id);
        assert.ok(await waitFor(async () => (await walletBalance(asha._id)) === 40 && (await walletBalance(friend._id)) === 20), 'both paid on the first delivered order');
        const stats = (await app.call('GET', '/food/user/referrals/stats', { token: ashaToken })).body.data.stats;
        assert.deepEqual([stats.referralCount, stats.totalReferralEarnings, stats.rewardAmount, stats.friendRewardAmount, stats.rewardOn], [1, 40, 40, 20, 'first_order']);
        assert.match(stats.inviteLink, /\/referral\/ASHA1234$/);
        const details = (await app.call('GET', '/food/user/referrals/details', { token: ashaToken })).body.data;
        assert.deepEqual([details.invitedFriends.length, details.invitedFriends[0].status, details.invitedFriends[0].phone], [1, 'credited', '931*****11']);
    });

    test('"on first order": the friend\'s invite waits, and the first delivered order (any module) pays it, once', async () => {
        await writeProgramSettings({ customer: { reward: 40, friendReward: 0, limit: 5, rewardOn: 'first_order' } });
        await signUp('9322222222', 'ASHA1234');
        const friend = await Customer.findOne({ phone: '9322222222' }).lean();
        assert.equal((await ReferralProgramLog.findOne({ refereeId: friend._id }).lean()).status, 'pending');
        assert.equal(await walletBalance(asha._id), 0, 'nothing on sign-up');
        deliver(friend._id);
        assert.ok(await waitFor(async () => (await walletBalance(asha._id)) === 40), 'paid when the order is delivered');
        const log = await ReferralProgramLog.findOne({ refereeId: friend._id }).lean();
        assert.deepEqual([log.status, log.trigger, log.rewardAmount], ['credited', 'first_order', 40]);
        deliver(friend._id);
        await new Promise((r) => setTimeout(r, 200));
        assert.equal(await walletBalance(asha._id), 40, 'a second order pays nothing more');
    });

    test('a restaurant\'s code: the restaurant is paid the same customer reward as anyone on the customer\'s first delivered order; its app shows the invites', async () => {
        await writeProgramSettings({ customer: { reward: 25, limit: 10 } });
        await signUp('9333333333', 'rspice12');
        const c = await Customer.findOne({ phone: '9333333333' }).lean();
        assert.deepEqual([c.invitedBy.kind, c.invitedBy.vertical, String(c.invitedBy.id), c.referredBy], ['partner', 'food', String(restaurant._id), null]);
        assert.equal(await getBalancePaise('RESTAURANT', restaurant._id), 0);
        assert.equal((await recordFirstOrderReferral({ customerId: String(c._id), vertical: 'food', orderId: 'x' })).status, 'credited');
        assert.equal(await getBalancePaise('RESTAURANT', restaurant._id), 2500);
        const legs = await LedgerEntry.find({ kind: 'referral.customer' }).lean();
        assert.equal(legs.reduce((t, l) => t + (l.direction === 'credit' ? l.amountPaise : -l.amountPaise), 0), 0, 'balanced: the platform pays');

        const page = await app.call('GET', '/food/restaurant/customer-invites', { token: rtoken });
        assert.equal(page.status, 200, page.text);
        const d = page.body.data;
        assert.deepEqual([d.code, d.enabled, d.reward, d.rewardOn, d.invited, d.rewarded, d.earned], ['RSPICE12', true, 25, 'first_order', 1, 1, 25]);
        assert.match(d.link, /\/referral\/RSPICE12$/);
        assert.equal(d.friends[0].name, 'New');
        assert.equal(d.friends[0].phone, '93******33', 'the restaurant never sees the number');
    });

    test('a rider\'s code pays the rider; a store of Quick Commerce is found too; switched-off or capped invites are logged, not paid', async () => {
        await writeProgramSettings({ customer: { reward: 15, limit: 1 } });
        await signUp('9344444441', 'DPIMRAN1');
        await signUp('9344444442', 'DPIMRAN1');
        const [a, b] = await Promise.all(['9344444441', '9344444442'].map((p) => Customer.findOne({ phone: p }).lean()));
        assert.equal((await recordFirstOrderReferral({ customerId: String(a._id) })).status, 'credited');
        assert.equal(await getBalancePaise('DELIVERY_PARTNER', rider._id), 1500);
        const capped = await recordFirstOrderReferral({ customerId: String(b._id) });
        assert.deepEqual([capped.status, capped.reason], ['rejected', 'limit_reached']);
        const riderPage = (await app.call('GET', '/food/delivery/customer-invites', { token: ptoken })).body.data;
        assert.deepEqual([riderPage.code, riderPage.invited, riderPage.rewarded, riderPage.rejected, riderPage.earned], ['DPIMRAN1', 2, 1, 1, 15]);

        const store = await QCSeller.create({ restaurantName: 'Daily Mart', ownerName: 'Owner', ownerPhone: '9800022222', status: 'approved', referralCode: 'RDAILY99' });
        assert.deepEqual(await resolveReferralCode('rdaily99'), { kind: 'partner', vertical: 'quickCommerce', id: String(store._id), name: 'Daily Mart', phone: '9800022222', code: 'RDAILY99' });
        await signUp('9344444443', 'RDAILY99');
        const c = await Customer.findOne({ phone: '9344444443' }).lean();
        await writeProgramSettings({ customer: { enabled: false } });
        const off = await recordFirstOrderReferral({ customerId: String(c._id) });
        assert.deepEqual([off.status, off.reason], ['rejected', 'program_off'], 'customer referrals switched off');
        assert.equal(await getBalancePaise('RESTAURANT', store._id), 0);

        const logs = (await admin('GET', '/referral-program/logs?kind=driver')).body.data.logs;
        assert.deepEqual(logs.map((l) => [l.status, l.reason, l.referrerName]).sort(), [['credited', '', 'Imran Khan'], ['rejected', 'limit_reached', 'Imran Khan']]);
    });

    test('the amount follows the app that is referred, not who refers: customer, restaurant and rider screens show the same three', async () => {
        await admin('PUT', '/referral-program', { customer: { reward: 150, limit: 10 }, partner: { reward: 250, limit: 10 }, rider: { reward: 200, limit: 10 } });
        const screens = await Promise.all([['/food/user/referrals/details', ashaToken, 'ASHA1234'], ['/food/restaurant/customer-invites', rtoken, 'RSPICE12'], ['/food/delivery/customer-invites', ptoken, 'DPIMRAN1']]
            .map(async ([path, token, code]) => ({ code, apps: (await app.call('GET', path, { token })).body.data.apps })));
        for (const { code, apps } of screens) {
            assert.deepEqual([apps.customer.reward, apps.partner.reward, apps.rider.reward], [150, 250, 200], code);
            assert.match(apps.partner.link, new RegExp(`/referral/${code}\\?as=partner$`));
        }
        const paid = [];
        for (const [phone, code] of [['9377777771', 'ASHA1234'], ['9377777772', 'RSPICE12'], ['9377777773', 'DPIMRAN1']]) {
            await signUp(phone, code);
            paid.push((await recordFirstOrderReferral({ customerId: String((await Customer.findOne({ phone }).lean())._id) })).amount);
        }
        assert.deepEqual(paid, [150, 150, 150]);
        await admin('PUT', '/referral-program', { partner: { reward: 0 } });
        assert.equal((await app.call('GET', '/food/user/referrals/details', { token: ashaToken })).body.data.apps.partner.reward, 0, 'switched off');
    });

    test('a phone is rewarded once ever, nobody invites themselves, and a wrong code just signs in', async () => {
        await writeProgramSettings({ customer: { reward: 10, limit: 10 } });
        await signUp('9355555555', 'ASHA1234');
        await recordFirstOrderReferral({ customerId: String((await Customer.findOne({ phone: '9355555555' }).lean())._id) });
        assert.equal(await walletBalance(asha._id), 10);
        // the same person deletes the account and joins again with another code
        await Customer.updateOne({ phone: '9355555555' }, { $set: { deletedAt: new Date(), phone: 'deleted:9355555555' } });
        await signUp('9355555555', 'RSPICE12');
        const again = await Customer.findOne({ phone: '9355555555', deletedAt: null }).lean();
        const r = await recordFirstOrderReferral({ customerId: String(again._id) });
        assert.equal(r.status, 'skipped', 'closed at sign-up: not a new customer');
        const closed = await ReferralProgramLog.findOne({ refereeId: again._id }).lean();
        assert.deepEqual([closed.status, closed.reason], ['rejected', 'not_first_account']);

        // the restaurant owner signing up as a customer with their own code
        const own = await signUp('9800011111', 'RSPICE12');
        assert.equal((await Customer.findById(own.user.id).lean()).invitedBy, undefined, 'a self-invite is not recorded');
        const wrong = await signUp('9366666666', 'NOSUCH99');
        assert.equal(wrong.isNewUser, true);
        assert.equal(await ReferralProgramLog.countDocuments({}), 2);
        assert.equal(await WalletTransaction.countDocuments({ ownerType: 'RESTAURANT' }), 0);
    });
});
