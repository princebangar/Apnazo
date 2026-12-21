import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, StatusBar, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/*
 * Rider app splash (the motion of the Foodie delivery app, in Apnazo's rider green): the logo starts exactly where the native splash drew it, lifts,
 * and a city with a road fades in below it. When the app is ready a delivery scooter rides across from left to right, and as it leaves the app is
 * there: no slow fade at the end.
 * Every animation runs on the UI thread (Reanimated). `ready` = the app underneath may be shown; `onCovered` fires when the scene is complete
 * (the moment to mount the heavy navigator, behind the splash); `onDone` fires when this overlay can be removed.
 */

const { width, height } = Dimensions.get('window');

// Same colour as android/app/src/main/res/values/colors.xml splash_bg.
export const SPLASH_BG = '#064E3B';
const ROAD = '#043328';
const ORANGE = '#FF7A00'; // the orange of the Apnazo logo

// the logo: the native splash draws it 160 dp in the middle (drawable/splash_background.xml); it lifts and gets a little smaller
const NATIVE_LOGO = 160;
const FINAL_LOGO = Math.round(Math.min(132, width * 0.34, height * 0.18));
const LOGO_Y = height * 0.3; // where its centre ends
const TAG_TOP = LOGO_Y + FINAL_LOGO / 2 + 22;
const CITY_H = Math.min(190, height * 0.24);
const ROAD_H = 40;
const SCENE_TOP = Math.max(TAG_TOP + 34, height * 0.55);
const BIKE_W = Math.min(156, width * 0.4);
const BIKE_H = BIKE_W * 0.625;
const WHEEL = BIKE_W * 0.085;

// Timeline (ms)
const START = 120; // after the native splash hands over
const ENTRANCE_MS = 420; // the logo lifts, the scene and the line of text fade in
const EXIT_MS = 720; // the scooter crossing the screen; the splash is gone in the last tenth of it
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

function Wheel({ exit, cx }) {
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${exit.value * 1440}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: BIKE_W * cx - WHEEL, top: BIKE_H * 0.82 - WHEEL, width: WHEEL * 2, height: WHEEL * 2 }, spin]}>
      <Svg width={WHEEL * 2} height={WHEEL * 2} viewBox="0 0 20 20">
        <Circle cx="10" cy="10" r="10" fill="#1F2937" />
        <Circle cx="10" cy="10" r="4.5" fill="#CBD5E1" />
        <Rect x="9" y="1.5" width="2" height="5" fill="#CBD5E1" />
      </Svg>
    </Animated.View>
  );
}

