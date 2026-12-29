import React, { useMemo, useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { fs, fw } from '../theme/typography';
import AppText from '../components/AppText';
import { radius, useTheme } from '../theme';
import CustomerInvitesPanel from './CustomerInvitesPanel';
import AppInvitesPanel from './AppInvitesPanel';

/**
 * Refer & Earn: one code, three apps to refer (customer, partner, rider). Each pays the amount the admin set for that app, whoever
 * refers, after the new person's first delivered order.
 */
const TABS = [['customer', 'Customer app'], ['partner', 'Partner app'], ['rider', 'Rider app']];

export default function ReferralScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [tab, setTab] = useState('customer');
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map(([k, label]) => {
          const on = tab === k;
          return (
            <TouchableOpacity key={k} onPress={() => setTab(k)} style={[styles.tab, on && { backgroundColor: colors.primary }]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`Refer the ${label.toLowerCase()}`}>
              <AppText style={[styles.tabText, { color: on ? colors.white : colors.textSecondary }]}>{label}</AppText>
            </TouchableOpacity>
          );
        })}
      </View>
      {tab === 'customer' ? <CustomerInvitesPanel /> : <AppInvitesPanel key={tab} app={tab} />}
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  tabs: { flexDirection: 'row', margin: 16, marginBottom: 0, padding: 4, borderRadius: radius.md, backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 },
  tab: { flex: 1, minHeight: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: fs.secondary, fontWeight: fw.semibold },
});
