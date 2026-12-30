import React, { useState } from 'react';
import { ThemeProvider as PaperTheme } from 'react-native-paper';
import { ThemeOverride } from '../theme';
import { usePaperTheme } from '../theme/PaperTheme';
import { getActiveService, useActiveService, useFocusedService } from './activeService';

/**
 * The colour of the service the customer is in, on the pages all services share (Orders, Wishlist, Profile, Cart, Checkout, Addresses ...).
 * Those pages draw with the app's own colour (`colors.primary`, red): right for Food, wrong for a customer in Grocery, where everything
 * around them is green. Here that one colour is swapped for the green of Grocery; light / dark and every other colour stay as they are.
 */
export const GROCERY_BRAND = {
  primary: '#15803D',
  dark: '#166534',
  light: '#F0FDF4',
  gradient: ['#16A34A', '#15803D'],
  glow: 'rgba(21, 128, 61, 0.25)',
};
export const brandOf = service => (service === 'grocery' ? GROCERY_BRAND : null);

/** What an order screen was opened for: a grocery order opened from Food is still green. Other screens say nothing. */
export const serviceOfRoute = route => {
  const p = route?.params || {};
  if (p.type === 'grocery' || p.vertical === 'qc') return 'grocery';
  if (p.type === 'food' || p.vertical === 'food') return 'food';
  return null;
};

function FormTheme({ children }) {
  return <PaperTheme theme={usePaperTheme()}>{children}</PaperTheme>; // the form fields read their colours from here
}
const Themed = ({ service, children }) => (
  <ThemeOverride brand={brandOf(service)}>
    <FormTheme>{children}</FormTheme>
  </ThemeOverride>
);

/** A bottom-bar page: follows the service, but only once the page is in front (see useFocusedService). */
export const TabServiceTheme = ({ children }) => <Themed service={useFocusedService()}>{children}</Themed>;

/** A page over the tabs: keeps the colour it was opened with. */
export function ScreenServiceTheme({ route, children }) {
  const [service] = useState(() => serviceOfRoute(route) || getActiveService());
  return <Themed service={service}>{children}</Themed>;
}

/** Popups drawn outside the pages: always the service of this moment. */
export const LiveServiceTheme = ({ children }) => <Themed service={useActiveService()}>{children}</Themed>;
