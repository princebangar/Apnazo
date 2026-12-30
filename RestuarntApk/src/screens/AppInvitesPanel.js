import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Share } from 'react-native';
import { AlertCircle, Users, Store, Bike } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fs, fw } from '../theme/typography';
import AppText from '../components/AppText';
import { radius, useTheme } from '../theme';
import { fetchCustomerInvites, fetchReferral } from '../api/restaurant';
import ReferCard from '../components/ReferCard';
import { Skeleton, SkeletonScreen } from '../components/Skeleton';

/**
 * Referring the PARTNER app (a new restaurant or store) or the RIDER app (a new delivery partner). The amount is the admin's for that
 * app, whoever refers. From the server: GET /restaurant/customer-invites -> { code, apps, joins }, and for the partner app also
 * GET /restaurant/referral (partners of this same business are listed there).
 */
const money = n => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const day = d => {
  const t = d ? new Date(d) : null;
  return t && !isNaN(t) ? t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
};
const KINDS = {
  partner: { role: 'RESTAURANT', Icon: Store, title: 'Refer the partner app', who: 'restaurant or store', short: 'partner', first: ['order', 'orders'], waiting: 'Waiting for first order', invite: 'Sell on Apnazo: register your restaurant or store in the Apnazo Partner app' },
  rider: { role: 'DELIVERY_PARTNER', Icon: Bike, title: 'Refer the rider app', who: 'delivery partner', short: 'rider', first: ['delivery', 'deliveries'], waiting: 'Waiting for first delivery', invite: 'Deliver with Apnazo and earn: register in the Apnazo Rider app' },
};
const label = (p, k) => (p.status === 'credited' ? `Earned ${money(p.earned)}` : p.status === 'rejected' ? 'Not rewarded' : p.status === 'pending' ? k.waiting : 'Waiting for approval');

export default function AppInvitesPanel({ app }) {
  const k = KINDS[app];
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, own] = await Promise.all([fetchCustomerInvites(), app === 'partner' ? fetchReferral() : null]);
      const people = [
        ...((own?.referrals || []).map(r => ({ id: r.id, name: r.name, what: 'Partner', at: r.date, status: r.status === 'rejected' ? 'rejected' : r.rewardStatus || 'waiting', earned: r.reward }))),
        ...((d?.joins?.people || []).filter(p => p.role === KINDS[app].role).map(p => ({ id: p.id, name: p.name, what: p.label, at: p.invitedAt, status: p.status, earned: p.earnedAmount }))),
      ].sort((a, b) => new Date(b.at) - new Date(a.at));
      setData({ code: d?.code || '', offer: d?.apps?.[app] || {}, people });
      setError('');
    } catch (e) {
      setError(e?.message || 'Could not load your invites.');
    }
  }, [app]);
  useEffect(() => {
    let live = true;
    load().finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [load]);
  const retry = async () => { setLoading(true); await load(); setLoading(false); };
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  if (loading) {
    return (
      <SkeletonScreen style={[styles.pad, { paddingBottom: insets.bottom + 24 }]} label="Loading invites">
        <Skeleton height={136} radius={radius.lg} />
        <View style={{ marginTop: 12 }}><Skeleton height={70} radius={radius.lg} /></View>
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

  const { code, offer, people } = data;
  const n = Number(offer.orders) || 1;
  const earned = people.reduce((t, p) => t + (p.status === 'credited' ? Number(p.earned) || 0 : 0), 0);
  const share = () => {
    if (!code) return;
    Share.share({ message: `${k.invite} with my referral code ${code}.${offer.link ? ` ${offer.link}` : ''}` }).catch(() => {});
  };
  return (
    <ScrollView
      contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 32 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <ReferCard
        Icon={k.Icon}
        title={offer.reward > 0 ? `Earn ${money(offer.reward)} per ${k.short}` : k.title}
        note={offer.reward > 0
          ? `For every new ${k.who}, after their first ${n > 1 ? `${n} ${k.first[1]}` : k.first[0]}.`
          : 'This reward is off right now. You can still share your code.'}
        stats={[['Joined', people.length], ['Earned', money(earned)]]}
        code={code}
        onShare={share}
        shareLabel={`Share the ${app} app`}
      />

      <AppText style={styles.section}>Joined with your code</AppText>
      {people.length === 0 ? (
        <View style={styles.empty}>
          <Users color={colors.textSecondary} size={28} />
          <AppText style={styles.title}>No one yet</AppText>
          <AppText style={styles.note}>{`A ${k.who} who registers with your code shows here.`}</AppText>
        </View>
      ) : people.map(p => (
        <View key={p.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <AppText style={styles.name} numberOfLines={1}>{p.name || p.what}</AppText>
            <AppText style={styles.date}>{[p.what, day(p.at)].filter(Boolean).join(' · ')}</AppText>
          </View>
          <AppText style={[styles.date, p.status === 'credited' && { color: colors.success, fontWeight: fw.semibold }]}>{label(p, k)}</AppText>
        </View>
      ))}
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  pad: { padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  btn: { minHeight: 44, minWidth: 160, paddingHorizontal: 20, borderRadius: radius.md, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnText: { color: colors.white, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  section: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.semibold, marginTop: 20, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 8, minHeight: 56 },
  name: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  date: { color: colors.textSecondary, fontSize: fs.label, marginTop: 2 },
  empty: { alignItems: 'center', padding: 24 },
  title: { color: colors.text, fontSize: fs.section, fontWeight: fw.semibold, marginTop: 10 },
  note: { color: colors.textSecondary, fontSize: fs.body, textAlign: 'center', marginTop: 4, marginBottom: 8 },
});
