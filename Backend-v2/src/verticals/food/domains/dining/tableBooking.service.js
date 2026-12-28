import mongoose from 'mongoose';
import { ApiError } from '../../../../platform/errors/ApiError.js';
import { logger } from '../../../../platform/logger/logger.js';
import { windowsOnDate } from '../../../../core/hours/openingHours.js';
import { getPushService } from '../../../../core/notifications/push.js';
import { Customer } from '../../../../core/customers/customer.model.js';
import { FoodRestaurant } from '../restaurants/restaurant.model.js';
import { FoodDiningTable, FoodTableBooking, FoodTableLock, FLOOR_COLS, FLOOR_ROWS } from './dining.models.js';
import {
    ACTIVE_STATUSES, RESTAURANT_MOVES, bookableDates, bookingSettings, floorState, hhmm, instantOf, isYmd, istYmd, lockSteps,
    newBookingId, overlaps, slotIsOpen, slotSummary, slotTimes, tablesSeat, toMinutes,
} from './tableBooking.rules.js';

/**
 * Dine-in table booking. Free to book (the bill is paid at the restaurant). The customer picks a date, a party size and a time,
 * then a table on the restaurant's floor map; booked tables show as taken. The restaurant sees its bookings and the floor live,
 * and moves each booking along (confirm, seat, complete, no-show, cancel). The admin draws the floor and sets the rules.
 *
 * Double booking is impossible: a booking locks each 15-minute step of each of its tables (unique index), and a booking whose
 * locks collide with another is undone and refused with TABLE_TAKEN.
 */
