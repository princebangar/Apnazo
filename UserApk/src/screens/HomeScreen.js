import React, { useState, useMemo, useEffect, useCallback, useRef, startTransition } from 'react';
import { Pop } from '../components/AnimatedChip';
import ChipRail from '../components/ChipRail';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TextInput,
  Dimensions,
  AppState,
  Linking,
  StatusBar,
  Keyboard,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, { useSharedValue, useAnimatedScrollHandler, useAnimatedStyle, runOnJS, interpolate, Extrapolation, withTiming, withSpring, Easing, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import {
  MapPin,
  ChevronDown,
  Search,
  Mic,
  LayoutGrid,
  Flame,
  UtensilsCrossed,
  Car,
  ShoppingBasket,
  Wrench,
  Store,
  Inbox,
  X,
  ArrowUp,
  ArrowRight,
  Bell,
  Sun,
  Moon,
  BadgePercent,
  IndianRupee,
  CalendarHeart,
} from 'lucide-react-native';
import { DeferredTheme, ThemeOverride, useTheme, useThemedStyles, radius, shadow } from '../theme';
import { useBottomSpace } from '../utils/safeArea';
import { listCatalog } from '../api/services';
import ServicesHome from '../components/ServicesHome';
import { useAppConfig } from '../navigation/AppConfigContext';
import { listStoresNear, listStores, listPopularDishes, listItemBrands, get99Store, getQcCatalog, pointKey, getTopSellers, listBanners, matchesProduct, searchGroceries } from '../api/commerce';
import { useCart, useCartFor } from '../navigation/CartContext';
import FoodBrands from '../components/FoodBrands';
import SectionIcon from '../components/SectionIcon';
import { BestDealsRail, BudgetRail } from '../components/FoodDeals';
import RestaurantFilters, { applyRestaurantFilters } from '../components/RestaurantFilters';
import GroceryFilters, { NO_FILTERS as NO_GROCERY_FILTERS, applyGroceryFilters, filtersOn as groceryFiltersOn } from '../components/GroceryFilters';
import { useGreeting } from '../utils/greeting';
import { useDeliveryPoint } from '../hooks/useDeliveryPoint';
import { reverseGeocode } from '../utils/geo';
import { useFoodSearch } from '../hooks/useFoodSearch';
import { useGrocerySearch } from '../hooks/useGrocerySearch';
import { setPickedLocation } from '../utils/pickedLocation';
import VoiceSearchSheet from '../components/VoiceSearchSheet';
import LocationPicker from '../components/LocationPicker';
import LocationSheet from '../components/LocationSheet';
import { LocationGate, FoodSearchResults } from '../components/FoodDiscovery';
import { listVehicleTypes } from '../api/taxi';
import { useAsync, prefetch } from '../hooks/useAsync';
import { useAuth } from '../navigation/AuthContext';
import { useAddresses } from '../navigation/AddressContext';
import { useGuideTarget } from '../navigation/GuideContext';
import Press from '../components/Pressable';
import NetImage from '../components/NetImage';
import FloatingCartBar from '../components/FloatingCartBar';
import AppRefreshControl from '../components/AppRefreshControl';
import { usePullRefresh } from '../hooks/usePullRefresh';
import { Skeleton, EmptyState, ErrorState, BottomSheet, Btn, useDialog } from '../components/Kit';
import CustomizeSheet from '../components/CustomizeSheet';
import { HeroGradient, HeroBackdrop, RotatingHint, HeroFloaters } from '../components/Premium';
import { SERVICE_ICON } from '../components/ServiceIcons';
import { markHomeReady, locationAskSettled } from '../utils/startup';
import { setActiveService, getActiveService, subscribeActiveService } from '../navigation/activeService';
import { GROCERY_BRAND, LiveServiceTheme } from '../navigation/ServiceTheme';
import { useHomeModule, selectModule, setHeroVisible, warmModule, setModuleReady, resetHomeModule, getHomeModuleKey, whenModuleReady } from '../navigation/homeModule';
import { haptic } from '../utils/haptics';
import { DishCard, RestaurantRowCard, DishCardSkeleton, RestaurantRowSkeleton } from '../components/FoodCards';
import { ProductCard, ProductCardSkeleton, SellerRailCard, SellerRailCardSkeleton } from '../components/GroceryCards';
import Later, { ProgressiveList } from '../components/Later';
import { foodHomeFeeds } from '../api/homeFeeds';
import HRail from '../components/HRail';
import HomeFooter from '../components/HomeFooter';
import { useRideServiceOpener } from '../hooks/useRideServiceOpener';
import KeepAlive from '../components/KeepAlive';
import HomeBanners, { HomeBannerSkeleton } from '../components/HomeBanners';
import RidesHome, { usePlaceChips } from '../components/RidesHome';
import { motionSafe } from '../utils/motion';

const { width } = Dimensions.get('window');

// Indore, used only to price the vehicle list when no address is selected yet.
const DEFAULT_POINT = { lat: 22.7196, lng: 75.8577 };

const MODULES = [
  {
    key: 'Food',
    title: 'Food',
    icon: UtensilsCrossed,
    motion: 'swing',
    service: 'food',
    sub: 'Restaurants',
    headline: ['Cravings?', 'Sorted in minutes.'],
    placeholder: "Search for 'Pizza', 'Burger', 'Fries'...",
    hint: { prefix: "Search for '", hints: ['Pizza', 'Burger', 'Biryani', 'Fries', 'Paneer tikka', 'Momos'], suffix: "'" },
    route: 'Food',
  },
  {
    key: 'Rides',
    title: 'Rides',
    icon: Car,
    motion: 'drive',
    service: 'taxi',
    sub: 'Bike, auto and cab',
    headline: ['Where to', 'today?'],
    placeholder: 'Where to? Search pickup or destination...',
    hint: { prefix: "Where to? Try '", hints: ['Airport', 'Railway station', 'Office', 'Home', 'Mall'], suffix: "'" },
    route: 'Taxi',
  },
  {
    key: 'Dailyneeds',
    title: 'Grocery',
    icon: ShoppingBasket,
    motion: 'hop',
    service: 'grocery',
    sub: 'Groceries & more',
    headline: ['Groceries,', 'delivered fast.'],
    placeholder: "Search for 'atta', milk, vegetables...",
    hint: { prefix: "Search for '", hints: ['atta', 'milk', 'vegetables', 'eggs', 'rice', 'fruits'], suffix: "'" },
    route: 'Grocery',
  },
  {
    key: 'Services',
    title: 'Services',
    icon: Wrench,
    motion: 'turn',
    service: 'services',
    sub: 'Experts at home',
    headline: ['Home services,', 'done right.'],
    placeholder: "Search for 'AC repair', 'cleaning'...",
    hint: { prefix: "Search for '", hints: ['AC repair', 'Home cleaning', 'Plumber', 'Electrician', 'Salon'], suffix: "'" },
    route: 'Services',
  },
];

// which picture of the admin's (app-config heroImages) belongs behind each tab; no picture set = the tab's own colour
const SERVICE_FLAG = { Food: 'food', Rides: 'rides', Dailyneeds: 'dailyneeds', Services: 'services' };
const FEATURE_OF = { Food: 'food', Rides: 'taxi', Dailyneeds: 'qc', Services: 'services' };
const HERO_KEY = { Food: 'food', Rides: 'rides', Dailyneeds: 'dailyneeds' };
const PAGE = 15; // restaurants (and grocery products) are added 15 at a time
const THIN_SHELF = 10; // a nearest grocery store with fewer products than this shares the page with the other nearby stores
const NO_STORES = [];
const storeOfProduct = p => ({ id: p.storeId, name: p.storeName, vertical: 'qc' });
const FOOD_STORE_CACHE = new Map();
const foodStoreOf = d => {
  const id = d.storeId;
  const name = d.storeName;
  const cached = FOOD_STORE_CACHE.get(id);
  if (cached && cached.name === name) return cached;
  const obj = { id, name, vertical: 'food' };
  FOOD_STORE_CACHE.set(id, obj);
  return obj;
};

/** Later, unless `on` is false: then the children are drawn at once (the first, most important section has no blank gap before it). */
function DeferIf({ on, height, delay, children }) {
  return on ? <Later height={height} delay={delay}>{children}</Later> : <>{children}</>;
}

/**
 * When the Back-to-top pill shows (as in the Foodie app): only while scrolling back UP through a long list (a steady 120 dp up, deeper
 * than 600 dp); a scroll down hides it at once, and so does reaching the top. `track(y)` is a worklet: call it from the tab's
 * onScroll on the UI thread, so the scroll never waits for React. `hide()` is for the tap.
 */
const TOP_MIN_Y = 600;
const TOP_SHOW_UP = 120;
const TOP_HIDE_DOWN = 24;
function useBackToTop() {
  const [visible, setVisible] = useState(false);
  const lastY = useSharedValue(0);
  const up = useSharedValue(0);
  const down = useSharedValue(0);
  const shown = useSharedValue(0);
  const auto = useSharedValue(0); // the tap's own scroll to the top is running: it must not bring the pill back
  const track = useCallback(
    y => {
      'worklet';
      const dy = y - lastY.value;
      lastY.value = y;
      if (y < TOP_MIN_Y) {
        auto.value = 0;
        up.value = 0;
        down.value = 0;
        if (shown.value) {
          shown.value = 0;
          runOnJS(setVisible)(false);
        }
        return;
      }
      if (auto.value) return;
      if (dy < 0) {
        up.value += -dy;
        down.value = 0;
        if (!shown.value && up.value > TOP_SHOW_UP) {
          shown.value = 1;
          runOnJS(setVisible)(true);
        }
      } else if (dy > 0) {
        down.value += dy;
        up.value = 0;
        if (shown.value && down.value > TOP_HIDE_DOWN) {
          shown.value = 0;
          runOnJS(setVisible)(false);
        }
      }
    },
    [lastY, up, down, shown, auto],
  );
  const hide = useCallback(() => {
    auto.value = 1;
    shown.value = 0;
    up.value = 0;
    setVisible(false);
  }, [shown, up, auto]);
  return { visible, track, hide };
}

/** Isolated Back-to-top pill so cart-count changes only re-render this small overlay, never the entire tab list. */
const BackToTopPill = React.memo(function BackToTopPill({ visible, service, tabTop, onPress }) {
  const s = useThemedStyles(makeStyles);
  const { items } = useCartFor(service);
  if (!visible) return null;
  // only Food and Dailyneeds have a cart bar to clear; on other tabs the pill sits right above the tab bar
  const hasCartBar = (service === 'food' || service === 'grocery') && items.length > 0;
  const cartOffset = hasCartBar ? 78 : 0;
  return (
    <Animated.View
      entering={motionSafe(ZoomIn.springify().stiffness(260).damping(20).mass(0.5))}
      exiting={motionSafe(ZoomOut.duration(140))}
      style={[s.topWrap, { bottom: tabTop + 12 + cartOffset }]}
      pointerEvents="box-none"
    >
      {/* a small dark see-through pill (Foodie-style); hitSlop keeps the tap area at 44 dp */}
      <Press feel onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }} accessibilityRole="button" accessibilityLabel="Back to top" style={s.topPill}>
        <ArrowUp size={14} strokeWidth={3} color="#FFFFFF" />
        <Text style={s.topText}>Back to top</Text>
      </Press>
    </Animated.View>
  );
});

/** Room under the last line for the floating cart bar, only while there is one (its own component: a cart change re-renders nothing else). */
function CartBarSpace() {
  const { count } = useCart();
  return count > 0 ? <View style={{ height: 78 }} /> : null;
}

function renderSectionHeading(s, colors, nav, service, title, route, mark, params) {
  const ink = colors.verticals[service].ink;
  return (
    <View style={s.sectionHeadRow}>
      <View style={s.sectionTitleRow}>
        {mark ? <SectionIcon icon={mark === 'badge99' ? undefined : mark} tone={mark === 'badge99' ? 'badge99' : 'food'} service={service} /> : null}
        <Text style={s.sectionHeading} accessibilityRole="header">{title}</Text>
      </View>
      {route ? (
        <Press onPress={() => nav.navigate(route, params)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`View all ${title}`} style={s.viewAllRow}>
          <Text style={[s.viewAllLink, { color: ink }]}>View All</Text>
          <ArrowRight size={14} color={ink} strokeWidth={2.6} />
        </Press>
      ) : null}
    </View>
  );
}

/**
 * Shared top hero header (greeting, address bar, theme/bell buttons, and Food/Rides/Dailyneeds glass bar).
 * Kept mounted outside the tab pages and animated on the UI thread so switching tabs never remounts hero images, gradients or SVGs.
 */
