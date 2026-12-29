import mongoose from 'mongoose';
import { Customer } from '../customers/customer.model.js';
import { newReferralCode } from './referralCode.js';

/** Give a customer their referral code if they have none yet, and return the one they have. A code once given never changes. */
export const giveCustomerCode = async (id, name) => {
    const _id = new mongoose.Types.ObjectId(String(id));
    const code = await newReferralCode(name);
    const r = await Customer.updateOne({ _id, deletedAt: null, referralCode: { $in: [null, ''] } }, { $set: { referralCode: code } });
    if (r.modifiedCount === 1) return code;
    return (await Customer.findById(_id).select('referralCode').lean())?.referralCode || '';
};
