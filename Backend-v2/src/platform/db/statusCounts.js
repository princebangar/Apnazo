/**
 * How many partners match `filter`, by status, in ONE round trip to the database (it used to be one count per status).
 * offline: approved, but not taking orders.
 */
export const statusCounts = async (Model, filter) => {
    const q = Model.find(filter);
    q.cast(Model); // aggregate() does not turn id strings into ids; find() does
    const is = (status, more = []) => ({ $sum: { $cond: [{ $and: [{ $eq: ['$status', status] }, ...more] }, 1, 0] } });
    const [row] = await Model.aggregate([
        { $match: q.getFilter() },
        { $group: { _id: null, approved: is('approved'), pending: is('pending'), rejected: is('rejected'), offline: is('approved', [{ $eq: ['$isAcceptingOrders', false] }]) } },
    ]);
    const { approved = 0, pending = 0, rejected = 0, offline = 0 } = row || {};
    return { approved, pending, rejected, offline };
};
