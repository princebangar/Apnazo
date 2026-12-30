import { Text, TextInput } from 'react-native';

/**
 * The design sizes are fixed: a phone whose "font size" setting is large must not blow every screen up (dish names, prices, menus).
 * Text and TextInput are plain functions in this React Native (no `render` to wrap, no defaultProps), so the default goes in where the
 * elements are made. That also covers Animated.Text and the libraries. A prop on a single Text still wins.
 */
const FIXED = new Set([Text, TextInput]);
const withFixedText = make =>
  function makeElement(type, props, ...rest) {
    return make(type, FIXED.has(type) ? { allowFontScaling: false, ...props } : props, ...rest);
  };

const patch = (runtime, names) => names.forEach(n => {
  if (typeof runtime[n] === 'function') runtime[n] = withFixedText(runtime[n]);
});

export function fixTextSize() {
  patch(require('react/jsx-runtime'), ['jsx', 'jsxs']);
  if (__DEV__) patch(require('react/jsx-dev-runtime'), ['jsxDEV']);
  patch(require('react'), ['createElement']);
}