const HomeHeroHeader = React.memo(function HomeHeroHeader({
  modules,
  heroImages,
  greeting,
  firstName,
  addressTitle,
  addressSub,
  isDark,
  toggleTheme,
  onSelectModule,
  onSoon,
  onOpenAddresses,
  onOpenNotifications,
  modulesRef,
  insetsTop,
  heroSlideStyle,
  greetStyle,
  topRowStyle,
  onHeroLayout,
}) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  // the open module and the hero state come from the store, so HomeScreen itself does not re-render on a switch
  const activeModuleKey = useHomeModule(st => st.key);
  const heroActive = useHomeModule(st => st.hero);
  const activeModule = modules.find(m => m.key === activeModuleKey) || modules[0];
  const activeService = activeModule.service;
  const wide = modules.length <= 2; // two services (e.g. Food + Dailyneeds): bigger art and labels, side by side
  const stacked = !wide; // three or four: the picture above the name, so no name is squeezed or cut
  const [slots, setSlots] = useState({});
  const hx = useSharedValue(0);
  const hw = useSharedValue(0);
  const hSeen = useSharedValue(0);
  const slot = slots[activeModuleKey];
  useEffect(() => {
    if (!slot) return;
    if (hSeen.value === 0) {
      hx.value = slot.x;
      hw.value = slot.w;
      hSeen.value = 1;
    } else {
      hx.value = withTiming(slot.x, { duration: 220, easing: Easing.out(Easing.cubic) });
      hw.value = withTiming(slot.w, { duration: 220, easing: Easing.out(Easing.cubic) });
    }
  }, [slot, hx, hw, hSeen]);
  const litStyle = useAnimatedStyle(() => ({ width: hw.value, transform: [{ translateX: hx.value }] }));
  const onSlot = useCallback((key, e) => {
    const { x, width: w } = e.nativeEvent.layout;
    setSlots(p => (p[key] && p[key].x === x && p[key].w === w ? p : { ...p, [key]: { x, w } }));
  }, []);

  const heroItems = useMemo(
    () =>
      MODULES.map(m => ({
        key: m.key,
        uri: HERO_KEY[m.key] && heroImages?.[HERO_KEY[m.key]] ? heroImages[HERO_KEY[m.key]] : '',
        active: m.key === activeModuleKey,
      })),
    [heroImages, activeModuleKey],
  );

  // The light/dark icon flips on press-in (not after the finger lifts); onPress stays as the screen-reader fallback, guarded by a short timestamp.
  const lastTheme = useRef(0);
  const onThemeTouch = useCallback(() => {
    const now = Date.now();
    if (now - lastTheme.current < 400) return;
    lastTheme.current = now;
    toggleTheme();
  }, [toggleTheme]);

  // Switch on press-in for instant response; onPress stays as screen-reader fallback, guarded by a short timestamp.
  const lastTouch = useRef(0);
  const handleTabTouch = useCallback(
    m => {
      // a service that is open switches at once, however fast the taps come (the same key twice is ignored by the switch itself);
      // only the "coming soon" sheet is guarded, so press-in plus press does not open it twice
      if (!m.disabled) {
        // a firm tick the moment the module really changes (once per tap: press-in switches, the press that follows finds it already open)
        if (getHomeModuleKey() !== m.key) haptic('tab');
        onSelectModule(m.key);
        return;
      }
      const now = Date.now();
      if (now - lastTouch.current < 400) return;
      lastTouch.current = now;
      onSoon(m);
    },
    [onSelectModule, onSoon],
  );

  return (
    <Animated.View style={[s.heroWrap, heroSlideStyle]} pointerEvents="box-none" onLayout={onHeroLayout}>
      <View style={[s.heroBg, { paddingTop: Math.max(insetsTop, 0) + 6, backgroundColor: colors.verticals[activeService].dark }]}>
        {/* the service's own colour (red for Food, green for Dailyneeds), an admin photo blended into it, two soft glows */}
        <HeroGradient service={activeService} />
        <HeroBackdrop items={heroItems} active={heroActive} strength={0.32} />
        <LinearGradient
          colors={['rgba(0,0,0,0.16)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.24)']}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View pointerEvents="none" style={s.heroGlowA} />
        <View pointerEvents="none" style={s.heroGlowB} />
        <HeroFloaters service={activeService} active={heroActive} />

        <Animated.View style={[s.topRow, topRowStyle]}>
          <Press style={s.locPill} onPress={onOpenAddresses} accessibilityRole="button" accessibilityLabel={`Delivery location: ${addressTitle}. Change`}>
            <View style={s.locIconCircle}>
              <MapPin size={18} color="#FFFFFF" fill="rgba(255,255,255,0.28)" />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Text style={s.locTitle} numberOfLines={1}>
                  {addressTitle}
                </Text>
                <ChevronDown size={16} color="#FFFFFF" strokeWidth={2.6} />
              </View>
              <Text style={s.locSub} numberOfLines={1}>
                {addressSub}
              </Text>
            </View>
          </Press>

          <Press
            style={s.hdrIcon}
            onPressIn={onThemeTouch}
            onPress={onThemeTouch}
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun size={18} color="#FFFFFF" /> : <Moon size={18} color="#FFFFFF" />}
          </Press>
          <Press style={s.hdrIcon} onPress={onOpenNotifications} accessibilityRole="button" accessibilityLabel="Notifications">
            <Bell size={18} color="#FFFFFF" />
          </Press>
        </Animated.View>

        {/* greeting + the open service's headline; both fade once they reach the top of the screen */}
        <Animated.View style={[s.greetBlock, greetStyle]}>
          <Text style={s.greeting} accessibilityRole="header" numberOfLines={1}>
            {firstName ? `${greeting}, ${firstName}` : greeting}
          </Text>
          <View style={s.headlineRow}>
            <Text style={s.headline} numberOfLines={1}>
              {activeModule.headline[0]} <Text style={s.headlineAccent}>{activeModule.headline[1]}</Text>
            </Text>
          </View>
        </Animated.View>

        {/* module switcher (Hello Parth style): a dark pill track; a bright pill in the open service's colour slides under it;
            every service wears its own full-colour illustration */}
        <View ref={modulesRef} collapsable={false} style={[s.moduleGlassBar, stacked && s.moduleGlassBarStacked]}>
          {slot ? (
            <Animated.View
              pointerEvents="none"
              style={[s.moduleLit, stacked && s.moduleLitStacked, { backgroundColor: colors.verticals[activeService].pill || colors.verticals[activeService].color }, litStyle]}
            >
              <LinearGradient colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']} style={StyleSheet.absoluteFill} />
            </Animated.View>
          ) : null}
          {modules.map(m => {
            const isActive = activeModuleKey === m.key;
            const Art = SERVICE_ICON[m.service];
            return (
              <Press
                key={m.key}
                onPressIn={() => handleTabTouch(m)}
                onPress={() => handleTabTouch(m)}
                onLayout={e => onSlot(m.key, e)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={m.title}
                accessibilityHint={m.disabled ? 'Coming soon' : undefined}
                style={[
                  s.modulePillItem,
                  stacked && s.modulePillItemStacked,
                  isActive && !slot && { backgroundColor: m.pill },
                  m.disabled && { opacity: 0.45 },
                ]}
              >
                {Art ? <Art size={wide ? 28 : 26} /> : <m.icon size={20} color="#FFFFFF" />}
                <Text
                  numberOfLines={1}
                  style={[s.moduleText, wide && s.moduleTextWide, stacked && s.moduleTextStacked, isActive ? s.moduleTextActive : s.moduleTextInactive]}
                >
                  {m.title}
                </Text>
              </Press>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
});

/**
 * 1. FOOD TAB CONTENT (memoized, independent scroll & UI state).
 */
/**
 * The Veg Mode switch (as in the Foodie app): "VEG MODE" over a pill switch whose knob springs across. It keeps its own on/off, so it
 * flips the moment it is tapped; the lists under it follow (FoodTab re-draws them as a low-priority update). Switching it off asks
 * first ("Switch off Veg Mode?"), since non-veg places come back.
 */
const VEG_KNOB_OFF = 2;
const VEG_KNOB_ON = 24;
const VegToggle = React.memo(function VegToggle({ diet, onChange }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { confirm } = useDialog();
  const [on, setOn] = useState(diet === 'veg');
  const onRef = useRef(on);
  const knob = useSharedValue(on ? VEG_KNOB_ON : VEG_KNOB_OFF);
  const asking = useRef(false);
  useEffect(() => {
    onRef.current = diet === 'veg';
    setOn(diet === 'veg');
  }, [diet]);
  useEffect(() => {
    knob.value = withSpring(on ? VEG_KNOB_ON : VEG_KNOB_OFF, { stiffness: 500, damping: 30 });
  }, [on, knob]);
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: knob.value }] }));
  const set = useCallback(next => {
    onRef.current = next;
    setOn(next);
    onChange(next ? 'veg' : 'all');
  }, [onChange]);
  const flip = useCallback(async () => {
    if (!onRef.current) {
      set(true);
      return;
    }
    if (asking.current) return;
    asking.current = true;
    const ok = await confirm({
      icon: 'alert',
      title: 'Switch off Veg Mode?',
      body: "You'll see all restaurants, including those serving non-veg dishes.",
      cancelLabel: 'Keep it on',
      confirmLabel: 'Switch off',
      destructive: true,
    });
    asking.current = false;
    if (ok) set(false);
  }, [confirm, set]);
  return (
    <Press onPress={flip} style={s.vegCol} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Veg mode">
      <Text style={[s.vegLabel, on && { color: colors.success }]}>VEG MODE</Text>
      <View style={[s.vegTrack, { backgroundColor: on ? colors.success : colors.border }]}>
        <Animated.View style={[s.vegKnob, knobStyle]} />
      </View>
    </Press>
  );
});

