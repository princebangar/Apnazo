import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Bike, Gift, Share2, ShoppingBag, Store, UserPlus, Wallet } from 'lucide-react-native';
import { radius, shadows, space, useTheme } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchCustomerInvites, fetchReferral } from '../../api/rider';
import { rupees } from '../../utils/format';
import AppText from '../../components/AppText';
import Button from '../../components/Button';
import Screen from '../../components/Screen';
import { ErrorState, Skeleton } from '../../components/States';
import { eachVertical, errMsg, isOffline } from './profileKit';

const surface = colors => ({ backgroundColor: colors.cardBg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.cardBorder, ...shadows.card });

function Stat({ label, value }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <AppText variant="h3" color="#FFFFFF" numberOfLines={1}>{value}</AppText>
      <AppText variant="caption" color="rgba(255,255,255,0.92)">{label}</AppText>
    </View>
  );
}

function Step({ n, icon: Icon, title, text, last }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ alignItems: 'center', marginRight: space.md }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={19} color={colors.primary} />
        </View>
        {last ? null : <View style={{ width: 2, flex: 1, minHeight: 16, backgroundColor: colors.borderLight, marginVertical: 2 }} />}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : space.md }}>
        <AppText variant="bodyStrong">{`${n}. ${title}`}</AppText>
        <AppText variant="small" color="textSecondary" style={{ marginTop: 2 }}>{text}</AppText>
      </View>
    </View>
  );
}

/** Same blocks as the real screen (card, code row, app list), so nothing jumps when the data arrives. */
function ReferralSkeleton() {
  return (
    <View>
      <Skeleton height={136} r={radius.lg} style={{ marginBottom: space.md }} />
      <Skeleton height={70} r={radius.lg} style={{ marginBottom: space.xl }} />
      <Skeleton width={170} height={16} r={6} style={{ marginBottom: space.md }} />
      <Skeleton height={210} r={radius.lg} />
    </View>
  );
}

const APPS = [
  { key: 'customer', icon: ShoppingBag, title: 'Customer app', unit: ['order', 'orders'], who: 'customer', waiting: 'Waiting for first order' },
  { key: 'partner', icon: Store, title: 'Partner app', unit: ['order', 'orders'], who: 'restaurant or store', waiting: 'Waiting for first order' },
  { key: 'rider', icon: Bike, title: 'Rider app', unit: ['delivery', 'deliveries'], who: 'delivery partner', waiting: 'Waiting for first delivery' },
];
const MESSAGE = {
  customer: code => `Order food and groceries on the Apnazo app. Sign up with my invite code ${code}.`,
  partner: code => `Sell on Apnazo: register your restaurant or store in the Apnazo Partner app with my referral code ${code}.`,
  rider: code => `Deliver with Apnazo and earn: register in the Apnazo Rider app with my referral code ${code}.`,
};
const statusText = (p, waiting) => (p.status === 'credited' ? `Earned ${rupees(p.earned)}` : p.status === 'rejected' ? 'Not rewarded' : p.status === 'pending' ? waiting : 'Waiting for approval');

/**
 * Refer & Earn: one code, three apps to refer. Each pays the amount the admin set for that app, whoever refers, after the new person's
 * first delivered order. GET /delivery/customer-invites per business -> { code, apps, friends, earned, joins }, and
 * GET /delivery/referrals/stats for the riders brought inside the same business (counts only).
 */
