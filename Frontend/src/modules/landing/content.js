// The built-in content of the public site, one object per page. Plain data only: Master > Website edits any of it, and what
// is saved there is laid over this (siteContent.js). The services and partner cards live in services.js.
// Lists of pairs are [title, text] or [icon name (siteIcons.jsx), text]. No numbers, no cities, by request.
import { PARTNERS, SERVICES } from './services'

export const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Kaushan+Script&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'

const PHOTO = '/landing/photos/'
const on = (...ids) => ids.map((id) => ({ id, on: true }))

/** The home page, and the header and footer that every public page shares. */
const landing = {
  title: 'Apnazo · Life. Simplified.',
  // live: false = the hero says "Launching Soon" and every store button is a badge, not a link. True on launch day.
  // Android listings, from the applicationId in each app's android/app/build.gradle
  app: {
    live: false,
    user: 'https://play.google.com/store/apps/details?id=com.apnazo.user',
    rider: 'https://play.google.com/store/apps/details?id=com.apnazo.rider',
    partner: 'https://play.google.com/store/apps/details?id=com.apnazo.partner',
  },
  // the order on the page; `on: false` takes a section off the site, and its links with it
  sections: on('newyear', 'hero', 'index', 'services', 'track', 'how', 'partners', 'things', 'why', 'faq', 'closing'),
  nav: {
    services: 'Our services', how: 'How it works', why: 'Why Apnazo', partner: 'Partner with us', login: 'Partner login', join: 'Join us', signin: 'Already a partner? Sign in',
    links: [
      { icon: 'Store', title: 'Restaurants and stores', body: 'Sell your food or groceries on Apnazo', to: '/restaurant-partner' },
      { icon: 'Bike', title: 'Delivery partners', body: 'Earn on your own schedule', to: '/delivery-partner' },
    ],
  },
  newyear: {
    from: 'Apnazo wishes you a', title: 'Happy', accent: 'New Year 2027',
    body: 'May the New Year bring happiness, health, prosperity, and countless reasons to shop, order, and celebrate with Apnazo.',
  },
  hero: {
    title: 'Life.', accent: 'Simplified.', sub: 'Your one super app for everyday life',
    lead: 'Food, groceries, shopping, rides, hotels, home services, health, education and rentals. Many businesses, one app.',
    launch: { on: true, icon: 'Rocket', title: 'Launching', accent: 'Soon', note: 'For a smarter, easier and happier life' },
    button: ['Explore services', '/#services'], button2: ['Partner with us', '/#partners'],
    image: `${PHOTO}hero-family.webp`, ring: true,
  },
  index: { title: 'One app. Every service.', lead: 'One login, your saved addresses and your reward points, across everything you need in a day.' },
  services: SERVICES,
  track: {
    title: 'See it move, all the way to you',
    lead: 'A meal, a grocery bag, a shopping parcel or a cab: it stays on your screen from the first tap to your door. Once it is on the road, you see it move on the map in real time.',
    steps: [
      ['Booked', 'Your order, ride or visit is in'],
      ['Accepted', 'The partner has confirmed it'],
      ['Getting ready', 'Someone is assigned to you'],
      ['On the way', 'Moving on the map now'],
      ['Arriving', 'Almost there'],
      ['Done', 'Rate it in a tap'],
    ],
  },
  how: {
    title: 'Three steps, whatever you need',
    steps: [
      { icon: 'LayoutGrid', title: 'Choose a service', body: 'Food, groceries, a cab, a repair: open the one you need' },
      { icon: 'Wallet', title: 'Book it your way', body: 'Pick the details, apply a coupon, then pay online or in cash' },
      { icon: 'Bike', title: 'Follow it live', body: 'Watch it on the map, get updates, and rate it when it is done' },
    ],
  },
  partners: { title: 'Be a part of Apnazo', lead: 'Grow together. Deliver more. Every partner gets a panel made for their kind of work.', go: 'Join now', items: PARTNERS },
  things: {
    title: 'The same comforts in every service',
    items: [
      { icon: 'MapPin', title: 'Saved addresses', body: 'Save home, work and more once. Use them for dinner, a cab or a plumber.' },
      { icon: 'TicketPercent', title: 'Coupons and offers', body: 'Pick an offer and see the new total before you confirm.' },
      { icon: 'Wallet', title: 'Pay the way you like', body: 'Pay online, use your reward points, or keep cash ready and pay in person.' },
      { icon: 'Heart', title: 'Rate and save favourites', body: 'Rate every order and visit, and keep the ones you love close.' },
      { icon: 'RotateCcw', title: 'Book again', body: 'Your history stays in one place, ready to repeat.' },
      { icon: 'LifeBuoy', title: 'Help when something goes wrong', body: 'Raise a ticket from the order or booking and follow it until it is sorted.' },
    ],
  },
  why: {
    title: 'Why Apnazo?', sub: 'A better, smarter way to live',
    points: ['One app for all your needs', 'See every order, ride and booking live', 'Earn reward points as you order', 'Local businesses, verified by our team'],
    visionTitle: 'Our vision', vision: 'To become India’s most loved super app, bringing convenience, connectivity and care to every home.', script: 'Together, let’s build a smarter India!',
    values: [['Rocket', 'Innovative solutions'], ['ShieldCheck', 'Secure and reliable'], ['HeartHandshake', 'Customer first'], ['Sprout', 'Growth together']],
    tagline: 'Life. Simplified.',
  },
  faq: { title: 'Good to know', lead: 'Something else on your mind? The Support page has more answers and a way to reach us.', button: ['Visit Support', '/support'], items: [
    ['What is Apnazo?', 'Apnazo is a super app: many services and many local businesses in one place. Food, groceries, shopping, rides, hotels, home and spiritual services, health, education and property rental, with one account for all of them.'],
    ['Which services can I use in my area?', 'We start with food delivery and quick commerce. The other services open one after another, and the app shows what is available at your address.'],
    ['Do I need a separate account for each service?', 'No. You sign in once with your phone number. Your addresses, reward points and history work across the app.'],
    ['How do I pay?', 'Pay online, or choose cash where it is offered. Reward points can be used at checkout. You can apply a coupon before you confirm.'],
    ['How can my business join?', 'Open “Be a part of Apnazo” on this page and choose what you do. Restaurants and grocery stores can register online today, and riders sign up in the rider app. For the services that are coming soon, write to us from the Support page.'],
    ['What if something goes wrong?', 'Raise a ticket from the order or booking in the app, or visit the Support page. Our team will pick it up from there.'],
  ] },
  closing: { title: 'One app for the whole day', body: 'Breakfast, the ride to work, the plumber at noon and dinner at eight. Apnazo keeps it all in one place.', image: `${PHOTO}svc-rider.webp` },
  footer: {
    lead: 'Your one super app for everyday life. Many services, many local businesses, one account.', badge: true,
    showServices: true, servicesTitle: 'Services',
    columns: [
      { title: 'Partners', links: [['Restaurants and stores', '/restaurant-partner'], ['Delivery partners', '/delivery-partner'], ['Partner sign in', '/partner']] },
      { title: 'Apnazo', links: [['Why Apnazo', '/#why'], ['How it works', '/#how'], ['Questions', '/#faq'], ['Support', '/support'], ['Terms', '/terms'], ['Privacy', '/privacy']] },
    ],
    copyright: 'Apnazo', tagline: 'Life. Simplified.',
  },
}

