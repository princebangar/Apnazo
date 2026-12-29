import React from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet } from 'react-native';
import { typography, textLock, fontFamily, faceFor } from '../theme/typography';

/**
 * Variant defaults, then the caller's style on top. If the caller sets its own
 * fontSize without a lineHeight, the variant's lineHeight is dropped so a bigger
 * font is never clipped by a smaller inherited line height.
 */
function withDefaults(base, style, keepLineHeight) {
  const own = { ...StyleSheet.flatten(style) };
  const def = { ...base };
  if (fontFamily && !own.fontFamily) {
    def.fontFamily = faceFor(own.fontWeight || def.fontWeight);
    def.fontWeight = 'normal';
    delete own.fontWeight;
  }
  if (!keepLineHeight || (own.fontSize != null && own.lineHeight == null)) delete def.lineHeight;
  return [def, own];
}

/**
 * App-wide Text. Fixed font family, font scaling locked, variant-driven defaults.
 * Any style passed in still wins, so existing screens keep their colours/margins.
 */
const AppText = React.forwardRef(function AppText(
  { variant = 'body', style, allowFontScaling, maxFontSizeMultiplier, ...rest },
  ref,
) {
  return <RNText ref={ref} {...rest} {...textLock} style={withDefaults(typography[variant], style, true)} />;
});

/** Same lock for inputs (typed text and placeholder). No default line height: it misaligns inputs. */
export const AppTextInput = React.forwardRef(function AppTextInput(
  { style, allowFontScaling, maxFontSizeMultiplier, ...rest },
  ref,
) {
  return (
    <RNTextInput ref={ref} {...rest} {...textLock} style={withDefaults(typography.body, style, false)} />
  );
});

export default AppText;