export default function ReferralScreen({ navigation }) {
  const { colors, headerGradient } = useTheme();
  const { toast } = useToast();
  const { verticals, profiles } = useAuth();
  const [data, setData] = useState(null); // { code, apps, people: { customer, partner, rider }, joined, rewarded, earned }
  const [state, setState] = useState('loading');
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const load = useCallback(async () => {
    const [rs, cs] = await Promise.all([eachVertical(verticals, v => fetchReferral(v)), eachVertical(verticals, v => fetchCustomerInvites(v))]);
    if (!live.current) return;
    const invites = cs.filter(c => c.ok && c.value).map(c => c.value);
    if (!invites.length) { setError(cs.length ? cs[0].error : null); setState('error'); return; }
    const stats = rs.filter(r => r.ok).map(r => (r.value && r.value.stats) || r.value || {});
    // the same person can be listed by both businesses: one row each
    const people = { customer: new Map(), partner: new Map(), rider: new Map() };
    invites.forEach(c => {
      (c.friends || []).forEach(f => people.customer.set(f.id, { id: f.id, name: f.name, note: f.phone, status: f.status, earned: f.earnedAmount }));
      ((c.joins && c.joins.people) || []).forEach(p => people[p.role === 'RESTAURANT' ? 'partner' : 'rider'].set(p.id, { id: p.id, name: p.name, note: p.label, status: p.status, earned: p.earnedAmount }));
    });
    const sum = (list, k) => list.reduce((n, x) => n + (Number(x[k]) || 0), 0);
    const all = [...people.partner.values(), ...people.rider.values()];
    const paid = all.filter(p => p.status === 'credited');
    setData({
      code: (invites.find(c => c.code) || {}).code || (stats.find(x => x.referralCode) || {}).referralCode || Object.values(profiles || {}).map(p => p?.referralCode).find(Boolean) || '',
      apps: (invites.find(c => c.apps) || {}).apps || {},
      people: { customer: [...people.customer.values()], partner: [...people.partner.values()], rider: [...people.rider.values()] },
      riders: { joined: Math.max(0, ...stats.map(x => Number(x.totalReferrals) || 0)), // a rider of both businesses is counted by each
        rewarded: sum(stats, 'referralCount'), earned: sum(stats, 'totalReferralEarnings') },
      rewarded: sum(invites, 'rewarded') + sum(stats, 'referralCount') + paid.length,
      earned: sum(invites, 'earned') + sum(stats, 'totalReferralEarnings') + sum(paid, 'earned'),
    });
    setState('ready');
  }, [verticals.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);
  const onRefresh = async () => { setRefreshing(true); await load(); if (live.current) setRefreshing(false); };

  const code = data?.code || '';
  const best = Math.max(0, ...APPS.map(a => Number(data?.apps?.[a.key]?.reward) || 0)); // the highest amount switched on
  const share = async key => {
    const link = data?.apps?.[key]?.link;
    try {
      await Share.share({ message: `${MESSAGE[key](code)}${link ? ` ${link}` : ''}` });
    } catch (e) {
      toast({ type: 'error', title: 'Could not open share', message: errMsg(e) });
    }
  };

  return (
    <Screen title="Refer & Earn" onBack={() => navigation.goBack()} refreshing={refreshing} onRefresh={onRefresh}>
      {state === 'loading' ? (
        <ReferralSkeleton />
      ) : state === 'error' ? (
        <ErrorState offline={isOffline(error)} message={error ? errMsg(error) : 'Sign in to see your referrals.'} onRetry={() => { setState('loading'); load(); }} />
      ) : (
        <>
          <LinearGradient colors={headerGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.lg, padding: space.lg, marginBottom: space.md, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginRight: space.md }}>
                <Gift size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="h2" color="#FFFFFF">{best > 0 ? `Earn up to ${rupees(best)}` : 'Refer and earn'}</AppText>
                <AppText variant="small" color="rgba(255,255,255,0.92)" style={{ marginTop: 2 }}>Added to your wallet when their first order is delivered.</AppText>
              </View>
            </View>
            <View style={{ flexDirection: 'row', marginTop: 14, paddingTop: space.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.22)' }}>
              <Stat label="Rewarded referrals" value={String(data.rewarded)} />
              <Stat label="Referral earnings" value={rupees(data.earned)} />
            </View>
          </LinearGradient>

          <View style={[surface(colors), { paddingVertical: space.md, paddingHorizontal: space.lg, marginBottom: space.xl }]}>
            <AppText variant="caption" color="textSecondary">Your invite code</AppText>
            <AppText variant="h1" selectable style={{ letterSpacing: 2 }}>{code || '-'}</AppText>
            <AppText variant="small" color="textMuted">{code ? 'One code for every app. Press and hold to copy it.' : 'Your code is not ready yet. Pull down to refresh.'}</AppText>
          </View>

          <AppText variant="h3" style={{ marginBottom: space.md }}>What do you want to refer?</AppText>
          <View style={[surface(colors), { paddingHorizontal: space.lg, marginBottom: space.xl }]}>
          {APPS.map((a, i) => {
            const offer = data.apps[a.key] || {};
            const n = Number(offer.orders) || 1;
            const on = Number(offer.reward) > 0;
            const list = data.people[a.key];
            const more = a.key === 'rider' ? data.riders : null;
            return (
              <View key={a.key} style={{ paddingVertical: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderLight }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginRight: space.md }}>
                    <a.icon size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{a.title}</AppText>
                    <AppText variant="smallStrong" color={on ? 'success' : 'textMuted'}>{on ? `You get ${rupees(offer.reward)}` : 'Not switched on'}</AppText>
                    <AppText variant="caption" color="textSecondary">{`After ${a.key === 'customer' ? 'the' : 'a new'} ${a.who}'s first ${n > 1 ? `${n} ${a.unit[1]}` : a.unit[0]}`}</AppText>
                  </View>
                  <Button title="Share" icon={Share2} size="sm" full={false} disabled={!code} accessibilityLabel={`Share the ${a.title.toLowerCase()}`} onPress={() => share(a.key)} style={{ alignSelf: 'center', marginLeft: space.sm, paddingHorizontal: space.lg }} />
                </View>
                {more && more.joined > 0 ? (
                  <AppText variant="small" color="textSecondary" style={{ marginTop: space.md }}>{`${more.joined} riders joined, ${more.rewarded} rewarded, ${rupees(more.earned)} earned`}</AppText>
                ) : null}
                {list.map(p => (
                  <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.borderLight }}>
                    <View style={{ flex: 1 }}>
                      <AppText variant="body" numberOfLines={1}>{p.name}</AppText>
                      {p.note ? <AppText variant="caption" color="textMuted">{p.note}</AppText> : null}
                    </View>
                    <AppText variant="caption" color={p.status === 'credited' ? 'success' : 'textSecondary'}>{statusText(p, a.waiting)}</AppText>
                  </View>
                ))}
              </View>
            );
          })}
          </View>

          <View style={[surface(colors), { padding: space.lg }]}>
            <AppText variant="bodyStrong" style={{ marginBottom: space.md }}>How it works</AppText>
            <Step n={1} icon={Share2} title="Pick an app and share" text="Send it to a customer, a shop owner or a rider." />
            <Step n={2} icon={UserPlus} title="They sign up with your code" text="Your link fills the code in; it can also be typed in the form." />
            <Step n={3} icon={Wallet} title="You get paid" text="The amount shown for that app is added to your wallet after their first delivered order." last />
          </View>
        </>
      )}
    </Screen>
  );
}
