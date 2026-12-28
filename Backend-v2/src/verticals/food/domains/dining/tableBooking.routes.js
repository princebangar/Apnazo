import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../../../platform/http/asyncHandler.js';
import { sendResponse } from '../../../../platform/http/response.js';
import { ApiError } from '../../../../platform/errors/ApiError.js';
import { requireRoles, ROLES } from '../../../../core/auth/guards.js';
import { need } from '../../../../core/identity/adminGuard.js';
import { recordAudit } from '../../../../core/audit/audit.js';
import { tableBookingService } from './tableBooking.service.js';
import { FLOOR_COLS, FLOOR_ROWS } from './dining.models.js';

/**
 * Table booking over HTTP. Three audiences:
 *
 * Customer, under /v1/food/dining (browsing needs no sign-in; booking does):
 *   GET   /restaurants/:id/booking-info                      dates, party limit, whether it can be booked
 *   GET   /restaurants/:id/slots?date=&guests=               the times and whether a table is free
 *   GET   /restaurants/:id/floor?date=&slot=&guests=         the floor map at that time
 *   POST  /bookings        { restaurantId, date, slot, guests, tableIds, specialRequest? }
 *   GET   /bookings        { upcoming, past }      GET /bookings/:id      PATCH /bookings/:id/cancel { reason? }
 *
 * Restaurant, under /v1/food/restaurant/dining:
 *   GET   /bookings?date=          the day's bookings and totals
 *   GET   /floor?date=&slot=       the floor at a time, with who holds each table
 *   PATCH /bookings/:id/status     { status: confirmed|rejected|checked_in|completed|no_show|cancelled, reason? }
 *
 * Admin (Food panel > Dining), under /v1/food/admin:
 *   GET /dining/restaurants/:id/floor     PUT /dining/restaurants/:id/floor { tables: [...] }
 *   PATCH /dining/restaurants/:id/booking-settings      GET /dining/bookings?restaurantId=&date=&status=
 */