/** Rider, scooter and food box, in the logo's blue and orange. */
function Scooter({ exit }) {
  return (
    <>
      <Svg width={BIKE_W} height={BIKE_H} viewBox="0 0 160 100">
        <Rect x="4" y="20" width="40" height="34" rx="5" fill={ORANGE} />
        <Rect x="4" y="20" width="40" height="8" rx="4" fill="#C75A00" />
        <Rect x="16" y="34" width="16" height="12" rx="3" fill="#FFFFFF" opacity={0.92} />
        <Rect x="14" y="53" width="22" height="5" fill="#1F2937" />
        <Path d="M14 74 Q14 58 30 57 H60 Q66 57 66 63 V69 H96 L104 42 H114 L120 45 L115 61 Q132 63 140 75 L141 80 H20 Q14 80 14 74 Z" fill="#2563EB" />
        <Path d="M104 42 H114 L120 45 L113 58 Z" fill="#1D4ED8" />
        <Rect x="28" y="51" width="38" height="8" rx="4" fill="#1F2937" />
        <Path d="M113 44 L121 22" stroke="#1F2937" strokeWidth="4" strokeLinecap="round" />
        <Path d="M115 21 H130" stroke="#1F2937" strokeWidth="4" strokeLinecap="round" />
        <Rect x="134" y="64" width="7" height="6" rx="2" fill="#FFF3B0" />
        <Rect x="13" y="65" width="5" height="6" rx="2" fill="#EF4444" />
        <Path d="M54 50 L82 53 L92 68" stroke="#0F172A" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M54 48 L66 23" stroke="#F8FAFC" strokeWidth="14" strokeLinecap="round" />
        <Path d="M67 28 L114 23" stroke="#F8FAFC" strokeWidth="5" strokeLinecap="round" />
        <Circle cx="70" cy="12" r="10" fill={ORANGE} />
        <Path d="M72 8 H81 Q82 14 78 16 H72 Z" fill="#0F172A" />
      </Svg>
      <Wheel exit={exit} cx={34 / 160} />
      <Wheel exit={exit} cx={122 / 160} />
    </>
  );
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

  const wrap = useAnimatedStyle(() => ({ opacity: interpolate(exit.value, [0, 0.88, 1], [1, 1, 0], Extrapolation.CLAMP) }));
  const logo = useAnimatedStyle(() => ({
    transform: [{ translateY: (LOGO_Y - height / 2) * enter.value }, { scale: interpolate(enter.value, [0, 1], [1, FINAL_LOGO / NATIVE_LOGO]) }],
  }));
  const city = useAnimatedStyle(() => ({
    opacity: interpolate(enter.value, [0.2, 0.8], [PRE, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(enter.value, [0.2, 1], [24, 0], Extrapolation.CLAMP) }],
  }));
  const tag = useAnimatedStyle(() => ({ opacity: interpolate(enter.value, [0.55, 1], [PRE, 1], Extrapolation.CLAMP) }));
  const bike = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(exit.value, [0, 1], [-BIKE_W - 20, width + 20]) }] }));

  return (
    <Animated.View style={[s.wrap, logoIn ? s.filled : null, wrap]} pointerEvents="none">
      <StatusBar barStyle="light-content" backgroundColor={SPLASH_BG} />
      <Animated.View style={[s.scene, city]}>
        <Svg width={width} height={CITY_H} viewBox="0 0 400 190" preserveAspectRatio="none">
          <Path d="M0 190 V120 H30 V90 H60 V120 H80 V70 H115 V120 H140 V100 H170 V60 H200 V120 H225 V85 H260 V120 H290 V75 H320 V120 H345 V95 H375 V120 H400 V190 Z" fill="rgba(255,255,255,0.07)" />
          <Path d="M0 190 V140 H22 V110 H48 V140 H70 V95 H98 V140 H128 V118 H150 V140 H178 V82 H206 V140 H236 V112 H262 V140 H292 V100 H318 V140 H346 V120 H372 V140 H400 V190 Z" fill="rgba(255,255,255,0.14)" />
          <Rect x="0" y="176" width="400" height="14" fill="rgba(255,255,255,0.10)" />
        </Svg>
        <View style={s.road}>
          {Array.from({ length: Math.ceil(width / 36) }).map((_, i) => <View key={i} style={s.dash} />)}
        </View>
      </Animated.View>
      <Animated.View style={[s.bike, bike]}><Scooter exit={exit} /></Animated.View>
      <Animated.Image source={require('../assets/splash/logo.png')} onLoad={() => setLogoIn(true)} style={[s.logo, logo]} resizeMode="contain" fadeDuration={0} />
      <Animated.View style={[s.tag, { top: TAG_TOP }, tag]}>
        <View style={s.dot} />
        <Text allowFontScaling={false} style={s.tagText}>DELIVER · EARN · GROW</Text>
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
  scene: { position: 'absolute', left: 0, right: 0, top: SCENE_TOP, height: CITY_H + ROAD_H },
  road: { height: ROAD_H, backgroundColor: ROAD, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  dash: { width: 18, height: 3, borderRadius: 2, backgroundColor: '#F8FAFC', marginRight: 18, opacity: 0.85 },
  bike: { position: 'absolute', left: 0, top: SCENE_TOP + CITY_H - BIKE_H + 8, width: BIKE_W, height: BIKE_H },
});
