// The modules of the scope of work (SOW): one entry = one tile, one line in the menu and one full section.
// This is the built-in content: Master > Website > Landing Page changes any of it without a build (siteContent.js).
// `soon: true` marks a module that is not open yet. `art` is the 3D icon in public/landing/icons, or an uploaded picture.
// `tile` is the colour of its tile, `tone` of its section, `widget` the small app card over the photo.
// No prices, numbers or cities, by request. No medicine or pharmacy content: the payment gateway's review asked for that.

const P = '/landing/photos/'
// the 3D icons that come with the site, in the order the editor shows them
export const ART = [
  'pot_of_food', 'shopping_cart', 'convenience_store', 'shopping_bags', 'motor_scooter', 'auto_rickshaw', 'taxi', 'hotel', 'house_with_garden',
  'toolbox', 'diya_lamp', 'stethoscope', 'graduation_cap', 'money_bag', 'label', 'bell', 'bar_chart',
]

/** An uploaded picture at the width it is shown (the server makes the smaller WebP copy); any other path as it is. */
export const pic = (src, width) => (typeof src === 'string' && /\/files\/public\//.test(src) && !src.includes('?') ? `${src}?w=${width}` : src || '')

/** A 3D icon by name, or an uploaded one by its link. */
export const iconSrc = (art) => (/[/:]/.test(art || '') ? pic(art, 240) : `/landing/icons/${art || 'label'}.webp`)

export const SERVICES = [
  {
    key: 'food', tile: 'orange', art: 'pot_of_food', nav: 'Food', name: 'Food delivery', line: 'Restaurants near you', icon: 'UtensilsCrossed', tone: 'orange', band: 'plain',
    title: 'Your favourite restaurants, at your door while it is hot',
    body: 'Open a restaurant’s full menu, pick your dishes, add a coupon and order. You see the kitchen accept it, the rider collect it and the route to your home.',
    img: `${P}svc-food.webp`, img2: `${P}svc-kitchen-s.webp`,
    covers: [['UtensilsCrossed', 'Full restaurant menus'], ['BadgePercent', 'Offers, combos and coupons'], ['CalendarCheck', 'Dining table booking'], ['Navigation', 'Rider live on the map'], ['Leaf', 'Veg and non-veg marked'], ['SlidersHorizontal', 'Add-ons, your way']],
    widget: { icon: 'Bike', title: 'Rider on the way', sub: 'Chicken biryani, butter naan', steps: ['Accepted', 'Prepared', 'Picked up'], at: 2 },
    roles: [
      ['Users', 'You', 'Choose, pay online or in cash, and follow the order till the doorbell rings.'],
      ['Store', 'The restaurant', 'Runs its own menu, prices, offers and timings, and accepts each order live.'],
      ['Bike', 'The delivery partner', 'Gets pickup and drop on the map, delivers it hot and earns on every trip.'],
    ],
    cta: ['List your restaurant', '/restaurant-partner'],
  },
  {
    key: 'quick', tile: 'green', art: 'shopping_cart', nav: 'Quick', name: 'Quick commerce', line: 'Groceries in minutes', icon: 'ShoppingBasket', tone: 'green', band: 'mint',
    title: 'Groceries and daily needs, home in minutes',
    body: 'Milk finished before the morning tea? Fill a basket from a store close to you. It is packed right away and a rider brings it straight over.',
    img: `${P}svc-grocery.webp`, img2: `${P}hero-quick-s.webp`,
    covers: [['Carrot', 'Fruit and vegetables'], ['Milk', 'Milk, bread and eggs'], ['CakeSlice', 'Snacks and drinks'], ['SprayCan', 'Cleaning and home basics'], ['Wheat', 'Rice, flour and pulses'], ['Fish', 'Meat, chicken and fish']],
    widget: { icon: 'ShoppingBasket', title: 'Your basket', sub: 'From the store nearby', items: [['Milk', `${P}item-milk.webp`], ['Fruit', `${P}item-fruit.webp`], ['Eggs', `${P}item-eggs.webp`], ['Tomato', `${P}item-tomatoes.webp`]] },
    roles: [
      ['Users', 'You', 'Search or browse by category, fill the basket and check out in a few taps.'],
      ['Store', 'The store', 'Keeps stock and prices up to date, packs the order as soon as it comes in.'],
      ['Bike', 'The delivery partner', 'Picks up from a store close by, so the last stretch stays short.'],
    ],
    cta: ['Bring your store online', '/restaurant-partner'],
  },
  {
    key: 'shopping', tile: 'orange', soon: true, art: 'shopping_bags', nav: 'Shopping', name: 'Online shopping', line: 'Fashion, electronics, home', icon: 'ShoppingBag', tone: 'orange', band: 'plain',
    title: 'Everything else you were going to shop for',
    body: 'Clothes, phones, home and kitchen, from local shops and brands. Compare, order and track it with the same account you use for dinner.',
    img: `${P}svc-shopping.webp`,
    covers: [['Shirt', 'Fashion'], ['Smartphone', 'Mobiles and electronics'], ['Sofa', 'Home and kitchen'], ['Gift', 'Beauty, toys and gifts'], ['RotateCcw', 'Returns and replacements']],
    widget: { icon: 'PackageCheck', title: 'Cotton kurta', sub: 'Choose your size', chips: ['S', 'M', 'L', 'XL'], on: 1 },
    roles: [
      ['Users', 'You', 'Browse, compare and order, with every parcel in one order list.'],
      ['Tag', 'The seller', 'Local shops and brands list products and manage their own orders.'],
      ['Truck', 'The delivery partner', 'Brings the parcel home, and collects it again for a return.'],
    ],
    cta: ['Sell on Apnazo', '/support'],
  },
  {
    key: 'rides', tile: 'green', soon: true, art: 'auto_rickshaw', nav: 'Rides', name: 'Ride booking', line: 'Taxi, auto, bike, shuttle', icon: 'CarTaxiFront', tone: 'orange', band: 'deep',
    title: 'A ride for every road, booked in a few taps',
    body: 'Set the drop, pick the vehicle that fits, and see the fare before you book. Your driver’s name, vehicle and live location stay on screen for the whole trip.',
    img: `${P}svc-rides.webp`,
    covers: [['CarTaxiFront', 'Taxi'], ['Car', 'Auto rickshaw'], ['Bike', 'Bike taxi'], ['Bus', 'Shuttle'], ['Ambulance', 'Ambulance booking'], ['Navigation', 'Live ride tracking']],
    widget: { icon: 'Navigation', title: 'Choose your ride', sub: 'Fare shown before you book', vehicles: [['Bike', 'motor_scooter'], ['Auto', 'auto_rickshaw'], ['Taxi', 'taxi']] },
    roles: [
      ['Users', 'You', 'Set pickup and drop, choose the vehicle and pay the way you like.'],
      ['CarTaxiFront', 'The driver', 'Goes online on their own hours, accepts rides nearby and sees every earning.'],
      ['UserCheck', 'The Apnazo team', 'Checks every licence and vehicle before the first ride.'],
    ],
    cta: ['Drive with Apnazo', '/support'],
  },
  {
    key: 'hotels', tile: 'orange', soon: true, art: 'hotel', nav: 'Hotels', name: 'Hotels and stays', line: 'Rooms for every trip', icon: 'Hotel', tone: 'orange', band: 'plain',
    title: 'A good room, chosen with a clear picture',
    body: 'Look at the real rooms, what is included and the house rules, then book for a night or a long stay. Families, work trips and weekend plans all fit.',
    img: `${P}svc-stay.webp`, img2: `${P}mod-hotel-s.webp`,
    covers: [['BedDouble', 'Hotels and rooms'], ['House', 'Homestays'], ['Palmtree', 'Resorts'], ['Building2', 'Guest houses']],
    widget: { icon: 'BedDouble', title: 'Deluxe room', sub: 'Breakfast included', chips: ['Check-in Fri', 'Check-out Sun'], on: 0 },
    roles: [
      ['Users', 'The guest', 'Picks dates, sees the full stay details and books in the app.'],
      ['Hotel', 'The hotel', 'Manages rooms, rates and availability from its own panel.'],
      ['Headphones', 'The Apnazo team', 'Checks every property and helps with changes and refunds.'],
    ],
    cta: ['List your hotel', '/support'],
  },
  {
    key: 'home-services', tile: 'green', wide: true, soon: true, art: 'toolbox', nav: 'Services', name: 'Home and spiritual services', line: 'Repairs, cleaning, pandit booking', icon: 'Wrench', tone: 'orange', band: 'peach',
    title: 'A trained hand for every job, and a pandit for every puja',
    body: 'From a noisy fan to a full home clean, choose the job, see the price or ask for a quote, and pick a time. For a puja, havan or griha pravesh, choose the ceremony and book a pandit the same way.',
    img: `${P}svc-cleaning.webp`, img2: `${P}svc-puja-s.webp`,
    covers: [['Wind', 'AC and appliances'], ['Plug', 'Electrician'], ['Wrench', 'Plumber'], ['BrushCleaning', 'Home cleaning'], ['Hammer', 'Carpenter'], ['PaintRoller', 'Painting and interiors'], ['Flame', 'Puja, havan, griha pravesh'], ['Sparkles', 'Astrology consultation']],
    widget: { icon: 'CalendarCheck', title: 'Pick a time', sub: 'Home cleaning', chips: ['Now', '10 am', '1 pm', '4 pm'], on: 1 },
    roles: [
      ['Users', 'You', 'See what is included before you book, and rate the work after.'],
      ['UserCheck', 'The professional', 'Verified by our team, gets jobs nearby and works on their own hours.'],
      ['Flame', 'The pandit', 'Shares the rituals they perform, their area and the dates they are free.'],
    ],
    cta: ['Join as a professional', '/support'],
  },
  {
    key: 'healthcare', tile: 'green', soon: true, art: 'stethoscope', nav: 'Health', name: 'Health and care', line: 'Doctors, tests, blood donors', icon: 'Stethoscope', tone: 'green', band: 'plain',
    title: 'Care for the family, close at hand',
    body: 'Search doctors by speciality, see their qualifications and take a time that works. Book a diagnostic test, find a blood donor nearby or call an ambulance from the same place.',
    img: `${P}svc-doctor.webp`,
    covers: [['Stethoscope', 'Doctor appointments'], ['FlaskConical', 'Diagnostic tests'], ['Droplet', 'Blood donor search'], ['Ambulance', 'Ambulance booking']],
    widget: { icon: 'Stethoscope', title: 'Appointment', sub: 'General physician', chips: ['10 am', '11.30 am', '5 pm'], on: 1 },
    roles: [
      ['Users', 'The patient', 'Chooses a doctor and a time, for themselves or for the family.'],
      ['Stethoscope', 'The doctor or clinic', 'Sets consultation hours and sees the day’s appointments in one list.'],
      ['Droplet', 'The blood donor', 'Shares their blood group and area, and helps when someone needs it.'],
    ],
    cta: ['Talk to us about healthcare', '/support'],
  },
  {
    key: 'education', tile: 'orange', soon: true, art: 'graduation_cap', nav: 'Education', name: 'Education', line: 'Home and online tuition', icon: 'GraduationCap', tone: 'orange', band: 'mint',
    title: 'Learning that fits around your day',
    body: 'Search teachers by subject and class, watch a demo lecture, and ask for a trial. Then learn at home or online, on days that suit you.',
    img: `${P}svc-education.webp`,
    covers: [['BookOpen', 'Every subject and class'], ['GraduationCap', 'Home tuition'], ['Laptop', 'Online tuition'], ['Video', 'Demo lecture videos']],
    widget: { icon: 'BookOpen', title: 'Class 10 Maths', sub: 'Evening batch', chips: ['Home tutor', 'Online'], on: 0 },
    roles: [
      ['Users', 'The student', 'Finds the right teacher and keeps classes on one timetable.'],
      ['GraduationCap', 'The tutor', 'Shares subjects, timings and mode, and meets students nearby.'],
      ['UserCheck', 'The Apnazo team', 'Checks each teacher’s profile, qualifications and videos.'],
    ],
    cta: ['Teach on Apnazo', '/support'],
  },
  {
    key: 'rental', tile: 'green', soon: true, art: 'house_with_garden', nav: 'Rentals', name: 'Property rental', line: 'Homes, rooms, offices', icon: 'House', tone: 'orange', band: 'plain',
    title: 'Find the next place to live or work',
    body: 'Set your area and budget, see photos, the monthly rent and the deposit, and ask the owner or broker for a visit. Homes, rooms and shops, all for rent.',
    img: `${P}svc-rental.webp`,
    covers: [['House', 'Houses and flats'], ['BedDouble', 'Rooms and PG'], ['Building2', 'Offices'], ['Store', 'Shops'], ['Wallet', 'Rent and deposit up front'], ['CalendarCheck', 'Visit by appointment']],
    widget: { icon: 'KeyRound', title: '2 BHK flat', sub: 'Book a visit', chips: ['Today', 'Tomorrow', 'Sunday'], on: 1 },
    roles: [
      ['Users', 'The tenant', 'Filters by area, type and budget, and keeps every enquiry in one list.'],
      ['KeyRound', 'The owner or broker', 'Lists the property with photos, rent and deposit, and fixes viewing times.'],
      ['UserCheck', 'The Apnazo team', 'Verifies owners and brokers, and checks listings before they show.'],
    ],
    cta: ['List your property', '/support'],
  },
]

// Everyone who can join, as in the scope of work. `soon: true` = not open yet; the others open `to`.
export const PARTNERS = [
  { art: 'pot_of_food', name: 'Restaurant', body: 'Take orders from customers nearby and run your own menu, offers and table bookings.', to: '/restaurant-partner' },
  { art: 'convenience_store', name: 'Grocery store', body: 'Put your store’s shelves online and deliver daily needs in minutes.', to: '/restaurant-partner' },
  { art: 'motor_scooter', name: 'Delivery partner', body: 'Ride on your own hours and withdraw your earnings to your bank.', to: '/delivery-partner' },
  { soon: true, art: 'shopping_bags', name: 'Online seller', body: 'List your products, manage stock and variants, and ship across your area.' },
  { soon: true, art: 'auto_rickshaw', name: 'Driver', body: 'Taxi, auto, bike or shuttle: go online and accept rides near you.' },
  { soon: true, art: 'hotel', name: 'Hotel or homestay', body: 'Manage rooms, prices and your availability calendar in one panel.' },
  { soon: true, art: 'toolbox', name: 'Service provider or pandit', body: 'Share your skills, area and prices, and get bookings close to you.' },
  { soon: true, art: 'stethoscope', name: 'Doctor or teacher', body: 'Set your hours and let patients or students book a time with you.' },
  { soon: true, art: 'house_with_garden', name: 'Property owner or broker', body: 'List homes, rooms, offices and shops for rent and manage enquiries.' },
]