const FoodTab = React.memo(function FoodTab({
  heroH,
  tabTop,
  where,
  pkey,
  mealHeading,
  hint,
  placeholder,
  foodColor,
  onChoose,
  onPickMap,
  onOpenBanner,
  onOpenVoice,
  searchRef,
  catsRef,
  activeScrollY,
  activeTabKeySV,
  heroVisSV,
  onHeroVisChange,
  tabScrollOffsets,
  activeTabRef,
  onReadyChange,
}) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();

  const [activeCat, setActiveCat] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  // the Veg switch flips by itself (VegToggle); the lists under it follow, and the cards that stay are not drawn again (memo in FoodCards)
  const [diet, setDietNow] = useState('all');
  const dietRef = useRef('all');
  // The lists follow as a low-priority (interruptible) update, so the switch itself paints on the same frame as the tap.
  // The page size is reset in the same pass, so a diet change costs one list render, not two.
  const setDiet = useCallback(v => {
    const next = typeof v === 'function' ? v(dietRef.current) : v;
    dietRef.current = next;
    startTransition(() => {
      setDietNow(next);
      setLimit(PAGE);
    });
  }, []);
  const [restFilters, setRestFilters] = useState(() => new Set());
  const toggleRestFilter = useCallback(
    key => setRestFilters(cur => { const n = new Set(cur); if (n.has(key)) n.delete(key); else n.add(key); return n; }),
    [],
  );
  const [brandId, setBrandId] = useState('');
  const [chip, setChip] = useState(null);
  const [limit, setLimit] = useState(PAGE);
  const { visible: showTop, track: trackTop, hide: hideTop } = useBackToTop();
  const listRef = useRef(null);

  // the same keys and requests the splash starts early (api/homeFeeds.js), so a new customer's lists are often here before Home is drawn
  const feeds = useMemo(() => foodHomeFeeds(where.point), [pkey]); // eslint-disable-line react-hooks/exhaustive-deps
  const stores = useAsync(feeds.stores[0], feeds.stores[1], { enabled: !!where.point, persist: true });
  // One list for every diet: Veg / Non-veg is filtered on the phone (shownDishes), so the switch is instant and needs no new request.
  const dishes = useAsync(feeds.dishes[0], feeds.dishes[1], { enabled: !!where.point, persist: true });
  const brands = useAsync(feeds.brands[0], feeds.brands[1], { enabled: !!where.point, persist: true });
  const brandName = (brands.data || []).find(b => b.id === brandId)?.name || '';
  const brandDishes = useAsync(`dishes:food:${pkey}:b:${brandId}`, () => listPopularDishes('food', { point: where.point, brandId }), { enabled: !!where.point && !!brandId });
  const banners = useAsync(feeds.banners[0], feeds.banners[1], { enabled: !!where.point, persist: true });
  const shelf99 = useAsync(feeds.shelf99[0], feeds.shelf99[1], { enabled: !!where.point, persist: true });
  // not persisted: a section that ran yesterday must not show from the phone's copy today
  const dayDeals = useAsync(feeds.dayDeals[0], feeds.dayDeals[1], { enabled: !!where.point });
  const outOfService = stores.data?.serviceable === false;

  const isReady = !!stores.data && !!dishes.data;
  useEffect(() => {
    onReadyChange('Food', isReady);
  }, [isReady, onReadyChange]);

  // ready = the restaurants (or their error) are here. Not "not loading": on the frame a place first arrives the request has not started
  // yet, and that frame let the splash leave over empty skeletons (seen 1 Dec when the place came from the splash's own look).
  useEffect(() => {
    if (where.point ? !!stores.data || !!stores.error : where.status !== 'detecting') markHomeReady();
  }, [where.point, where.status, !!stores.error, !!stores.data]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active' && activeTabRef.current === 'Food' && where.point) {
        stores.reload();
        dishes.reload();
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkey]);

  const foodSearch = useFoodSearch({ query: searchQuery, point: where.point, diet, enabled: true });

  const pull = usePullRefresh(() => [
    stores.reload(),
    dishes.reload(),
    brands.reload(),
    banners.reload(),
    shelf99.reload(),
    dayDeals.reload(),
    foodSearch.active ? foodSearch.retry() : null,
  ]);

  const [moreStores, setMoreStores] = useState({ key: null, rows: [], page: 1, hasMore: true, busy: false });
  const firstPage = stores.data;
  const extra = moreStores.key === firstPage ? moreStores : null;
  const allStores = useMemo(() => {
    const base = firstPage?.stores || [];
    if (!extra?.rows.length) return base;
    const seenIds = new Set(base.map(r => r.id));
    return [...base, ...extra.rows.filter(r => !seenIds.has(r.id))];
  }, [firstPage, extra]);
  const hasMoreStores = !!firstPage && (extra ? extra.hasMore : firstPage.hasMore);
  const loadMoreStores = useCallback(async () => {
    if (!firstPage || !where.point) return;
    const cur = moreStores.key === firstPage ? moreStores : { key: firstPage, rows: [], page: 1, hasMore: firstPage.hasMore, busy: false };
    if (cur.busy || !cur.hasMore) return;
    setMoreStores({ ...cur, busy: true });
    try {
      const next = await listStoresNear('food', { point: where.point, page: cur.page + 1, limit: 15 });
      setMoreStores(m => {
        const base = m.key === firstPage ? m : cur;
        return { key: firstPage, rows: [...base.rows, ...next.stores], page: cur.page + 1, hasMore: next.hasMore && next.stores.length > 0, busy: false };
      });
    } catch (_) {
      setMoreStores(m => ({ ...(m.key === firstPage ? m : cur), busy: false, hasMore: m.key === firstPage ? m.hasMore : cur.hasMore }));
    }
  }, [firstPage, where.point, moreStores]);
  const storeById = useMemo(() => new Map(allStores.map(r => [r.id, r])), [allStores]);

  useEffect(() => {
    setLimit(PAGE);
  }, [activeCat, diet, chip, restFilters, pkey]);

  const filterOn = activeCat !== 'all' || diet !== 'all' || !!chip || restFilters.size > 0;
  const filtersOn = filterOn;

  const circleCategories = useMemo(() => {
    const all = { id: 'all', name: 'All', icon: LayoutGrid };
    if (firstPage?.cuisines?.length) {
      return [all, ...firstPage.cuisines.map(c => (c.image ? { id: c.name, name: c.name, image: c.image } : { id: c.name, name: c.name, icon: UtensilsCrossed }))];
    }
    const names = [...new Set(allStores.flatMap(r => r.cuisine))].sort();
    return [
      all,
      ...names.map(name => {
        const image = allStores.find(r => r.cuisine.includes(name))?.image;
        return image ? { id: name, name, image } : { id: name, name, icon: UtensilsCrossed };
      }),
    ];
  }, [allStores, firstPage]);

  const shownStores = useMemo(() => {
    const list = allStores.filter(
      r =>
        (activeCat === 'all' || r.cuisine.includes(activeCat)) &&
        (diet === 'all' || (diet === 'veg' ? r.veg : !r.veg)),
    );
    const ordered = chip === 'trending'
      ? [...list].sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0))
      : list;
    return applyRestaurantFilters(ordered, restFilters);
  }, [allStores, activeCat, diet, chip, restFilters]);

  useEffect(() => {
    if (filterOn && hasMoreStores && shownStores.length < PAGE && !moreStores.busy) loadMoreStores();
  }, [filterOn, hasMoreStores, shownStores.length, moreStores.busy, loadMoreStores]);

  const shownBrandDishes = useMemo(
    () => (brandDishes.data || []).filter(d => d.available && d.storeOpen !== false && (diet === 'all' || (diet === 'veg' ? d.veg : !d.veg))),
    [brandDishes.data, diet],
  );
  const shelfDishes = useMemo(
    () => (shelf99.data?.dishes || []).filter(d => d.available && d.storeOpen !== false && (diet === 'all' || (diet === 'veg' ? d.veg : !d.veg))),
    [shelf99.data, diet],
  );
  // the Sunday Special rail: only while the section runs (and not past the end it was loaded for)
  const dayDishes = useMemo(() => {
    const d = dayDeals.data;
    if (!d?.live || (d.endsAt && d.endsAt <= Date.now())) return [];
    return (d.dishes || []).filter(x => x.available && x.storeOpen !== false && (diet === 'all' || (diet === 'veg' ? x.veg : !x.veg)));
  }, [dayDeals.data, diet]);
  const shownDishes = useMemo(() => {
    // The feed already holds only open restaurants near this place. The restaurant list arrives page by page, so a dish whose
    // restaurant is not loaded yet stays; it is dropped only when that restaurant is loaded and closed.
    return (dishes.data || []).filter(
      d =>
        d.available &&
        d.storeOpen !== false &&
        storeById.get(d.storeId)?.open !== false &&
        (activeCat === 'all' || storeById.get(d.storeId)?.cuisine.includes(activeCat)) &&
        (diet === 'all' || (diet === 'veg' ? d.veg : !d.veg)) &&
        (chip !== 'store99' || d.price <= 99),
    );
  }, [dishes.data, storeById, activeCat, diet, chip]);

  const clearFilters = useCallback(() => {
    setActiveCat('all');
    setChip(null);
    setSearchQuery('');
    setDiet('all');
    setBrandId('');
    setRestFilters(new Set());
  }, []);

  const onScroll = useAnimatedScrollHandler({
    onScroll: e => {
      if (activeTabKeySV.value === 'Food') {
        const y = e.contentOffset.y;
        activeScrollY.value = y;
        trackTop(y);
        const vis = y < heroH ? 1 : 0;
        if (heroVisSV.value !== vis) {
          heroVisSV.value = vis;
          runOnJS(onHeroVisChange)(vis === 1);
        }
      }
    },
  });

  const handleScrollSettle = useCallback(
    e => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      tabScrollOffsets.current.Food = contentOffset.y;
      if (contentOffset.y + layoutMeasurement.height > contentSize.height - 900) {
        setLimit(n => n + PAGE);
        if (hasMoreStores) loadMoreStores();
      }
    },
    [hasMoreStores, loadMoreStores, tabScrollOffsets],
  );

  const backToTop = useCallback(() => {
    listRef.current?.scrollTo({ y: 0, animated: true });
    tabScrollOffsets.current.Food = 0;
    onHeroVisChange(true);
    hideTop();
  }, [tabScrollOffsets, onHeroVisChange, hideTop]);

  const stickyInset = useSafeAreaInsets().top; // the sticky block keeps this much room above it, so it parks under the status bar
  const locating = !where.point && where.status === 'detecting';
  const needsPlace = !where.point && !locating;
  const loadingStores = !needsPlace && ((stores.loading && !stores.data) || locating);
  const failedStores = !!stores.error && !stores.data;
  const loadingDishes = !needsPlace && ((dishes.loading && !dishes.data) || locating);
  const loadingFoodBanners = !needsPlace && ((banners.loading && !banners.data) || locating);
  const failedDishes = !!dishes.error && !dishes.data;

  const heading = (title, route, mark, params) => renderSectionHeading(s, colors, nav, 'food', title, route, mark, params);
  const openDish = useCallback(d => nav.navigate('Dish', { id: d.id, storeId: d.storeId, dish: d }), [nav]);
  const openStore = useCallback(id => nav.navigate('Restaurant', { id }), [nav]);
  const timeOfDish = useCallback(d => storeById.get(d.storeId)?.time, [storeById]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView
        ref={listRef}
        onScroll={onScroll}
        onScrollEndDrag={handleScrollSettle}
        onMomentumScrollEnd={handleScrollSettle}
        scrollEventThrottle={16}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingTop: Math.max(heroH - stickyInset, 0), paddingBottom: tabTop + 8 }}
        refreshControl={
          <AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} progressViewOffset={heroH} />
        }
      >
        <View style={s.stickyBlock}>
          <View style={{ height: stickyInset }} />
          <View style={s.searchRow}>
            <View ref={searchRef} collapsable={false} style={{ flex: 1 }}>
              <View style={s.searchInputWrap}>
                <Search size={20} color={colors.verticals.food.ink} strokeWidth={2.6} />
                <View style={s.searchHintBox}>
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder={hint ? undefined : placeholder}
                    placeholderTextColor={colors.muted}
                    style={[s.searchTextInput, { marginLeft: 0 }]}
                    returnKeyType="search"
                    autoCorrect={false}
                    accessibilityLabel="Search"
                  />
                  {!searchQuery && hint ? (
                    <View pointerEvents="none" style={s.searchHintOverlay}>
                      <RotatingHint {...hint} style={[s.searchHintText, { color: colors.muted }]} />
                    </View>
                  ) : null}
                </View>
                {searchQuery ? (
                  <Press onPress={() => setSearchQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                    <X size={18} color={colors.textSecondary} />
                  </Press>
                ) : null}
                <Press onPress={() => onOpenVoice(setSearchQuery)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Search by voice">
                  <Mic size={20} color={colors.verticals.food.ink} />
                </Press>
              </View>
            </View>

            <VegToggle diet={diet} onChange={setDiet} />
          </View>

          <View ref={catsRef} collapsable={false}>
            <ChipRail activeKey={activeCat} hintKey="home-Food" eager={8} contentContainerStyle={s.circleCatsContainer}>
              {loadingStores
                ? [0, 1, 2, 3, 4].map(i => (
                    <View key={i} style={s.circleCatItem} accessibilityRole="progressbar" accessibilityLabel="Loading categories">
                      <Skeleton width={52} height={52} rounded={26} />
                      <View style={{ height: 13, marginTop: 4, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                        <Skeleton width={40} height={10} rounded={5} />
                      </View>
                    </View>
                  ))
                : null}
              {(loadingStores ? [] : circleCategories).map(cat => {
                const isSelected = activeCat === cat.id;
                return (
                  <Press key={cat.id} onPress={() => setActiveCat(cat.id)} style={s.circleCatItem}>
                    <Pop active={isSelected}>
                      <View
                        style={[
                          s.circleCatImgWrap,
                          isSelected && [s.circleCatImgWrapActive, { borderColor: foodColor }],
                        ]}
                      >
                        {cat.icon ? (
                          <View style={[s.circleCatIconBox, { backgroundColor: isSelected ? foodColor : colors.chipBg }]}>
                            <cat.icon size={22} color={isSelected ? '#FFFFFF' : colors.textSecondary} />
                          </View>
                        ) : (
                          <NetImage uri={cat.image} style={s.circleCatImg} />
                        )}
                      </View>
                    </Pop>
                    <Text
                      numberOfLines={2}
                      style={[s.circleCatLabel, isSelected && [s.circleCatLabelActive, { color: foodColor }]]}
                    >
                      {cat.name}
                    </Text>
                  </Press>
                );
              })}
            </ChipRail>
          </View>
        </View>

        {/* the cards under the header follow the new colours a frame after the header and the page (see DeferredTheme) */}
        <DeferredTheme active={false} lag={16}>
        <View style={{ paddingHorizontal: 16, marginTop: 2 }}>
          {needsPlace || outOfService ? (
            <LocationGate
              status={where.status}
              message={outOfService ? stores.data?.message : where.message}
              outOfService={outOfService}
              onDetect={where.detect}
              onOpenSettings={() => Linking.openSettings()}
              onPickOnMap={onPickMap}
              onChooseAddress={() => nav.navigate('Addresses', { select: true })}
            />
          ) : foodSearch.active ? (
            <FoodSearchResults
              search={foodSearch}
              term={searchQuery.trim()}
              diet={diet}
              onClear={() => setSearchQuery('')}
              onShowAll={() => setDiet('all')}
              onOpenStore={openStore}
              onOpenDish={openDish}
              onChoose={onChoose}
            />
          ) : failedStores ? (
            <ErrorState
              title="Could not load restaurants"
              body={stores.error}
              onAction={() => {
                stores.reload();
                dishes.reload();
              }}
              compact
            />
          ) : (
            <>
              {loadingFoodBanners ? <HomeBannerSkeleton /> : <HomeBanners banners={banners.data || []} onOpen={onOpenBanner} />}

              {/* the admin's day offer ("Sunday Special"): on its days only, high on the page; View All opens the whole section */}
              {dayDishes.length ? (
                <View style={{ marginBottom: 16 }}>
                  {heading(dayDeals.data.title, 'DayDeals', CalendarHeart, { vertical: 'food' })}
                  <HRail
                    data={dayDishes}
                    contentStyle={{ gap: 12, paddingBottom: 6 }}
                    render={(dish, i) => (
                      <DishCard index={i} dish={dish} store={foodStoreOf(dish)} onOpen={() => openDish(dish)} onChoose={d => onChoose(d, foodStoreOf(dish))} />
                    )}
                  />
                </View>
              ) : null}

              {heading(mealHeading || 'Popular Dishes', 'FoodDishList', Flame, { kind: 'popular', title: mealHeading || 'Popular Dishes' })}
              {loadingDishes ? (
                <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 6 }}>
                  {[0, 1, 2].map(i => <DishCardSkeleton key={i} />)}
                </ScrollView>
              ) : failedDishes ? (
                <ErrorState title="Could not load dishes" body={dishes.error} onAction={dishes.reload} compact />
              ) : shownDishes.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  compact
                  title={filtersOn ? 'No dishes match' : 'No popular dishes yet'}
                  body={filtersOn ? 'Try another category or clear your filters.' : 'Dishes from open restaurants will show up here.'}
                  actionLabel={filtersOn ? 'Clear filters' : undefined}
                  onAction={filtersOn ? clearFilters : undefined}
                />
              ) : (
                <HRail
                  data={shownDishes.slice(0, 12)}
                  contentStyle={{ gap: 12, paddingBottom: 6 }}
                  render={(dish, i) => {
                    const store = foodStoreOf(dish);
                    return (
                      <DishCard
                        index={i}
                        flyPhoto
                        dish={dish}
                        store={store}
                        time={storeById.get(dish.storeId)?.time}
                        onOpen={() => openDish(dish)}
                        onChoose={d => onChoose(d, store)}
                      />
                    );
                  }}
                />
              )}

              <Later height={420}>
                {!loadingDishes && !failedDishes && shownDishes.length > 0 ? (
                  <BestDealsRail
                    dishes={shownDishes}
                    foodStore={foodStoreOf}
                    heading={heading('Best Deals', 'FoodDishList', BadgePercent, { kind: 'deals', title: 'Best Deals' })}
                    onOpen={openDish}
                    onChoose={onChoose}
                  />
                ) : null}

                {!loadingStores && !needsPlace && shelf99.data?.active !== false && (shelf99.loading && !shelf99.data ? (
                  <View style={{ marginTop: 16 }}>
                    {heading(shelf99.data?.name || '99 Store', 'Store99', 'badge99')}
                    <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 6 }}>
                      {[0, 1, 2].map(i => <DishCardSkeleton key={i} />)}
                    </ScrollView>
                  </View>
                ) : shelfDishes.length ? (
                  <View style={{ marginTop: 16 }}>
                    {heading(shelf99.data?.name || '99 Store', 'Store99', 'badge99')}
                    <HRail
                      data={shelfDishes}
                      contentStyle={{ gap: 12, paddingBottom: 6 }}
                      render={(dish, i) => (
                        <DishCard
                          index={i}
                          dish={dish}
                          store={foodStoreOf(dish)}
                          onOpen={() => openDish(dish)}
                          onChoose={d => onChoose(d, foodStoreOf(dish))}
                        />
                      )}
                    />
                  </View>
                ) : null)}

                <View style={{ marginTop: 16 }}>
                  <FoodBrands brands={brands.data} loading={brands.loading} selectedId={brandId} onSelect={setBrandId} />
                  {brandId ? (
                    <View style={{ marginTop: 4 }}>
                      {brandName ? <Text style={s.sectionHeading}>{brandName.toUpperCase()}</Text> : null}
                      {brandDishes.loading && !brandDishes.data ? (
                        <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 6, paddingTop: 8 }}>
                          {[0, 1, 2].map(i => <DishCardSkeleton key={i} />)}
                        </ScrollView>
                      ) : brandDishes.error && !brandDishes.data ? (
                        <ErrorState title="Could not load this brand" body={brandDishes.error} onAction={brandDishes.reload} compact />
                      ) : shownBrandDishes.length === 0 ? (
                        <EmptyState icon={Inbox} compact title="Nothing from this brand right now" body="None of its dishes can be ordered near you at the moment." actionLabel="Clear" onAction={() => setBrandId('')} />
                      ) : (
                        <HRail
                          data={shownBrandDishes}
                          contentStyle={{ gap: 12, paddingBottom: 6, paddingTop: 8 }}
                          render={(dish, i) => (
                            <DishCard
                              index={i}
                              dish={dish}
                              store={foodStoreOf(dish)}
                              onOpen={() => openDish(dish)}
                              onChoose={d => onChoose(d, foodStoreOf(dish))}
                            />
                          )}
                        />
                      )}
                    </View>
                  ) : null}
                </View>

                {!loadingDishes && !failedDishes && shownDishes.length > 0 ? (
                  <BudgetRail
                    dishes={shownDishes}
                    foodStore={foodStoreOf}
                    heading={heading('Pocket Friendly', 'FoodDishList', IndianRupee, { kind: 'budget', title: 'Pocket Friendly' })}
                    timeOf={timeOfDish}
                    onOpen={openDish}
                    onChoose={onChoose}
                  />
                ) : null}
              </Later>

              <Later height={600} delay={120}>
                <View style={{ marginTop: 16 }}>{heading('Restaurants Near You', null, UtensilsCrossed)}</View>
                {!loadingStores && allStores.length > 0 ? (
                  <RestaurantFilters active={restFilters} onToggle={toggleRestFilter} onClear={() => setRestFilters(new Set())} />
                ) : null}
                {loadingStores ? (
                  <View>
                    {[0, 1, 2].map(i => <RestaurantRowSkeleton key={i} />)}
                  </View>
                ) : shownStores.length === 0 ? (
                  <EmptyState
                    icon={Store}
                    compact
                    title={allStores.length === 0 ? 'No restaurants yet' : 'No restaurants match'}
                    body={
                      allStores.length === 0
                        ? 'No restaurant is taking orders in your area right now.'
                        : 'Try another category or clear your filters.'
                    }
                    actionLabel={allStores.length === 0 ? 'Refresh' : 'Clear filters'}
                    onAction={allStores.length === 0 ? stores.reload : clearFilters}
                  />
                ) : (
                  <View>
                    <ProgressiveList
                      items={shownStores.slice(0, limit)}
                      start={6}
                      step={3}
                      ms={60}
                      render={(r, i) => <RestaurantRowCard key={r.id} index={i} store={r} onOpen={() => openStore(r.id)} />}
                    />
                  </View>
                )}
              </Later>
            </>
          )}
        </View>
        </DeferredTheme>
        <HomeFooter service="food" />
        <CartBarSpace />
      </Animated.ScrollView>

      <BackToTopPill visible={showTop} service="food" tabTop={tabTop} onPress={backToTop} />
    </View>
  );
});