const MAX_TABLES_PER_BOOKING = 4;
const MAX_UPCOMING_PER_CUSTOMER = 5;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const isId = (v) => /^[a-f\d]{24}$/i.test(String(v ?? ''));
const RESTAURANT_FIELDS = 'restaurantName profileImage coverImages addressLine1 area city location diningSettings openingTime closingTime openDays outletTimings holidays timezone costForTwo status deletedAt';
const DAY_LABEL = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const createTableBookingService = ({ now = () => new Date(), push = () => getPushService() } = {}) => {
    const notify = async (recipient, spec) => {
        try { await push().deliver(recipient, spec); } catch (err) { logger.warn(`table booking push failed: ${err?.message || err}`); }
    };

    const loadRestaurant = async (id, { mustBook = true } = {}) => {
        if (!isId(id)) throw ApiError.notFound('Restaurant not found');
        const r = await FoodRestaurant.findOne({ _id: oid(id), status: 'approved', deletedAt: null }).select(RESTAURANT_FIELDS).lean();
        if (!r) throw ApiError.notFound('Restaurant not found');
        const settings = bookingSettings(r.diningSettings);
        if (mustBook && !settings.enabled) throw ApiError.badRequest('This restaurant does not take table bookings', { code: 'DINING_OFF' });
        return { r, settings };
    };
    const tablesOf = (restaurantId, { activeOnly = false } = {}) => FoodDiningTable.find({ restaurantId: oid(restaurantId), ...(activeOnly ? { isActive: true } : {}) }).sort({ y: 1, x: 1, label: 1 }).lean();
    const activeBookingsBetween = (restaurantId, from, to) => FoodTableBooking.find({ restaurantId: oid(restaurantId), status: { $in: ACTIVE_STATUSES }, startAt: { $lt: to }, endAt: { $gt: from } }).lean();

    const checkDate = (date, settings) => {
        if (!isYmd(date)) throw ApiError.badRequest('Pick a date', { code: 'BAD_DATE' });
        if (!bookableDates(settings, now()).includes(date)) throw ApiError.badRequest(`Tables can be booked up to ${settings.advanceDays} days ahead`, { code: 'DATE_OUT_OF_RANGE' });
    };
    const checkGuests = (guests, settings) => {
        const g = Math.floor(Number(guests));
        if (!Number.isFinite(g) || g < 1) throw ApiError.badRequest('How many people?', { code: 'BAD_GUESTS' });
        if (g > settings.maxGuests) throw ApiError.badRequest(`Online booking is for up to ${settings.maxGuests} people. Call the restaurant for a bigger group.`, { code: 'TOO_MANY_GUESTS' });
        return g;
    };
    const timeWindow = (date, slot, settings) => {
        const m = toMinutes(slot);
        if (m === null) throw ApiError.badRequest('Pick a time', { code: 'BAD_SLOT' });
        const startAt = instantOf(date, m);
        return { startAt, endAt: new Date(startAt.getTime() + settings.durationMinutes * 60_000) };
    };

    /** The page header: can it be booked, the dates (with whether the restaurant is open), the party size limit, the floor size. */
    const info = async (restaurantId) => {
        const { r, settings } = await loadRestaurant(restaurantId, { mustBook: false });
        const tables = await FoodDiningTable.countDocuments({ restaurantId: r._id, isActive: true });
        const today = istYmd(now());
        const dates = bookableDates(settings, now()).map((d, i) => ({
            date: d, label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY_LABEL.format(new Date(`${d}T00:00:00Z`)),
            open: slotTimes(windowsOnDate(r, d), settings).some((t) => slotIsOpen(instantOf(d, t), settings, now())),
        }));
        return {
            restaurant: { id: String(r._id), name: r.restaurantName, image: r.profileImage || r.coverImages?.[0] || '', address: [r.addressLine1, r.area, r.city].filter(Boolean).join(', '), costForTwo: r.costForTwo || null },
            enabled: settings.enabled && tables > 0, tables, maxGuests: settings.maxGuests, durationMinutes: settings.durationMinutes,
            autoConfirm: settings.autoConfirm, today, dates, floor: { cols: FLOOR_COLS, rows: FLOOR_ROWS },
        };
    };

    /** The times on a date for a party, each with whether a table (or tables) can seat them then. */
    const slots = async (restaurantId, { date, guests }) => {
        const { r, settings } = await loadRestaurant(restaurantId);
        checkDate(date, settings);
        const g = checkGuests(guests, settings);
        const times = slotTimes(windowsOnDate(r, date), settings).filter((t) => slotIsOpen(instantOf(date, t), settings, now()));
        if (!times.length) return { date, guests: g, slots: [] };
        const tables = await tablesOf(r._id, { activeOnly: true });
        const from = instantOf(date, times[0]);
        const to = new Date(instantOf(date, times.at(-1)).getTime() + settings.durationMinutes * 60_000);
        const bookings = await activeBookingsBetween(r._id, from, to);
        return {
            date, guests: g,
            slots: times.map((t) => {
                const startAt = instantOf(date, t);
                const endAt = new Date(startAt.getTime() + settings.durationMinutes * 60_000);
                return { time: hhmm(t), startAt, ...slotSummary(floorState(tables, bookings, { startAt, endAt, guests: g }), g) };
            }),
        };
    };

    /** The floor map for a time: every table and whether it is free. `withBookings` (the restaurant's own view) names who holds it. */
    const floor = async (restaurantId, { date, slot, guests = 1, withBookings = false, mustBook = true }) => {
        const { settings } = await loadRestaurant(restaurantId, { mustBook });
        if (!isYmd(date)) throw ApiError.badRequest('Pick a date', { code: 'BAD_DATE' });
        const g = Math.max(1, Math.floor(Number(guests)) || 1);
        const { startAt, endAt } = timeWindow(date, slot, settings);
        const [tables, bookings] = await Promise.all([tablesOf(restaurantId), activeBookingsBetween(restaurantId, startAt, endAt)]);
        const state = floorState(tables, bookings, { startAt, endAt, guests: g });
        const out = { date, slot, guests: g, startAt, endAt, cols: FLOOR_COLS, rows: FLOOR_ROWS, tables: state };
        if (withBookings) {
            out.tables = state.map((t) => {
                const b = bookings.find((x) => (x.tableIds || []).some((id) => String(id) === t.id) && overlaps(x.startAt, x.endAt, startAt, endAt));
                return b ? { ...t, booking: { id: String(b._id), bookingId: b.bookingId, name: b.customerName, guests: b.guests, slot: b.slot, status: b.status } } : t;
            });
        }
        return out;
    };

    const present = (b, r = null) => ({
        id: String(b._id), bookingId: b.bookingId, restaurantId: String(b.restaurantId), restaurantName: r?.restaurantName || '', restaurantImage: r?.profileImage || '',
        restaurantAddress: r ? [r.addressLine1, r.area, r.city].filter(Boolean).join(', ') : '',
        date: b.date, slot: b.slot, startAt: b.startAt, endAt: b.endAt, guests: b.guests, seats: b.seats, tables: b.tableLabels, tableIds: (b.tableIds || []).map(String),
        status: b.status, specialRequest: b.specialRequest || '', cancelledBy: b.cancelledBy || '', reason: b.reason || '',
        customerName: b.customerName || '', createdAt: b.createdAt,
    });
    const freeLocks = (bookingId) => FoodTableLock.deleteMany({ bookingId: oid(bookingId) });

    /** A customer books. Returns the booking. 409 TABLE_TAKEN when someone else got the table first. */
    const book = async (userId, body = {}) => {
        const { r, settings } = await loadRestaurant(body.restaurantId);
        checkDate(body.date, settings);
        const guests = checkGuests(body.guests, settings);
        const m = toMinutes(body.slot);
        if (m === null || !slotTimes(windowsOnDate(r, body.date), settings).includes(m)) throw ApiError.badRequest('That time is not offered. Pick another one.', { code: 'BAD_SLOT' });
        const { startAt, endAt } = timeWindow(body.date, body.slot, settings);
        if (!slotIsOpen(startAt, settings, now())) throw ApiError.badRequest('That time has passed or is too soon. Pick a later one.', { code: 'SLOT_CLOSED' });

        const ids = [...new Set((Array.isArray(body.tableIds) ? body.tableIds : []).map(String))];
        if (!ids.length || !ids.every(isId)) throw ApiError.badRequest('Pick a table', { code: 'NO_TABLE' });
        if (ids.length > MAX_TABLES_PER_BOOKING) throw ApiError.badRequest(`At most ${MAX_TABLES_PER_BOOKING} tables in one booking`, { code: 'TOO_MANY_TABLES' });
        const tables = await FoodDiningTable.find({ _id: { $in: ids.map(oid) }, restaurantId: r._id, isActive: true }).lean();
        if (tables.length !== ids.length) throw ApiError.badRequest('A table you picked is not available. Pick again.', { code: 'TABLE_UNAVAILABLE' });
        const fit = tablesSeat(tables, guests);
        if (!fit.ok) {
            throw ApiError.badRequest(fit.reason === 'TOO_FEW_SEATS' ? `These tables seat ${fit.seats}. Pick tables for ${guests}.` : 'You picked more tables than you need. Leave one out.', { code: fit.reason });
        }

        const uid = oid(userId);
        const upcoming = await FoodTableBooking.find({ userId: uid, status: { $in: ACTIVE_STATUSES }, endAt: { $gt: now() } }).select('restaurantId startAt endAt').lean();
        if (upcoming.length >= MAX_UPCOMING_PER_CUSTOMER) throw ApiError.badRequest(`You already have ${MAX_UPCOMING_PER_CUSTOMER} upcoming bookings`, { code: 'BOOKING_LIMIT' });
        if (upcoming.some((u) => overlaps(u.startAt, u.endAt, startAt, endAt))) throw ApiError.conflict('You already have a booking at that time', { code: 'ALREADY_BOOKED' });

        const me = await Customer.findById(uid).select('name phone').lean();
        const status = settings.autoConfirm ? 'confirmed' : 'pending';
        let booking;
        for (let attempt = 0; attempt < 4 && !booking; attempt += 1) {
            try {
                booking = await FoodTableBooking.create({
                    bookingId: newBookingId(), restaurantId: r._id, userId: uid, tableIds: tables.map((t) => t._id), tableLabels: tables.map((t) => t.label),
                    seats: fit.seats, guests, date: body.date, slot: hhmm(m), startAt, endAt, status,
                    specialRequest: String(body.specialRequest || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 300),
                    customerName: String(me?.name || '').trim(), customerPhone: me?.phone || '',
                    statusHistory: [{ status, by: 'customer', at: now() }],
                });
            } catch (err) { if (err?.code !== 11000 || attempt === 3) throw err; }
        }
        // Take the tables: every 15-minute step of every table. A collision means another booking holds one of them.
        const steps = lockSteps(startAt, settings.durationMinutes);
        try {
            await FoodTableLock.insertMany(tables.flatMap((t) => steps.map((at) => ({ tableId: t._id, at, bookingId: booking._id }))), { ordered: true });
        } catch (err) {
            await freeLocks(booking._id);
            await FoodTableBooking.deleteOne({ _id: booking._id });
            if (err?.code === 11000 || err?.writeErrors?.some?.((e) => e.code === 11000)) {
                throw ApiError.conflict('Someone just booked that table. Pick another one.', { code: 'TABLE_TAKEN' });
            }
            throw err;
        }
        await notify({ type: 'RESTAURANT', id: String(r._id) }, {
            title: status === 'pending' ? 'New table request' : 'New table booking',
            message: `${booking.customerName || 'A customer'}: ${guests} ${guests === 1 ? 'guest' : 'guests'}, ${booking.date} at ${booking.slot}, table ${booking.tableLabels.join(' + ')}`,
            link: '/restaurant/dining', category: 'dining', dedupeKey: `table-booking:new:${booking._id}`,
            data: { type: 'table_booking', bookingId: String(booking._id), status },
        });
        return present(booking.toObject(), r);
    };

    const mine = async (userId) => {
        const rows = await FoodTableBooking.find({ userId: oid(userId) }).sort({ startAt: -1 }).limit(50).lean();
        const rs = await FoodRestaurant.find({ _id: { $in: rows.map((b) => b.restaurantId) } }).select('restaurantName profileImage addressLine1 area city').lean();
        const by = new Map(rs.map((x) => [String(x._id), x]));
        const t = now().getTime();
        const list = rows.map((b) => present(b, by.get(String(b.restaurantId))));
        return {
            upcoming: list.filter((b) => ACTIVE_STATUSES.includes(b.status) && new Date(b.endAt).getTime() > t).reverse(),
            past: list.filter((b) => !(ACTIVE_STATUSES.includes(b.status) && new Date(b.endAt).getTime() > t)),
        };
    };

    const oneOfMine = async (userId, id) => {
        if (!isId(id)) throw ApiError.notFound('Booking not found');
        const b = await FoodTableBooking.findOne({ _id: oid(id), userId: oid(userId) }).lean();
        if (!b) throw ApiError.notFound('Booking not found');
        return b;
    };
    const detail = async (userId, id) => {
        const b = await oneOfMine(userId, id);
        const r = await FoodRestaurant.findById(b.restaurantId).select('restaurantName profileImage addressLine1 area city location').lean();
        return { ...present(b, r), location: r?.location || null };
    };

    /** The customer cancels, any time before it starts. */
    const cancelMine = async (userId, id, reason = '') => {
        const b = await oneOfMine(userId, id);
        if (!['pending', 'confirmed'].includes(b.status)) throw ApiError.conflict('This booking cannot be cancelled now', { code: 'NOT_CANCELLABLE' });
        if (new Date(b.startAt).getTime() <= now().getTime()) throw ApiError.conflict('This booking has already started', { code: 'NOT_CANCELLABLE' });
        const r = await FoodTableBooking.updateOne({ _id: b._id, status: b.status }, {
            $set: { status: 'cancelled', cancelledBy: 'customer', reason: String(reason || '').trim().slice(0, 200) },
            $push: { statusHistory: { status: 'cancelled', by: 'customer', at: now() } },
        });
        if (!r.modifiedCount) throw ApiError.conflict('This booking changed. Refresh and try again.', { code: 'BOOKING_CHANGED' });
        await freeLocks(b._id);
        await notify({ type: 'RESTAURANT', id: String(b.restaurantId) }, {
            title: 'Table booking cancelled', message: `${b.customerName || 'A customer'} cancelled ${b.date} at ${b.slot} (table ${b.tableLabels.join(' + ')})`,
            link: '/restaurant/dining', category: 'dining', dedupeKey: `table-booking:cancel:${b._id}`, data: { type: 'table_booking', bookingId: String(b._id), status: 'cancelled' },
        });
        return detail(userId, id);
    };

    // ---------------------------------------------------------------------------------------------------------- restaurant
    /** The restaurant's bookings for a date, with the day's totals. */
    const forRestaurant = async (restaurantId, { date } = {}) => {
        const day = isYmd(date) ? date : istYmd(now());
        const [rows, tables] = await Promise.all([
            FoodTableBooking.find({ restaurantId: oid(restaurantId), date: day }).sort({ startAt: 1 }).lean(),
            FoodDiningTable.find({ restaurantId: oid(restaurantId), isActive: true }).select('seats').lean(),
        ]);
        const live = rows.filter((b) => ACTIVE_STATUSES.includes(b.status) || b.status === 'completed');
        return {
            date: day,
            totals: {
                bookings: live.length, guests: live.reduce((n, b) => n + b.guests, 0), pending: rows.filter((b) => b.status === 'pending').length,
                tables: tables.length, seats: tables.reduce((n, t) => n + t.seats, 0),
            },
            bookings: rows.map((b) => ({ ...present(b), customerPhone: b.customerPhone || '' })),
        };
    };

    /** The restaurant moves a booking along: confirm / reject a request, seat the guests, complete, no-show, cancel. */
    const restaurantMove = async (restaurantId, id, { status, reason = '' } = {}) => {
        if (!isId(id)) throw ApiError.notFound('Booking not found');
        const b = await FoodTableBooking.findOne({ _id: oid(id), restaurantId: oid(restaurantId) }).lean();
        if (!b) throw ApiError.notFound('Booking not found');
        if (!(RESTAURANT_MOVES[b.status] || []).includes(status)) throw ApiError.conflict(`A ${b.status.replace('_', ' ')} booking cannot be marked ${String(status).replace('_', ' ')}`, { code: 'BAD_MOVE' });
        if ((status === 'cancelled' || status === 'rejected') && !String(reason || '').trim()) throw ApiError.badRequest('Tell the customer why', { code: 'REASON_REQUIRED' });
        const r = await FoodTableBooking.updateOne({ _id: b._id, status: b.status }, {
            $set: { status, ...(status === 'cancelled' || status === 'rejected' ? { cancelledBy: 'restaurant', reason: String(reason).trim().slice(0, 200) } : {}) },
            $push: { statusHistory: { status, by: 'restaurant', at: now(), note: String(reason || '').trim().slice(0, 200) } },
        });
        if (!r.modifiedCount) throw ApiError.conflict('This booking changed. Refresh and try again.', { code: 'BOOKING_CHANGED' });
        // Whatever ends a booking frees its tables for the rest of the time (a no-show or an early finish gives the table back).
        if (!ACTIVE_STATUSES.includes(status)) await freeLocks(b._id);
        const words = { confirmed: ['Table booking confirmed', `See you on ${b.date} at ${b.slot}. Table ${b.tableLabels.join(' + ')}.`], rejected: ['Table booking not accepted', String(reason).trim()], cancelled: ['Table booking cancelled by the restaurant', String(reason).trim()] }[status];
        if (words) {
            await notify({ type: 'USER', id: String(b.userId) }, {
                title: words[0], message: words[1], link: 'app:table-bookings', category: 'dining', dedupeKey: `table-booking:${status}:${b._id}`,
                data: { type: 'table_booking', bookingId: String(b._id), status },
            });
        }
        const fresh = await FoodTableBooking.findById(b._id).lean();
        return { ...present(fresh), customerPhone: fresh.customerPhone || '' };
    };

    // ---------------------------------------------------------------------------------------------------------- admin
    const tablesView = (t) => ({ id: String(t._id), label: t.label, seats: t.seats, area: t.area || '', shape: t.shape || 'square', x: t.x ?? 0, y: t.y ?? 0, isActive: t.isActive !== false });

    /** The admin's floor editor: the restaurant's booking rules and its tables. */
    const adminFloor = async (restaurantId) => {
        const { r, settings } = await loadRestaurant(restaurantId, { mustBook: false });
        return { restaurant: { id: String(r._id), name: r.restaurantName }, settings, tables: (await tablesOf(r._id)).map(tablesView), cols: FLOOR_COLS, rows: FLOOR_ROWS };
    };

    /**
     * Save the whole floor at once. A table that is left out is removed, unless an upcoming booking still holds it (then 409
     * TABLE_HAS_BOOKINGS: switch it off instead). Labels are unique per restaurant; two tables cannot stand on one square.
     */
    const saveFloor = async (restaurantId, list) => {
        const { r } = await loadRestaurant(restaurantId, { mustBook: false });
        const labels = new Set();
        const cells = new Set();
        for (const t of list) {
            const key = t.label.trim().toUpperCase();
            if (labels.has(key)) throw ApiError.badRequest(`Two tables are called ${t.label}`, { code: 'DUPLICATE_LABEL' });
            labels.add(key);
            const cell = `${t.x}:${t.y}`;
            if (cells.has(cell)) throw ApiError.badRequest(`Two tables stand on the same square (${t.label})`, { code: 'SAME_SPOT' });
            cells.add(cell);
        }
        const current = await tablesOf(r._id);
        const keep = new Set(list.filter((t) => t.id).map((t) => String(t.id)));
        if (list.some((t) => t.id && !current.some((c) => String(c._id) === String(t.id)))) throw ApiError.badRequest('A table on this floor is not this restaurant\'s', { code: 'BAD_TABLE' });
        const removed = current.filter((c) => !keep.has(String(c._id)));
        if (removed.length) {
            const held = await FoodTableBooking.findOne({ tableIds: { $in: removed.map((t) => t._id) }, status: { $in: ACTIVE_STATUSES }, endAt: { $gt: now() } }).select('tableLabels date slot').lean();
            if (held) throw ApiError.conflict(`Table ${held.tableLabels.join(' + ')} has a booking on ${held.date} at ${held.slot}. Switch it off instead of removing it.`, { code: 'TABLE_HAS_BOOKINGS' });
        }
        // Labels may be swapped between tables: park every label first so the unique index never sees a passing clash.
        await FoodDiningTable.updateMany({ restaurantId: r._id }, [{ $set: { label: { $concat: ['~', { $toString: '$_id' }] } } }]);
        await FoodDiningTable.deleteMany({ _id: { $in: removed.map((t) => t._id) } });
        for (const t of list) {
            const fields = { label: t.label.trim(), seats: t.seats, area: (t.area || '').trim(), shape: t.shape || 'square', x: t.x, y: t.y, isActive: t.isActive !== false };
            if (t.id) await FoodDiningTable.updateOne({ _id: oid(t.id), restaurantId: r._id }, { $set: fields });
            else await FoodDiningTable.create({ ...fields, restaurantId: r._id });
        }
        return adminFloor(r._id);
    };

    const saveSettings = async (restaurantId, patch) => {
        const { r } = await loadRestaurant(restaurantId, { mustBook: false });
        const set = {};
        for (const k of ['slotMinutes', 'durationMinutes', 'advanceDays', 'minNoticeMinutes', 'maxGuests']) if (patch[k] !== undefined) set[`diningSettings.${k}`] = patch[k];
        if (patch.autoConfirm !== undefined) set['diningSettings.autoConfirm'] = patch.autoConfirm === true;
        if (patch.isEnabled !== undefined) set['diningSettings.isEnabled'] = patch.isEnabled === true;
        if (Object.keys(set).length) await FoodRestaurant.updateOne({ _id: r._id }, { $set: set });
        return adminFloor(r._id);
    };

    const adminBookings = async ({ restaurantId, date, status } = {}) => {
        const f = {};
        if (isId(restaurantId)) f.restaurantId = oid(restaurantId);
        if (isYmd(date)) f.date = date;
        if (typeof status === 'string' && status && status !== 'all') f.status = status;
        const rows = await FoodTableBooking.find(f).sort({ startAt: -1 }).limit(300).lean();
        const rs = await FoodRestaurant.find({ _id: { $in: rows.map((b) => b.restaurantId) } }).select('restaurantName').lean();
        const by = new Map(rs.map((x) => [String(x._id), x]));
        return { bookings: rows.map((b) => ({ ...present(b, by.get(String(b.restaurantId))), customerPhone: b.customerPhone || '' })) };
    };

    return { info, slots, floor, book, mine, detail, cancelMine, forRestaurant, restaurantMove, adminFloor, saveFloor, saveSettings, adminBookings };
};

export const tableBookingService = createTableBookingService();
