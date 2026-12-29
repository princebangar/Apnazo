import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Vibration, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { Home, Wallet, History, User } from 'lucide-react-native';
import { radius, useTheme } from '../theme';
import AppText from '../components/AppText';
import Pressable from '../components/Pressable';
import { useDuty } from '../context/DutyContext';

const ICONS = { Home, Wallet, History, Profile: User };

// The brand colour as text on the dark-mode bar: a lighter tint of it (still the brand's hue).
const lighten = (hex, k = 0.55) => {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return `#${c.map(v => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
const BAR_PAD = 6;
const PILL_W = 58;
const EASE = Easing.out(Easing.cubic);

function triggerHaptic() {
  try {
    Vibration.vibrate(Platform.OS === 'android' ? 10 : undefined);
  } catch (_) {}
}

const TabItem = React.memo(function TabItem({ name, focused, dot, barColor, onPress }) {
  const { colors, isDark } = useTheme();
  const on = isDark ? lighten(colors.primary, 0.45) : colors.primary;
  const Icon = ICONS[name];
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={dot ? `${name}, delivery in progress` : name}
      accessibilityState={{ selected: focused }}
      style={s.tab}
      onPress={() => onPress(name)}
    >
      <View style={s.iconBox}>
        <Icon size={21} color={focused ? '#FFFFFF' : colors.textSecondary} strokeWidth={focused ? 2.4 : 2} />
        {dot ? <View style={[s.dot, { backgroundColor: colors.danger, borderColor: focused ? colors.primary : barColor }]} /> : null}
      </View>
      <AppText style={[s.label, { color: focused ? on : colors.textSecondary }, focused && s.labelOn]} numberOfLines={1}>{name}</AppText>
    </Pressable>
  );
});

/**
 * The bottom bar, drawn like the partner app's: a light floating bar (dark in dark mode) and a filled pill in the brand colour that slides
 * behind the open tab's icon. A tap lights its tab in the very next frame; the screen opens right after. A dot on Home while a delivery is
 * in progress.
 */
export default function TabBar({ state, navigation }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { active } = useDuty();
  const [barW, setBarW] = useState(0);
  const [tapped, setTapped] = useState(null); // lit already, its page still on the way
  const open = state.routes[state.index].name;
  const shown = tapped || open;
  const index = Math.max(0, state.routes.findIndex(r => r.name === shown));
  const tabW = barW ? (barW - BAR_PAD * 2) / state.routes.length : 0;
  const x = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (!tabW) return;
    const to = BAR_PAD + index * tabW + (tabW - PILL_W) / 2;
    x.value = placed.current ? withTiming(to, { duration: 220, easing: EASE }) : to; // no slide from the corner on the first draw
    placed.current = true;
  }, [index, tabW, x]);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const latest = useRef({});
  latest.current = { state, navigation, open, shown };
  const press = useCallback(name => {
    if (latest.current.shown !== name) triggerHaptic();
    setTapped(name);
    requestAnimationFrame(() => {
      const now = latest.current;
      const route = now.state.routes.find(r => r.name === name);
      const e = now.navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (now.open !== name && !e.defaultPrevented) now.navigation.navigate(name);
      setTapped(null);
    });
  }, []);

  const barColor = isDark ? colors.borderLight : colors.surface;
  return (
    <View style={[s.wrap, { backgroundColor: colors.bg, paddingBottom: insets.bottom + 8 }]}>
      <View
        onLayout={e => setBarW(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
        style={[s.bar, { backgroundColor: barColor, borderColor: colors.border }]}
      >
        {tabW > 0 && (
          <Animated.View pointerEvents="none" style={[s.pill, pillStyle]}>
            <LinearGradient colors={[colors.primary, colors.primaryDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        )}
        {state.routes.map(route => (
          <TabItem key={route.key} name={route.name} focused={shown === route.name} dot={route.name === 'Home' && !!active} barColor={barColor} onPress={press} />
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
  label: { fontSize: 11, lineHeight: 15, fontWeight: '500' },
  labelOn: { fontWeight: '700' },
  dot: { position: 'absolute', top: 3, right: 12, width: 10, height: 10, borderRadius: radius.pill, borderWidth: 1.5 },
});
