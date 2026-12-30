import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Vibration, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import AppText from './AppText';
import Press from './Pressable';
import SolidTabIcon, { over } from './SolidTabIcon';
import { TAB_BAR_H, tabBarBottom } from '../utils/tabSpace';

const BAR_PAD = 6;
const PILL_GAP = 3; // the pill is a little narrower than its slot, so it floats inside the bar

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const isHex = hex => typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex);
const alpha = (hex, a) => (isHex(hex) ? `rgba(${rgb(hex).join(', ')}, ${a})` : hex);
const lighten = (hex, k) => (isHex(hex) ? `#${rgb(hex).map(v => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}` : hex);

const TabItem = React.memo(function TabItem({ tab, index, focused, badge, x, ink, cut, open }) {
  const { colors } = useTheme();
  const { key, label, Icon, solid } = tab;
  // Both looks (grey, and the brand colour) are drawn one over the other and cross-faded by how close the pill is, on the UI thread:
  // the bar moves smoothly even while the next page is still being drawn.
  const grey = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, 1 - Math.abs(x.value - index)) }));
  const lit = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(x.value - index)) }));

  const pop = useSharedValue(0); // the icon hops once when its tab opens
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (focused) pop.value = withSequence(withTiming(1, { duration: 110 }), withSpring(0, { damping: 7, stiffness: 260, mass: 0.6 }));
  }, [focused, pop]);
  const hop = useAnimatedStyle(() => ({
    transform: [{ translateY: -3 * pop.value }, { scale: 1 + 0.28 * pop.value }, { rotate: `${-8 * pop.value}deg` }],
  }));

  // The tab switches as the finger lands. onPress stays for screen readers (they never send a press-in).
  const pressed = useRef(false);
  const onPressIn = () => { pressed.current = true; open(key, index); };
  const onPress = () => {
    if (pressed.current) { pressed.current = false; return; }
    open(key, index);
  };

  return (
    <Press
      style={s.tab}
      pressedOpacity={1}
      onPressIn={onPressIn}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={badge ? `${label}, ${badge === true ? 'in progress' : `${badge} active`}` : label}
    >
      <Animated.View style={[s.layer, grey]}>
        <Animated.View style={hop} renderToHardwareTextureAndroid>
          <Icon size={22} color={colors.textSecondary} strokeWidth={1.9} fill="none" />
        </Animated.View>
        <AppText style={[s.label, { color: colors.textSecondary }]} numberOfLines={1}>{label}</AppText>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[s.layer, StyleSheet.absoluteFill, lit]}>
        <Animated.View style={hop} renderToHardwareTextureAndroid>
          <SolidTabIcon name={solid} Icon={Icon} color={ink} cut={cut} />
        </Animated.View>
        <AppText style={[s.label, s.labelOn, { color: ink }]} numberOfLines={1}>{label}</AppText>
      </Animated.View>
      {badge ? (
        <View pointerEvents="none" style={[s.badge, badge === true && s.dot, { backgroundColor: colors.danger, borderColor: colors.surface }]}>
          {badge === true ? null : <AppText style={s.badgeText}>{badge > 9 ? '9+' : badge}</AppText>}
        </View>
      ) : null}
    </Press>
  );
});

/**
 * The floating bottom bar, the same as in the customer app: a rounded bar over the page and a soft pill in the brand colour that springs
 * to the tab the finger touches. `tabs` is [{ key, label, Icon, solid }] (solid: the filled shape, see SolidTabIcon); `badges` maps a key to a count, or to true for a dot.
 * Pages under it leave room with useTabSpace (utils/tabSpace).
 */
export default function FloatingTabs({ tabs, active, onSelect, badges }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const n = tabs.length;
  const slot = w > 0 ? (w - BAR_PAD * 2) / n : 0;
  const at = Math.max(0, tabs.findIndex(t => t.key === active));
  const x = useSharedValue(at);
  const slide = useCallback(to => { x.value = withSpring(to, { damping: 15, stiffness: 380, mass: 0.7 }); }, [x]);
  useEffect(() => { slide(at); }, [at, n, slide]);

  const latest = useRef({});
  latest.current = { active, onSelect };
  // A tab that is already lit can still be showing one of its sub-pages: touching it goes back to the tab itself.
  const open = useCallback((key, i) => {
    const now = latest.current;
    slide(i); // on the UI thread, before the next page is drawn
    if (now.active !== key) { try { Vibration.vibrate(50); } catch (_) {} } // the customer app's firm tick
    now.onSelect(key);
  }, [slide]);

  const pill = useAnimatedStyle(() => ({
    transform: [{ translateX: BAR_PAD + PILL_GAP + Math.min(Math.max(x.value, 0), n - 1) * slot }], // the spring must not throw it out of the bar
  }), [n, slot]);
  const look = useMemo(() => ({
    ink: isDark ? lighten(colors.primary, 0.55) : colors.primaryDark || colors.primary,
    tint: alpha(colors.primary, isDark ? 0.24 : 0.1),
  }), [isDark, colors.primary, colors.primaryDark]);

  const barColor = isDark ? colors.borderLight : colors.surface;
  return (
    <View
      onLayout={e => setW(e.nativeEvent.layout.width - 2)}
      accessibilityRole="tablist"
      style={[s.bar, { bottom: tabBarBottom(insets.bottom), backgroundColor: barColor, borderColor: colors.border }]}
    >
      {slot > 0 ? <Animated.View pointerEvents="none" style={[s.pill, { width: slot - PILL_GAP * 2, backgroundColor: look.tint }, pill]} /> : null}
      {tabs.map((tab, i) => (
        <TabItem key={tab.key} tab={tab} index={i} focused={at === i} badge={badges?.[tab.key] || 0} x={x} ink={look.ink} cut={over(look.tint, barColor)} open={open} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: TAB_BAR_H,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: BAR_PAD,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  pill: { position: 'absolute', left: 0, top: 7, height: TAB_BAR_H - 16, borderRadius: 20 },
  tab: { flex: 1, height: TAB_BAR_H, alignItems: 'center', justifyContent: 'center' },
  layer: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '600' },
  labelOn: { fontWeight: '700' },
  badge: { position: 'absolute', top: 6, left: '54%', minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  dot: { minWidth: 11, width: 11, height: 11, borderRadius: 6, top: 9, paddingHorizontal: 0 },
  badgeText: { color: '#FFFFFF', fontSize: 9, lineHeight: 12, fontWeight: '700' },
});
