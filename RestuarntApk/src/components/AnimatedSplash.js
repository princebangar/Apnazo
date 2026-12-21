import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, StatusBar, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

/*
 * Partner app splash (the motion of the Foodie restaurant app, in the partner app's own red): the logo starts exactly where the native splash drew it,
 * lifts, and a covered dish fades in below it. When the app is ready the cover lifts off, steam rises, and the app is there: no slow fade at the end.
 * Every animation runs on the UI thread (Reanimated). `ready` = the app underneath may be shown; `onCovered` fires when the scene is complete
 * (the moment to mount the heavy navigator, behind the splash); `onDone` fires when this overlay can be removed.
 */

const { width, height } = Dimensions.get('window');

// Same colour as android/app/src/main/res/values/colors.xml splash_bg.
export const SPLASH_BG = '#7F1518';
const ORANGE = '#FF7A00'; // the orange of the Apnazo logo
const WARM = '#FFD58A';

// the logo: the native splash draws it 160 dp in the middle (drawable/splash_background.xml); it lifts and gets a little smaller
const NATIVE_LOGO = 160;
const FINAL_LOGO = Math.round(Math.min(132, width * 0.34, height * 0.18));
const LOGO_Y = height * 0.31; // where its centre ends
const BW = Math.round(Math.min(width * 0.8, 320));
const BH = Math.round((BW * 130) / 200);
const DISH_TOP = Math.max(LOGO_Y + FINAL_LOGO / 2 + 12, height * 0.6 - BH / 2);
const TAG_TOP = DISH_TOP + BH + 10;

// Timeline (ms)
const START = 120; // after the native splash hands over
const ENTRANCE_MS = 420; // the logo lifts, the scene and the line of text fade in
const EXIT_MS = 620; // the cover lifting off; the splash is gone in the last part of it
const MAX_WAIT_MS = 4000; // the longest the finished scene waits for the app (no internet, slow phone)
const PRE = 0.004; // Android skips drawing a view at opacity 0: parts start barely visible so their first draw happens early

