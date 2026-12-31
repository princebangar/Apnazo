/**
 * The order-selling modules the finance reports cover. Each module registers itself (food.module.js, quickCommerce.module.js), so
 * core never imports a vertical.
 *   key      'food' | 'qc'
 *   label    what a report prints
 *   Order    its order model (engines/commerce/orders)
 *   Seller   its restaurant / store model (restaurantName, ownerPhone, panNumber, gstNumber)
 *   Returns  its returns model, if it has returns
 *   returnMoney  (order, lines) => { itemsValue, discount, tax, refund, storeShare }
 */
const verticals = new Map();
export const registerFinanceVertical = (v) => { verticals.set(v.key, v); };
export const financeVerticals = (key) => (key ? [verticals.get(key)].filter(Boolean) : [...verticals.values()]);

export const SELLER_FIELDS = 'restaurantName outletName ownerName ownerPhone panNumber nameOnPan gstRegistered gstNumber';

/** The seller behind an owner id and the module it belongs to, or null. */
export const findSeller = async (id) => {
    for (const v of verticals.values()) {
        const seller = await v.Seller.findById(id).select(SELLER_FIELDS).lean();
        if (seller) return { seller, vertical: v };
    }
    return null;
};
