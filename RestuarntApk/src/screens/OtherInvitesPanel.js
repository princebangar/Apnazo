import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Share } from 'react-native';
import { Share2, AlertCircle, Users, Store, Bike } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fs, fw } from '../theme/typography';
import AppText from '../components/AppText';
import { radius, useTheme } from '../theme';
import { fetchCustomerInvites } from '../api/restaurant';
import { Skeleton, SkeletonScreen } from '../components/Skeleton';

/**
 * Bringing any other kind of partner with the same code: delivery partners, and restaurants / stores of the other business. The
 * admin sets what each one pays. From the server: GET /restaurant/customer-invites -> joins { offers, people, invited, rewarded, earned }.
 */
const money = n => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const day = d => {
  const t = d ? new Date(d) : null;
  return t && !isNaN(t) ? t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
};
const paidWhen = o => {
  const [one, many] = o.role === 'DELIVERY_PARTNER' ? ['delivery', 'deliveries'] : ['order', 'orders'];
  return o.deliveries > 1 ? `after their first ${o.deliveries} ${many}` : `after their first ${one}`;
};
const offerLabel = (o, all) => (all.filter(x => x.label === o.label).length > 1 ? `${o.label} (${o.vertical === 'food' ? 'Food' : 'Quick'})` : o.label);

export default function OtherInvitesPanel() {
  const { colors } = useTheme();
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
    Share.share({ message: `Join Apnazo as a restaurant, store or delivery partner. Enter my referral code ${data.code} when you register.` }).catch(() => {});
  };

  if (loading) {
    return (
      <SkeletonScreen style={[styles.pad, { paddingBottom: insets.bottom + 24 }]} label="Loading invites">
        <Skeleton height={150} radius={radius.lg} />
        {[0, 1, 2].map(i => <View key={i} style={{ marginTop: 12 }}><Skeleton height={64} radius={radius.md} /></View>)}
      </SkeletonScreen>
    );
  }
  if (error && !data) {
    return (
      <View style={[styles.center, { paddingBottom: insets.bottom }]}>
        <AlertCircle color={colors.danger} size={32} />
        <AppText style={styles.title}>Could not load</AppText>
        <AppText style={styles.note}>{error}</AppText>
        <TouchableOpacity style={styles.btn} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
          <AppText style={styles.btnText}>Try again</AppText>
        </TouchableOpacity>
      </View>
    );
  }

  const offers = data?.joins?.offers || [];
  const people = data?.joins?.people || [];
  return (
    <ScrollView
      contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 32 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <View style={styles.hero}>
        <AppText style={styles.date}>The same code works for everyone</AppText>
        <AppText style={styles.code} selectable accessibilityLabel={`Your referral code is ${data?.code || ''}`}>{data?.code || '-'}</AppText>
        <AppText style={styles.note}>They enter it when they register as a partner.</AppText>
        <TouchableOpacity style={[styles.btn, !data?.code && { opacity: 0.5 }]} disabled={!data?.code} onPress={share} accessibilityRole="button" accessibilityLabel="Share your referral code">
          <Share2 color={colors.white} size={18} />
          <AppText style={[styles.btnText, { marginLeft: 8 }]}>Share code</AppText>
        </TouchableOpacity>
      </View>

      <AppText style={styles.section}>What you earn</AppText>
      {offers.map(o => {
        const Icon = o.role === 'DELIVERY_PARTNER' ? Bike : Store;
        return (
          <View key={`${o.role}:${o.vertical}`} style={styles.row}>
            <View style={styles.icon}><Icon color={colors.primary} size={18} /></View>
            <View style={{ flex: 1 }}>
              <AppText style={styles.name}>{offerLabel(o, offers)}</AppText>
              <AppText style={styles.date}>{o.reward > 0 ? `Paid ${paidWhen(o)}` : 'Reward is not switched on right now'}</AppText>
            </View>
            {o.reward > 0 ? <AppText style={styles.name}>{money(o.reward)}</AppText> : null}
          </View>
        );
      })}

      <AppText style={styles.section}>{`Partners you brought${data?.joins?.earned > 0 ? ` · earned ${money(data.joins.earned)}` : ''}`}</AppText>
      {people.length === 0 ? (
        <View style={styles.empty}>
          <Users color={colors.textSecondary} size={28} />
          <AppText style={styles.title}>No one yet</AppText>
          <AppText style={styles.note}>Partners who register with your code show here.</AppText>
        </View>
      ) : people.map(p => (
        <View key={p.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <AppText style={styles.name} numberOfLines={1}>{p.name}</AppText>
            <AppText style={styles.date}>{[p.label, day(p.invitedAt)].filter(Boolean).join(' · ')}</AppText>
          </View>
          <AppText style={[styles.date, p.status === 'credited' && { color: colors.success }]}>
            {p.status === 'credited' ? `Earned ${money(p.earnedAmount)}` : p.status === 'rejected' ? 'Not rewarded' : p.status === 'pending' ? 'Waiting for first order' : 'Waiting for approval'}
          </AppText>
        </View>
      ))}
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  pad: { padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  hero: { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.lg, padding: 20, alignItems: 'center' },
  code: { color: colors.text, fontSize: 34, fontWeight: fw.bold, letterSpacing: 3, marginVertical: 6 },
  btn: { minHeight: 44, minWidth: 140, paddingHorizontal: 20, borderRadius: radius.md, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnText: { color: colors.white, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  section: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.semibold, marginTop: 20, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 8, minHeight: 56 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  name: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  date: { color: colors.textSecondary, fontSize: fs.label, marginTop: 2 },
  empty: { alignItems: 'center', padding: 24 },
  title: { color: colors.text, fontSize: fs.section, fontWeight: fw.semibold, marginTop: 10 },
  note: { color: colors.textSecondary, fontSize: fs.body, textAlign: 'center', marginTop: 4, marginBottom: 8 },
});
