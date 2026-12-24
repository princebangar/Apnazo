import { FoodOffer } from './offers.models.js';

/**
 * Food's birthday / anniversary coupons for core/promotions/occasions.js: the live admin coupons tied to one occasion.
 * Whether a customer is inside the coupon's window is decided there; using one still goes through the checkout rules.
 */
export const foodOccasionSource = {
    vertical: 'food',
    label: 'Food',
    list: (occasion, at = new Date()) => FoodOffer.find({
        status: 'active', occasion,
        $and: [
            { $or: [{ startDate: null }, { startDate: { $exists: false } }, { startDate: { $lte: at } }] },
            { $or: [{ endDate: null }, { endDate: { $exists: false } }, { endDate: { $gt: at } }] },
        ],
    }).select('couponCode discountType discountValue maxDiscount minOrderValue occasionValidDays endDate').sort({ discountValue: -1 }).limit(20).lean(),
};