/**
 * The Partner Hub (/partner): what kind of partner are you? The answer opens that sign-in in a new tab.
 * `module`: the module a card belongs to (Master > Feature flags); a switched-off module offers no sign-up.
 *
 * The Medical (pharmacy) card is not offered on the public page: the payment gateway's review asked for no medicine/pharmacy
 * content on the website. The medical sign-up itself still exists (PARTNER_TYPES.medical) for invited pharmacies.
 */
const partner = {
  title: 'Apnazo Partner Hub',
  sections: on('hero', 'choose', 'steps', 'perks', 'outlets'),
  hero: {
    tag: 'Partner Hub', title: 'Grow your business with', accent: 'Apnazo',
    lead: 'Reach customers nearby and manage orders, menu or stock, offers and payouts, all from one panel.',
    button: 'Join as a partner', already: 'Already a partner?', image: `${PHOTO}hub-chef.webp`, image2: `${PHOTO}hub-store.webp`,
    card: { on: true, icon: 'BellRing', title: 'New order', note: 'Alerts the moment it comes in' },
  },
  choose: {
    title: 'What do you run?', lead: 'Pick your business to register or sign in with your phone number.',
    cards: [
      { module: 'food', art: 'pot_of_food', name: 'Food and restaurant', body: 'Restaurants of every size. Manage your menu, offers, table bookings and orders.', image: `${PHOTO}hub-restaurant.webp`, note: 'Free to register', button: 'Get started', login: 'Restaurant login', to: '/food/restaurant/login' },
      { module: 'qc', art: 'shopping_cart', name: 'Quick commerce', body: 'Grocery stores and supermarkets. Manage products, stock and orders, delivered in minutes.', image: `${PHOTO}hub-store.webp`, note: 'Free to register', button: 'Get started', login: 'Store login', to: '/partner/login/store' },
      ...PARTNERS.filter((p) => p.soon),
    ],
  },
  steps: {
    title: 'From sign-up to going live',
    steps: [
      { icon: 'MousePointerClick', title: 'Select your business', body: 'Pick what you run' },
      { icon: 'FileText', title: 'Submit documents', body: 'PAN, bank, FSSAI or GST' },
      { icon: 'BadgeCheck', title: 'Get verified', body: 'Our team checks your details' },
      { icon: 'Rocket', title: 'Go live', body: 'Start taking orders' },
    ],
  },
  perks: {
    title: 'What you get',
    items: [
      { icon: 'BellRing', title: 'Live order alerts', body: 'With sound, on the web and in the app.' },
      { icon: 'TicketPercent', title: 'Offers and coupons', body: 'Combos, buy one get one and freebies, set by you.' },
      { icon: 'BarChart3', title: 'Sales reports', body: 'See your daily earnings and what sells best.' },
      { icon: 'Landmark', title: 'Bank payouts', body: 'Withdraw your earnings to your bank account.' },
    ],
  },
  outlets: {
    title: 'Run more than one outlet?',
    body: 'Add every outlet to the same account and switch between them from the panel, with each one’s live orders in view.',
    button: ['See the partner panel', '/restaurant-partner'],
  },
}

