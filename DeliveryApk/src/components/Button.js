import React from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, space, TOUCH, useTheme } from '../theme';
import AppText from './AppText';
import Pressable from './Pressable';

/**
 * variant: 'primary' (filled) | 'secondary' (tinted) | 'outline' | 'ghost' | 'danger'.
 * `loading` shows `loadingTitle` (e.g. "Sending…", no spinner), dims the button AND blocks taps, so a double-tap can never fire twice. `tint` overrides the fill colour (e.g. the Food / QC colour).
 */
export default function Button({ title, onPress, variant = 'primary', loading, loadingTitle, disabled, icon: Icon, tint, size = 'lg', style, full = true, accessibilityLabel }) {
  const { colors } = useTheme();
  const base = tint || (variant === 'danger' ? colors.danger : colors.primary);
  const filled = variant === 'primary' || variant === 'danger';
  // not usable yet: a plain grey button with readable words, not a washed-out version of the live one
  const off = Boolean(disabled) && !loading && filled;
  const bg = off ? colors.border : filled ? base : variant === 'secondary' ? colors.primaryLight : 'transparent';
  const fg = off ? colors.textSecondary : filled ? colors.white : variant === 'ghost' ? colors.textSecondary : base;
  const h = size === 'sm' ? 40 : size === 'md' ? 44 : 52;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel || title}
      disabled={disabled || loading}
      disabledOpacity={loading ? 0.7 : off ? 1 : 0.45}
      onPress={onPress}
      style={[
        styles.btn,
        { minHeight: Math.max(h, size === 'sm' ? 40 : TOUCH), backgroundColor: bg, borderColor: variant === 'outline' ? base : 'transparent', borderWidth: variant === 'outline' ? 1.5 : 0, alignSelf: full ? 'stretch' : 'flex-start' },
        style,
      ]}
    >
      <View style={styles.row}>
        {!loading && Icon ? <Icon size={size === 'sm' ? 16 : 19} color={fg} strokeWidth={2.2} /> : null}
        <AppText variant={size === 'sm' ? 'smallStrong' : 'bodyStrong'} color={fg} style={{ marginLeft: !loading && Icon ? space.sm : 0 }}>{loading ? (loadingTitle || 'Please wait…') : title}</AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { borderRadius: radius.pill, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
