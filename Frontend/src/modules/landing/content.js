// Copy and data for the public site (home, restaurant partner, delivery partner). The services live in services.js.
// No numbers, no cities, by request.

// Android listings, from the applicationId in each app's android/app/build.gradle
// The apps are not on Google Play yet: the hero says "Launching Soon" and every store button links nowhere.
// Set to true on launch day: the hero note goes and the buttons turn into links to the URLs below.
export const APP_LIVE = false
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.apnazo.user'
export const RIDER_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.apnazo.rider'
export const PARTNER_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.apnazo.partner'


export const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Kaushan+Script&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'

export const TRACK_STEPS = [
  ['Booked', 'Your order, ride or visit is in'],
  ['Accepted', 'The partner has confirmed it'],
  ['Getting ready', 'Someone is assigned to you'],
  ['On the way', 'Moving on the map now'],
  ['Arriving', 'Almost there'],
  ['Done', 'Rate it in a tap'],
]

// What every service shares
export const THINGS = [
  { key: 'addr', title: 'Saved addresses', body: 'Save home, work and more once. Use them for dinner, a cab or a plumber.' },
  { key: 'coupon', title: 'Coupons and offers', body: 'Pick an offer and see the new total before you confirm.' },
  { key: 'pay', title: 'Pay the way you like', body: 'Pay online, use your reward points, or keep cash ready and pay in person.' },
  { key: 'rate', title: 'Rate and save favourites', body: 'Rate every order and visit, and keep the ones you love close.' },
  { key: 'again', title: 'Book again', body: 'Your history stays in one place, ready to repeat.' },
  { key: 'help', title: 'Help when something goes wrong', body: 'Raise a ticket from the order or booking and follow it until it is sorted.' },
]

export const STOPS = [
  ['Choose a service', 'Food, groceries, a cab, a repair: open the one you need'],
  ['Book it your way', 'Pick the details, apply a coupon, then pay online or in cash'],
  ['Follow it live', 'Watch it on the map, get updates, and rate it when it is done'],
]

export const HOME_FAQ = [
  ['What is Apnazo?', 'Apnazo is a super app: many services and many local businesses in one place. Food, groceries, shopping, rides, hotels, home and spiritual services, health, education and property rental, with one account for all of them.'],
  ['Which services can I use in my area?', 'We start with food delivery and quick commerce. The other services open one after another, and the app shows what is available at your address.'],
  ['Do I need a separate account for each service?', 'No. You sign in once with your phone number. Your addresses, reward points and history work across the app.'],
  ['How do I pay?', 'Pay online, or choose cash where it is offered. Reward points can be used at checkout. You can apply a coupon before you confirm.'],
  ['How can my business join?', 'Open “Be a part of Apnazo” on this page and choose what you do. Restaurants and grocery stores can register online today, and riders sign up in the rider app. For the services that are coming soon, write to us from the Support page.'],
  ['What if something goes wrong?', 'Raise a ticket from the order or booking in the app, or visit the Support page. Our team will pick it up from there.'],
]

export const PARTNER_PAGES = {
  restaurant: {
    path: '/restaurant-partner',
    title: 'Apnazo for restaurants and stores',
    kicker: 'For restaurants and stores',
    headline: 'Bring your kitchen or your store to customers nearby',
    lead: 'List your menu or your shelves on Apnazo, take orders from people around you, and run it all from one partner panel: menu, offers, timings, orders and earnings.',
    primary: { label: 'Register your business', to: '/partner' },
    secondary: { label: 'Get the partner app', href: PARTNER_PLAY_URL },
    audience: [
      ['Restaurants', 'Delivering cooked food, from a single outlet to several.'],
      ['Grocery & Supermarkets', 'Quick commerce: fruit, vegetables, dairy and daily essentials, delivered in minutes.'],
    ],
    stepsTitle: 'From sign-up to your first order',
    steps: [
      ['Register', 'Choose restaurant or store and sign up with your phone number.'],
      ['Add your details', 'Business details, address, FSSAI and GST, PAN and your bank account.'],
      ['Get reviewed', 'Our team checks your application. You can follow its status any time.'],
      ['Go live', 'Set your menu or catalogue and timings, then start accepting orders.'],
    ],
    featuresTitle: 'Everything you need to run it',
    features: [
      ['menu', 'Menu and prices you control', 'Categories, items, prices and stock. Switch an item off the moment it runs out.'],
      ['offers', 'Offers your way', 'Coupons, combos, buy one get one and freebies, set up by you.'],
      ['clock', 'Timings and delivery radius', 'Set your opening hours, day slots and how far you deliver.'],
      ['orders', 'A live order screen', 'New orders come in with a sound. Accept, prepare and hand over to the rider.'],
      ['star', 'Ratings and reviews', 'See what customers say about you and every dish.'],
      ['wallet', 'Earnings and reports', 'Track earnings, download reports and withdraw to your bank account.'],
    ],
    faq: [
      ['Who can partner with Apnazo?', 'Restaurants that deliver food, and grocery stores and supermarkets that sell daily essentials on Quick.'],
      ['What documents do I need?', 'Keep your FSSAI licence, GST details, PAN and bank account details handy. The form tells you exactly what to upload.'],
      ['How long does approval take?', 'Once you submit, our team reviews your application. You can check its status any time from the partner page.'],
      ['How do I manage orders?', 'Use the partner panel on the web or the Apnazo partner app to accept orders, update your menu and track earnings.'],
    ],
  },
  delivery: {
    path: '/delivery-partner',
    title: 'Deliver with Apnazo',
    kicker: 'For delivery partners',
    headline: 'Deliver with Apnazo, on your own schedule',
    lead: 'Pick up meals from restaurants and groceries from stores, and bring them to customers nearby. Go online when it suits you, and see every order, trip and payout in the rider app.',
    primary: { label: 'Get the rider app', href: RIDER_PLAY_URL },
    secondary: null,
    audience: [
      ['Anyone with a two-wheeler', 'Choose your vehicle when you sign up and deliver around your area.'],
      ['Full time or a few hours', 'There are no fixed shifts. Go online when you want to take orders.'],
    ],
    stepsTitle: 'Four steps to your first delivery',
    steps: [
      ['Download the app', 'Get the Apnazo rider app from Google Play.'],
      ['Sign up', 'Verify your phone number and fill in your details.'],
      ['Add documents', 'Aadhaar, driving licence, vehicle RC, PAN and your bank account.'],
      ['Go online', 'Once you are verified, switch online and start accepting orders.'],
    ],
    featuresTitle: 'Built for the road',
    features: [
      ['power', 'Online when you want', 'One switch to start or stop taking orders. No fixed shifts.'],
      ['route', 'Directions to every stop', 'Pickup and drop addresses with the route on the map.'],
      ['wallet', 'Wallet and withdrawals', 'See what each trip earned and withdraw to your bank account.'],
      ['gift', 'Incentives and referrals', 'Check running incentives and invite friends to ride.'],
      ['history', 'Trip history', 'Every delivery you have made, with its details.'],
      ['help', 'Help inside the app', 'Reach support from the app whenever you are stuck.'],
    ],
    faq: [
      ['What do I need to start?', 'A smartphone, a vehicle, and your Aadhaar, driving licence, vehicle RC, PAN and bank account details.'],
      ['Do I have fixed hours?', 'No. Switch online in the app when you want to take orders, and offline when you are done.'],
      ['How do I get paid?', 'Your earnings show up in the wallet in the rider app, and you can withdraw them to your bank account.'],
      ['How long does verification take?', 'After you upload your documents, our team verifies them. The app shows your status until you are approved.'],
    ],
  },
}

export const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
