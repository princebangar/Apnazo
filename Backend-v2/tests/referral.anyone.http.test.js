import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import { multipart, PNG, JPG } from './helpers/partnerHarness.js';
import { makeRestaurant } from './helpers/foodFactories.js';
import { makeRestaurant as makeStore } from './helpers/qcFactories.js';
import { walletBalance } from './helpers/wallet.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { phoneProofs } from '../src/core/otp/otp.js';
import { AUTH_PURPOSE } from '../src/verticals/food/domains/auth/foodAuth.service.js';
import { Customer } from '../src/core/customers/customer.model.js';
import { getBalancePaise } from '../src/core/wallet/wallet.js';
import { events, EVENTS } from '../src/core/realtime/events.js';
import { ReferralProgramCounter, ReferralProgramLog, recordFirstOrderReferral, writeProgramSettings } from '../src/core/referrals/program.js';
import { createCustomerAuth } from '../src/verticals/food/domains/customer/customerAuth.service.js';
import { FoodRestaurant } from '../src/verticals/food/domains/restaurants/restaurant.model.js';
import { FoodDeliveryPartner } from '../src/verticals/food/domains/delivery/deliveryPartner.model.js';
import { FoodReferralLog, FoodReferralSettings } from '../src/verticals/food/domains/customer/referral.js';
import { FoodOrder } from '../src/engines/commerce/orders/order.model.js';
import { FoodZone } from '../src/verticals/food/domains/admin/pricingConfig.models.js';
import { QCSeller } from '../src/verticals/quickCommerce/domains/restaurants/restaurant.model.js';
import { QCOrder } from '../src/verticals/quickCommerce/domains/orders/order.model.js';
import { QCDeliveryPartner } from '../src/verticals/quickCommerce/domains/delivery/deliveryPartner.model.js';
import { QCReferralLog, QCReferralSettings } from '../src/verticals/quickCommerce/domains/customer/referral.js';
import { QCZone } from '../src/verticals/quickCommerce/domains/admin/pricingConfig.models.js';

const box = [{ latitude: 22.6, longitude: 75.7 }, { latitude: 22.6, longitude: 76 }, { latitude: 22.85, longitude: 76 }, { latitude: 22.85, longitude: 75.7 }];
const shop = (phone, over) => ({
    restaurantName: `New Place ${phone}`, pureVegRestaurant: 'false', ownerName: 'Sam', ownerEmail: 'sam@example.com', ownerPhone: phone, primaryContactNumber: phone,
    addressLine1: '12 MG Road', city: 'Indore', state: 'MP', pincode: '452010', latitude: '22.72', longitude: '75.86', cuisines: 'Grocery',
    openingTime: '09:00', closingTime: '23:00', openDays: 'Monday', panNumber: 'abcde1234f', nameOnPan: 'Sam', gstRegistered: 'false',
    fssaiNumber: '12345678901234', fssaiExpiry: '2031-01-01', accountNumber: '123456789012', ifscCode: 'hdfc0001234', accountHolderName: 'Sam', accountType: 'current', ...over,
});
const shopFiles = [{ name: 'panImage', buffer: PNG }, { name: 'fssaiImage', buffer: JPG }];
const riderForm = (phone, over) => ({
    name: 'Sunil Verma', phone, countryCode: '+91', email: 'sunil@example.com', address: '5 Rajwada', city: 'Indore', state: 'MP', vehicleType: 'bike', vehicleName: 'Honda Shine',
    vehicleNumber: 'mp09 ab 1234', drivingLicenseNumber: 'mp0920190001234', 'documents[drivingLicense][number]': 'MP0920190001234', aadharNumber: '234567890123', vehicleColor: 'Black', dob: '1995-04-12', gender: 'male',
    emergencyName: 'Asha Verma', emergencyPhone: '9866000555', drivingLicenseExpiry: '2099-12-31', deliveryType: 'food', acceptTerms: 'true', acceptBackgroundCheck: 'true', ...over,
});
const riderFiles = ['profilePhoto', 'aadharPhoto', 'drivingLicensePhoto', 'rcPhoto', 'vehicleFrontPhoto', 'vehicleBackPhoto'].map((name) => ({ name, buffer: PNG }));