const PAGE = () => on('hero', 'audience', 'steps', 'features', 'faq', 'closing')

/** /restaurant-partner */
const restaurant = {
  title: 'Apnazo for restaurants and stores · Apnazo',
  sections: PAGE(),
  hero: {
    kicker: 'For restaurants and stores', title: 'Bring your kitchen or your store to customers nearby',
    lead: 'List your menu or your shelves on Apnazo, take orders from people around you, and run it all from one partner panel: menu, offers, timings, orders and earnings.',
    button: ['Register your business', '/partner'], appButton: true,
    panelTitle: 'One partner panel', panelNote: 'For every Apnazo service',
    tiles: [
      { img: `${PHOTO}hub-restaurant.webp`, icon: 'UtensilsCrossed', name: 'Food & Restaurants', note: 'Delivery and dining' },
      { img: `${PHOTO}hub-store.webp`, icon: 'ShoppingBasket', name: 'Quick Commerce', note: 'Daily needs in minutes' },
      { img: `${PHOTO}mod-taxi.webp`, icon: 'CarTaxiFront', name: 'Rides', note: 'Coming soon' },
      { img: `${PHOTO}mod-hotel.webp`, icon: 'Hotel', name: 'Hotels', note: 'Coming soon' },
    ],
    chip: ['Free to register', 'Go live in four steps'],
  },
  audience: {
    kicker: 'Who it is for', title: 'Made for kitchens and stores of every size',
    items: [
      { icon: 'Store', title: 'Restaurants', body: 'Delivering cooked food, from a single outlet to several.', image: `${PHOTO}hub-restaurant.webp` },
      { icon: 'Store', title: 'Grocery & Supermarkets', body: 'Quick commerce: fruit, vegetables, dairy and daily essentials, delivered in minutes.', image: `${PHOTO}hub-store.webp` },
    ],
  },
  steps: {
    kicker: 'Getting started', title: 'From sign-up to your first order',
    steps: [
      { icon: 'UserPlus', title: 'Register', body: 'Choose restaurant or store and sign up with your phone number.' },
      { icon: 'FileText', title: 'Add your details', body: 'Business details, address, FSSAI and GST, PAN and your bank account.' },
      { icon: 'BadgeCheck', title: 'Get reviewed', body: 'Our team checks your application. You can follow its status any time.' },
      { icon: 'Rocket', title: 'Go live', body: 'Set your menu or catalogue and timings, then start accepting orders.' },
    ],
  },
  features: {
    kicker: 'The partner panel', title: 'Everything you need to run it',
    items: [
      { icon: 'UtensilsCrossed', title: 'Menu and prices you control', body: 'Categories, items, prices and stock. Switch an item off the moment it runs out.' },
      { icon: 'Tag', title: 'Offers your way', body: 'Coupons, combos, buy one get one and freebies, set up by you.' },
      { icon: 'Clock', title: 'Timings and delivery radius', body: 'Set your opening hours, day slots and how far you deliver.' },
      { icon: 'ListChecks', title: 'A live order screen', body: 'New orders come in with a sound. Accept, prepare and hand over to the rider.' },
      { icon: 'Star', title: 'Ratings and reviews', body: 'See what customers say about you and every dish.' },
      { icon: 'Wallet', title: 'Earnings and reports', body: 'Track earnings, download reports and withdraw to your bank account.' },
    ],
  },
  faq: {
    kicker: 'Questions', title: 'Before you sign up', lead: 'Anything else? Reach our team from the Support page.', button: ['Visit Support', '/support'],
    items: [
      ['Who can partner with Apnazo?', 'Restaurants that deliver food, and grocery stores and supermarkets that sell daily essentials on Quick.'],
      ['What documents do I need?', 'Keep your FSSAI licence, GST details, PAN and bank account details handy. The form tells you exactly what to upload.'],
      ['How long does approval take?', 'Once you submit, our team reviews your application. You can check its status any time from the partner page.'],
      ['How do I manage orders?', 'Use the partner panel on the web or the Apnazo partner app to accept orders, update your menu and track earnings.'],
    ],
  },
  closing: {
    kicker: 'Start selling', title: 'Ready to take orders?', accent: 'Grow with Apnazo.', body: 'Register your restaurant or store and our team will take it from there.',
    chips: ['Free to register', 'Live order alerts', 'Payouts to your bank'], image: `${PHOTO}hub-restaurant.webp`, image2: `${PHOTO}hub-store.webp`,
  },
}

