import mongoose from 'mongoose';

/** What the business spends outside orders (rent, salaries ...), typed in by the admin for the profit and loss report. Integer paise. */
export const EXPENSE_CATEGORIES = Object.freeze({
    salary: 'Salaries', rent: 'Rent', marketing: 'Marketing', software: 'Software & servers', gateway: 'Payment gateway fees',
    office: 'Office & utilities', professional: 'CA & legal fees', other: 'Other',
});

const schema = new mongoose.Schema(
    {
        day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // the Indian day the expense belongs to
        category: { type: String, enum: Object.keys(EXPENSE_CATEGORIES), required: true },
        amountPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
        note: { type: String, default: '', trim: true, maxlength: 300 },
        createdBy: { type: String, default: '' },
        deletedAt: { type: Date, default: null },
        deletedBy: { type: String, default: '' },
    },
    { collection: 'finance_expenses', timestamps: true },
);
schema.index({ deletedAt: 1, day: -1 });
export const FinanceExpense = mongoose.models.FinanceExpense || mongoose.model('FinanceExpense', schema);
