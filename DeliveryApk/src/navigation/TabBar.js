import React, { useEffect, useMemo } from 'react';
import { House, Wallet, History, User } from 'lucide-react-native';
import FloatingTabs from '../components/FloatingTabs';
import { useDuty } from '../context/DutyContext';

const TABS = [
  { key: 'Home', label: 'Home', Icon: House, solid: 'home' },
  { key: 'Wallet', label: 'Wallet', Icon: Wallet, solid: 'wallet' },
  { key: 'History', label: 'History', Icon: History, solid: 'history' },
  { key: 'Profile', label: 'Profile', Icon: User },
];

/** The rider's bottom bar. A dot on Home while a delivery is in progress. */
export default function TabBar({ state, navigation }) {
  const { active } = useDuty();
  const open = state.routes[state.index].name;
  const badges = useMemo(() => ({ Home: Boolean(active) }), [active]);

  // Draw the other tabs once, one at a time, soon after the app opens: the first visit to each is then a switch, not a build.
  useEffect(() => {
    const timers = state.routeNames.filter(n => n !== open).map((n, i) => setTimeout(() => {
      try { navigation.preload(n); } catch (_) {}
    }, 2500 + i * 500));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <FloatingTabs tabs={TABS} active={open} onSelect={name => { if (name !== open) navigation.navigate(name); }} badges={badges} />;
}
