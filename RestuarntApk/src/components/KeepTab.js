import React, { Suspense, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

const never = { then() {} };
function Hold({ on, children }) {
  if (on) throw never; // React keeps the last picture and state, and skips drawing until `on` goes away
  return children;
}

/**
 * One main tab, kept as it was while another one is open, so going back to it is instant. A hidden tab does not draw again when data
 * changes (a stock switch in Products used to redraw Home, Orders and Explore behind it too); it catches up the moment it is opened.
 */
export default function KeepTab({ active, bottom = 0, children }) {
  const [settled, setSettled] = useState(active);
  useEffect(() => {
    if (active) { setSettled(false); return undefined; }
    const t = setTimeout(() => setSettled(true), 400); // let the first draw (and a leaving animation) finish
    return () => clearTimeout(t);
  }, [active]);
  return (
    <View style={[styles.layer, bottom > 0 && { bottom }, !active && styles.hidden]} pointerEvents={active ? 'auto' : 'none'}>
      <Suspense fallback={null}>
        <Hold on={!active && settled}>{children}</Hold>
      </Suspense>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill },
  hidden: { display: 'none' },
});
