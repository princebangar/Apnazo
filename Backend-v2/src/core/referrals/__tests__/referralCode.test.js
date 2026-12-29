import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestDb } from '../../../../tests/helpers/testDb.js';
import { Customer } from '../../customers/customer.model.js';
import { FoodDeliveryPartner } from '../../../verticals/food/domains/delivery/deliveryPartner.model.js';
import { codeLetters, newReferralCode } from '../referralCode.js';
import { giveCustomerCode } from '../customerCode.js';

describe('referral codes: four letters of the name and four digits, one owner each', () => {
    let db;
    before(async () => { db = await startTestDb(); }, { timeout: 180000 });
    after(async () => { await db?.stop(); });
    beforeEach(async () => { await db.clear(); });

    test('made from the name', async () => {
        assert.deepEqual(['Prince Bangar', 'Ram', 'A1 Sweets', '', 'राम'].map(codeLetters), ['PRIN', 'RAM', 'ASWE', 'APNA', 'APNA']);
        assert.match(await newReferralCode('Prince Bangar'), /^PRIN\d{4}$/);
    });

    test('two hundred people of one name signing up together all get their own', async () => {
        const codes = await Promise.all(Array.from({ length: 200 }, () => newReferralCode('Rahul')));
        assert.equal(new Set(codes).size, 200);
        assert.ok(codes.every((c) => c.length === 8));
    });

    test('a code held by anyone (here every RAHU number is a customer\'s or a rider\'s) is never given again', async () => {
        const all = Array.from({ length: 9000 }, (_, i) => ({ phone: String(7000000000 + i), referralCode: `RAHU${1000 + i}` }));
        await Customer.collection.insertMany(all.slice(0, 4500));
        await FoodDeliveryPartner.collection.insertMany(all.slice(4500));
        assert.match(await newReferralCode('Rahul'), /^[A-Z2-9]{8}$/);
    });

    test('a customer without a code gets one, once', async () => {
        const c = await Customer.create({ phone: '9000000001', name: 'Asha' });
        const [a, b] = await Promise.all([giveCustomerCode(c._id, 'Asha'), giveCustomerCode(c._id, 'Asha')]);
        assert.match(a, /^ASHA\d{4}$/);
        assert.equal(a, b);
        assert.equal(await giveCustomerCode(c._id, 'Meena'), a);
    });
});