const send = (res, message, data, status = 200) => sendResponse(res, status, message, data);
const parse = (schema, input) => {
    const r = schema.safeParse(input ?? {});
    if (!r.success) {
        const i = r.error.issues[0];
        throw ApiError.badRequest(`${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`);
    }
    return r.data;
};
const str = (v, max = 40) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const bookBody = z.object({
    restaurantId: z.string().regex(/^[a-f\d]{24}$/i, 'Pick a restaurant'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
    slot: z.string().regex(/^\d{1,2}:\d{2}$/, 'Pick a time'),
    guests: z.coerce.number().int().min(1).max(50),
    tableIds: z.array(z.string()).min(1).max(4),
    specialRequest: z.string().max(300).optional(),
});

export const createDiningBookingRouter = ({ authenticate, service = tableBookingService, limiters = {} } = {}) => {
    const router = express.Router();
    const user = [authenticate, requireRoles(ROLES.USER)];
    const me = (req) => req.user.userId;

    router.get('/restaurants/:id/booking-info', asyncHandler(async (req, res) => send(res, 'Booking info fetched', await service.info(req.params.id))));
    router.get('/restaurants/:id/slots', asyncHandler(async (req, res) => send(res, 'Times fetched', await service.slots(req.params.id, { date: str(req.query.date, 10), guests: str(req.query.guests, 3) }))));
    router.get('/restaurants/:id/floor', asyncHandler(async (req, res) => send(res, 'Floor fetched', await service.floor(req.params.id, { date: str(req.query.date, 10), slot: str(req.query.slot, 5), guests: str(req.query.guests, 3) }))));

    router.post('/bookings', ...user, ...(limiters.writeRateLimiter ? [limiters.writeRateLimiter] : []), asyncHandler(async (req, res) => send(res, 'Table booked', { booking: await service.book(me(req), parse(bookBody, req.body)) }, 201)));
    router.get('/bookings', ...user, asyncHandler(async (req, res) => send(res, 'Bookings fetched', await service.mine(me(req)))));
    router.get('/bookings/:id', ...user, asyncHandler(async (req, res) => send(res, 'Booking fetched', { booking: await service.detail(me(req), req.params.id) })));
    router.patch('/bookings/:id/cancel', ...user, asyncHandler(async (req, res) => send(res, 'Booking cancelled', { booking: await service.cancelMine(me(req), req.params.id, str(req.body?.reason, 200)) })));
    return router;
};

const moveBody = z.object({
    status: z.enum(['confirmed', 'rejected', 'checked_in', 'completed', 'no_show', 'cancelled']),
    reason: z.string().max(200).optional(),
});

export const createRestaurantDiningRouter = ({ service = tableBookingService } = {}) => {
    const router = express.Router();
    const rid = (req) => req.user.userId;
    router.get('/bookings', asyncHandler(async (req, res) => send(res, 'Bookings fetched', await service.forRestaurant(rid(req), { date: str(req.query.date, 10) }))));
    router.get('/floor', asyncHandler(async (req, res) => send(res, 'Floor fetched', await service.floor(rid(req), { date: str(req.query.date, 10), slot: str(req.query.slot, 5), withBookings: true, mustBook: false }))));
    router.patch('/bookings/:id/status', asyncHandler(async (req, res) => send(res, 'Booking updated', { booking: await service.restaurantMove(rid(req), req.params.id, parse(moveBody, req.body)) })));
    return router;
};

const tableBody = z.object({
    id: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    label: z.string().trim().min(1).max(12),
    seats: z.coerce.number().int().min(1).max(20),
    area: z.string().trim().max(30).optional(),
    shape: z.enum(['square', 'round', 'rect']).optional(),
    x: z.coerce.number().int().min(0).max(FLOOR_COLS - 1),
    y: z.coerce.number().int().min(0).max(FLOOR_ROWS - 1),
    isActive: z.boolean().optional(),
});
const floorBody = z.object({ tables: z.array(tableBody).max(120) });
const settingsBody = z.object({
    isEnabled: z.boolean().optional(),
    maxGuests: z.coerce.number().int().min(1).max(50).optional(),
    slotMinutes: z.coerce.number().int().refine((v) => [15, 30, 60].includes(v), 'Use 15, 30 or 60 minutes').optional(),
    durationMinutes: z.coerce.number().int().min(30).max(240).optional(),
    advanceDays: z.coerce.number().int().min(0).max(30).optional(),
    minNoticeMinutes: z.coerce.number().int().min(0).max(720).optional(),
    autoConfirm: z.boolean().optional(),
}).strict();

export const createDiningAdminRouter = ({ service = tableBookingService } = {}) => {
    const r = express.Router();
    r.get('/dining/restaurants/:id/floor', need('dining'), asyncHandler(async (req, res) => send(res, 'Floor fetched', await service.adminFloor(req.params.id))));
    r.put('/dining/restaurants/:id/floor', need('dining', 'write'), asyncHandler(async (req, res) => {
        const b = parse(floorBody, req.body);
        const before = await service.adminFloor(req.params.id);
        const out = await service.saveFloor(req.params.id, b.tables);
        await recordAudit(req, 'dining.floor', { entity: 'restaurant', entityId: req.params.id, before: before.tables, after: out.tables });
        send(res, 'Floor saved', out);
    }));
    r.patch('/dining/restaurants/:id/booking-settings', need('dining', 'write'), asyncHandler(async (req, res) => {
        const b = parse(settingsBody, req.body);
        if (!Object.keys(b).length) throw ApiError.badRequest('Nothing to update');
        const out = await service.saveSettings(req.params.id, b);
        await recordAudit(req, 'dining.bookingSettings', { entity: 'restaurant', entityId: req.params.id, after: b });
        send(res, 'Saved', out);
    }));
    r.get('/dining/bookings', need('dining'), asyncHandler(async (req, res) => send(res, 'Bookings fetched', await service.adminBookings({ restaurantId: str(req.query.restaurantId, 24), date: str(req.query.date, 10), status: str(req.query.status, 12) }))));
    return r;
};
