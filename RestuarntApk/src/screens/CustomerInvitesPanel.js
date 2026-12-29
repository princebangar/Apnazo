import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Share } from 'react-native';
import { Share2, UserPlus, AlertCircle, Users, ShoppingBag, Wallet } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fs, fw } from '../theme/typography';
import AppText from '../components/AppText';
import { radius, useTheme } from '../theme';
import { useVocab } from '../utils/vertical';
import { fetchCustomerInvites } from '../api/restaurant';
import { Skeleton, SkeletonScreen } from '../components/Skeleton';

/**
 * Inviting CUSTOMERS to the Apnazo app (the app-wide referral program). The partner shares its code or link; a customer who
 * installs the app through it and signs up earns this partner the admin's reward when their first order is delivered, in any
 * module. Everything here comes from the server: GET /restaurant/customer-invites.
 */
const money = n => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const day = d => {
  const t = d ? new Date(d) : null;
  return t && !isNaN(t) ? t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
};
const REASONS = {
  program_off: 'Invites were off',
  phone_already_rewarded: 'Already rewarded before',
  not_first_account: 'Not a new customer',
  reward_disabled: 'Rewards were off',
  limit_disabled: 'Rewards were off',
  referrer_not_active: 'Your account was not active',
  limit_reached: 'Your limit was reached',
};

