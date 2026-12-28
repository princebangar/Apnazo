import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CalendarHeart, Clock, Store } from 'lucide-react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, useThemedStyles, radius, shadow } from '../theme';
import { useDeliveryPoint } from '../hooks/useDeliveryPoint';
import { getDayDeals } from '../api/commerce';
import { useAsync } from '../hooks/useAsync';
import NetImage from '../components/NetImage';
import { SharedPhoto, openWithPhoto } from '../components/SharedPhoto';
import Press from '../components/Pressable';
import { SearchBox } from '../components/Common';
import { Skeleton, EmptyState, ErrorState } from '../components/Kit';
import DishAdd from '../components/DishAdd';
import CustomizeSheet from '../components/CustomizeSheet';
import FloatingCartBar from '../components/FloatingCartBar';
import { formatINR } from '../utils/pricing';
import { usePullRefresh } from '../hooks/usePullRefresh';
import AppRefreshControl from '../components/AppRefreshControl';
import { dayDealTiming } from '../utils/dayDeals';

/**
 * The admin's day-offer section in full: "Sunday Special" (Food tab) or "Sunday Bazaar" (Dailyneeds tab), opened from the section's
 * "View All". Which dishes / products, their discount and the days all come from the admin; prices are applied again at checkout.
 * route.params.vertical: 'food' (default) or 'qc'.
 */
