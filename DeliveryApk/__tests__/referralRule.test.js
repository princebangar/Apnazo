import { paidWhen } from '../src/utils/referral';

describe('paidWhen: when the referrer is paid, in words', () => {
  test('one rule across the businesses', () => {
    expect(paidWhen([{ deliveries: 1 }, { deliveries: 1 }])).toBe('once your friend completes their first delivery');
    expect(paidWhen([{ deliveries: 3 }])).toBe('once your friend has completed 3 deliveries');
  });
  test('businesses that disagree get wording true for both, and approval is never promised', () => {
    const text = paidWhen([{ deliveries: 1 }, { deliveries: 5 }]);
    expect(text).toMatch(/first deliveries/);
    expect(text).not.toMatch(/approve/);
  });
});
