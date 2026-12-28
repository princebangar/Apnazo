/**
 * When the referrer is paid, in words: after the new rider's first `deliveries` deliveries (each business's admin sets the number),
 * never on approval. Businesses that disagree get a wording true for both.
 */
export function paidWhen(rows) {
  const counts = [...new Set(rows.map(r => Number(r.deliveries) || 1))];
  if (counts.length !== 1) return 'once your friend has finished their first deliveries';
  return counts[0] > 1 ? `once your friend has completed ${counts[0]} deliveries` : 'once your friend completes their first delivery';
}
