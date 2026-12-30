/** The words the customer, restaurant and rider see for an order moving. One table so a socket toast and a push say the same. */
const CUSTOMER = {
    confirmed: ['Order confirmed', 'The restaurant accepted your order.'],
    preparing: ['Preparing your order', 'The kitchen has started on your food.'],
    ready_for_pickup: ['Your order is ready', 'Your food is packed and waiting for the rider.'],
    reached_pickup: ['Rider at the restaurant', 'Your rider has reached the restaurant.'],
    picked_up: ['Out for delivery', 'Your rider has picked up your order.'],
    reached_drop: ['Your rider has arrived', 'Your rider is at your door.'],
    delivered: ['Order delivered', 'Enjoy your meal!'],
    cancelled_by_user: ['Order cancelled', 'Your order was cancelled.'],
    cancelled_by_restaurant: ['Order cancelled', 'The restaurant could not take your order.'],
    cancelled_by_admin: ['Order cancelled', 'Your order was cancelled.'],
};

/** The same steps for a grocery order: there is a store and a parcel, not a kitchen and a meal. */
const GROCERY = {
    ...CUSTOMER,
    confirmed: ['Order confirmed', 'The store accepted your order.'],
    preparing: ['Packing your order', 'The store is packing your items.'],
    ready_for_pickup: ['Your order is packed', 'Your order is packed and waiting for the rider.'],
    reached_pickup: ['Rider at the store', 'Your rider has reached the store.'],
    delivered: ['Order delivered', 'Thank you for shopping with Apnazo.'],
    cancelled_by_restaurant: ['Order cancelled', 'The store could not take your order.'],
};

export const isCancelledStatus = (s) => String(s).startsWith('cancelled_by_');

/** { title, message } for the customer, or null when that status is not worth telling them about. */
export const customerCopy = (status, { orderId = '', reason = '', vertical = 'food' } = {}) => {
    const row = (vertical === 'qc' ? GROCERY : CUSTOMER)[status];
    if (!row) return null;
    const message = isCancelledStatus(status) && reason ? `${row[1]} Reason: ${reason}` : row[1];
    return { title: orderId ? `${row[0]} (#${orderId})` : row[0], message };
};

export const restaurantCancelCopy = (orderId, byUser) => ({
    title: 'Order cancelled',
    message: byUser ? `Order #${orderId} was cancelled by the customer.` : `Order #${orderId} was cancelled.`,
});

export const riderCancelCopy = (orderId) => ({ title: 'Order cancelled', message: `Order #${orderId} was cancelled. You do not need to deliver it.` });
