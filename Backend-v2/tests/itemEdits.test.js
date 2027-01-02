import test from 'node:test';
import assert from 'node:assert/strict';
import { addonEdits, sizesText } from '../src/core/approvals/itemEdits.js';
import { foodEdits } from '../src/verticals/food/domains/menu/pendingEdit.js';

const nameOf = (id) => ({ a1: 'Cheese', a2: 'Dip', b1: 'Amul', b2: 'Britannia' })[id] || '';
const edit = (live, changes) => foodEdits(live, { changes }, nameOf).map((e) => [e.key, e.before, e.after]);

test('a size whose price is the same shows the detail that changed', () => {
    const was = [{ _id: '1', name: 'Half', price: 80, minOrderQuantity: 1 }, { _id: '2', name: 'Full', price: 150 }];
    const now = [{ name: 'Half', price: 80, minOrderQuantity: 2, addonIds: ['a1'] }, { name: 'Full', price: 150 }];
    assert.equal(sizesText(was, now, nameOf), 'Half ₹80 (min 1; no add-ons), Full ₹150');
    assert.equal(sizesText(now, was, nameOf), 'Half ₹80 (min 2; add-ons Cheese), Full ₹150');
});

test('a brand change is shown by name; the price before a discount has its own line only when there is a discount', () => {
    assert.deepEqual(edit({ name: 'Butter', itemBrandId: 'b1' }, { itemBrandId: 'b2' }), [['itemBrandId', 'Amul', 'Britannia']]);
    assert.deepEqual(edit({ itemBrandId: 'b1' }, { itemBrandId: null }), [['itemBrandId', 'Amul', 'None']]);
    assert.deepEqual(edit({ price: 100, basePrice: 100 }, { basePrice: 130, price: 130 }), [['price', '₹100', '₹130']]);
    assert.deepEqual(edit({ price: 90, basePrice: 100, discountPercent: 10 }, { basePrice: 200, price: 180 }), [['basePrice', '₹100', '₹200'], ['price', '₹90', '₹180']]);
});

test('an add-on: only what differs, every photo of both versions, nothing for a new one', () => {
    const live = { name: 'Dip', price: 10, image: 'x', images: ['x', 'y'] };
    assert.deepEqual(addonEdits(live, { ...live, images: ['x', 'z'] }).map((e) => [e.key, e.before, e.after]), [['image', ['x', 'y'], ['x', 'z']]]);
    assert.deepEqual(addonEdits(live, { ...live }), []);
    assert.deepEqual(addonEdits(null, live), []);
});
