import { logger } from '../../../../platform/logger/logger.js';
import { round2 } from '../../../../core/pricing/money.js';
import { postEntries, toPaise } from '../../../../core/ledger/ledger.js';
import { gstHeldOf, netSubsidyOf, platformPaysItemGst } from '../../../../core/finance/orderMoney.js';
import { issueBill } from '../../../../core/finance/bills.js';
import { recordSale } from '../../../../core/finance/tds.js';
import { creditWallet } from '../../../../core/wallet/wallet.js';
import { FoodOrder } from '../../../../engines/commerce/orders/order.model.js';
import { ORDER_STATUS } from '../../../../engines/commerce/orders/orderStatus.js';
import { FoodRestaurant } from '../restaurants/restaurant.model.js';
import { FoodCommissionSchedule } from '../admin/commissionSchedule.model.js';
import { resolveCommissionRate, computeCommissionAmount } from './commissionRate.js';
import { foodValue } from './refundPolicy.js';

/**
 * Splits a DELIVERED order's money, once. Rupees on the order, integer paise in the ledger.
 *
 *   restaurant gets  food without GST (+ packaging when it is the restaurant's); orders from before Apnazo deposited the GST
 *                    (no `itemGstPaidBy`) also pay the restaurant the GST
 *                    plus what the platform funds of a day offer (`platformItemSubsidy`)
 *                    minus a discount the restaurant funded, minus commission on `commissionableAmount`
 *   rider gets       the order's stamped riderTotalPayout (base + surge + incentive + the tip)
 *   gst             what Apnazo must deposit with the government: GST on its platform fee, and on Food also the GST on the items
 *   platform keeps   whatever is left of the customer's total. Negative when the platform funded a coupon or
 *                    free delivery, and then it is a DEBIT to the platform, never hidden by a floor at zero.
 *
 * Commission is the rate in force when the order was PLACED (orders/commissionRate.js): the restaurant's own dated schedule,
 * else a platform-wide one, else the restaurant's standing `commissionPercent` (null/0 means none charged). The four shares
 * always add up to the customer's total by construction, so the ledger posting balances.
 *
 * The money comes out of escrow for orders paid online or by wallet; for cash it comes out of the rider's cash
 * collection (the rider holds the customer's money until handed in).
 *
 * Idempotent: the posting key is the order id, wallet credits carry keys, and `settledAt` is claimed with a
 * conditional update, so a retry, a double tap on Complete and the sweep job can all run it and pay once.
 */
export const computeSplit = (order, commissionRate = 0) => {
    const p = order.pricing || {};
    const total = round2(p.total);
    const tip = round2(p.tip);
    // Packaging the restaurant owns comes with the GST charged on top of it; a platform-owned one (and its GST) stays with the platform.
    const packagingOnTop = Number(p.bill?.gstOnTopOfPackaging);
    // When Apnazo deposits the GST (every new Food order), the restaurant is paid without any GST: its food, its packaging and the
    // part of a day offer the platform funds are all taken net.
    const net = platformPaysItemGst(p);
    const ownPackaging = p.packagingMode !== 'RESTAURANT' ? 0
        : net ? Number(p.bill?.netPackagingFeeBeforeDiscount ?? p.packagingFee) || 0
            : (Number(p.packagingFee) || 0) + (Number.isFinite(packagingOnTop) ? packagingOnTop : 0);
    const foodGross = round2(foodValue(order) + ownPackaging);
    const restaurantFundedDiscount = p.discountFundedByPlatform ? 0 : round2(p.discount);
    // A day offer the PLATFORM funds: the customer paid the offer price, the seller is paid as if sold at the price before it.
    const platformItemSubsidy = net ? netSubsidyOf(p) : Math.max(0, round2(p.platformItemSubsidy || 0));
    const base = Number(p.commissionableAmount ?? p.subtotal) || 0;
    // A plain number is a percentage; a resolved rate ({ type, value }) may also be a flat amount.
    const commission = commissionRate && typeof commissionRate === 'object'
        ? computeCommissionAmount(base, commissionRate)
        : round2(base * Math.min(100, Math.max(0, Number(commissionRate) || 0)) / 100);
    const restaurant = Math.max(0, round2(foodGross + platformItemSubsidy - restaurantFundedDiscount - commission));
    const rider = Math.max(0, round2(order.riderTotalPayout || 0));
    const gst = gstHeldOf(order);
    const platform = round2(total - restaurant - rider - gst);
    return { total, tip, restaurant, rider, gst, platform, commission };
};