export function DayDealsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const vertical = route.params?.vertical === 'qc' ? 'qc' : 'food';
  const service = vertical === 'qc' ? 'grocery' : 'food';
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const v = colors.verticals[service];
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const where = useDeliveryPoint(true);
  const pkey = where.point ? `${where.point.lat.toFixed(3)},${where.point.lng.toFixed(3)}` : 'none';
  const deals = useAsync(`daydeals:${vertical}:full:${pkey}`, () => getDayDeals(vertical, { point: where.point }));
  const [q, setQ] = useState('');
  const [choosing, setChoosing] = useState(null);
  const pull = usePullRefresh(() => [deals.reload()]);

  const data = deals.data;
  const word = vertical === 'qc' ? 'products' : 'dishes';
  const cw = (width - 16 * 2 - 12) / 2;
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.dishes || []).filter(d => d.available && (!needle || `${d.name} ${d.storeName}`.toLowerCase().includes(needle)));
  }, [data, q]);
  const timing = data ? dayDealTiming(data) : '';
  const storeOf = d => ({ id: d.storeId, name: d.storeName, vertical });
  const openItem = d =>
    openWithPhoto(d.id, `daydeal-${d.id}`, d.image, () =>
      navigation.navigate('Dish', { id: d.id, storeId: d.storeId, dish: d, ...(vertical === 'qc' ? { vertical: 'qc' } : {}) }),
    );

  return (
    <View style={[s.page, { backgroundColor: colors.bg }]}>
      <ScrollView
        refreshControl={<AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} progressViewOffset={insets.top} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 110 }]}
      >
        <View style={s.headRow}>
          <Press onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back" style={s.back}>
            <ArrowLeft size={22} color={colors.text} />
          </Press>
          <Text style={s.title} numberOfLines={1} accessibilityRole="header">
            {data?.title || (vertical === 'qc' ? 'Sunday Bazaar' : 'Sunday Special')}
          </Text>
        </View>

        {data ? (
          <LinearGradient colors={v.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.banner}>
            <View style={s.bannerIcon}>
              <CalendarHeart size={26} color={v.onColor} />
            </View>
            <View style={s.flex}>
              <Text style={[s.bannerTitle, { color: v.onColor }]}>{data.title}</Text>
              {data.description ? <Text style={[s.bannerSub, { color: v.onColor }]}>{data.description}</Text> : null}
              {timing ? (
                <View style={s.timePill}>
                  <Clock size={12} color={v.onColor} />
                  <Text style={[s.timeText, { color: v.onColor }]}>{timing}</Text>
                </View>
              ) : null}
            </View>
          </LinearGradient>
        ) : null}

        {data?.live && (data.dishes || []).length > 0 ? (
          <View style={s.search}>
            <SearchBox placeholder={`Search the ${data.title}`} value={q} onChangeText={setQ} />
          </View>
        ) : null}

        {deals.loading && !data ? (
          <View style={s.grid} accessibilityRole="progressbar" accessibilityLabel="Loading offers">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} width={cw} height={240} rounded={radius.md} />
            ))}
          </View>
        ) : deals.error && !data ? (
          <ErrorState title="Could not load the offers" body={deals.error} onAction={deals.reload} />
        ) : !data?.live ? (
          <EmptyState
            icon={CalendarHeart}
            title={`${data?.title || 'This section'} is closed today`}
            body={data?.daysLabel ? `It runs on ${data.daysLabel}. ${timing}` : 'Check back on the day.'}
            actionLabel="Refresh"
            onAction={deals.reload}
          />
        ) : list.length === 0 ? (
          <EmptyState
            icon={CalendarHeart}
            title={q.trim() ? `No ${word} found` : `No ${word} near you today`}
            body={q.trim() ? 'Try another name.' : `None of the ${word} on offer can be delivered to this address.`}
            actionLabel={q.trim() ? 'Clear search' : 'Refresh'}
            onAction={q.trim() ? () => setQ('') : deals.reload}
          />
        ) : (
          <View style={s.grid}>
            {list.map(d => (
              <View key={d.id} style={[s.card, { width: cw }]}>
                <Press onPress={() => openItem(d)} accessibilityLabel={`${d.name}, details`}>
                  <SharedPhoto tag={`daydeal-${d.id}`}>
                    <NetImage uri={d.image} style={s.img} />
                  </SharedPhoto>
                  {d.dayOffer?.label ? (
                    <View style={[s.chip, { backgroundColor: v.color }]} pointerEvents="none">
                      <Text style={[s.chipText, { color: v.onColor }]} numberOfLines={1}>
                        {d.dayOffer.label}
                      </Text>
                    </View>
                  ) : null}
                </Press>
                <View style={s.body}>
                  <Text style={s.name} numberOfLines={2}>
                    {d.name}
                  </Text>
                  <View style={s.shopRow}>
                    <Store size={12} color={colors.muted} />
                    <Text style={s.shop} numberOfLines={1}>
                      {d.storeName}
                    </Text>
                  </View>
                  <View style={s.priceRow}>
                    <Text style={[s.price, { color: v.ink }]}>
                      {d.dayOffer?.fromPrice ? 'from ' : ''}
                      {formatINR(d.price)}
                    </Text>
                    {d.mrp ? <Text style={s.mrp}>{formatINR(d.mrp)}</Text> : null}
                  </View>
                  {d.dayOffer?.maxQty ? <Text style={s.limit}>Up to {d.dayOffer.maxQty} per order at this price</Text> : null}
                  <View style={s.addRow}>
                    <DishAdd dish={d} store={storeOf(d)} closed={!d.storeOpen} onChoose={setChoosing} color={v.color} />
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <FloatingCartBar bottomOffset={insets.bottom + 16} />
      <CustomizeSheet dish={choosing} store={choosing ? storeOf(choosing) : null} visible={!!choosing} onClose={() => setChoosing(null)} />
    </View>
  );
}

const makeStyles = colors =>
  StyleSheet.create({
    page: { flex: 1 },
    content: { paddingHorizontal: 16 },
    flex: { flex: 1 },
    search: { marginTop: 12 },
    addRow: { marginTop: 8, alignItems: 'flex-start' },
    headRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -8 },
    back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    title: { flex: 1, fontSize: 24, fontWeight: '600', color: colors.text },
    banner: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: radius.lg, padding: 16, marginTop: 12, gap: 12, ...shadow },
    bannerIcon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
    bannerTitle: { fontSize: 20, fontWeight: '700' },
    bannerSub: { fontSize: 13, marginTop: 4, opacity: 0.9 },
    timePill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.18)' },
    timeText: { fontSize: 12, fontWeight: '600' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
    card: { backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden', ...shadow },
    img: { width: '100%', height: 120, backgroundColor: colors.borderLight },
    chip: { position: 'absolute', top: 8, left: 8, maxWidth: '85%', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm },
    chipText: { fontSize: 11, fontWeight: '700' },
    body: { padding: 10 },
    name: { fontSize: 14, fontWeight: '600', color: colors.text, minHeight: 36 },
    shopRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    shop: { fontSize: 11, color: colors.muted, flex: 1 },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
    price: { fontSize: 16, fontWeight: '700' },
    mrp: { fontSize: 12, color: colors.muted, textDecorationLine: 'line-through' },
    limit: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  });
