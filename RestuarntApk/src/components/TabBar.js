import React, { useMemo } from 'react';
import { House, ShoppingBag, Boxes, Store, Compass } from 'lucide-react-native';
import FloatingTabs from './FloatingTabs';
import { useVocab } from '../utils/vertical';

const TABS = [
  { key: 'dashboard', label: 'Home', Icon: House, solid: 'home' },
  { key: 'inventory', label: 'Inventory', Icon: Boxes, solid: 'boxes' },
  { key: 'orders', label: 'Orders', Icon: ShoppingBag, solid: 'bag' },
  { key: 'outlet', label: 'Outlets', Icon: Store, solid: 'store' },
  { key: 'hub', label: 'Explore', Icon: Compass, solid: 'compass' },
];
const QC_LABEL = { inventory: 'Products', outlet: 'Store' }; // a grocery store has products and one store
const QC_TABS = TABS.map(t => ({ ...t, label: QC_LABEL[t.key] || t.label }));

/** The partner's bottom bar. `tabs` + `badges` let another kind of partner (the service-provider worker) use it with its own tabs. */
export default function TabBar({ active, onSelect, ordersBadge = 0, tabs, badges }) {
  const { isQc } = useVocab();
  const own = useMemo(() => ({ orders: ordersBadge }), [ordersBadge]);
  return <FloatingTabs tabs={tabs || (isQc ? QC_TABS : TABS)} active={active} onSelect={onSelect} badges={badges || own} />;
}
