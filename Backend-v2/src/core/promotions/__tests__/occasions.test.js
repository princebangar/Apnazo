import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { occasionWindow, isOccasionToday, occasionRefusal, occasionDays, describeOccasionCoupon } from '../occasions.js';

// A moment given as India time.
const ist = (s) => new Date(`${s}+05:30`);
const dob = (s) => new Date(`${s}T00:00:00Z`); // how the profile saves a picked date

describe('occasion window', () => {
    test('the day itself, counted in India time', () => {
        assert.equal(isOccasionToday(dob('1995-03-05'), ist('2027-03-05T00:05:00')), true);
        assert.equal(isOccasionToday(dob('1995-03-05'), ist('2027-03-04T23:55:00')), false);
        assert.equal(isOccasionToday(dob('1995-03-05'), ist('2027-03-05T23:59:00')), true);
        assert.equal(isOccasionToday(dob('1995-03-05'), ist('2027-03-06T00:00:30')), false);
    });

    test('a window of several days starts on the day', () => {
        const d = dob('1990-07-10');
        assert.deepEqual(occasionWindow(d, ist('2027-07-10T10:00:00'), 7), { inWindow: true, dayIndex: 0 });
        assert.deepEqual(occasionWindow(d, ist('2027-07-16T22:00:00'), 7), { inWindow: true, dayIndex: 6 });
        assert.equal(occasionWindow(d, ist('2027-07-17T00:10:00'), 7).inWindow, false);
        assert.equal(occasionWindow(d, ist('2027-07-09T12:00:00'), 7).inWindow, false);
    });

    test('a late-December window runs into January', () => {
        const d = dob('1988-12-30');
        assert.deepEqual(occasionWindow(d, ist('2028-01-02T09:00:00'), 5), { inWindow: true, dayIndex: 3 });
        assert.equal(occasionWindow(d, ist('2028-01-04T09:00:00'), 5).inWindow, false);
    });

    test('29 February falls on 28 February in a short year', () => {
        const d = dob('2000-02-29');
        assert.equal(isOccasionToday(d, ist('2027-02-28T12:00:00')), true);
        assert.equal(isOccasionToday(d, ist('2028-02-29T12:00:00')), true);
        assert.equal(isOccasionToday(d, ist('2028-02-28T12:00:00')), false);
    });

    test('a date saved as midnight India time reads as the same day', () => {
        assert.equal(isOccasionToday(new Date('1995-03-04T18:30:00Z'), ist('2027-03-05T12:00:00')), true);
    });

    test('no date or a broken one is never in a window', () => {
        assert.equal(occasionWindow(null, new Date()).inWindow, false);
        assert.equal(occasionWindow('nonsense', new Date()).inWindow, false);
    });

    test('window length is 1 to 31 days', () => {
        assert.equal(occasionDays(0), 1);
        assert.equal(occasionDays('abc'), 1);
        assert.equal(occasionDays(7.9), 7);
        assert.equal(occasionDays(400), 31);
    });
});

describe('occasion coupon rule', () => {
    const now = ist('2027-03-06T12:00:00');
    test('a coupon with no occasion is not refused here', () => {
        assert.equal(occasionRefusal({ couponCode: 'X' }, null, now), null);
        assert.equal(occasionRefusal({ occasion: 'none' }, {}, now), null);
    });
    test('refused without the date, with a reason that says where to add it', () => {
        assert.match(occasionRefusal({ occasion: 'birthday' }, {}, now), /date of birth/);
        assert.match(occasionRefusal({ occasion: 'anniversary' }, { dateOfBirth: dob('1990-03-06') }, now), /anniversary date/);
    });
    test('allowed inside the window, refused outside', () => {
        const c = { dateOfBirth: dob('1990-03-05'), anniversary: dob('2015-11-20') };
        assert.equal(occasionRefusal({ occasion: 'birthday', occasionValidDays: 3 }, c, now), null);
        assert.match(occasionRefusal({ occasion: 'birthday', occasionValidDays: 1 }, c, now), /only on your birthday/);
        assert.match(occasionRefusal({ occasion: 'anniversary', occasionValidDays: 7 }, c, now), /7 days from your anniversary/);
    });
    test('describes the coupon', () => {
        assert.equal(describeOccasionCoupon({ discountType: 'percentage', discountValue: 20, maxDiscount: 100, minOrderValue: 199 }), '20% off (up to Rs 100) on orders above Rs 199');
        assert.equal(describeOccasionCoupon({ discountType: 'flat-price', discountValue: 50 }), 'Rs 50 off');
    });
});

