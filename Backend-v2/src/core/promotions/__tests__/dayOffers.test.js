import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    istWeekday, istDayStart, normalizeDays, describeDays, isSectionLive, sectionWindow, isOfferOn, offerUnitPrice, describeOffer,
    applyDayOffers, platformSubsidyOfLines,
} from '../dayOffers.js';

// A moment given as India time. 27 Dec 2026 is a Sunday.
const ist = (s) => new Date(`${s}+05:30`);

describe('the India day', () => {
    test('Sunday starts and ends at IST midnight, whatever the server clock', () => {
        assert.equal(istWeekday(ist('2026-12-27T00:00:00')), 0);
        assert.equal(istWeekday(ist('2026-12-26T23:59:59')), 6);
        assert.equal(istWeekday(ist('2026-12-27T23:59:59')), 0);
        assert.equal(istWeekday(ist('2026-12-28T00:00:00')), 1);
        // 20:00 UTC on Saturday is already 01:30 Sunday in India
        assert.equal(istWeekday(new Date('2026-12-26T20:00:00Z')), 0);
        assert.equal(istDayStart(ist('2026-12-27T15:20:00')).toISOString(), ist('2026-12-27T00:00:00').toISOString());
    });

    test('days are cleaned, Sunday by default; described in words', () => {
        assert.deepEqual(normalizeDays([6, 0, 6, 9, 'x', -1]), [0, 6]);
        assert.deepEqual(normalizeDays([]), [0]);
        assert.deepEqual(normalizeDays(undefined), [0]);
        assert.equal(describeDays([0]), 'Sunday');
        assert.equal(describeDays([0, 6]), 'Saturday & Sunday');
        assert.equal(describeDays([5, 6, 0]), 'Friday, Saturday & Sunday');
        assert.equal(describeDays([0, 1, 2, 3, 4, 5, 6]), 'Every day');
    });
});

describe('the section', () => {
    const sunday = { isActive: true, days: [0] };
    test('live only on its days and only when switched on', () => {
        assert.equal(isSectionLive(sunday, ist('2026-12-27T10:00:00')), true);
        assert.equal(isSectionLive(sunday, ist('2026-12-28T10:00:00')), false);
        assert.equal(isSectionLive({ ...sunday, isActive: false }, ist('2026-12-27T10:00:00')), false);
        assert.equal(isSectionLive(null, ist('2026-12-27T10:00:00')), false);
    });

    test('window: today\'s run, or the next one; a weekend runs as one', () => {
        assert.deepEqual(sectionWindow(sunday, ist('2026-12-27T10:00:00')), { live: true, startsAt: ist('2026-12-27T00:00:00'), endsAt: ist('2026-12-28T00:00:00') });
        assert.deepEqual(sectionWindow(sunday, ist('2026-12-24T10:00:00')), { live: false, startsAt: ist('2026-12-27T00:00:00'), endsAt: ist('2026-12-28T00:00:00') });
        assert.deepEqual(sectionWindow({ days: [6, 0] }, ist('2026-12-26T09:00:00')), { live: true, startsAt: ist('2026-12-26T00:00:00'), endsAt: ist('2026-12-28T00:00:00') });
        assert.equal(sectionWindow({ days: [0, 1, 2, 3, 4, 5, 6] }, ist('2026-12-26T09:00:00')).endsAt, null);
        assert.equal(sectionWindow({ isActive: false, days: [0] }, ist('2026-12-27T09:00:00')), null);
    });

    test('an offer row has its own on switch and optional dates (end exclusive)', () => {
        const at = ist('2026-12-27T10:00:00');
        assert.equal(isOfferOn({ isActive: true }, at), true);
        assert.equal(isOfferOn({ isActive: false }, at), false);
        assert.equal(isOfferOn({ startDate: ist('2026-12-27T11:00:00') }, at), false);
        assert.equal(isOfferOn({ endDate: ist('2026-12-27T10:00:00') }, at), false);
        assert.equal(isOfferOn({ startDate: ist('2026-12-20T00:00:00'), endDate: ist('2027-01-01T00:00:00') }, at), true);
    });
});