// the four things that can be joined: the form, the admin's approve button, the admin's amount
const JOIN = {
    restaurant: { base: '/food', path: '/food/restaurant/register', purpose: 'restaurantRegister', admin: '/food/admin/restaurants', Model: FoodRestaurant, phoneKey: 'ownerPhone', codeKey: 'referralCode', reward: 500 },
    store: { path: '/qc/restaurant/register', purpose: 'restaurantRegister', admin: '/qc/admin/restaurants', Model: QCSeller, phoneKey: 'ownerPhone', codeKey: 'referralCode', reward: 400 },
    foodRider: { path: '/food/delivery/register', purpose: 'deliveryRegister', admin: '/food/admin/delivery', Model: FoodDeliveryPartner, phoneKey: 'phone', codeKey: 'ref', reward: 300 },
    quickRider: { path: '/qc/delivery/register', purpose: 'deliveryRegister', admin: '/qc/admin/delivery', Model: QCDeliveryPartner, phoneKey: 'phone', codeKey: 'ref', reward: 200 },
};

describe('anyone can bring a new restaurant, store or rider, and is paid what the admin set (real app, real replica set)', () => {
    let app; let sa; let who; let seq = 0;
    before(async () => {
        app = await startAdminApp();
        await Promise.all([Customer, FoodRestaurant, QCSeller, FoodDeliveryPartner, QCDeliveryPartner, FoodReferralLog, QCReferralLog, ReferralProgramCounter].map((M) => M.init()));
    }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => {
        await app.db.clear();
        sa = await app.superAdmin();
        await FoodZone.create({ name: 'Indore', coordinates: box });
        await QCZone.create({ name: 'Indore', coordinates: box });
        await FoodReferralSettings.create({ referralRewardRestaurant: 500, referralLimitRestaurant: 5, referralRewardDelivery: 300, referralLimitDelivery: 5, isActive: true });
        await QCReferralSettings.create({ referralRewardRestaurant: 400, referralLimitRestaurant: 5, referralRewardDelivery: 200, referralLimitDelivery: 5, isActive: true });
        const customer = await Customer.create({ phone: '9300000001', name: 'Asha', referralCode: 'A5AA1234' });
        const restaurant = await makeRestaurant({ restaurantName: 'Spice Route', referralCode: 'RSPICE12', ownerPhone: '9800011111' });
        const store = await makeStore({ restaurantName: 'Fresh Mart', referralCode: 'RFRESH12', ownerPhone: '9800022222' });
        const foodRider = await FoodDeliveryPartner.create({ phone: '9877100001', name: 'Imran', status: 'approved', referralCode: 'DPIMRAN1' });
        const quickRider = await QCDeliveryPartner.create({ phone: '9877100002', name: 'Vikas', status: 'approved', referralCode: 'DPVIKAS1' });
        const earn = (type, id) => async () => (await getBalancePaise(type, id)) / 100;
        const token = (id, role) => signAccessToken({ userId: String(id), role });
        who = {
            customer: { id: customer._id, code: 'A5AA1234', phone: '9300000001', balance: () => walletBalance(customer._id), screen: ['/food/user/referrals/details', token(customer._id, 'USER')] },
            restaurant: { id: restaurant._id, code: 'RSPICE12', phone: '9800011111', balance: earn('RESTAURANT', restaurant._id), screen: ['/food/restaurant/customer-invites', token(restaurant._id, 'RESTAURANT')] },
            store: { id: store._id, code: 'RFRESH12', phone: '9800022222', balance: earn('RESTAURANT', store._id), screen: ['/qc/restaurant/customer-invites', token(store._id, 'RESTAURANT')] },
            foodRider: { id: foodRider._id, code: 'DPIMRAN1', phone: '9877100001', balance: earn('DELIVERY_PARTNER', foodRider._id), screen: ['/food/delivery/customer-invites', token(foodRider._id, 'DELIVERY_PARTNER')] },
            quickRider: { id: quickRider._id, code: 'DPVIKAS1', phone: '9877100002', balance: earn('DELIVERY_PARTNER', quickRider._id), screen: ['/qc/delivery/customer-invites', token(quickRider._id, 'DELIVERY_PARTNER')] },
        };
    });
    const nextPhone = () => { seq += 1; return `98${String(50000000 + seq)}`; };
    const join = async (target, code, phone = nextPhone(), device = '') => {
        const t = JOIN[target];
        await phoneProofs.grant(AUTH_PURPOSE[t.purpose], phone);
        const isRider = t.phoneKey === 'phone';
        const mp = multipart(isRider ? riderForm(phone, { ref: code, deliveryType: target === 'quickRider' ? 'qc' : 'food' }) : shop(phone, { referralCode: code }), isRider ? riderFiles : shopFiles);
        const r = await app.call('POST', t.path, { raw: mp.body, headers: { 'content-type': mp.contentType, ...(device ? { 'x-device-id': device } : {}) } });
        return { r, doc: await t.Model.findOne({ [t.phoneKey]: phone }).lean() };
    };
    const approve = (target, doc) => app.call('PATCH', `${JOIN[target].admin}/${doc._id}/approve`, { token: sa.token, body: {} });

    /** One delivered order: stored, then announced as the order engine does. Waits until `until` holds (or a moment, to see that nothing happens). */
    let orders = 0;
    const deliver = async (target, doc, until) => {
        orders += 1;
        const isRider = JOIN[target].phoneKey === 'phone';
        const Order = target === 'store' || target === 'quickRider' ? QCOrder : FoodOrder;
        await Order.collection.insertOne({ orderId: `T${orders}`, order_id: `T${orders}`, orderStatus: 'delivered', ...(isRider ? { dispatch: { deliveryPartnerId: doc._id } } : { restaurantId: doc._id }) });
        await events.publish(EVENTS.ORDER_STATUS_CHANGED, { to: 'delivered', from: 'picked_up', ...(isRider ? { riderId: String(doc._id) } : { restaurantId: String(doc._id) }) });
        for (let i = 0; i < 75 && until && !(await until()); i += 1) await new Promise((r) => setTimeout(r, 40));
        if (!until) await new Promise((r) => setTimeout(r, 200));
    };

    for (const inviter of ['customer', 'restaurant', 'store', 'foodRider', 'quickRider']) {
        for (const target of Object.keys(JOIN)) {
            test(`${inviter} brings a new ${target}: nothing on approval, the admin's amount on the first delivered order, once`, async () => {
                const { r, doc } = await join(target, who[inviter].code.toLowerCase());
                assert.equal(r.status, 201, r.text);
                assert.equal(await who[inviter].balance(), 0, 'an application alone pays nothing');
                const ok = await approve(target, doc);
                assert.equal(ok.status, 200, ok.text);
                assert.equal(await who[inviter].balance(), 0, 'approval pays nothing');
                await deliver(target, doc, async () => (await who[inviter].balance()) > 0);
                assert.equal(await who[inviter].balance(), JOIN[target].reward);
                await deliver(target, doc);
                assert.equal(await who[inviter].balance(), JOIN[target].reward);
                for (const other of Object.keys(who).filter((k) => k !== inviter)) assert.equal(await who[other].balance(), 0, `${other} got nothing`);
            });
        }
    }

    describe('only the first account on a phone (device) and on a number pays', () => {
        const DEVICE = 'a1b2c3d4e5f60718'; const OTHER_DEVICE = '1122334455667788';
        const auth = createCustomerAuth({ otp: { verify: async (_purpose, phone) => ({ phone }) } });
        const signUp = async (phone, over = {}) => (await auth.verifyOtp(phone, '1234', { name: 'Neha Sharma', ...over })).user;
        const firstOrder = (u) => recordFirstOrderReferral({ customerId: u.id, vertical: 'food', orderId: 'x' });
        const reasonOf = async (u) => (await ReferralProgramLog.findOne({ refereeId: u.id }).lean())?.reason;
        beforeEach(() => writeProgramSettings({ customer: { reward: 250, limit: 100, friendReward: 50 } }));

        test('customer: uninstalled and signed up again with another number on the same phone: no second reward, no welcome reward', async () => {
            const a = await signUp('9400000001', { ref: 'A5AA1234', deviceId: DEVICE });
            assert.equal((await firstOrder(a)).status, 'credited');
            assert.equal(await who.customer.balance(), 250);
            const b = await signUp('9400000002', { ref: 'RSPICE12', deviceId: DEVICE });
            assert.equal((await firstOrder(b)).status, 'skipped');
            assert.equal(await reasonOf(b), 'not_first_account');
            assert.equal(await who.restaurant.balance(), 0);
            assert.equal(await walletBalance(b.id), 0);
            const c = await signUp('9400000003', { ref: 'A5AA1234', deviceId: OTHER_DEVICE });
            assert.equal((await firstOrder(c)).status, 'credited', 'a new phone and a new number is a new customer');
            assert.equal(await who.customer.balance(), 500);
        });

        test('customer: an account without a code was there first, so a later one with a code is not new', async () => {
            await signUp('9400000001', { deviceId: DEVICE });
            const b = await signUp('9400000002', { ref: 'A5AA1234', deviceId: DEVICE });
            assert.equal((await firstOrder(b)).status, 'skipped');
        });

        test('customer: account deleted and made again with the same number on another phone', async () => {
            const a = await signUp('9400000001', { deviceId: DEVICE });
            await Customer.updateOne({ _id: a.id }, { $set: { deletedAt: new Date(), isActive: false, phone: `deleted:${a.id}` } });
            const b = await signUp('9400000001', { ref: 'A5AA1234', deviceId: OTHER_DEVICE });
            assert.notEqual(b.id, a.id);
            assert.equal((await firstOrder(b)).status, 'skipped');
        });

        test('customer: signed up on the website, then opened the app on a phone that had an account; a friend\'s phone does not matter later', async () => {
            await signUp('9400000001', { deviceId: DEVICE });
            const web = await signUp('9400000002', { ref: 'A5AA1234' });
            await signUp('9400000002', { deviceId: DEVICE });
            assert.equal((await firstOrder(web)).status, 'skipped');
            const own = await signUp('9400000003', { ref: 'A5AA1234', deviceId: OTHER_DEVICE });
            await signUp('9400000003', { deviceId: DEVICE }); // signs in on the friend's phone once
            assert.equal((await firstOrder(own)).status, 'credited');
        });

        for (const target of ['restaurant', 'store', 'foodRider', 'quickRider']) {
            test(`${target}: a second one registered on the same phone pays nobody, on another phone it pays`, async () => {
                const one = await join(target, 'A5AA1234', nextPhone(), DEVICE);
                const two = await join(target, 'A5AA1234', nextPhone(), DEVICE);
                const three = await join(target, 'A5AA1234', nextPhone(), OTHER_DEVICE);
                for (const x of [one, two, three]) { assert.equal(x.r.status, 201, x.r.text); assert.equal((await approve(target, x.doc)).status, 200); }
                await deliver(target, one.doc, async () => (await who.customer.balance()) > 0);
                await deliver(target, two.doc);
                assert.equal(await who.customer.balance(), JOIN[target].reward);
                const [path, token] = who.customer.screen;
                const people = (await app.call('GET', path, { token })).body.data.joins.people;
                assert.equal(people.find((p) => p.id === String(two.doc._id)).status, 'rejected');
                await deliver(target, three.doc, async () => (await who.customer.balance()) > JOIN[target].reward);
                assert.equal(await who.customer.balance(), 2 * JOIN[target].reward);
            });
        }
    });

    test('the inviter\'s screen shows what each new partner pays and who they brought', async () => {
        const { doc } = await join('restaurant', who.foodRider.code);
        const see = async (k) => { const [path, token] = who[k].screen; const r = await app.call('GET', path, { token }); assert.equal(r.status, 200, r.text); return r.body.data.joins; };
        let j = await see('foodRider');
        assert.deepEqual(j.offers.map((o) => [o.role, o.vertical, o.reward]).sort(), [['DELIVERY_PARTNER', 'quickCommerce', 200], ['RESTAURANT', 'food', 500], ['RESTAURANT', 'quickCommerce', 400]]);
        assert.deepEqual([j.invited, j.rewarded, j.earned, j.people[0].status], [1, 0, 0, 'waiting']);
        await approve('restaurant', doc);
        assert.equal((await see('foodRider')).people[0].status, 'pending', 'approved, first order still to come');
        await deliver('restaurant', doc, async () => (await who.foodRider.balance()) > 0);
        j = await see('foodRider');
        assert.deepEqual([j.rewarded, j.earned, j.people[0].status, j.people[0].earnedAmount], [1, 500, 'credited', 500]);
        for (const k of ['customer', 'restaurant', 'store', 'quickRider']) assert.equal((await see(k)).invited, 0, k);
        assert.equal((await see('customer')).offers.length, 4);
        // the admin sees who brought the applicant before approving
        const listed = async (target, d) => {
            const isRider = JOIN[target].phoneKey === 'phone';
            const data = (await app.call('GET', isRider ? `${JOIN[target].admin}/join-requests` : `${JOIN[target].admin}?status=pending`, { token: sa.token })).body.data;
            const one = (await app.call('GET', `${JOIN[target].admin}/${d._id}`, { token: sa.token })).body.data;
            return [(data.requests || data.restaurants).find((x) => String(x._id) === String(d._id)).referrer, (one.delivery || one.restaurant).referrer];
        };
        for (const target of Object.keys(JOIN)) {
            for (const [inviter, name] of [['customer', 'Asha'], [target === 'quickRider' ? 'quickRider' : target, null]]) {
                const { doc: d } = await join(target, who[inviter].code);
                for (const ref of await listed(target, d)) { assert.equal(ref.code, who[inviter].code, target); if (name) assert.equal(ref.name, name); }
            }
        }
    });

    test('the admin\'s limit holds, also for orders at the same moment; reward 0 pays nothing', async () => {
        await FoodReferralSettings.updateMany({}, { $set: { referralLimitRestaurant: 2 } });
        const docs = [];
        for (let i = 0; i < 4; i += 1) docs.push((await join('restaurant', who.customer.code)).doc);
        await Promise.all(docs.map((d) => approve('restaurant', d)));
        assert.equal(await who.customer.balance(), 0);
        await Promise.all(docs.map((d) => deliver('restaurant', d, async () => (await FoodReferralLog.countDocuments({})) === 4)));
        for (let i = 0; i < 50 && (await who.customer.balance()) < 1000; i += 1) await new Promise((r) => setTimeout(r, 40));
        assert.equal(await who.customer.balance(), 1000);
        assert.equal(await FoodReferralLog.countDocuments({ status: 'rejected', reason: 'limit_reached' }), 2);
        await FoodReferralSettings.updateMany({}, { $set: { referralRewardDelivery: 0 } });
        const { doc } = await join('foodRider', who.customer.code);
        await approve('foodRider', doc);
        await deliver('foodRider', doc);
        assert.equal(await who.customer.balance(), 1000);
    });

    test('the admin asks for 3 orders / 2 deliveries: paid on the last one, not before; saved from the admin page', async () => {
        for (const base of ['/food/admin', '/qc/admin']) {
            const r = await app.call('PUT', `${base}/referral-settings`, { token: sa.token, body: { referralRestaurantOrdersRequired: 3, referralDeliveriesRequired: 2 } });
            assert.equal(r.status, 200, r.text);
            assert.deepEqual([r.body.data.referralSettings.referralRestaurantOrdersRequired, r.body.data.referralSettings.referralDeliveriesRequired], [3, 2]);
        }
        for (const [target, n] of [['restaurant', 3], ['store', 3], ['foodRider', 2], ['quickRider', 2]]) {
            const before = await who.customer.balance();
            const { doc } = await join(target, who.customer.code);
            await approve(target, doc);
            for (let i = 1; i < n; i += 1) await deliver(target, doc);
            assert.equal(await who.customer.balance(), before, `${target}: not yet`);
            await deliver(target, doc, async () => (await who.customer.balance()) > before);
            assert.equal(await who.customer.balance(), before + JOIN[target].reward, target);
        }
    });

    test('a rider who signed up for both businesses: the first delivery on the other one counts too', async () => {
        const phone = nextPhone();
        await phoneProofs.grant(AUTH_PURPOSE.deliveryRegister, phone);
        const mp = multipart(riderForm(phone, { ref: who.store.code, deliveryType: 'both' }), riderFiles);
        assert.equal((await app.call('POST', '/food/delivery/register', { raw: mp.body, headers: { 'content-type': mp.contentType } })).status, 201);
        const [f, q] = await Promise.all([FoodDeliveryPartner.findOne({ phone }).lean(), QCDeliveryPartner.findOne({ phone }).lean()]);
        for (const [target, d] of [['foodRider', f], ['quickRider', q]]) { // both businesses' admins see who brought this rider
            const list = (await app.call('GET', `${JOIN[target].admin}/join-requests`, { token: sa.token })).body.data.requests;
            assert.equal(list.find((x) => String(x._id || x.id) === String(d._id))?.referrer?.name, 'Fresh Mart', target);
        }
        const joins = async (q2 = '') => (await app.call('GET', `/food/admin/referral-program/joins${q2}`, { token: sa.token })).body.data.joins;
        assert.deepEqual((await joins()).map((x) => [x.phone, x.referrerName, x.referrerKind, x.status, x.rewardAmount]), [[phone, 'Fresh Mart', 'partner', 'waiting', 0]], 'one sign-up, one line');
        assert.equal((await joins('?app=partner')).length, 0);
        assert.equal((await joins('?app=rider&kind=customer')).length, 0);
        await approve('foodRider', f); await approve('quickRider', q);
        await deliver('quickRider', q, async () => (await who.store.balance()) > 0);
        assert.equal(await who.store.balance(), 300);
        await deliver('foodRider', f);
        assert.equal(await who.store.balance(), 300, 'one person, one reward');
        assert.deepEqual((await joins('?app=rider&kind=partner')).map((x) => [x.status, x.rewardAmount]), [['credited', 300]]);
    });

    test('nobody is paid for inviting themselves; an unknown code is refused on every form; a blocked inviter is not paid', async () => {
        const self = await join('restaurant', who.customer.code, who.customer.phone);
        assert.equal(self.r.status, 201, self.r.text);
        assert.equal(self.doc.invitedBy, undefined);
        await approve('restaurant', self.doc);
        await deliver('restaurant', self.doc);
        assert.equal(await who.customer.balance(), 0);
        for (const t of Object.keys(JOIN)) {
            const bad = await join(t, 'ZZZZ9999');
            assert.equal(bad.r.status, 400); assert.equal(bad.r.body.code, 'INVALID_REFERRAL'); assert.equal(bad.doc, null);
        }
        const { doc } = await join('store', who.customer.code);
        await Customer.updateOne({ _id: who.customer.id }, { $set: { isActive: false } });
        await approve('store', doc);
        await deliver('store', doc, () => QCReferralLog.exists({ refereeId: doc._id }));
        assert.equal(await who.customer.balance(), 0);
        assert.equal((await QCReferralLog.findOne({ refereeId: doc._id }).lean()).reason, 'referrer_not_active');
    });
});