/**
 * 2. DAILYNEEDS / GROCERY TAB CONTENT (memoized, independent scroll & UI state).
 */
const DailyneedsTab = React.memo(function DailyneedsTab({
  point,
  heroH,
  tabTop,
  hint,
  placeholder,
  dailyColor,
  onChoose,
  onOpenBanner,
  onOpenVoice,
  activeScrollY,
  activeTabKeySV,
  heroVisSV,
  onHeroVisChange,
  tabScrollOffsets,
  onReadyChange,
}) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();

  const [activeCat, setActiveCat] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [qcFlt, setQcFlt] = useState(NO_GROCERY_FILTERS);
  const [qcBrand, setQcBrand] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const { visible: showTop, track: trackTop, hide: hideTop } = useBackToTop();
  const listRef = useRef(null);

  // the shelf and the sellers are those that serve the delivery point; a new point is a new list
  const pkey = pointKey(point);
  const qc = useAsync(`qc:catalog:@${pkey}`, () => getQcCatalog(undefined, point), { enabled: true });
  const qcStoreId = qc.data?.store?.id || '';
  const topSold = useAsync(`qc:top:${qcStoreId}`, () => getTopSellers('qc', qcStoreId), { enabled: !!qcStoreId });
  const dailyBanners = useAsync('banners:qc', () => listBanners({ vertical: 'qc' }), { enabled: true });
  const qcSellers = useAsync(`qc:sellers:${pkey}`, () => listStores('qc', { limit: 10, point }), { enabled: true });

  const isReady = !!qc.data;
  useEffect(() => {
    onReadyChange('Dailyneeds', isReady);
  }, [isReady, onReadyChange]);

  const pull = usePullRefresh(() => [qc.reload(), dailyBanners.reload()]);

  const products = useMemo(() => qc.data?.products || [], [qc.data]);
  const qcStore = qc.data?.store || null;
  const qcStoreRef = useMemo(
    () => (qcStore ? { id: qcStore.id, name: qcStore.name, vertical: 'qc', rating: qcStore.rating, time: qcStore.time } : null),
    [qcStore],
  );
  const q = searchQuery.trim().toLowerCase();
  // the nearest store sells only a few things: the shelves go on with the other stores that serve this point
  const thinShelf = !!qcStoreId && products.filter(p => p.available).length < THIN_SHELF;
  const nearby = useAsync(`qc:nearby:${pkey}`, () => searchGroceries({ q: '', point }), { enabled: thinShelf });
  const moreProducts = useMemo(
    () => (thinShelf ? (nearby.data || []).filter(p => p.storeId !== qcStoreId && p.storeOpen) : []),
    [thinShelf, nearby.data, qcStoreId],
  );

  useEffect(() => {
    setLimit(PAGE);
  }, [activeCat, q, qcBrand, qcFlt]);

  const filtersOn = !!q || activeCat !== 'all' || !!qcBrand || groceryFiltersOn(qcFlt);

  const circleCategories = useMemo(() => {
    const all = { id: 'all', name: 'All', icon: LayoutGrid };
    const every = [...products, ...moreProducts];
    const names = [...new Set(every.map(p => p.category).filter(Boolean))];
    return [
      all,
      ...names.map(name => {
        const image = every.find(p => p.category === name)?.image;
        return image ? { id: name, name, image } : { id: name, name, icon: ShoppingBasket };
      }),
    ];
  }, [products, moreProducts]);

  const shownProducts = useMemo(
    () =>
      applyGroceryFilters(
        products.filter(
          p =>
            p.available &&
            (activeCat === 'all' || p.category === activeCat) &&
            (!qcBrand || p.brandName === qcBrand) &&
            (!q || matchesProduct(p, q)),
        ),
        qcFlt,
      ),
    [products, activeCat, q, qcBrand, qcFlt],
  );

  // the shelf above is one store's; a search also looks in every other store that serves the point
  const grocerySearch = useGrocerySearch(searchQuery, point);
  const foundStores = q ? grocerySearch.stores : NO_STORES;
  const otherProducts = useMemo(
    () =>
      applyGroceryFilters(
        (q ? grocerySearch.rows : moreProducts).filter(p => p.storeId !== qcStoreId && (activeCat === 'all' || p.category === activeCat) && (!qcBrand || p.brandName === qcBrand)),
        qcFlt,
      ),
    [q, grocerySearch.rows, moreProducts, qcStoreId, activeCat, qcBrand, qcFlt],
  );

  const qcSections = useMemo(() => {
    const avail = products.filter(p => p.available);
    const off = p => (p.mrp > p.price ? (p.mrp - p.price) / p.mrp : 0);
    const out = [];
    const byId = new Map(avail.map(p => [p.id, p]));
    const soldFirst = (topSold.data || []).map(t => byId.get(t.itemId)).find(p => p?.image);
    const shopPhoto = soldFirst?.image || avail.find(p => p.image)?.image || '';
    const sellerList = [...(qcSellers.data || [])]
      .map(st => (st.image || st.logo || st.id !== qcStoreId ? st : { ...st, image: shopPhoto }))
      .sort((a, b) => Number(b.open) - Number(a.open));
    if (sellerList.length >= 1) out.push({ key: 'stores', title: 'Top Sellers', items: sellerList, cat: null, stores: true });
    // the admin's day offer ("Sunday Bazaar") on this store's products today: right under the sellers
    const bazaar = avail.filter(p => p.dayOffer);
    if (bazaar.length) out.push({ key: 'daydeals', title: bazaar[0].dayOffer.title || 'Sunday Bazaar', items: bazaar.slice(0, 12), cat: null, day: true });
    const offers = avail.filter(p => off(p) > 0).sort((a, b) => off(b) - off(a)).slice(0, 10);
    if (offers.length >= 3) out.push({ key: 'offers', title: 'Top Offers', items: offers, cat: null });
    const by = new Map();
    for (const p of avail) {
      if (!p.category) continue;
      if (!by.has(p.category)) by.set(p.category, []);
      by.get(p.category).push(p);
    }
    for (const [cat, items] of by) out.push({ key: cat, title: cat, items: items.slice(0, 10), cat });
    const elsewhere = new Map();
    for (const p of moreProducts) {
      if (!p.category) continue;
      if (!elsewhere.has(p.category)) elsewhere.set(p.category, []);
      elsewhere.get(p.category).push(p);
    }
    for (const [cat, items] of elsewhere) out.push({ key: `more:${cat}`, title: by.has(cat) ? `More ${cat}` : cat, items: items.slice(0, 10), cat, more: true });
    return out;
  }, [products, moreProducts, topSold.data, qcSellers.data, qcStoreId]);
  // brands and filters stand after the first shelf of products; with a single shelf they go above it, so they never close the page alone
  const qcToolsAt = qcSections.length > 2 ? 1 : 0;

  const qcBrands = useMemo(() => {
    const by = new Map();
    for (const p of products) {
      if (!p.brandName || !p.available) continue;
      const b = by.get(p.brandName) || { id: p.brandName, name: p.brandName, logo: '', dishes: 0 };
      if (!b.logo && p.image) b.logo = p.image;
      b.dishes += 1;
      by.set(p.brandName, b);
    }
    return [...by.values()].filter(b => b.dishes >= 1).sort((a, b) => b.dishes - a.dishes || a.name.localeCompare(b.name)).slice(0, 14);
  }, [products]);

  const clearFilters = useCallback(() => {
    setActiveCat('all');
    setSearchQuery('');
    setQcBrand('');
    setQcFlt(NO_GROCERY_FILTERS);
  }, []);

  const onScroll = useAnimatedScrollHandler({
    onScroll: e => {
      if (activeTabKeySV.value === 'Dailyneeds') {
        const y = e.contentOffset.y;
        activeScrollY.value = y;
        trackTop(y);
        const vis = y < heroH ? 1 : 0;
        if (heroVisSV.value !== vis) {
          heroVisSV.value = vis;
          runOnJS(onHeroVisChange)(vis === 1);
        }
      }
    },
  });

  const handleScrollSettle = useCallback(
    e => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      tabScrollOffsets.current.Dailyneeds = contentOffset.y;
      if (contentOffset.y + layoutMeasurement.height > contentSize.height - 900) {
        setLimit(n => n + PAGE);
      }
    },
    [tabScrollOffsets],
  );

  const backToTop = useCallback(() => {
    listRef.current?.scrollTo({ y: 0, animated: true });
    tabScrollOffsets.current.Dailyneeds = 0;
    onHeroVisChange(true);
    hideTop();
  }, [tabScrollOffsets, onHeroVisChange, hideTop]);

  const stickyInset = useSafeAreaInsets().top;
  const loadingDaily = (qc.loading && !qc.data) || (!!qc.data && qcSellers.loading && !qcSellers.data);
  const failedDaily = !!qc.error && !qc.data;
  const productWidth = Math.floor((width - 32 - 24) / 3);
  const heading = (title, route, mark, params) => renderSectionHeading(s, colors, nav, 'grocery', title, route, mark, params);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView
        ref={listRef}
        onScroll={onScroll}
        onScrollEndDrag={handleScrollSettle}
        onMomentumScrollEnd={handleScrollSettle}
        scrollEventThrottle={16}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingTop: Math.max(heroH - stickyInset, 0), paddingBottom: tabTop + 8 }}
        refreshControl={
          <AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} progressViewOffset={heroH} />
        }
      >
        <View style={s.stickyBlock}>
          <View style={{ height: stickyInset }} />
          <View style={s.searchRow}>
            <View style={{ flex: 1 }}>
              <View style={s.searchInputWrap}>
                <Search size={20} color={colors.verticals.grocery.ink} strokeWidth={2.6} />
                <View style={s.searchHintBox}>
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder={hint ? undefined : placeholder}
                    placeholderTextColor={colors.muted}
                    style={[s.searchTextInput, { marginLeft: 0 }]}
                    returnKeyType="search"
                    autoCorrect={false}
                    accessibilityLabel="Search"
                  />
                  {!searchQuery && hint ? (
                    <View pointerEvents="none" style={s.searchHintOverlay}>
                      <RotatingHint {...hint} style={[s.searchHintText, { color: colors.muted }]} />
                    </View>
                  ) : null}
                </View>
                {searchQuery ? (
                  <Press onPress={() => setSearchQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                    <X size={18} color={colors.textSecondary} />
                  </Press>
                ) : null}
                <Press onPress={() => onOpenVoice(setSearchQuery)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Search by voice">
                  <Mic size={20} color={colors.verticals.grocery.ink} />
                </Press>
              </View>
            </View>
          </View>

          <ChipRail activeKey={activeCat} hintKey="home-Dailyneeds" eager={8} contentContainerStyle={s.circleCatsContainer}>
            {loadingDaily
              ? [0, 1, 2, 3, 4].map(i => (
                  <View key={i} style={s.circleCatItem} accessibilityRole="progressbar" accessibilityLabel="Loading categories">
                    <Skeleton width={52} height={52} rounded={26} />
                    <View style={{ height: 26, marginTop: 4, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                      <Skeleton width={52} height={10} rounded={5} />
                      <Skeleton width={34} height={10} rounded={5} />
                    </View>
                  </View>
                ))
              : null}
            {(loadingDaily ? [] : circleCategories).map(cat => {
              const isSelected = activeCat === cat.id;
              return (
                <Press key={cat.id} onPress={() => setActiveCat(cat.id)} style={s.circleCatItem}>
                  <Pop active={isSelected}>
                    <View
                      style={[
                        s.circleCatImgWrap,
                        isSelected && [s.circleCatImgWrapActive, { borderColor: dailyColor }],
                      ]}
                    >
                      {cat.icon ? (
                        <View style={[s.circleCatIconBox, { backgroundColor: isSelected ? dailyColor : colors.chipBg }]}>
                          <cat.icon size={22} color={isSelected ? '#FFFFFF' : colors.textSecondary} />
                        </View>
                      ) : (
                        <NetImage uri={cat.image} style={s.circleCatImg} />
                      )}
                    </View>
                  </Pop>
                  <Text
                    numberOfLines={2}
                    style={[s.circleCatLabel, isSelected && [s.circleCatLabelActive, { color: dailyColor }]]}
                  >
                    {cat.name}
                  </Text>
                </Press>
              );
            })}
          </ChipRail>
        </View>

        {/* the cards under the header follow the new colours a frame after the header and the page (see DeferredTheme) */}
        <DeferredTheme active={false} lag={16}>
        <View style={{ paddingHorizontal: 16, marginTop: 2 }}>
          {/* a search puts its results first: the banner would push them off the screen */}
          {searchQuery.trim() ? null : (
            <Later height={0} delay={60}>
              {dailyBanners.loading && !dailyBanners.data ? <HomeBannerSkeleton /> : <HomeBanners banners={dailyBanners.data || []} onOpen={onOpenBanner} service="grocery" />}
            </Later>
          )}
          {loadingDaily ? (
            <View accessibilityRole="progressbar" accessibilityLabel="Loading">
              {[{ seller: true }, { seller: false }, { seller: false }].map((row, i) => (
                <View key={i} style={{ marginTop: i === 0 ? 0 : 14 }}>
                  <View style={s.sectionHeadRow}>
                    <Skeleton width={row.seller ? 110 : 150} height={18} rounded={9} />
                    <Skeleton width={56} height={14} rounded={7} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, overflow: 'hidden', paddingBottom: 6 }}>
                    {(row.seller ? [0, 1] : [0, 1, 2, 3]).map(k => (row.seller ? <SellerRailCardSkeleton key={k} width={216} /> : <ProductCardSkeleton key={k} width={104} />))}
                  </View>
                </View>
              ))}
            </View>
          ) : failedDaily ? (
            <ErrorState title="Could not load the store" body={qc.error} onAction={qc.reload} compact />
          ) : !qcStoreRef ? (
            <EmptyState
              icon={ShoppingBasket}
              compact
              title={qc.data?.message ? 'Not delivering here yet' : 'No store near you yet'}
              body={qc.data?.message || 'The grocery store is not available in your area yet.'}
              actionLabel="Refresh"
              onAction={qc.reload}
            />
          ) : !filtersOn ? (
            <>
              {qcSections.map((sec, i) => (
                <React.Fragment key={sec.key}>
                  <DeferIf on={!sec.stores} height={250} delay={60 + 110 * i}>
                    <View style={{ marginTop: i === 0 ? 0 : 14 }}>
                      {/* Top Sellers opens the full sellers list, Top Offers the shelf with "offers only" on, a category its own shelf */}
                      {sec.more
                        ? heading(sec.title)
                        : sec.day
                        ? heading(sec.title, 'DayDeals', CalendarHeart, { vertical: 'qc' })
                        : heading(sec.title, sec.stores ? 'GrocerySellers' : 'Grocery', null, sec.cat ? { cat: sec.cat } : sec.key === 'offers' ? { offers: true } : undefined)}
                      <HRail
                        data={sec.items}
                        contentStyle={{ gap: 10, paddingBottom: 6 }}
                        render={(prod, idx) =>
                          sec.stores ? (
                            <SellerRailCard
                              index={idx}
                              store={prod}
                              width={216}
                              onOpen={() => nav.navigate('Grocery', { storeId: prod.id })}
                            />
                          ) : (
                            <ProductCard
                              index={idx}
                              p={prod}
                              store={sec.more ? storeOfProduct(prod) : qcStoreRef}
                              showStore={sec.more}
                              width={104}
                              closed={sec.more ? !prod.storeOpen : qcStore?.open === false}
                              onOpen={() => nav.navigate('Dish', { id: prod.id, storeId: sec.more ? prod.storeId : qcStore?.id, dish: prod, vertical: 'qc' })}
                              onChoose={d => onChoose(d, sec.more ? storeOfProduct(prod) : qcStoreRef)}
                            />
                          )
                        }
                      />
                    </View>
                  </DeferIf>
                  {i === qcToolsAt && qcBrands.length > 0 ? (
                    <Later height={150} delay={260}>
                      <View style={{ marginTop: 14 }}>
                        <FoodBrands service="grocery" brands={qcBrands} loading={false} selectedId={qcBrand} onSelect={setQcBrand} />
                      </View>
                    </Later>
                  ) : null}
                  {i === qcToolsAt ? <View style={{ marginBottom: -12 }}><GroceryFilters value={qcFlt} onChange={setQcFlt} /></View> : null}
                </React.Fragment>
              ))}
              {qcSections.length === 0 ? (
                <EmptyState icon={ShoppingBasket} compact title="No products yet" body="Products will show up here soon." actionLabel="Refresh" onAction={qc.reload} />
              ) : null}
            </>
          ) : (
            <>
              {/* like the banner, the brands stay away while a text is typed, or the keyboard covers every result */}
              {qcBrands.length > 0 && (!q || qcBrand) ? (
                <View style={{ marginBottom: 12 }}>
                  <FoodBrands service="grocery" brands={qcBrands} loading={false} selectedId={qcBrand} onSelect={setQcBrand} />
                </View>
              ) : null}
              <GroceryFilters value={qcFlt} onChange={setQcFlt} />
              {foundStores.length ? (
                <View style={{ marginBottom: 14 }}>
                  {heading('Stores')}
                  <HRail
                    data={foundStores}
                    contentStyle={{ gap: 10, paddingBottom: 6 }}
                    render={(st, idx) => <SellerRailCard index={idx} store={st} width={216} onOpen={() => nav.navigate('Grocery', { storeId: st.id })} />}
                  />
                </View>
              ) : null}
              {foundStores.length && !shownProducts.length && !otherProducts.length ? null : heading(qcBrand || (activeCat !== 'all' ? activeCat : 'Results'), shownProducts.length ? 'Grocery' : null)}
              {shownProducts.length === 0 && (otherProducts.length > 0 || foundStores.length > 0) ? null : shownProducts.length === 0 && grocerySearch.pending ? (
                <View style={s.productsGrid} accessibilityRole="progressbar" accessibilityLabel="Searching">
                  {[0, 1, 2].map(i => <ProductCardSkeleton key={i} width={productWidth} />)}
                </View>
              ) : shownProducts.length === 0 && grocerySearch.error ? (
                <ErrorState title="Search did not work" body={grocerySearch.error} onAction={grocerySearch.retry} compact />
              ) : shownProducts.length === 0 ? (
                <EmptyState
                  icon={ShoppingBasket}
                  compact
                  title="No products match"
                  body="Try another name, brand or category."
                  actionLabel="Clear filters"
                  onAction={clearFilters}
                />
              ) : (
                <View style={s.productsGrid}>
                  <ProgressiveList
                    key={`${activeCat}|${qcBrand}|${JSON.stringify(qcFlt)}`}
                    items={shownProducts.slice(0, limit)}
                    start={6}
                    step={3}
                    ms={70}
                    render={(prod, i) => (
                      <ProductCard
                        key={prod.id}
                        index={i}
                        p={prod}
                        store={qcStoreRef}
                        width={productWidth}
                        closed={qcStore?.open === false}
                        onOpen={() => nav.navigate('Dish', { id: prod.id, storeId: qcStore?.id, dish: prod, vertical: 'qc' })}
                        onChoose={d => onChoose(d, qcStoreRef)}
                      />
                    )}
                  />
                </View>
              )}
              {otherProducts.length > 0 ? (
                <View style={{ marginTop: shownProducts.length ? 16 : 0 }}>
                  {shownProducts.length ? heading('From other stores') : null}
                  <View style={s.productsGrid}>
                    {otherProducts.slice(0, limit).map((prod, i) => {
                      const from = storeOfProduct(prod);
                      return (
                        <ProductCard
                          key={prod.id}
                          index={i}
                          p={prod}
                          store={from}
                          showStore
                          width={productWidth}
                          closed={!prod.storeOpen}
                          onOpen={() => nav.navigate('Dish', { id: prod.id, storeId: prod.storeId, dish: prod, vertical: 'qc' })}
                          onChoose={d => onChoose(d, from)}
                        />
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </>
          )}
        </View>
        </DeferredTheme>
        <HomeFooter service="grocery" />
        <CartBarSpace />
      </Animated.ScrollView>

      <BackToTopPill visible={showTop} service="grocery" tabTop={tabTop} onPress={backToTop} />
    </View>
  );
});

/**
 * 3. RIDES TAB CONTENT (memoized, independent scroll).
 */
const RidesTab = React.memo(function RidesTab({
  heroH,
  tabTop,
  pickupText,
  wherePoint,
  addresses,
  selectedLat,
  selectedLng,
  rideServices,
  hint,
  placeholder,
  onOpenBanner,
  rideListRef,
  activeScrollY,
  activeTabKeySV,
  heroVisSV,
  onHeroVisChange,
  tabScrollOffsets,
  onReadyChange,
}) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const listRef = useRef(null);

  const rideBanners = useAsync('banners:taxi', () => listBanners({ vertical: 'taxi' }), { enabled: true });
  const vehicles = useAsync(
    'taxi:vehicles:home',
    () => listVehicleTypes(selectedLat ?? DEFAULT_POINT.lat, selectedLng ?? DEFAULT_POINT.lng),
    { enabled: true },
  );
  const rideList = useMemo(() => vehicles.data || [], [vehicles.data]);
  useEffect(() => {
    rideListRef.current = rideList;
  }, [rideList, rideListRef]);

  const isReady = !!vehicles.data;
  useEffect(() => {
    onReadyChange('Rides', isReady);
  }, [isReady, onReadyChange]);

  const ridePlaces = usePlaceChips({ addresses });
  const openRideService = useRideServiceOpener(rideList);
  const pull = usePullRefresh(() => [vehicles.reload(), rideBanners.reload()]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: e => {
      if (activeTabKeySV.value === 'Rides') {
        const y = e.contentOffset.y;
        activeScrollY.value = y;
        const vis = y < heroH ? 1 : 0;
        if (heroVisSV.value !== vis) {
          heroVisSV.value = vis;
          runOnJS(onHeroVisChange)(vis === 1);
        }
      }
    },
  });

  const handleScrollSettle = useCallback(
    e => {
      tabScrollOffsets.current.Rides = e.nativeEvent.contentOffset.y;
    },
    [tabScrollOffsets],
  );

  const stickyInset = useSafeAreaInsets().top;
  const openTaxi = useCallback(() => nav.navigate('Taxi'), [nav]);
  const openRideServices = useCallback(() => nav.navigate('RideServices'), [nav]);
  const pickVehicle = useCallback(id => nav.navigate('Taxi', { vehicleId: id }), [nav]);
  const pickPlace = useCallback(p => nav.navigate('Taxi', { drop: { lat: p.lat, lng: p.lng, text: p.text } }), [nav]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView
        ref={listRef}
        onScroll={onScroll}
        onScrollEndDrag={handleScrollSettle}
        onMomentumScrollEnd={handleScrollSettle}
        scrollEventThrottle={16}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingTop: Math.max(heroH - stickyInset, 0), paddingBottom: tabTop + 8 }}
        refreshControl={
          <AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} progressViewOffset={heroH} />
        }
      >
        <View style={s.stickyBlock}>
          <View style={{ height: stickyInset }} />
          <View style={s.searchRow}>
            <View style={{ flex: 1 }}>
              <Press style={s.searchInputWrap} onPress={openTaxi}>
                <Search size={18} color={colors.textSecondary} />
                {hint ? (
                  <RotatingHint {...hint} containerStyle={s.searchHintBox} style={[s.searchHintText, { color: colors.muted }]} />
                ) : (
                  <Text style={[s.searchTextInput, { color: colors.muted }]} numberOfLines={1}>
                    {placeholder}
                  </Text>
                )}
              </Press>
            </View>
          </View>
        </View>

        <RidesHome
          pickupText={pickupText}
          point={wherePoint}
          vehicles={vehicles}
          places={ridePlaces}
          onOpen={openTaxi}
          services={rideServices}
          banners={rideBanners.data || []}
          bannersLoading={rideBanners.loading && !rideBanners.data}
          onOpenBanner={onOpenBanner}
          onService={openRideService}
          onViewAll={openRideServices}
          onPickVehicle={pickVehicle}
          onPlace={pickPlace}
        />
        <HomeFooter service="taxi" />
      </Animated.ScrollView>
    </View>
  );
});

