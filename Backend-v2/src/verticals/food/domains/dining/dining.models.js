import mongoose from 'mongoose';
import { BOOKING_STATUS } from './tableBooking.rules.js';

/**
 * Table booking (dine-in): the admin draws each restaurant's floor (tables, seats, where they stand), customers book a table
 * for a time for free (the bill is paid at the restaurant), and the restaurant sees and runs its bookings. Rules in
 * tableBooking.rules.js; the service is tableBooking.service.js.
 */
const ObjectId = mongoose.Schema.Types.ObjectId;

const tableSchema = new mongoose.Schema(
    {
        restaurantId: { type: ObjectId, ref: 'FoodRestaurant', required: true, index: true },
        label: { type: String, required: true, trim: true, maxlength: 12 }, // "T1", "Window 2"
        seats: { type: Number, required: true, min: 1, max: 20 },
        area: { type: String, trim: true, default: '', maxlength: 30 }, // "Indoor", "Terrace": a heading on the floor map
        shape: { type: String, enum: ['square', 'round', 'rect'], default: 'square' },
        // where it stands on the floor map: a grid FLOOR_COLS x FLOOR_ROWS (the apps draw the same grid)
        x: { type: Number, min: 0, max: 11, default: 0 },
        y: { type: Number, min: 0, max: 15, default: 0 },
        isActive: { type: Boolean, default: true },
    },
    { collection: 'food_dining_tables', timestamps: true },
);
tableSchema.index({ restaurantId: 1, label: 1 }, { unique: true });

const bookingSchema = new mongoose.Schema(
    {
        bookingId: { type: String, required: true, unique: true },
        restaurantId: { type: ObjectId, ref: 'FoodRestaurant', required: true, index: true },
        userId: { type: ObjectId, ref: 'Customer', required: true, index: true },
        tableIds: { type: [ObjectId], default: [] },
        tableLabels: { type: [String], default: [] },
        seats: { type: Number, min: 1, default: 1 },
        guests: { type: Number, required: true, min: 1, max: 50 },
        date: { type: String, required: true }, // YYYY-MM-DD, India
        slot: { type: String, required: true }, // HH:MM
        startAt: { type: Date, required: true },
        endAt: { type: Date, required: true },
        status: { type: String, enum: BOOKING_STATUS, default: 'confirmed', index: true },
        specialRequest: { type: String, trim: true, default: '', maxlength: 300 },
        customerName: { type: String, trim: true, default: '' },
        customerPhone: { type: String, trim: true, default: '' },
        cancelledBy: { type: String, enum: ['', 'customer', 'restaurant', 'admin'], default: '' },
        reason: { type: String, trim: true, default: '', maxlength: 200 },
        statusHistory: {
            type: [new mongoose.Schema({ status: String, by: String, at: { type: Date, default: Date.now }, note: String }, { _id: false })],
            default: [],
        },
    },
    { collection: 'food_table_bookings', timestamps: true },
);
bookingSchema.index({ restaurantId: 1, date: 1, startAt: 1 });
bookingSchema.index({ userId: 1, startAt: -1 });

/** One per table per 15-minute step a live booking covers: the unique index is what makes a double booking impossible. */
const lockSchema = new mongoose.Schema(
    {
        tableId: { type: ObjectId, required: true },
        at: { type: Date, required: true },
        bookingId: { type: ObjectId, required: true, index: true },
    },
    { collection: 'food_table_locks' },
);
lockSchema.index({ tableId: 1, at: 1 }, { unique: true });

export const FoodDiningTable = mongoose.models.FoodDiningTable || mongoose.model('FoodDiningTable', tableSchema);
export const FoodTableBooking = mongoose.models.FoodTableBooking || mongoose.model('FoodTableBooking', bookingSchema);
export const FoodTableLock = mongoose.models.FoodTableLock || mongoose.model('FoodTableLock', lockSchema);
export const FLOOR_COLS = 12;
export const FLOOR_ROWS = 16;
