export * from './ThemeContext';
import { userLightPalette, ACCENT } from './ThemeContext';

export const colors = {
  ...userLightPalette,
  primary: ACCENT.color,
  primaryDark: ACCENT.dark,
  primaryLight: ACCENT.light,
  primaryGradient: ACCENT.gradient,
  primaryGlow: 'rgba(225, 29, 72, 0.25)',
  orange: ACCENT.color,
};

/** The shadow for cards; dark mode keeps it (it is only visible on light surfaces). */

export const radius = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
};

export const shadow = {
  shadowColor: '#111827',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
};

export const shadowPrimary = {
  shadowColor: '#E11D48',
  shadowOpacity: 0.35,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 5,
};