/**
 * 4. SERVICES TAB CONTENT (memoized, independent scroll + category filter + quick fixes).
 */
const ServicesTab = React.memo(function ServicesTab({
  heroH,
  tabTop,
  where,
  pkey,
  hint,
  placeholder,
  onOpenBanner,
  onOpenVoice,
  activeScrollY,
  activeTabKeySV,
  heroVisSV,
  onHeroVisChange,
  tabScrollOffsets,
  onReadyChange,
}) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const sv = colors.verticals.services;
  const nav = useNavigation();
  const { requireAuth } = useAuth();
  const listRef = useRef(null);
  const [q, setQ] = useState('');
  const { visible: showTop, track: trackTop, hide: hideTop } = useBackToTop();

  const serviceBanners = useAsync('banners:services', () => listBanners({ vertical: 'services' }), { enabled: true });
  const servicesCatalog = useAsync(
    `services:catalog:${pkey}::${q.trim().toLowerCase()}`,
    () => listCatalog({ at: where.point, search: q.trim().toLowerCase() }),
    { enabled: !!where.point || where.status !== 'detecting' },
  );
  const isReady = !!servicesCatalog.data;
  useEffect(() => {
    onReadyChange('Services', isReady);
  }, [isReady, onReadyChange]);

  const pull = usePullRefresh(() => [servicesCatalog.reload(), serviceBanners.reload()]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: e => {
      if (activeTabKeySV.value === 'Services') {
        const y = e.contentOffset.y;
        activeScrollY.value = y;
        trackTop(y);
        const vis = y < heroH ? 1 : 0;
        if (heroVisSV.value !== vis) {
          heroVisSV.value = vis;
          runOnJS(onHeroVisChange)(vis === 1);
        }
      }
    },
  });

  const handleScrollSettle = useCallback(
    e => {
      const y = e.nativeEvent.contentOffset.y;
      tabScrollOffsets.current.Services = y;
    },
    [tabScrollOffsets],
  );

  const backToTop = useCallback(() => {
    listRef.current?.scrollTo({ y: 0, animated: true });
    tabScrollOffsets.current.Services = 0;
    onHeroVisChange(true);
    hideTop();
  }, [tabScrollOffsets, onHeroVisChange, hideTop]);

  const openAllCategories = useCallback(() => nav.navigate('ServiceCategories'), [nav]);
  const openAllServices = useCallback(() => nav.navigate('Services'), [nav]);
  const openCategoryScreen = useCallback(
    cat => nav.navigate('Services', { categoryId: cat.id, categoryName: cat.name }),
    [nav],
  );
  const stickyInset = useSafeAreaInsets().top;
  const openServiceDetail = useCallback(
    item => nav.navigate('ServiceDetail', { id: item.id, at: where.point || undefined }),
    [nav, where.point],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView
        ref={listRef}
        onScroll={onScroll}
        onScrollEndDrag={handleScrollSettle}
        onMomentumScrollEnd={handleScrollSettle}
        scrollEventThrottle={16}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingTop: Math.max(heroH - stickyInset, 0), paddingBottom: tabTop + 8 }}
        refreshControl={
          <AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} progressViewOffset={heroH} />
        }
      >
        <View style={s.stickyBlock}>
          <View style={{ height: stickyInset }} />
          <View style={s.searchRow}>
            <View style={{ flex: 1 }}>
              <View style={s.searchInputWrap}>
                <Search size={18} color={colors.textSecondary} />
                <View style={s.searchHintBox}>
                  <TextInput
                    value={q}
                    onChangeText={setQ}
                    placeholder={hint ? undefined : placeholder}
                    placeholderTextColor={colors.muted}
                    style={[s.searchTextInput, { marginLeft: 0 }]}
                    returnKeyType="search"
                    autoCorrect={false}
                    accessibilityLabel="Search"
                  />
                  {!q && hint ? (
                    <View pointerEvents="none" style={s.searchHintOverlay}>
                      <RotatingHint {...hint} style={[s.searchHintText, { color: colors.muted }]} />
                    </View>
                  ) : null}
                </View>
                {q ? (
                  <Press onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search">
                    <X size={18} color={colors.textSecondary} />
                  </Press>
                ) : null}
                <Press onPress={() => onOpenVoice(setQ)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Search by voice">
                  <Mic size={18} color={sv.color} />
                </Press>
              </View>
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 2 }}>
          {serviceBanners.loading && !serviceBanners.data ? (
            <HomeBannerSkeleton ratio={0.48} />
          ) : (
            <HomeBanners banners={serviceBanners.data || []} onOpen={onOpenBanner} ratio={0.48} service="services" />
          )}
        </View>

        <ServicesHome
          categories={servicesCatalog.data?.categories || []}
          services={servicesCatalog.data?.services || []}
          loading={servicesCatalog.loading && !servicesCatalog.data}
          error={servicesCatalog.error}
          serviceable={servicesCatalog.data?.serviceable}
          unavailableMessage={servicesCatalog.data?.message}
          query={q}
          onOpenCategoryScreen={openCategoryScreen}
          onOpenAllCategories={openAllCategories}
          onOpenAllServices={openAllServices}
          onOpenService={openServiceDetail}
          onReload={servicesCatalog.reload}
        />

        <HomeFooter service="services" />
        <CartBarSpace />
      </Animated.ScrollView>

      <BackToTopPill visible={showTop} service="services" tabTop={tabTop} onPress={backToTop} />
    </View>
  );
});

