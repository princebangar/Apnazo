import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * The filled icon of an open bottom-bar tab. Filling lucide's outline icons hides the lines inside them (the list on Orders, the clasp on
 * Wallet), so these are drawn as solid shapes with those lines cut out in `cut`, the colour behind the icon (see `over`). Same 24-unit box as lucide.
 */
const DRAW = {
  home: c => <Path fill={c} d="M12.66 2.26a1 1 0 0 0-1.32 0l-8.5 7.4A1 1 0 0 0 2.5 10.4V20a2 2 0 0 0 2 2h4.25a.75.75 0 0 0 .75-.75V16a2.5 2.5 0 0 1 5 0v5.25c0 .41.34.75.75.75h4.25a2 2 0 0 0 2-2v-9.6a1 1 0 0 0-.34-.74z" />,
  orders: (c, cut) => (
    <>
      <Rect x="3.5" y="3.5" width="17" height="19" rx="3" fill={c} />
      <Rect x="7.6" y="1.4" width="8.8" height="5" rx="1.6" fill={c} stroke={cut} strokeWidth="1.3" />
      <Path d="M12 11.5h4M12 16.5h4M8 11.5h.01M8 16.5h.01" stroke={cut} strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  ),
  bag: (c, cut) => (
    <>
      <Path fill={c} stroke={c} strokeWidth="1.5" strokeLinejoin="round" d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z" />
      <Path d="M16 10a4 4 0 0 1-8 0" stroke={cut} strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  ),
  wallet: (c, cut) => (
    <>
      <Path fill={c} stroke={c} strokeWidth="1.5" strokeLinejoin="round" d="M5 3h13a1 1 0 0 1 1 1v3h1a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <Path d="M5.6 6.9H19" stroke={cut} strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <Path d="M22.5 11.4H18a2.6 2.6 0 0 0 0 5.2h4.5z" fill={cut} />
      <Circle cx="18.2" cy="14" r="1.25" fill={c} />
    </>
  ),
  history: (c, cut) => (
    <>
      <Circle cx="12" cy="12" r="10.8" fill={c} />
      <Path d="M12 6.4V12l3.9 2.1" stroke={cut} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  boxes: (c, cut) => (
    <>
      {[
        'M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z',
        'M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z',
        'M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z',
      ].map(d => <Path key={d} d={d} fill={c} stroke={c} strokeWidth="1.2" strokeLinejoin="round" />)}
      <Path
        d="m7 10.7 5 2.9 5-2.9M12 13.6V19M7 16.5l-4.2-2.5M7 16.5l4.4-2.6M7 16.5v4.6M17 16.5l-4.4-2.6M17 16.5l4.2-2.5M17 16.5v4.6M12 8 7.8 5.5M12 8l4.2-2.5M12 8v5.2"
        stroke={cut}
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
      />
    </>
  ),
  store: (c, cut) => (
    <>
      <Path fill={c} d="M4 11h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
      <Path
        d="M1.8 7.6 4.3 2.9A2 2 0 0 1 6 1.8h12a2 2 0 0 1 1.7 1.1l2.5 4.7v1.3a3.4 3.4 0 0 1-6.8 0 3.4 3.4 0 0 1-6.8 0 3.4 3.4 0 0 1-6.8 0z"
        fill={c}
        stroke={cut}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <Path d="M9.4 22v-4.6a1.4 1.4 0 0 1 1.4-1.4h2.4a1.4 1.4 0 0 1 1.4 1.4V22z" fill={cut} />
    </>
  ),
  compass: (c, cut) => (
    <>
      <Circle cx="12" cy="12" r="10.8" fill={c} />
      <Path fill={cut} d="m16.6 7.4-2 5.9a2 2 0 0 1-1.3 1.3l-5.9 2 2-5.9a2 2 0 0 1 1.3-1.3z" />
    </>
  ),
  bookings: (c, cut) => (
    <>
      <Rect x="2.5" y="3.5" width="19" height="19" rx="3" fill={c} />
      <Path d="M8 2v4M16 2v4" stroke={cut} strokeWidth="4.4" strokeLinecap="round" />
      <Path d="M8 2v4M16 2v4" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
      <Path d="M4 9.8h16" stroke={cut} strokeWidth="1.5" strokeLinecap="round" />
      <Path d="m8.8 15.8 2.2 2.2 4.2-4.2" stroke={cut} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
};

/** The plain colour you see when the see-through (or plain) `tint` lies on `base`: the pill on the bar. */
export function over(tint, base) {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const m = /^rgba\((\d+), ?(\d+), ?(\d+), ?([\d.]+)\)$/.exec(tint);
  if (!m || !/^#[0-9a-fA-F]{6}$/.test(base)) return tint;
  return `#${hex(base).map((b, i) => Math.round(b + (Number(m[i + 1]) - b) * Number(m[4])).toString(16).padStart(2, '0')).join('')}`;
}

/** `name`: one of the shapes above; anything else fills `Icon` itself (a heart, a person, a grid: no lines inside to lose). */
export default function SolidTabIcon({ name, Icon, size = 23, color, cut }) {
  const draw = DRAW[name];
  if (!draw) return <Icon size={size} color={color} strokeWidth={2.2} fill={color} />;
  return <Svg width={size} height={size} viewBox="0 0 24 24">{draw(color, cut)}</Svg>;
}
