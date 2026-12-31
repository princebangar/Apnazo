import { round2 } from '../pricing/money.js';

/**
 * The tax and profit view of ONE order, worked out from the money stored on it. Pure (no database).
 *
 * WHO PAYS THE GST ON THE ITEMS TO THE GOVERNMENT
 *   'platform'  restaurant food (section 9(5) of the CGST Act): Apnazo keeps it and deposits it. Stamped on every Food order at placing.
 *   'seller'    groceries, and Food orders placed before this rule: the seller received it with their earnings and deposits it.
 * The GST on the platform fee is always Apnazo's own to deposit.
 */
export const GST_PAID_BY = Object.freeze({ PLATFORM: 'platform', SELLER: 'seller' });

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const platformPaysItemGst = (pricing) => pricing?.itemGstPaidBy === GST_PAID_BY.PLATFORM;

/** GST in this order that Apnazo holds for the government: never the platform's income. */
export const gstHeldOf = (order) => {
    const p = order?.pricing || {};
    return round2(num(p.platformFeeGst) + (platformPaysItemGst(p) ? num(p.tax) : 0));
};

/** The restaurant's or store's packaging charge without tax; 0 when the packaging is the platform's. */
const sellerPackaging = (p) => (p.packagingMode === 'RESTAURANT' ? num(p.bill?.netPackagingFeeBeforeDiscount ?? p.packagingFee) : 0);

/** What the platform adds for a day offer it funds, without the GST that sits inside a GST-inclusive price. */
export const netSubsidyOf = (p) => {
    const subsidy = Math.max(0, num(p.platformItemSubsidy));
    const share = num(p.subtotal) > 0 ? Math.min(1, num(p.gstInclusiveItemAmount) / num(p.subtotal)) : (p.pricesIncludeGst ? 1 : 0);
    return round2(subsidy * (1 - share) + (subsidy * share) / (1 + num(p.gstRate) / 100));
};

/**
 * What the seller sold in this order, before commission and without GST: the amount TDS is worked out on.
 * Items at the listed price + the seller's own packaging + what the platform funds of a day offer, less a discount the seller funds.
 */
export const sellerSaleOf = (order) => {
    const p = order?.pricing || {};
    const ownDiscount = p.discountFundedByPlatform ? 0 : num(p.discount);
    return Math.max(0, round2(num(p.commissionableAmount ?? p.subtotal) + sellerPackaging(p) + netSubsidyOf(p) - ownDiscount));
};

/** The tax lines of an order for the GST report. The supply is local, so the tax is half CGST, half SGST. */
export const gstLinesOf = (order) => {
    const p = order?.pricing || {};
    const itemGst = round2(p.tax);
    const feeGst = round2(p.platformFeeGst);
    const byPlatform = platformPaysItemGst(p);
    const total = round2(itemGst + feeGst);
    const cgst = round2(total / 2);
    const items = num(p.commissionableAmount ?? p.subtotal);
    return {
        taxableItems: round2(p.bill?.taxableAmount ?? items + num(p.netPackagingFee ?? p.packagingFee)),
        itemGstRate: num(p.gstRate), itemGst,
        platformFee: round2(p.platformFee), platformFeeGstRate: num(p.platformFeeGstRate), platformFeeGst: feeGst,
        totalGst: total, cgst, sgst: round2(total - cgst),
        itemGstPaidBy: byPlatform ? GST_PAID_BY.PLATFORM : GST_PAID_BY.SELLER,
        apnazoGst: round2(feeGst + (byPlatform ? itemGst : 0)), sellerGst: byPlatform ? 0 : itemGst,
        total: round2(p.total),
    };
};

/**
 * What Apnazo earned and spent on a settled order, line by line. The lines always add up to `profit`; `other` is the part no line
 * explains (rounding to whole rupees, an old order that stored less detail).
 */
export const profitLinesOf = (order) => {
    const p = order?.pricing || {};
    // Orders settled before GST had its own ledger account counted the platform fee's GST inside platformProfit.
    const profit = round2(num(order?.platformProfit) - (p.gstHeld === undefined || p.gstHeld === null ? num(p.platformFeeGst) : 0));
    const lines = {
        commission: round2(p.restaurantCommission),
        platformFee: round2(p.platformFee),
        deliveryCharged: round2(num(p.deliveryFee) + num(p.surgeAmount)),
        packaging: p.packagingMode === 'RESTAURANT' ? 0 : round2(p.bill?.netPackagingFeeBeforeDiscount ?? p.packagingFee),
        riderPay: -Math.max(0, round2(num(order?.riderTotalPayout) - num(p.tip))), // the tip passes straight through to the rider
        couponCost: p.discountFundedByPlatform ? -round2(p.bill?.discountOnNet ?? p.discount) : 0,
        dayOfferCost: -(platformPaysItemGst(p) ? netSubsidyOf(p) : round2(p.platformItemSubsidy)),
    };
    lines.other = round2(profit - Object.values(lines).reduce((a, v) => a + v, 0));
    for (const k of Object.keys(lines)) if (lines[k] === 0) lines[k] = 0; // no -0
    return { profit, lines };
};