export const createSettlementService = ({ Order = FoodOrder, now = () => new Date() } = {}) => {
    const settleOrder = async (orderId) => {
        const order = await Order.findById(orderId).lean();
        if (!order || order.orderStatus !== ORDER_STATUS.DELIVERED) return { settled: false, reason: 'not delivered' };
        if (order.settledAt) return { settled: false, reason: 'already settled' };
        // Cash must have been collected, online/wallet must be paid.
        if (order.payment?.status !== 'paid') return { settled: false, reason: 'payment not collected' };

        const restaurant = await FoodRestaurant.findById(order.restaurantId).select('commissionPercent').lean();
        const placedAt = order.createdAt || now();
        const schedules = await FoodCommissionSchedule.find({
            status: { $ne: false }, startsAt: { $lte: placedAt }, endsAt: { $gt: placedAt }, restaurantId: { $in: [order.restaurantId, null] },
        }).lean();
        const rate = resolveCommissionRate({ defaultPercent: restaurant?.commissionPercent, schedules, restaurantId: order.restaurantId, at: placedAt, mode: order.pricing?.monetizationMode });
        const split = computeSplit(order, rate);
        const source = order.payment.method === 'cash'
            ? { account: 'cod_cash', accountId: order.dispatch?.deliveryPartnerId ?? null }
            : { account: 'escrow', accountId: null };

        const totalP = toPaise(split.total);
        const restP = toPaise(split.restaurant);
        const riderP = toPaise(split.rider);
        const gstP = toPaise(split.gst);
        const platP = totalP - restP - riderP - gstP; // exact in integers, so the posting always balances
        const legs = [
            { ...source, direction: 'debit', amountPaise: totalP },
            { account: 'restaurant', accountId: order.restaurantId, direction: 'credit', amountPaise: restP },
            { account: 'rider', accountId: order.dispatch?.deliveryPartnerId ?? null, direction: 'credit', amountPaise: riderP },
            { account: 'gst_payable', accountId: null, direction: 'credit', amountPaise: gstP },
            platP >= 0
                ? { account: 'platform', direction: 'credit', amountPaise: platP }
                : { account: 'platform', direction: 'debit', amountPaise: -platP },
        ];
        // Negative platform share means the debits (source + platform) fund the credits.
        await postEntries(`settle:${order._id}`, 'order.settlement', legs, { orderId: order._id });

        if (restP > 0) await creditWallet('RESTAURANT', order.restaurantId, restP, { key: `settle:${order._id}:restaurant`, reason: `Order ${order.order_id}`, orderId: order._id });
        if (riderP > 0 && order.dispatch?.deliveryPartnerId) {
            await creditWallet('DELIVERY_PARTNER', order.dispatch.deliveryPartnerId, riderP, { key: `settle:${order._id}:rider`, reason: `Order ${order.order_id}`, orderId: order._id });
        }

        // The bill number and the sale TDS is worked out on: both once per order, so a crash before `settledAt` repeats nothing.
        const at = now();
        const bill = await issueBill({ vertical: 'food', orderId: order._id, orderNumber: order.order_id, sellerId: order.restaurantId, total: split.total, at });
        await recordSale({ vertical: 'food', order, at: bill.issuedAt });

        await Order.updateOne({ _id: order._id, settledAt: null }, {
            $set: {
                settledAt: bill.issuedAt, billNo: bill.billNo, billedAt: bill.issuedAt, platformProfit: split.platform, 'pricing.gstHeld': split.gst,
                 'pricing.restaurantCommission': split.commission,
                // Why this rate, so a commission can be explained months later (a festive schedule, the standing rate, none).
                'pricing.commissionSource': rate.source, 'pricing.commissionScheduleId': rate.scheduleId, 'pricing.commissionLabel': rate.label,
            },
        });
        return { settled: true, split };
    };

    /** Sweep: delivered orders whose settlement never completed (a crash between delivery and settlement). */
    const settleBacklog = async ({ limit = 50 } = {}) => {
        const rows = await Order.find({ orderStatus: ORDER_STATUS.DELIVERED, settledAt: null, 'payment.status': 'paid' }).select('_id').limit(limit).lean();
        let n = 0;
        for (const r of rows) {
            try { if ((await settleOrder(r._id)).settled) n += 1; } catch (err) { logger.error(`settlement of ${r._id} failed: ${err.message}`); }
        }
        return n;
    };

    return { settleOrder, settleBacklog };
};
