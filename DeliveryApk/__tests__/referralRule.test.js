import { paidWhen } from '../src/utils/referral';

describe('paidWhen: when the referrer is paid, in words', () => {
  test('one rule across the businesses', () => {
    expect(paidWhen([{ on: 'approval' }])).toBe('once our team approves your friend');
    expect(paidWhen([{ on: 'delivery', deliveries: 1 }, { on: 'delivery', deliveries: 1 }])).toBe('once your friend completes their first delivery');
    expect(paidWhen([{ on: 'delivery', deliveries: 3 }])).toBe('once your friend has completed 3 deliveries');
  });
  test('businesses that disagree get wording true for both', () => {
    expect(paidWhen([{ on: 'approval' }, { on: 'delivery', deliveries: 1 }])).toMatch(/approved and, where the business asks for it/);
  });
});