/** Calls `go` once frames come evenly again (the app has just mounted behind the splash), at the latest after `max` ms. */
function whenSmooth(go, max = 400) {
  const since = Date.now();
  let last = since;
  let good = 0;
  let raf = 0;
  const tick = () => {
    const now = Date.now();
    good = now - last < 26 ? good + 1 : 0;
    last = now;
    if (good >= 4 || now - since > max) go();
    else raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/** The shared timeline: `enter` 0 -> 1, then the app mounts (onCovered), then, once it is ready, `exit` 0 -> 1 and onDone. */
function useSplashTimeline({ started, ready, onCovered, onDone }) {
  const enter = useSharedValue(0);
  const exit = useSharedValue(0);
  const [entered, setEntered] = useState(false);
  const [late, setLate] = useState(false);
  const leaving = useRef(false);
  // callbacks change identity when the parent re-renders; keep the timeline from restarting
  const cb = useRef({ onCovered, onDone });
  cb.current = { onCovered, onDone };

  useEffect(() => {
    if (!started) return undefined;
    enter.value = withDelay(START, withTiming(1, { duration: ENTRANCE_MS, easing: Easing.bezier(0.42, 0, 0.2, 1) }));
    const timers = [
      setTimeout(() => { cb.current.onCovered?.(); setEntered(true); }, START + ENTRANCE_MS + 30),
      setTimeout(() => setLate(true), START + ENTRANCE_MS + MAX_WAIT_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [enter, started]);

  useEffect(() => {
    if (!entered || !(ready || late) || leaving.current) return undefined;
    leaving.current = true;
    whenSmooth(() => {
      exit.value = withTiming(1, { duration: EXIT_MS, easing: Easing.linear });
      setTimeout(() => cb.current.onDone?.(), EXIT_MS + 40);
    });
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entered, ready, late]);

  return { enter, exit };
}

export default function AnimatedSplash({ ready = true, onCovered, onDone }) {
  // The logo picture takes ~0.3 s to load. Until it is there this layer is see-through, so the native splash (same colour, same logo, same place)
  // stays visible behind it: the logo used to blink out for that moment.
  const [logoIn, setLogoIn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLogoIn(true), 1200); // never loaded (should not happen)
    return () => clearTimeout(t);
  }, []);
  const { enter, exit } = useSplashTimeline({ started: logoIn, ready, onCovered, onDone });

  const wrap = useAnimatedStyle(() => ({ opacity: interpolate(exit.value, [0, 0.85, 1], [1, 1, 0], Extrapolation.CLAMP) }));
  const logo = useAnimatedStyle(() => ({
    transform: [{ translateY: (LOGO_Y - height / 2) * enter.value }, { scale: interpolate(enter.value, [0, 1], [1, FINAL_LOGO / NATIVE_LOGO]) }],
  }));
  const dish = useAnimatedStyle(() => ({ opacity: interpolate(enter.value, [0.3, 0.9], [PRE, 1], Extrapolation.CLAMP) }));
  const tag = useAnimatedStyle(() => ({ opacity: interpolate(enter.value, [0.55, 1], [PRE, 1], Extrapolation.CLAMP) }));
  const cover = useAnimatedStyle(() => ({
    opacity: interpolate(exit.value, [0, 0.35, 0.7], [1, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(exit.value, [0, 0.12, 0.55, 1], [0, -BH * 0.1, -BH * 0.38, -BH * 0.5]) },
      { rotate: `${interpolate(exit.value, [0, 0.55, 1], [0, -12, -16])}deg` },
    ],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: interpolate(exit.value, [0, 0.4, 1], [PRE, 0.55, 0.4]) }));
  const steam = useAnimatedStyle(() => ({
    opacity: interpolate(exit.value, [0.2, 0.45, 1], [PRE, 0.95, 0.75], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(exit.value, [0.2, 1], [6, -16], Extrapolation.CLAMP) }],
  }));

  return (
    <Animated.View style={[s.wrap, logoIn ? s.filled : null, wrap]} pointerEvents="none">
      <StatusBar barStyle="light-content" backgroundColor={SPLASH_BG} />
      <Animated.View style={[s.box, dish]}>
        <Svg width={BW} height={BH} viewBox="0 0 200 130">
          <Circle cx="100" cy="74" r="62" fill={WARM} opacity={0.05} />
          <Circle cx="100" cy="74" r="48" fill={WARM} opacity={0.06} />
          <Circle cx="100" cy="74" r="34" fill={WARM} opacity={0.07} />
          <Ellipse cx="100" cy="108" rx="54" ry="5" fill="#000000" opacity={0.22} />
          <Ellipse cx="100" cy="102" rx="50" ry="6" fill="#F1F5F9" />
          <Ellipse cx="100" cy="103.3" rx="40" ry="3.2" fill="#CBD5E1" />
          <Path d="M70 100 Q72 76 100 74 Q128 76 130 100 Z" fill="#F59E0B" />
          <Path d="M76 100 Q80 84 100 82 Q120 84 124 100 Z" fill="#FBBF24" />
          <Circle cx="92" cy="82" r="2.6" fill="#16A34A" />
          <Circle cx="106" cy="80" r="2.2" fill="#DC2626" />
          <Circle cx="113" cy="86" r="2.4" fill="#16A34A" />
        </Svg>
      </Animated.View>
      <Animated.View style={[s.box, glow]}>
        <Svg width={BW} height={BH} viewBox="0 0 200 130"><Ellipse cx="100" cy="82" rx="46" ry="28" fill={WARM} opacity={0.35} /></Svg>
      </Animated.View>
      <Animated.View style={[s.box, steam]}>
        <Svg width={BW} height={BH} viewBox="0 0 200 130">
          {[86, 100, 114].map(x => (
            <Path key={x} d={`M${x} 70 q-6 -7 0 -14 q6 -7 0 -14 q-6 -7 0 -14`} stroke="rgba(255,255,255,0.85)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View style={[s.box, dish]}>
        <Animated.View style={cover}>
          <Svg width={BW} height={BH} viewBox="0 0 200 130">
            <Path d="M56 100 Q56 56 100 53 Q144 56 144 100 Z" fill="#E2E8F0" />
            <Path d="M66 94 Q68 66 92 60" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" opacity={0.9} />
            <Rect x="51" y="97" width="98" height="6" rx="3" fill="#CBD5E1" />
            <Rect x="96" y="45" width="8" height="9" rx="2" fill="#CBD5E1" />
            <Circle cx="100" cy="44" r="5" fill="#E2E8F0" />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.Image source={require('../assets/splash/logoDark.png')} onLoad={() => setLogoIn(true)} style={[s.logo, logo]} resizeMode="contain" fadeDuration={0} />
      <Animated.View style={[s.tag, { top: TAG_TOP }, tag]}>
        <View style={s.dot} />
        <Text allowFontScaling={false} style={s.tagText}>SELL · SERVE · GROW</Text>
        <View style={s.dot} />
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, width, height, zIndex: 9999, elevation: 9999, overflow: 'hidden' },
  filled: { backgroundColor: SPLASH_BG },
  logo: { position: 'absolute', left: (width - NATIVE_LOGO) / 2, top: (height - NATIVE_LOGO) / 2, width: NATIVE_LOGO, height: NATIVE_LOGO },
  tag: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: ORANGE, marginHorizontal: 8 },
  tagText: { fontSize: 12, fontWeight: '800', letterSpacing: 2.4, color: 'rgba(255,255,255,0.88)', includeFontPadding: false },
  box: { position: 'absolute', left: (width - BW) / 2, top: DISH_TOP, width: BW, height: BH },
});
