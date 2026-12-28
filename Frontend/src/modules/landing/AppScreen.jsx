/**
 * The customer app's Home, drawn after the app's own code (UserApk/src/screens/HomeScreen.js, navigation/RootNavigator.js):
 * the Food tab, then the Dailyneeds tab, in turns (home.css, .az-app). Drawn at the app's own 360 px width and scaled to
 * the phone. No prices: the app has the real ones. Decoration only, so the phone around it is aria-hidden.
 */
import { Bell, ChevronDown, Heart, House, LayoutGrid, MapPin, Mic, Moon, Plus, ReceiptText, Search, User } from 'lucide-react'

const pic = (f) => `/landing/photos/${f}.webp`
const INK = '#2D1B00'

const Burger = () => (
  <svg width="28" height="28" viewBox="0 0 64 64" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 30C12 18 20 12 32 12S52 18 52 30z" fill="#F4A261" />
    <path d="M10 32s4 4 11 4 9-4 14-4 8 4 13 4 6-4 6-4" fill="#2A9D8F" />
    <path d="M10 36l4 4h36l4-4" fill="#E9C46A" />
    <rect x="14" y="40" width="36" height="6" rx="3" fill="#8B5E3C" />
    <path d="M16 46c0 6 6 8 16 8s16-2 16-8z" fill="#F4A261" />
  </svg>
)
const Basket = () => (
  <svg width="28" height="28" viewBox="0 0 64 64" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 28C14 18 18 10 24 8c1 8 0 14-2 20z" fill="#22C55E" strokeWidth="2" />
    <rect x="36" y="10" width="10" height="18" rx="3" fill="#fff" strokeWidth="2" />
    <path d="M27 28l5-16 3 1-4 15z" fill="#F97316" strokeWidth="1.8" />
    <path d="M8 28h48l-5 24c-.5 2.500-2.500 4-5 4H18c-2.500 0-4.500-1.500-5-4z" fill="#FBBF24" />
    <path d="M6 26h52v5H6z" fill="#D97706" />
    <path d="M22 36v12M32 36v12M42 36v12" />
  </svg>
)

const TABS = {
  food: {
    line: ['Cravings?', 'Sorted in minutes.'], hero: 'app-food', find: 'Search for ‘Biryani’',
    cats: [['All', 'item-paneer'], ['Biryani', 'item-biryani'], ['Naan', 'item-naan'], ['Dal', 'item-dal'], ['Thali', 'mod-food-s']],
    banner: ['hero-food-s', 'Hot meals from places you love', 'Order now'],
    title: 'Popular near you', items: [['Chicken biryani', 'item-biryani'], ['Paneer masala', 'item-paneer'], ['Butter naan', 'item-naan']],
    bar: [[House, 'Home'], [ReceiptText, 'Orders'], [Heart, 'Wishlist'], [User, 'Profile']],
  },
  quick: {
    line: ['Daily needs,', 'delivered fast.'], hero: 'app-quick', find: 'Search for ‘vegetables’',
    cats: [['All', 'item-tomatoes'], ['Fruits', 'item-fruit'], ['Veggies', 'item-veggies'], ['Dairy', 'item-milk'], ['Eggs', 'item-eggs']],
    banner: ['svc-grocery-s', 'Fresh groceries from a store nearby', 'Shop now'],
    title: 'Fresh today', items: [['Tomatoes', 'item-tomatoes'], ['Farm eggs', 'item-eggs'], ['Fresh fruit', 'item-fruit']],
    bar: [[House, 'Home'], [LayoutGrid, 'Category'], [ReceiptText, 'Orders'], [Heart, 'Wishlist'], [User, 'Profile']],
  },
}

function Tab({ id }) {
  const t = TABS[id]
  return (
    <div className={`az-app__tab az-app__tab--${id}`}>
      <div className="az-app__hero">
        <img className="az-app__bg" src={pic(t.hero)} alt="" loading="lazy" />
        <div className="az-app__top">
          <span className="az-app__sq"><MapPin size={18} /></span>
          <span className="az-app__loc"><b>Home <ChevronDown size={16} strokeWidth={2.6} /></b><small>Delivering to your door</small></span>
          <span className="az-app__sq"><Moon size={18} /></span>
          <span className="az-app__sq"><Bell size={18} /></span>
        </div>
        <p className="az-app__hi">Good evening</p>
        <p className="az-app__line">{t.line[0]} <em>{t.line[1]}</em></p>
        <div className="az-app__switch"><i /><span><Burger />Food</span><span><Basket />Dailyneeds</span></div>
      </div>
      <div className="az-app__find"><Search size={20} strokeWidth={2.6} /><span>{t.find}</span><Mic size={20} /></div>
      <ul className="az-app__cats">{t.cats.map(([n, f], i) => <li key={n} className={i ? '' : 'is-on'}><img src={pic(f)} alt="" loading="lazy" />{n}</li>)}</ul>
      <div className="az-app__banner"><img src={pic(t.banner[0])} alt="" loading="lazy" /><b>{t.banner[1]}</b><span>{t.banner[2]}</span></div>
      <p className="az-app__title">{t.title}</p>
      <ul className="az-app__items">{t.items.map(([n, f]) => <li key={n}><img src={pic(f)} alt="" loading="lazy" /><b>{n}</b><span><Plus size={16} strokeWidth={3} /></span></li>)}</ul>
      <ul className="az-app__bar">{t.bar.map(([I, n], i) => <li key={n} className={i ? '' : 'is-on'}><I size={22} strokeWidth={i ? 1.9 : 2.3} />{n}</li>)}</ul>
    </div>
  )
}

export default function AppScreen() {
  return <div className="az-app"><Tab id="food" /><Tab id="quick" /></div>
}