describe('offer price', () => {
    test('percentage, capped; flat; never free, never a rise', () => {
        assert.equal(offerUnitPrice({ discountType: 'percentage', discountValue: 20 }, 250), 200);
        assert.equal(offerUnitPrice({ discountType: 'percentage', discountValue: 50, maxDiscount: 60 }, 300), 240);
        assert.equal(offerUnitPrice({ discountType: 'percentage', discountValue: 10, maxDiscount: 0 }, 300), 270, '0 cap = no cap');
        assert.equal(offerUnitPrice({ discountType: 'flat', discountValue: 30 }, 199), 169);
        assert.equal(offerUnitPrice({ discountType: 'flat', discountValue: 199 }, 199), null, 'would be free');
        assert.equal(offerUnitPrice({ discountType: 'percentage', discountValue: 100 }, 199), null);
        assert.equal(offerUnitPrice({ discountType: 'flat', discountValue: 0 }, 199), null);
        assert.equal(offerUnitPrice({ discountType: 'flat', discountValue: 10 }, 0), null);
        assert.equal(offerUnitPrice({ discountType: 'percentage', discountValue: 33.33 }, 99), 66);
    });

    test('badge words', () => {
        assert.equal(describeOffer({ discountType: 'percentage', discountValue: 20 }), '20% off');
        assert.equal(describeOffer({ discountType: 'percentage', discountValue: 20, maxDiscount: 50 }), '20% off up to ₹50');
        assert.equal(describeOffer({ discountType: 'flat', discountValue: 30 }), '₹30 off');
    });
});

describe('pricing the cart lines', () => {
    const pct = (over = {}) => ({ _id: 'o1', discountType: 'percentage', discountValue: 20, fundedBy: 'platform', ...over });
    const offers = (pairs) => new Map(pairs);

    test('the offered line is priced lower and says who pays; other lines untouched', () => {
        const lines = [{ itemId: 'a', name: 'Paneer', price: 250, quantity: 2, addonsTotal: 20 }, { itemId: 'b', name: 'Naan', price: 40, quantity: 3 }];
        const { items, summary } = applyDayOffers(lines, offers([['a', pct()]]), { label: 'Sunday Special' });
        assert.equal(items.length, 2);
        assert.deepEqual(items[0], { itemId: 'a', name: 'Paneer', price: 200, quantity: 2, addonsTotal: 20, specialOffer: { offerId: 'o1', fundedBy: 'platform', label: 'Sunday Special', priceBefore: 250 } });
        assert.equal(items[1], lines[1]);
        assert.deepEqual(summary, { savings: 100, platformFunded: 100, restaurantFunded: 0, lines: [{ itemId: 'a', name: 'Paneer', variantName: '', quantity: 2, unitSaving: 50, saving: 100, fundedBy: 'platform' }] });
        assert.equal(platformSubsidyOfLines(items), 100);
    });

    test('restaurant-funded offers are counted apart and owe nothing from the platform', () => {
        const { items, summary } = applyDayOffers([{ itemId: 'a', price: 100, quantity: 1 }], offers([['a', pct({ fundedBy: 'restaurant' })]]));
        assert.deepEqual([summary.platformFunded, summary.restaurantFunded], [0, 20]);
        assert.equal(platformSubsidyOfLines(items), 0);
    });

    test('free units, freebies and 99 Store lines are never discounted', () => {
        const lines = [
            { itemId: 'a', price: 0, quantity: 1, isBogoFree: true },
            { itemId: 'a', price: 50, quantity: 1, isFreebie: true },
            { itemId: 'a', price: 99, quantity: 1, store99: true },
        ];
        const { items, summary } = applyDayOffers(lines, offers([['a', pct()]]));
        assert.deepEqual(items, lines);
        assert.equal(summary.savings, 0);
    });

    test('a unit cap is shared across the lines of one item; the rest stays at its price (split line)', () => {
        const lines = [{ itemId: 'a', variantName: 'Half', price: 100, quantity: 2 }, { itemId: 'a', variantName: 'Full', price: 200, quantity: 2 }];
        const { items, summary } = applyDayOffers(lines, offers([['a', pct({ maxQtyPerOrder: 3 })]]));
        assert.deepEqual(items.map((l) => [l.variantName, l.quantity, l.price, Boolean(l.specialOffer)]), [['Half', 2, 80, true], ['Full', 1, 160, true], ['Full', 1, 200, false]]);
        assert.equal(summary.savings, 80);
    });

    test('never stacks on a better price: taken off the base price, used only when it beats the line', () => {
        // Quick Commerce bulk slab: normal 100, slab already 85; a 10% offer (90) is worse and is not used, a 20% one (80) is
        const slabLine = { itemId: 'a', price: 85, normalPrice: 100, quantity: 6 };
        const base = { basePriceOf: (l) => l.normalPrice ?? l.price };
        assert.equal(applyDayOffers([slabLine], offers([['a', pct({ discountValue: 10 })]]), base).summary.savings, 0);
        const better = applyDayOffers([slabLine], offers([['a', pct({ discountValue: 20 })]]), base);
        assert.equal(better.items[0].price, 80);
        assert.equal(better.items[0].specialOffer.priceBefore, 85);
        assert.equal(better.summary.savings, 30, 'the saving is against what the line would have cost');
    });

    test('nothing live: the same lines come back', () => {
        const lines = [{ itemId: 'a', price: 100, quantity: 1 }];
        assert.equal(applyDayOffers(lines, new Map()).items, lines);
        assert.equal(applyDayOffers(lines, null).items, lines);
    });
});
