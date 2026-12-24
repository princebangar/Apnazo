/**
 * When the referrer is paid, in words. Each business's admin picks it: 'approval' (the admin approves the friend) or
 * 'delivery' (the friend has finished `deliveries` deliveries). Businesses that disagree get a wording true for both.
 */
export function paidWhen(rows) {
  const rules = [...new Set(rows.map(r => (r.on === 'delivery' ? `delivery:${r.deliveries}` : 'approval')))];
  if (rules.length !== 1) return 'once your friend is approved and, where the business asks for it, has finished their first deliveries';
  if (rules[0] === 'approval') return 'once our team approves your friend';
  const n = Number(rules[0].split(':')[1]) || 1;
  return n > 1 ? `once your friend has completed ${n} deliveries` : 'once your friend completes their first delivery';
}
