/**
 * What a policy page shows until the admin writes that page in the CMS. The words are the matching sections of the published
 * Terms of Service (Delivery, Cancellation, Refunds and returns), so the two can never disagree.
 */
export const POLICY_TEXT = {
  refund: `
<h2>Refunds and returns</h2>
<ul>
<li>Report missing, wrong, damaged or spoiled items through <strong>Help</strong> in the app, with photos where possible. After checking, we may arrange a refund or another suitable solution.</li>
<li>Grocery items can be returned only where the app shows that the item is returnable, and within the period shown.</li>
<li>If the restaurant, the store or Apnazo cancels your order, you get a full refund of the amount you paid.</li>
<li>Refunds go to the original payment method or to your Apnazo wallet, as shown in the app. For refunds to a bank, card or UPI account, the time taken to show the money depends on your bank or payment provider.</li>
</ul>
<p>Nothing here limits your rights under consumer protection law.</p>`,
  shipping: `
<h2>Delivery</h2>
<ul>
<li>The delivery fee and other charges are shown before you place the order.</li>
<li>Delivery times are estimates. Traffic, weather, demand or preparation can cause delays.</li>
<li>Give a complete address and stay reachable on your phone. If you cannot be reached or the address is wrong, the order may be cancelled and may not be refunded.</li>
<li>Share the delivery code, if there is one, only when you receive your order.</li>
<li>Check the order when it arrives and report any problem promptly.</li>
</ul>`,
  cancellation: `
<h2>Cancellation</h2>
<p>You can cancel from the order page while the app shows the cancel option. Any charge, and the amount you will get back, is shown <strong>before</strong> you confirm. If the food is already being prepared, part or all of the amount may not be refunded. An order cannot be cancelled once it is packed or has been picked up.</p>
<p>If the restaurant, the store or Apnazo cancels your order, you get a full refund of the amount you paid.</p>`,
}

/** Terms and Privacy are always published, so a missing one means it could not be loaded: say that instead of showing other words. */
export const policyText = (id) => POLICY_TEXT[id] || '<p>This page could not be loaded. Please check your internet and try again.</p>'
