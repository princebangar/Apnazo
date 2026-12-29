import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Vibration, Platform } from 'react-native';
import AppText from './AppText';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { House, ShoppingBag, Boxes, Store, Compass } from 'lucide-react-native';
import { radius, useTheme } from '../theme';
import Press from './Pressable';
import { useVocab } from '../utils/vertical';
import { lightenHex } from '../utils/headerGradient';
import { fs, fw } from '../theme/typography';

const BAR_PAD = 6;
const PILL_W = 54;
const EASE = Easing.out(Easing.cubic);

const TABS = [
  { key: 'dashboard', label: 'Home', Icon: House },
  { key: 'inventory', label: 'Inventory', Icon: Boxes },
  { key: 'orders', label: 'Orders', Icon: ShoppingBag },
  { key: 'outlet', label: 'Outlets', Icon: Store },
  { key: 'hub', label: 'Explore', Icon: Compass },
];
const QC_LABEL = { inventory: 'Products', outlet: 'Store' }; // a grocery store has products and one store

function triggerHaptic() {
  try {
    Vibration.vibrate(Platform.OS === 'android' ? 10 : undefined);
  } catch (_) {}
}

const TabItem = React.memo(function TabItem({ id, label, Icon, focused, badge, barColor, onPress }) {
  const { colors, isDark } = useTheme();
  const on = isDark ? lightenHex(colors.primary, 0.45) : colors.primary;
  return (
    <Press
      style={s.tab}
      onPress={() => onPress(id)}
      accessibilityRole="tab"
      accessibilityLabel={badge > 0 ? `${label}, ${badge} active` : label}
      accessibilityState={{ selected: focused }}
    >
      <View style={s.iconBox}>
        <Icon size={21} color={focused ? '#FFFFFF' : colors.textSecondary} strokeWidth={focused ? 2.4 : 2} />
        {badge > 0 && (
          <View style={[s.badge, { backgroundColor: colors.danger, borderColor: focused ? colors.primary : barColor }]}>
            <AppText style={s.badgeText}>{badge > 9 ? '9+' : badge}</AppText>
          </View>
        )}
      </View>
      <AppText style={[s.label, { color: focused ? on : colors.textSecondary }, focused && s.labelOn]} numberOfLines={1}>
        {label}
      </AppText>
    </Press>
  );
});

/**
 * Floating bottom bar: a light bar (dark in dark mode) and a filled pill in the brand colour that slides behind the open tab's icon.
 * A tap lights its tab in the very next frame; the screen itself opens right after, so the bar never waits for a heavy page.
 */
export default function TabBar({ active, onSelect, ordersBadge = 0, tabs, badges }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const vocab = useVocab();
  const [barW, setBarW] = useState(0);
  const [tapped, setTapped] = useState(null); // lit already, its page still on the way
  const shown = tapped || active;
  // `tabs` lets another kind of partner (the service-provider worker) use the same bar with its own tabs
  const list = tabs || TABS;
  const index = Math.max(0, list.findIndex(t => t.key === shown));
  const tabW = barW ? (barW - BAR_PAD * 2) / list.length : 0;
  const x = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (!tabW) return;
    const to = BAR_PAD + index * tabW + (tabW - PILL_W) / 2;
    x.value = placed.current ? withTiming(to, { duration: 220, easing: EASE }) : to; // no slide from the corner on the first draw
    placed.current = true;
  }, [index, tabW, x]);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const latest = useRef({ onSelect, shown });
  latest.current = { onSelect, shown };
  // A tab that is already lit can still be showing one of its sub-screens (Explore > Offers): tapping it goes back to the tab itself.
  const press = useCallback(key => {
    if (latest.current.shown !== key) triggerHaptic();
    setTapped(key);
    requestAnimationFrame(() => {
      latest.current.onSelect(key);
      setTapped(null);
    });
  }, []);

  const barColor = isDark ? colors.surfaceLight : colors.surface;
  return (
    <View style={[s.wrap, { backgroundColor: colors.bg, paddingBottom: insets.bottom + 8 }]}>
      <View
        onLayout={e => setBarW(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
        style={[s.bar, { backgroundColor: barColor, borderColor: colors.cardBorder }]}
      >
        {tabW > 0 && (
          <Animated.View pointerEvents="none" style={[s.pill, pillStyle]}>
            <LinearGradient colors={[colors.primary, colors.primaryDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        )}
        {list.map(tab => (
          <TabItem
            key={tab.key}
            id={tab.key}
            label={(!tabs && vocab.isQc && QC_LABEL[tab.key]) || tab.label}
            Icon={tab.Icon}
            focused={shown === tab.key}
            badge={badges ? badges[tab.key] || 0 : tab.key === 'orders' ? ordersBadge : 0}
            barColor={barColor}
            onPress={press}
          />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 14, paddingTop: 8 },
  bar: {
    height: 70,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: BAR_PAD,
    shadowColor: '#0B1220',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  pill: { position: 'absolute', top: 9, left: 0, width: PILL_W, height: 32, borderRadius: 16, overflow: 'hidden' },
  tab: { flex: 1, height: '100%', alignItems: 'center', paddingTop: 8, gap: 4 },
  iconBox: { width: PILL_W, height: 32, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: fs.label, lineHeight: 15, fontWeight: fw.medium },
  labelOn: { fontWeight: fw.bold },
  badge: {
    position: 'absolute',
    top: -1,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, lineHeight: 12, fontWeight: fw.bold },
});
