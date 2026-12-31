import mongoose from 'mongoose';
import { fyOf } from './fiscal.js';

/**
 * Bill numbers: AP-2627-001, AP-2627-002 ... one series for the whole company (Food and Grocery together), starting again at 001 on
 * 1 April. A bill is issued when an order has been delivered and paid for, so a cancelled order never uses a number.
 *
 * NO GAPS, NO REPEATS. The number is not taken from a counter (a counter leaves a hole when the write after it fails): the bill row
 * itself claims "last number + 1" under a unique index, and whoever loses the race tries the next one. The order id is unique too, so
 * settling an order again gives back the bill it already has. A bill is never changed or deleted.
 */
const PREFIX = 'AP';
const MAX_TRIES = 200;

const schema = new mongoose.Schema(
    {
        billNo: { type: String, required: true, unique: true },
        fy: { type: String, required: true },
        seq: { type: Number, required: true, min: 1 },
        vertical: { type: String, required: true }, // food | qc
        orderId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
        orderNumber: { type: String, required: true },
        sellerId: { type: mongoose.Schema.Types.ObjectId, default: null },
        total: { type: Number, default: 0 },
        issuedAt: { type: Date, required: true },
    },
    { collection: 'finance_bills', timestamps: true },
);
schema.index({ fy: 1, seq: 1 }, { unique: true });
schema.index({ issuedAt: -1 });
export const FinanceBill = mongoose.models.FinanceBill || mongoose.model('FinanceBill', schema);

export const formatBillNo = (fy, seq) => `${PREFIX}-${fy}-${String(seq).padStart(3, '0')}`;

/** The order's bill, made now if it has none. */
export const issueBill = async ({ vertical, orderId, orderNumber, sellerId, total, at = new Date() }) => {
    const mine = () => FinanceBill.findOne({ orderId }).lean();
    const existing = await mine();
    if (existing) return existing;
    await FinanceBill.init(); // the unique indexes are what keeps the series straight: never write before they exist
    const fy = fyOf(at);
    for (let i = 0; i < MAX_TRIES; i += 1) {
        const last = await FinanceBill.findOne({ fy }).sort({ seq: -1 }).select('seq').lean();
        const seq = (last?.seq || 0) + 1;
        try {
            return (await FinanceBill.create({ billNo: formatBillNo(fy, seq), fy, seq, vertical, orderId, orderNumber, sellerId, total, issuedAt: at })).toObject();
        } catch (err) {
            if (err?.code !== 11000) throw err;
            const won = await mine(); // someone else settled this very order
            if (won) return won;
            await new Promise((r) => { setTimeout(r, Math.random() * Math.min(50, 5 + i)); });
        }
    }
    throw new Error(`could not take a bill number for order ${orderNumber}`);
};
