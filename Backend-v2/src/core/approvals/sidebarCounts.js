import { can } from '../identity/permissions.js';
import { PayoutRequest } from '../wallet/payout.js';
import { SupportTicket } from '../support/tickets.js';
import { TdsDeclaration } from '../finance/tds.js';

/**
 * What is waiting for an admin in one business (Food or Quick Commerce), for the numbers beside the sidebar entries.
 *
 * Each count uses the same filter as the screen its entry opens, so the number and the list agree: a change to a live store, dish, category
 * or zone waits exactly like a new one. Only the sections this admin may open are counted (the rest are 0), inside their zones.
 *
 * @param {object} p
 * @param {object} p.admin                 req.admin
 * @param {Array|null} p.zones             zone ids a sub-admin is limited to, null = all (adminGuard.zoneScope)
 * @param {object} p.models                { Seller, Item, Addon, Category, Zone, Order, Partner, HelpRequest, ContactMessage, SafetyReport }
 * @param {string} p.reviewField           where the store keeps its waiting change ('outletReview' | 'storeReview')
 * @param {object} [p.sellerFilter]        narrows the stores (Quick Commerce: one store type)
 */
export const sidebarCounts = async ({ admin, zones, models: m, reviewField, sellerFilter = {} }) => {
    const want = (resource) => can(admin, resource, 'read');
    const count = (allowed, fn) => (allowed ? fn() : 0);
    const z = zones ? { zoneId: { $in: zones } } : {};
    const sellers = { ...sellerFilter, ...z, deletedAt: null };
    // Dishes and orders hang off a store: narrowed by its id only when there is something to narrow by.
    const ids = zones || Object.keys(sellerFilter).length ? await m.Seller.distinct('_id', { ...sellerFilter, ...z }) : null;
    const ofStores = ids ? { restaurantId: { $in: ids } } : {};
    const waiting = { $or: [{ approvalStatus: 'pending' }, { 'pendingEdit.status': 'pending' }] }; // new, or a change to a live one
    const created = { ...z, ...(Object.keys(sellerFilter).length ? ofStores : {}), orderStatus: 'created' };
    // Food and Quick Commerce keep their withdrawals in one collection: only this business's owners are counted.
    const payouts = async (ownerType, Owner) => {
        const owners = await PayoutRequest.distinct('ownerId', { ownerType, status: 'pending' });
        return owners.length ? PayoutRequest.countDocuments({ ownerType, status: 'pending', ownerId: { $in: await Owner.distinct('_id', { _id: { $in: owners } }) } }) : 0;
    };

    const jobs = {
        // The approval queue lists dishes and add-ons together, so the badge counts both.
        foodApprovals: count(want('foods'), async () => {
            const [items, addons] = await Promise.all([m.Item.countDocuments({ ...ofStores, ...waiting }), m.Addon.countDocuments({ ...ofStores, approvalStatus: 'pending', isDeleted: { $ne: true } })]);
            return items + addons;
        }),
        categoryApprovals: count(want('categories'), () => m.Category.countDocuments(waiting)),
        zoneApprovals: count(want('zones'), () => m.Zone.countDocuments(waiting)),
        restaurants: count(want('restaurants'), () => m.Seller.countDocuments({ ...sellers, status: 'pending' })),
        storeChanges: count(want('restaurants'), () => m.Seller.countDocuments({ ...sellers, [`${reviewField}.status`]: 'pending' })),
        documentReviews: count(want('restaurants'), () => m.Seller.countDocuments({ ...sellers, 'documentReview.status': 'pending' })),
        restaurantComplaints: count(want('restaurants'), () => SupportTicket.countDocuments({ ownerType: { $ne: 'DELIVERY_PARTNER' }, category: /restaurant|complaint/i, status: 'open' })),
        orders: count(want('orders'), () => m.Order.countDocuments(created)),
        offlinePayments: count(want('orders'), () => m.Order.countDocuments({ ...created, 'payment.method': 'cash' })),
        deliveryPartners: count(want('delivery'), () => m.Partner.countDocuments({ status: 'pending', deletedAt: null })),
        emergencyHelp: count(want('delivery'), () => m.HelpRequest.countDocuments({ ...z, status: { $in: ['open', 'in_progress'] } })),
        deliverySupportTickets: count(want('support'), () => SupportTicket.countDocuments({ ownerType: 'DELIVERY_PARTNER', status: 'open' })),
        userSupportTickets: count(want('support'), () => SupportTicket.countDocuments({ ownerType: { $ne: 'DELIVERY_PARTNER' }, status: 'open' })),
        enquiries: count(want('support'), () => m.ContactMessage.countDocuments({ status: 'new' })),
        safetyReports: count(want('support'), () => m.SafetyReport.countDocuments({ status: 'open' })),
        deliveryWithdrawals: count(want('wallet'), () => payouts('DELIVERY_PARTNER', m.Partner)),
        restaurantWithdrawals: count(want('wallet'), () => payouts('RESTAURANT', m.Seller)),
        // The finance pages are the whole company's and refuse a zone-limited admin.
        tdsDeclarations: count(want('finance') && !zones, () => TdsDeclaration.countDocuments({ status: 'pending' })),
    };
    const values = await Promise.all(Object.values(jobs));
    const counts = Object.fromEntries(Object.keys(jobs).map((k, i) => [k, values[i]]));
    return { ...counts, foods: counts.foodApprovals };
};