/** One tab page. It reads "am I the open module" from the store itself, so a switch re-renders only the two slots that change. */
function TabSlot({ k, keySV, children }) {
  const active = useHomeModule(st => st.key === k);
  const drawn = useHomeModule(st => !!st.warm[k]);
  const ready = useHomeModule(st => !!st.ready[k]);
  return (
    <KeepAlive active={active} mounted={active || drawn} ready={ready} style={StyleSheet.absoluteFill} slotKey={k} keySV={keySV}>
      {children}
    </KeepAlive>
  );
}

/**
 * Light status-bar icons while the coloured header is behind them; the theme's own once the page has scrolled under the plain
 * strip. Mounted only while Home is the focused screen, so every other screen keeps the app-wide StatusBar (App.js).
 */
function HomeStatusBar() {
  const hero = useHomeModule(st => st.hero);
  const focused = useIsFocused();
  const { isDark } = useTheme();
  if (!focused) return null;
  return <StatusBar barStyle={hero || isDark ? 'light-content' : 'dark-content'} />;
}

/** The floating cart bar hides on Rides; it reads the open module itself. */
function CartBarSlot({ bottomOffset }) {
  const onRides = useHomeModule(st => st.key === 'Rides');
  return <FloatingCartBar bottomOffset={bottomOffset} visible={!onRides} />;
}