import { occasionOffersFor, createOccasionGreeter } from '../occasions.js';
import { evaluateCoupon as foodEvaluate } from '../../../verticals/food/domains/offers/couponRules.js';
import { evaluateCoupon as qcEvaluate } from '../../../verticals/quickCommerce/domains/offers/couponRules.js';

describe('occasion coupons at checkout (Food and Grocery rules)', () => {
    const offer = { couponCode: 'BDAY', status: 'active', discountType: 'flat-price', discountValue: 50, occasion: 'birthday', occasionValidDays: 3 };
    const now = ist('2027-03-06T12:00:00');
    for (const [name, evaluate] of [['food', foodEvaluate], ['grocery', qcEvaluate]]) {
        test(`${name}: applies in the window, refused outside it and for a guest`, () => {
            assert.equal(evaluate({ offer, subtotal: 300, now, customer: { dateOfBirth: dob('1990-03-05') } }).allowed, true);
            const late = evaluate({ offer, subtotal: 300, now, customer: { dateOfBirth: dob('1990-03-01') } });
            assert.equal(late.allowed, false);
            assert.match(late.reason, /3 days from your birthday/);
            assert.equal(evaluate({ offer, subtotal: 300, now }).allowed, false);
            assert.equal(evaluate({ offer: { ...offer, occasion: 'none' }, subtotal: 300, now }).allowed, true);
        });
    }
});

describe('occasion offers list and greeting', () => {
    const coupon = { couponCode: 'BDAY20', discountType: 'percentage', discountValue: 20, maxDiscount: 100, occasionValidDays: 7 };
    const sources = () => [
        { vertical: 'food', label: 'Food', list: async (o) => (o === 'birthday' ? [coupon] : []) },
        { vertical: 'quickCommerce', label: 'Grocery', list: async () => { throw new Error('down'); } },
    ];
    test('lists the coupons the customer is inside the window of; a failing module is skipped', async () => {
        const r = await occasionOffersFor({ dateOfBirth: dob('1990-03-04') }, ist('2027-03-06T10:00:00'), { list: sources });
        assert.equal(r.today, null);
        assert.equal(r.offers.length, 1);
        assert.equal(r.offers[0].couponCode, 'BDAY20');
        assert.equal(r.offers[0].daysLeft, 5);
        const on = await occasionOffersFor({ dateOfBirth: dob('1990-03-06') }, ist('2027-03-06T10:00:00'), { list: sources });
        assert.equal(on.today, 'birthday');
        assert.deepEqual(await occasionOffersFor(null, new Date(), { list: sources }), { today: null, offers: [] });
    });

    const fakeCustomers = (rows) => {
        const queries = [];
        return {
            queries,
            find(q) { queries.push(q); return { select: () => ({ lean: () => ({ cursor: () => (async function* () { yield* rows; })() }) }) }; },
        };
    };
    test('greets once a day after 9 am, only for an occasion that has a coupon', async () => {
        const sent = [];
        const Customer = fakeCustomers([{ _id: 'a1', name: 'Riya Sharma' }]);
        let at = ist('2027-03-06T08:30:00');
        const g = createOccasionGreeter({ Customer, push: () => ({ deliver: async (to, spec) => sent.push({ to, spec }) }), now: () => at, list: sources, log: { warn() {} } });
        assert.deepEqual(await g.run(), { skipped: 'early' });
        at = ist('2027-03-06T09:05:00');
        assert.deepEqual(await g.run(), { sent: 1 });
        assert.equal(sent[0].to.type, 'USER');
        assert.equal(sent[0].spec.title, 'Happy birthday, Riya! 🎂');
        assert.match(sent[0].spec.message, /BDAY20/);
        assert.equal(sent[0].spec.dedupeKey, 'occasion:birthday:a1:2027');
        assert.equal(Customer.queries.length, 1); // anniversary has no coupon: not even looked up
        assert.deepEqual(await g.run(), { skipped: 'done' });
    });
});