export default function CustomerInvitesPanel() {
  const { colors } = useTheme();
  const { isQc } = useVocab();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetchCustomerInvites());
      setError('');
    } catch (e) {
      setError(e?.message || 'Could not load your invites.');
    }
  }, []);
  useEffect(() => {
    let live = true;
    load().finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [load]);
  const retry = async () => { setLoading(true); await load(); setLoading(false); };
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const share = () => {
    if (!data?.code) return;
    const place = isQc ? 'our store' : 'our restaurant';
    Share.share({ message: `Order from ${place} on the Apnazo app. Install it with this link and sign up: ${data.apps?.customer?.link || data.link || ''}${data.link ? ' ' : ''}(invite code ${data.code})` }).catch(() => {});
  };

  if (loading) {
    return (
      <SkeletonScreen style={[styles.pad, { paddingBottom: insets.bottom + 24 }]} label="Loading invites">
        <Skeleton height={190} radius={radius.lg} />
        <View style={styles.statsRow}>
          {[0, 1, 2].map(i => <View key={i} style={{ flex: 1, marginRight: i < 2 ? 8 : 0 }}><Skeleton height={64} radius={radius.md} /></View>)}
        </View>
        {[0, 1].map(i => <View key={i} style={{ marginTop: 12 }}><Skeleton height={64} radius={radius.md} /></View>)}
      </SkeletonScreen>
    );
  }
  if (error && !data) {
    return (
      <View style={[styles.center, { paddingBottom: insets.bottom }]}>
        <AlertCircle color={colors.danger} size={32} />
        <AppText style={styles.stateTitle}>Could not load</AppText>
        <AppText style={styles.stateText}>{error}</AppText>
        <TouchableOpacity style={styles.btn} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
          <AppText style={styles.btnText}>Try again</AppText>
        </TouchableOpacity>
      </View>
    );
  }

  const on = data?.enabled === true;
  const list = data?.friends || [];
  return (
    <ScrollView
      contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 32 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <View style={styles.hero}>
        <UserPlus color={colors.primary} size={22} />
        <AppText style={styles.heroLabel}>Invite customers to Apnazo</AppText>
        <AppText style={styles.code} selectable accessibilityLabel={`Your invite code is ${data?.code || ''}`}>{data?.code || '-'}</AppText>
        <AppText style={styles.heroNote}>
          {on
            ? `You earn ${money(data.reward)} for every customer who joins with your link, when their first order is delivered${data.limit > 0 ? ` (up to ${data.limit} customers)` : ''}.`
            : 'Customer invite rewards are not switched on right now. You can still share your link.'}
        </AppText>
        <TouchableOpacity style={[styles.btn, !data?.code && { opacity: 0.5 }]} disabled={!data?.code} onPress={share} accessibilityRole="button" accessibilityLabel="Share your invite link">
          <Share2 color={colors.white} size={18} />
          <AppText style={[styles.btnText, { marginLeft: 8 }]}>Share link</AppText>
        </TouchableOpacity>
      </View>

      <View style={styles.statsRow}>
        {[['Joined', data?.invited || 0], ['Ordered', data?.rewarded || 0], ['Earned', money(data?.earned)]].map(([k, v], i) => (
          <View key={k} style={[styles.stat, i < 2 && { marginRight: 8 }]}>
            <AppText style={styles.statValue}>{v}</AppText>
            <AppText style={styles.statLabel}>{k}</AppText>
          </View>
        ))}
      </View>

      <AppText style={styles.section}>How it works</AppText>
      {[
        [Share2, 'Share your link', 'Put it on WhatsApp, your menu card or a poster at the counter.'],
        [ShoppingBag, 'They install and order', 'The customer installs Apnazo from your link and signs up.'],
        [Wallet, 'You get paid', 'The reward lands in your wallet when their first order is delivered.'],
      ].map(([Icon, title, text]) => (
        <View key={title} style={styles.step}>
          <View style={styles.stepIcon}><Icon color={colors.primary} size={18} /></View>
          <View style={{ flex: 1 }}>
            <AppText style={styles.name}>{title}</AppText>
            <AppText style={styles.date}>{text}</AppText>
          </View>
        </View>
      ))}

      <AppText style={styles.section}>Customers you invited</AppText>
      {list.length === 0 ? (
        <View style={styles.empty}>
          <Users color={colors.textSecondary} size={28} />
          <AppText style={styles.stateTitle}>No one yet</AppText>
          <AppText style={styles.stateText}>Customers who join with your link show here.</AppText>
        </View>
      ) : (
        list.map(f => {
          const chip = f.status === 'credited'
            ? { text: `Earned ${money(f.earnedAmount)}`, bg: colors.successLight, fg: colors.success }
            : f.status === 'pending'
              ? { text: 'Waiting for first order', bg: colors.surface, fg: colors.textSecondary }
              : { text: 'Not rewarded', bg: colors.warningLight, fg: colors.warning };
          return (
            <View key={f.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <AppText style={styles.name} numberOfLines={1}>{f.name}</AppText>
                <AppText style={styles.date}>{[f.phone, day(f.invitedAt)].filter(Boolean).join(' · ')}</AppText>
                {f.status === 'rejected' && REASONS[f.reason] ? <AppText style={styles.date}>{REASONS[f.reason]}</AppText> : null}
              </View>
              <View style={[styles.chip, { backgroundColor: chip.bg }]}>
                <AppText style={[styles.chipText, { color: chip.fg }]}>{chip.text}</AppText>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  pad: { padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  hero: { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.lg, padding: 20, alignItems: 'center' },
  heroLabel: { color: colors.textSecondary, fontSize: fs.secondary, fontWeight: fw.semibold, marginTop: 8 },
  code: { color: colors.text, fontSize: 34, fontWeight: fw.bold, letterSpacing: 3, marginVertical: 6 },
  heroNote: { color: colors.textSecondary, fontSize: fs.body, textAlign: 'center', marginBottom: 14 },
  btn: { minHeight: 44, minWidth: 140, paddingHorizontal: 20, borderRadius: radius.md, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnText: { color: colors.white, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  statsRow: { flexDirection: 'row', marginTop: 12 },
  stat: { flex: 1, backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: fs.amount, fontWeight: fw.bold },
  statLabel: { color: colors.textSecondary, fontSize: fs.label, marginTop: 2 },
  section: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.semibold, marginTop: 20, marginBottom: 8 },
  step: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 8 },
  stepIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 8, minHeight: 56 },
  name: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  date: { color: colors.textSecondary, fontSize: fs.label, marginTop: 2 },
  chip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 8, maxWidth: '50%' },
  chipText: { fontSize: fs.label, fontWeight: fw.semibold },
  empty: { alignItems: 'center', padding: 24 },
  stateTitle: { color: colors.text, fontSize: fs.section, fontWeight: fw.semibold, marginTop: 10 },
  stateText: { color: colors.textSecondary, fontSize: fs.body, textAlign: 'center', marginTop: 4, marginBottom: 8 },
});