/** /delivery-partner */
const delivery = {
  title: 'Deliver with Apnazo · Apnazo',
  sections: PAGE(),
  hero: {
    kicker: 'For delivery partners', title: 'Deliver with Apnazo, on your own schedule',
    lead: 'Pick up meals from restaurants and groceries from stores, and bring them to customers nearby. Go online when it suits you, and see every order, trip and payout in the rider app.',
    button: ['', ''], appButton: true,
  },
  audience: {
    kicker: 'Who it is for', title: 'Ride with us if you have a vehicle and some time',
    items: [
      { icon: 'Bike', title: 'Anyone with a two-wheeler', body: 'Choose your vehicle when you sign up and deliver around your area.', image: '' },
      { icon: 'Bike', title: 'Full time or a few hours', body: 'There are no fixed shifts. Go online when you want to take orders.', image: '' },
    ],
  },
  steps: {
    kicker: 'Getting started', title: 'Four steps to your first delivery',
    steps: [
      { icon: 'Smartphone', title: 'Download the app', body: 'Get the Apnazo rider app from Google Play.' },
      { icon: 'UserPlus', title: 'Sign up', body: 'Verify your phone number and fill in your details.' },
      { icon: 'FileText', title: 'Add documents', body: 'Aadhaar, driving licence, vehicle RC, PAN and your bank account.' },
      { icon: 'Power', title: 'Go online', body: 'Once you are verified, switch online and start accepting orders.' },
    ],
  },
  features: {
    kicker: 'The rider app', title: 'Built for the road',
    items: [
      { icon: 'Power', title: 'Online when you want', body: 'One switch to start or stop taking orders. No fixed shifts.' },
      { icon: 'Navigation', title: 'Directions to every stop', body: 'Pickup and drop addresses with the route on the map.' },
      { icon: 'Wallet', title: 'Wallet and withdrawals', body: 'See what each trip earned and withdraw to your bank account.' },
      { icon: 'Gift', title: 'Incentives and referrals', body: 'Check running incentives and invite friends to ride.' },
      { icon: 'History', title: 'Trip history', body: 'Every delivery you have made, with its details.' },
      { icon: 'LifeBuoy', title: 'Help inside the app', body: 'Reach support from the app whenever you are stuck.' },
    ],
  },
  faq: {
    kicker: 'Questions', title: 'Before you sign up', lead: 'Anything else? Reach our team from the Support page.', button: ['Visit Support', '/support'],
    items: [
      ['What do I need to start?', 'A smartphone, a vehicle, and your Aadhaar, driving licence, vehicle RC, PAN and bank account details.'],
      ['Do I have fixed hours?', 'No. Switch online in the app when you want to take orders, and offline when you are done.'],
      ['How do I get paid?', 'Your earnings show up in the wallet in the rider app, and you can withdraw them to your bank account.'],
      ['How long does verification take?', 'After you upload your documents, our team verifies them. The app shows your status until you are approved.'],
    ],
  },
  closing: {
    kicker: 'Start riding', title: 'Ready to ride?', accent: 'Start earning nearby.', body: 'Download the rider app and sign up in a few minutes.',
    chips: ['Your own hours', 'Wallet and withdrawals', 'Help in the app'], image: `${PHOTO}hero-food.webp`, image2: `${PHOTO}mod-quick.webp`,
  },
}

export const DEFAULTS = { landing, partner, restaurant, delivery }

export const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