export default function HomeScreen() {
  const { tabTop } = useBottomSpace();
  const s = useThemedStyles(makeStyles);
  const { colors, isDark, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const { user } = useAuth();
  const { heroImages, rideServices, enabledServices, features } = useAppConfig();
  const { selected, addresses } = useAddresses();
  const modulesRef = useGuideTarget('modules', { radius: 22, pad: 4 });
  const searchRef = useGuideTarget('search', { radius: 23, pad: 4 });
  const catsRef = useGuideTarget('categories', { radius: 14, pad: 0 });

  // the open module lives in navigation/homeModule.js (not state here): a top-bar tap must not re-render this whole screen
  const activeKeyRef = useRef('Food');
  useEffect(() => () => resetHomeModule(), []);
  const [choosing, setChoosing] = useState(null); // { dish, store } being customised
  const [voiceOpen, setVoiceOpen] = useState(false);
  const voiceTargetRef = useRef(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [whereOpen, setWhereOpen] = useState(false);
  const [soon, setSoon] = useState(null);
  const { greeting, meal } = useGreeting();

  // Tab pages stay drawn once built (see KeepAlive and TabSlot). Rides and Dailyneeds prefetch + warm staggered after launch,
  // avoiding the 3500ms bottom-tab preload window in RootNavigator.
  const onReadyChange = setModuleReady;

  // The background work starts once the Food page has its lists, not at fixed times after mount: a new customer's location question
  // pauses the app (its timers too), and on the answer every timer fired together and raced the Food lists (1.35 s of busy JS,
  // measured 1 Dec). Without Food data (no location) it starts a few seconds after the location question is answered.
  useEffect(() => {
    let alive = true;
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    let started = false;
    const startBackground = () => {
      if (!alive || started) return;
      started = true;
      later(() => {
        const lat = selected?.lat ?? DEFAULT_POINT.lat;
        const lng = selected?.lng ?? DEFAULT_POINT.lng;
        prefetch('taxi:vehicles:home', () => listVehicleTypes(lat, lng));
        prefetch('banners:taxi', () => listBanners({ vertical: 'taxi' }));
        const qcPoint = selected?.lat != null && selected?.lng != null ? { lat: selected.lat, lng: selected.lng } : null;
        if (qcPoint) {
          prefetch(`qc:catalog:@${pointKey(qcPoint)}`, () => getQcCatalog(undefined, qcPoint));
          prefetch(`qc:sellers:${pointKey(qcPoint)}`, () => listStores('qc', { limit: 10, point: qcPoint }));
        }
        prefetch('banners:qc', () => listBanners({ vertical: 'qc' }));
        prefetch('banners:services', () => listBanners({ vertical: 'services' }));
      }, 200);
      later(() => warmModule('Rides'), 600);
      later(() => warmModule('Dailyneeds'), 1500);
      later(() => warmModule('Services'), 2100);
      // inlineRequires loads a screen's code on its first use, so the first dish opened after a launch stalled ~1 s (measured 29 Nov: frames of
      // 629 and 980 ms). Loading the Dish page's code while Home is idle moves that work out of the tap.
      later(() => {
        try {
          require('./DishScreen');
        } catch (e) {
          // a failed warm-up only means the page loads on its first open, as before
        }
      }, 2800);
    };
    const off = whenModuleReady('Food', startBackground);
    later(() => {
      locationAskSettled().then(() => {
        if (alive && !started) later(startBackground, 4000);
      });
    }, 300);
    return () => {
      alive = false;
      off();
      timers.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const where = useDeliveryPoint(true);
  const pkey = where.point ? `${where.point.lat.toFixed(3)},${where.point.lng.toFixed(3)}` : 'none';
  // the header names the place the phone is at ("Vijay Nagar" / "Indore, Madhya Pradesh"), not just "Current location"
  const [herePlace, setHerePlace] = useState(null);
  const onDevice = where.source === 'device';
  useEffect(() => {
    if (!onDevice || !where.point) return undefined;
    let alive = true;
    reverseGeocode(where.point.lat, where.point.lng).then(a => {
      if (!alive || !a) return;
      const title = a.area || a.road || a.city || '';
      const sub = [a.area ? a.city : '', a.state].filter(Boolean).join(', ') || (a.text || '').split(',').slice(1, 3).join(',').trim();
      setHerePlace(title ? { title, sub } : null);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onDevice, pkey]);

  // The admin can switch a whole service off (Master > Platform settings > Customer app): its tab leaves the switcher.
  // If every one is off we keep them all rather than show an empty bar.
  // A module switched off in Master > Feature flags is gone for good, even in that case (all of them off: App.js shows "service not available").
  const modules = useMemo(() => {
    const offered = MODULES.filter(m => features?.[FEATURE_OF[m.key]] !== false);
    const pool = offered.length ? offered : MODULES;
    const on = pool.filter(m => enabledServices[SERVICE_FLAG[m.key]] !== false);
    // `pill`: the bright fill of the switcher's sliding pill for this service
    return (on.length ? on : pool).map(m => ({
      ...m,
      color: colors.verticals[m.service].color,
      lightBg: colors.verticals[m.service].tint,
      pill: colors.verticals[m.service].pill || colors.verticals[m.service].color,
    }));
  }, [colors, enabledServices, features]);

  const [heroH, setHeroH] = useState(() => 236 + Math.max(insets.top, 0));
  const onHeroLayout = useCallback(e => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (h > 0) setHeroH(cur => (cur === h ? cur : h));
  }, []);

  const activeScrollY = useSharedValue(0);
  const activeTabKeySV = useSharedValue('Food');
  const heroVisSV = useSharedValue(1);
  const tabScrollOffsets = useRef({ Food: 0, Dailyneeds: 0, Rides: 0, Services: 0 });

  const heroSlideStyle = useAnimatedStyle(() => {
    const y = Math.max(0, Math.min(activeScrollY.value, heroH));
    return { transform: [{ translateY: -y }] };
  }, [heroH]);
  // the address and the icons are gone before they slide under the clock and the battery
  const topRowStyle = useAnimatedStyle(() => ({ opacity: interpolate(activeScrollY.value, [4, 34], [1, 0], Extrapolation.CLAMP) }));
  const greetStyle = useAnimatedStyle(() => ({
    // the header moves up with the page, so the words stay readable until they reach the status bar (about 70 dp) and fade only there
    opacity: interpolate(activeScrollY.value, [66, 116], [1, 0], Extrapolation.CLAMP),
  }));
  const statusFillStyle = useAnimatedStyle(() => {
    const edge = Math.max(40, heroH - insets.top);
    return { opacity: interpolate(activeScrollY.value, [edge - 15, edge], [0, 1], Extrapolation.CLAMP) };
  }, [heroH, insets.top]);

  // Centralized switch handler: updates activeService synchronously so TabBar and HomeScreen commit together with zero cascading renders.
  const switchModule = useCallback(
    key => {
      if (!key || key === activeKeyRef.current) return;
      const m = MODULES.find(x => x.key === key);
      if (!m) return;
      Keyboard.dismiss(); // the search box of the page left behind must not keep the keyboard
      activeKeyRef.current = key;
      activeTabKeySV.value = key;
      const nextY = tabScrollOffsets.current[key] || 0;
      activeScrollY.value = nextY;
      const vis = nextY < heroH;
      heroVisSV.value = vis ? 1 : 0;
      setActiveService(m.service);
      selectModule(key, vis); // one store update: open module, hero state, page drawn. HomeScreen itself does not re-render.
    },
    [activeScrollY, activeTabKeySV, heroVisSV, heroH],
  );

  // Another screen asked for a service (e.g. an emptied grocery cart sends the customer back to Dailyneeds): follow it.
  // Listens from an effect (not a hook that re-renders), so a plain switch does not run this screen again.
  const switchRef = useRef(switchModule);
  switchRef.current = switchModule;
  useEffect(() => {
    const follow = () => {
      const want = getActiveService();
      const cur = MODULES.find(x => x.key === activeKeyRef.current);
      if (cur && cur.service === want) return;
      const m = MODULES.find(x => x.service === want);
      if (m) switchRef.current(m.key);
    };
    follow();
    return subscribeActiveService(follow);
  }, []);

  // the open tab was just switched off by the admin: move to the first one that is still on
  useEffect(() => {
    if (!modules.some(m => m.key === activeKeyRef.current)) switchModule(modules[0].key);
  }, [modules, switchModule]);

  const rideListRef = useRef([]);
  const openRideService = useRideServiceOpener(rideListRef.current);
  // openBanner goes to all four tab pages as a prop. It must keep ONE identity: openRideService changes when the ride types arrive and
  // where.point when the place is found, and each change re-rendered Food, Dailyneeds, Rides and Services (100-337 ms each, measured 28 Nov
  // at launch). It reads the latest of both through refs instead.
  const latestOpen = useRef({ openRideService, point: where.point });
  latestOpen.current = { openRideService, point: where.point };
  const openBanner = useCallback(
    a =>
      a.type === 'store'
        ? nav.navigate('Restaurant', { id: a.id })
        : a.type === 'service'
          ? nav.navigate('ServiceDetail', { id: a.id, at: latestOpen.current.point || undefined })
          : a.type === 'ride'
            ? latestOpen.current.openRideService(a.service)
            : nav.navigate(a.name),
    [nav],
  );

  const choose = useCallback((dish, store) => setChoosing({ dish, store }), []);
  const onPickMap = useCallback(() => setMapOpen(true), []);
  const onOpenVoice = useCallback(setter => {
    voiceTargetRef.current = setter;
    setVoiceOpen(true);
  }, []);
  // nothing saved to choose from (guest or new account): a sheet with GPS and map, not a page that only asks to log in
  const noAddresses = !user || addresses.length === 0;
  const onOpenAddresses = useCallback(() => (noAddresses ? setWhereOpen(true) : nav.navigate('Addresses', { select: true })), [nav, noAddresses]);
  const onOpenNotifications = useCallback(() => nav.navigate('Notifications'), [nav]);

  const usingPlace = !selected && where.point;
  const addressTitle = selected
    ? selected.label || 'Current location'
    : usingPlace
    ? (onDevice && herePlace?.title) || where.label
    : where.status === 'detecting'
    ? 'Locating you…'
    : user
    ? 'Add address'
    : 'Set location';
  const addressSub = selected
    ? [selected.line1, selected.city].filter(Boolean).join(', ') || 'Tap to change'
    : usingPlace
    ? (onDevice && herePlace?.sub) || 'Tap to change'
    : where.status === 'detecting'
    ? 'Getting your current location'
    : 'Tap to set...';
  const pickupText = selected
    ? [selected.line1, selected.city].filter(Boolean).join(', ') || selected.label || 'Current location'
    : where.point
    ? where.label || 'Current location'
    : 'Current location';
  const firstName = user?.name?.trim() ? user.name.trim().split(/\s+/)[0] : '';
  const mealHeading = { breakfast: 'Popular for Breakfast', lunch: 'Popular for Lunch', snacks: 'Evening Snacks', dinner: 'Popular for Dinner', 'late night': 'Late-Night Cravings' }[meal];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <HomeStatusBar />
      <View style={s.tabsStage}>
        <TabSlot k="Food" keySV={activeTabKeySV}>
          <FoodTab
            heroH={heroH}
            tabTop={tabTop}
            where={where}
            pkey={pkey}
            mealHeading={mealHeading}
            hint={MODULES[0].hint}
            placeholder={MODULES[0].placeholder}
            foodColor={colors.verticals.food.color}
            onChoose={choose}
            onPickMap={onPickMap}
            onOpenBanner={openBanner}
            onOpenVoice={onOpenVoice}
            searchRef={searchRef}
            catsRef={catsRef}
            activeScrollY={activeScrollY}
            activeTabKeySV={activeTabKeySV}
            heroVisSV={heroVisSV}
            onHeroVisChange={setHeroVisible}
            tabScrollOffsets={tabScrollOffsets}
            activeTabRef={activeKeyRef}
            onReadyChange={onReadyChange}
          />
        </TabSlot>

        <TabSlot k="Dailyneeds" keySV={activeTabKeySV}>
          <ThemeOverride brand={GROCERY_BRAND}>
            <DailyneedsTab
              point={where.point}
              heroH={heroH}
              tabTop={tabTop}
              hint={MODULES[2].hint}
              placeholder={MODULES[2].placeholder}
              dailyColor={colors.verticals.grocery.color}
              onChoose={choose}
              onOpenBanner={openBanner}
              onOpenVoice={onOpenVoice}
              activeScrollY={activeScrollY}
              activeTabKeySV={activeTabKeySV}
              heroVisSV={heroVisSV}
              onHeroVisChange={setHeroVisible}
              tabScrollOffsets={tabScrollOffsets}
              onReadyChange={onReadyChange}
            />
          </ThemeOverride>
        </TabSlot>

        <TabSlot k="Rides" keySV={activeTabKeySV}>
          <RidesTab
            heroH={heroH}
            tabTop={tabTop}
            pickupText={pickupText}
            wherePoint={where.point}
            addresses={addresses}
            selectedLat={selected?.lat}
            selectedLng={selected?.lng}
            rideServices={rideServices}
            hint={MODULES[1].hint}
            placeholder={MODULES[1].placeholder}
            onOpenBanner={openBanner}
            rideListRef={rideListRef}
            activeScrollY={activeScrollY}
            activeTabKeySV={activeTabKeySV}
            heroVisSV={heroVisSV}
            onHeroVisChange={setHeroVisible}
            tabScrollOffsets={tabScrollOffsets}
            onReadyChange={onReadyChange}
          />
        </TabSlot>

        <TabSlot k="Services" keySV={activeTabKeySV}>
          <ServicesTab
            heroH={heroH}
            tabTop={tabTop}
            where={where}
            pkey={pkey}
            hint={MODULES[3].hint}
            placeholder={MODULES[3].placeholder}
            onOpenBanner={openBanner}
            onOpenVoice={onOpenVoice}
            activeScrollY={activeScrollY}
            activeTabKeySV={activeTabKeySV}
            heroVisSV={heroVisSV}
            onHeroVisChange={setHeroVisible}
            tabScrollOffsets={tabScrollOffsets}
            onReadyChange={onReadyChange}
          />
        </TabSlot>
      </View>

      <HomeHeroHeader
        modules={modules}
        heroImages={heroImages}
        greeting={greeting}
        firstName={firstName}
        addressTitle={addressTitle}
        addressSub={addressSub}
        isDark={isDark}
        toggleTheme={toggleTheme}
        onSelectModule={switchModule}
        onSoon={setSoon}
        onOpenAddresses={onOpenAddresses}
        onOpenNotifications={onOpenNotifications}
        modulesRef={modulesRef}
        insetsTop={insets.top}
        heroSlideStyle={heroSlideStyle}
        greetStyle={greetStyle}
        topRowStyle={topRowStyle}
        onHeroLayout={onHeroLayout}
      />

      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.bg, zIndex: 25 }, statusFillStyle]} />


      <CartBarSlot bottomOffset={tabTop + 10} />

      <CustomizeSheet
        dish={choosing?.dish || null}
        store={choosing?.store || null}
        visible={!!choosing}
        onClose={() => setChoosing(null)}
      />

      <LiveServiceTheme>
        <VoiceSearchSheet
          visible={voiceOpen}
          onClose={() => setVoiceOpen(false)}
          onText={t => voiceTargetRef.current?.(t)}
        />

        <LocationSheet
          visible={whereOpen}
          current={usingPlace ? addressTitle : ''}
          onClose={() => setWhereOpen(false)}
          onDetect={where.detect}
          onUseDevice={() => setPickedLocation(null)}
          onMap={() => {
            setWhereOpen(false);
            setMapOpen(true);
          }}
          onAddAddress={() => {
            setWhereOpen(false);
            nav.navigate('AddAddress');
          }}
        />

        <LocationPicker
          visible={mapOpen}
          title="Where should we deliver?"
          confirmLabel="Show restaurants here"
          initial={where.point || undefined}
          onClose={() => setMapOpen(false)}
          onPick={({ lat, lng, address }) => {
            setPickedLocation({ lat, lng, label: address?.area || address?.city || 'Chosen location' });
            setMapOpen(false);
          }}
        />
      </LiveServiceTheme>

      <BottomSheet
        visible={!!soon}
        onClose={() => setSoon(null)}
        footer={<Btn title="Got it" onPress={() => setSoon(null)} />}
      >
        {soon ? (
          <View style={{ alignItems: 'center', paddingVertical: 16, gap: 12 }}>
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: soon.lightBg,
              }}
            >
              <soon.icon size={32} color={soon.color} />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '600', color: colors.text }}>
              {soon.title} is coming soon
            </Text>
            <Text style={{ fontSize: 14, textAlign: 'center', color: colors.textSecondary }}>
              We are getting home services ready for you. Food, rides and daily needs are available right now.
            </Text>
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const makeStyles = colors => StyleSheet.create({
  tabsStage: {
    flex: 1,
    overflow: 'hidden',
  },
  heroWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  heroBg: {
    width: '100%',
    paddingBottom: 16,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  // two soft light discs that give the flat colour some depth (Foodie-style)
  heroGlowA: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.07)', top: -70, right: -80 },
  heroGlowB: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.05)', bottom: -60, left: -60 },
  greetBlock: { paddingHorizontal: 16, marginTop: 16 },
  greeting: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  headlineRow: { marginTop: 2 },
  headline: {
    color: '#FFFFFF',
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.4,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  headlineAccent: { color: '#FFE08A' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
  locPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  locIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
    flexShrink: 1,
  },
  locSub: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  hdrIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hdrBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hdrBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  profileAvatarWrap: {
    position: 'relative',
    width: 40,
    height: 40,
  },
  profileAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  guestAvatarBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },

  /* 4 modules DARK GLASS PILL BAR */
  // Hello Parth style: a dark, fully rounded track; a bright pill slides between the services
  moduleGlassBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  modulePillItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 999,
  },
  moduleLit: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  moduleText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#FFFFFF',
  },
  moduleGlassBarStacked: { borderRadius: 24 },
  modulePillItemStacked: { flexDirection: 'column', gap: 3, height: 66, borderRadius: 20 },
  moduleLitStacked: { borderRadius: 20 },
  moduleTextStacked: { fontSize: 12, lineHeight: 16 },
  moduleTextWide: {
    fontSize: 16,
    lineHeight: 20,
  },
  moduleTextActive: {
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  moduleTextInactive: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '700',
  },

  stickyBlock: { backgroundColor: colors.bg, paddingBottom: 4 },
  /* SEARCH ROW & VEG TOGGLE */
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 12,
    gap: 8,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    height: 50,
    borderRadius: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#111827',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  searchTextInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
    paddingVertical: 0,
  },
  searchHintBox: { flex: 1, marginLeft: 8, justifyContent: 'center' },
  searchHintOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center' },
  searchHintText: { fontSize: 14, fontWeight: '500' },
  // Veg Mode: a label over a pill switch, no box (a 52 x 50 tap area around it)
  vegCol: { alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 52, height: 50 },
  vegLabel: { fontSize: 9, lineHeight: 10, fontWeight: '900', letterSpacing: 0.9, color: colors.textSecondary },
  vegTrack: { width: 44, height: 20, borderRadius: 10, ...shadow },
  vegKnob: { position: 'absolute', top: 2, left: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.onPrimary, ...shadow },

  /* CIRCULAR CATEGORIES STRIP */
  circleCatsContainer: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 4,
  },
  circleCatItem: {
    alignItems: 'center',
    width: 74,
  },
  circleCatImgWrap: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.borderLight,
    ...shadow,
  },
  circleCatImgWrapActive: { borderWidth: 2.5 },
  circleCatIconBox: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCatImg: {
    width: '100%',
    height: '100%',
  },
  circleCatLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 15,
  },
  circleCatLabelActive: {
    fontWeight: '700',
  },

  /* FILTER BADGES */
  filterBadgesContainer: {
    paddingHorizontal: 16,
    gap: 8,
    paddingBottom: 4,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    gap: 4,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rupeeIcon: {
    fontSize: 13,
    fontWeight: '600',
    color: '#854D0E',
  },

  /* PROMO BANNER */
  moduleDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.28)' },
  promoBanner: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    ...shadow,
  },
  promoBannerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  promoBannerSub: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  orderNowBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 14,
    alignSelf: 'flex-start',
    marginTop: 10,
  },
  orderNowText: {
    color: '#7E22CE',
    fontSize: 11,
    fontWeight: '600',
  },
  promoBannerImg: {
    width: 90,
    height: 90,
    borderRadius: 45,
  },

  /* BACK TO TOP */
  topWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 900 },
  topPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.floatingPill, borderWidth: 1, borderColor: colors.onDarkSoft, boxShadow: colors.floatingShadow },
  topText: { color: '#FFFFFF', fontSize: 12, lineHeight: 16, fontWeight: '600' },

  /* SECTION HEADERS */
  sectionHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  viewAllRow: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, paddingLeft: 8 },
  sectionHeading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.3,
  },
  viewAllLink: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.verticals.food.ink,
  },

  /* FOOD DISH CARDS (Reference Style) */
  foodDishCard: {
    width: 148,
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  dishImgWrap: {
    position: 'relative',
    width: '100%',
    height: 96,
  },
  dishCardImg: {
    width: '100%',
    height: '100%',
  },
  circlePlusBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  dishCardName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  dishTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  dishTimeText: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  dishPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 4,
  },
  dishCurrentPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  dishOldPrice: {
    fontSize: 11,
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
  saveText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#10B981',
    marginTop: 1,
  },

  /* RESTAURANT CARDS */
  restaurantCard: {
    width: 170,
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  restImgWrap: {
    position: 'relative',
    width: '100%',
    height: 100,
  },
  restImg: {
    width: '100%',
    height: '100%',
  },
  timeBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  timeBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  restName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  restTags: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  restRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  restRatingText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },

  /* DAILYNEEDS GRID */
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  productCardItem: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  prodImgWrap: {
    position: 'relative',
    width: '100%',
    height: 105,
    backgroundColor: colors.bg,
  },
  prodImg: {
    width: '100%',
    height: '100%',
  },
  discountBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#0C8340',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  discountBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '600',
  },
  prodTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  prodUnitText: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  prodBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  prodPriceText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  gridAddBtn: {
    borderWidth: 1.5,
    borderColor: '#0C8340',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: colors.surface,
  },
  gridAddBtnText: {
    color: '#0C8340',
    fontSize: 11,
    fontWeight: '700',
  },
  /* VEG + DELIVERY TIME ROW */
  vegDeliveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  vegSquare: {
    width: 13,
    height: 13,
    borderWidth: 1,
    borderColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
    backgroundColor: colors.surface,
  },
  vegInnerDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#059669',
  },
  timeCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.chipBg,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  timeCapsuleText: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  prodHeartBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  prodOldPriceText: {
    fontSize: 10,
    color: colors.muted,
    textDecorationLine: 'line-through',
    fontWeight: '500',
  },
  /* Reference App Add Button Capsule */
  refAddCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#008374',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    shadowColor: '#008374',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2,
  },
  refAddText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  refAddPlusCircle: {
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  /* Product Stepper Capsule */
  productStepperCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#008374',
    borderRadius: 999,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 4,
  },
  productStepBtn: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productStepQty: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    minWidth: 16,
    textAlign: 'center',
  },
  /* Dish Stepper Capsule for Food */
  dishStepperCapsule: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 3,
    gap: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  dishStepBtn: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dishStepQty: {
    color: colors.onPrimary,
    fontSize: 11,
    fontWeight: '700',
    minWidth: 14,
    textAlign: 'center',
  },

  /* TAXI CARD */
  taxiBookerCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    ...shadow,
  },
  taxiTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  taxiSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    marginBottom: 12,
  },
  taxiInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 10,
    marginBottom: 8,
  },
  dotIndicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  taxiInputText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  ridesRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    marginBottom: 14,
  },
  rideCard: {
    flex: 1,
    backgroundColor: '#F0F7FF',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  rideType: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E40AF',
    marginTop: 4,
  },
  rideFare: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    marginTop: 2,
  },
  rideTime: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 1,
  },
  mainActionBtn: {
    backgroundColor: '#1F6BFF',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainActionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
});
