import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Linking, Modal, TextInput, useWindowDimensions } from 'react-native';
import { AlertCircle, Armchair, CalendarDays, Phone, Users, Clock, MessageSquare } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fs, fw } from '../theme/typography';
import AppText from '../components/AppText';
import { radius, useTheme } from '../theme';
import { fetchDiningBookings, fetchDiningFloor, updateDiningBooking } from '../api/restaurant';
import { Skeleton, SkeletonScreen } from '../components/Skeleton';

/**
 * Dine-in table bookings for the signed-in restaurant: the day's bookings with what to do next on each (confirm or decline a
 * request, seat the guests, finish, mark a no-show, cancel with a reason), and the floor at a time showing which tables are
 * booked and by whom. Customers book in the Apnazo app; booking is free and the bill is paid here.
 */
const IST = 330 * 60000;
const ymd = t => new Date(t + IST).toISOString().slice(0, 10);
const DAY = 86400000;
const dayLabel = (d, i) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }));
const nowSlot = () => {
  const m = Math.floor(((Date.now() + IST) % DAY) / 60000 / 15) * 15;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const STATUS = {
  pending: ['Request', 'warning'], confirmed: ['Confirmed', 'primary'], checked_in: ['Seated', 'success'], completed: ['Done', 'textSecondary'],
  cancelled: ['Cancelled', 'textSecondary'], rejected: ['Declined', 'textSecondary'], no_show: ['No-show', 'danger'],
};
const ACTIONS = {
  pending: [['confirmed', 'Confirm'], ['rejected', 'Decline']],
  confirmed: [['checked_in', 'Guests arrived'], ['no_show', 'No-show'], ['cancelled', 'Cancel']],
  checked_in: [['completed', 'Finished']],
};
const NEEDS_REASON = new Set(['rejected', 'cancelled']);

export default function DiningScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const dates = useMemo(() => Array.from({ length: 8 }, (_, i) => ymd(Date.now() + i * DAY)), []);
  const [date, setDate] = useState(dates[0]);
  const [tab, setTab] = useState('list');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [asking, setAsking] = useState(null); // { booking, status, reason }
  const [slot, setSlot] = useState('');
  const [floor, setFloor] = useState(null);
  const [floorErr, setFloorErr] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await fetchDiningBookings(date));
      setError('');
    } catch (e) {
      setError(e?.message || 'Could not load the bookings.');
    }
  }, [date]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    load().finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [load]);

  const slots = useMemo(() => {
    const own = [...new Set((data?.bookings || []).filter(b => !['cancelled', 'rejected'].includes(b.status)).map(b => b.slot))].sort();
    return date === dates[0] ? [...new Set([nowSlot(), ...own])].sort() : own;
  }, [data, date, dates]);
  useEffect(() => { setSlot(slots[0] || ''); }, [slots]);
  const loadFloor = useCallback(async () => {
    if (!slot) { setFloor(null); return; }
    try {
      setFloor(await fetchDiningFloor(date, slot));
      setFloorErr('');
    } catch (e) {
      setFloorErr(e?.message || 'Could not load the floor.');
    }
  }, [date, slot]);
  useEffect(() => { if (tab === 'floor') loadFloor(); }, [tab, loadFloor]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), tab === 'floor' ? loadFloor() : null]);
    setRefreshing(false);
  };

  const move = async (b, status, reason) => {
    if (NEEDS_REASON.has(status) && !reason) { setAsking({ booking: b, status, reason: '' }); return; }
    setBusy(b.id);
    try {
      await updateDiningBooking(b.id, status, reason);
      setAsking(null);
      await load();
    } catch (e) {
      setError(e?.message || 'Could not update the booking.');
    }
    setBusy('');
  };

  const totals = data?.totals || {};
  const list = data?.bookings || [];

  return (
    <View style={styles.page}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dates}>
        {dates.map((d, i) => {
          const on = d === date;
          return (
            <TouchableOpacity key={d} onPress={() => setDate(d)} style={[styles.dateChip, on && { backgroundColor: colors.primary, borderColor: colors.primary }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <AppText style={[styles.dateText, { color: on ? colors.white : colors.text }]}>{dayLabel(d, i)}</AppText>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.tabs} accessibilityRole="tablist">
        {[['list', 'Bookings'], ['floor', 'Floor']].map(([k, label]) => {
          const on = tab === k;
          return (
            <TouchableOpacity key={k} onPress={() => setTab(k)} style={[styles.tab, on && { backgroundColor: colors.primary }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <AppText style={[styles.tabText, { color: on ? colors.white : colors.textSecondary }]}>{label}</AppText>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading && !data ? (
        <SkeletonScreen style={styles.pad} label="Loading bookings">
          <Skeleton height={64} radius={radius.md} />
          {[0, 1, 2].map(i => <View key={i} style={{ marginTop: 12 }}><Skeleton height={110} radius={radius.md} /></View>)}
        </SkeletonScreen>
      ) : error && !data ? (
        <View style={styles.center}>
          <AlertCircle color={colors.danger} size={32} />
          <AppText style={styles.stateTitle}>Could not load</AppText>
          <AppText style={styles.stateText}>{error}</AppText>
          <TouchableOpacity style={styles.btn} onPress={onRefresh} accessibilityRole="button"><AppText style={styles.btnText}>Try again</AppText></TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.pad, { paddingBottom: insets.bottom + 32 }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}>
          <View style={styles.statsRow}>
            {[['Bookings', totals.bookings || 0], ['Guests', totals.guests || 0], ['Requests', totals.pending || 0], ['Tables', totals.tables || 0]].map(([k, v], i) => (
              <View key={k} style={[styles.stat, i < 3 && { marginRight: 8 }]}>
                <AppText style={styles.statValue}>{v}</AppText>
                <AppText style={styles.statLabel}>{k}</AppText>
              </View>
            ))}
          </View>
          {error ? <AppText style={[styles.stateText, { color: colors.danger }]}>{error}</AppText> : null}

          {tab === 'list' ? (
            list.length === 0 ? (
              <View style={styles.empty}>
                <CalendarDays color={colors.textSecondary} size={28} />
                <AppText style={styles.stateTitle}>No bookings on this day</AppText>
                <AppText style={styles.stateText}>{totals.tables ? 'Bookings made in the Apnazo app show here.' : 'Your tables are not set up yet. Ask Apnazo support to add your floor.'}</AppText>
              </View>
            ) : list.map(b => {
              const [label, tone] = STATUS[b.status] || [b.status, 'textSecondary'];
              return (
                <View key={b.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={styles.timeBox}>
                      <Clock color={colors.primary} size={14} />
                      <AppText style={styles.time}>{b.slot}</AppText>
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText style={styles.name} numberOfLines={1}>{b.customerName || 'Guest'}</AppText>
                      <AppText style={styles.meta}>{`${b.guests} ${b.guests === 1 ? 'guest' : 'guests'} · table ${(b.tables || []).join(' + ')} · ${b.bookingId}`}</AppText>
                    </View>
                    <View style={[styles.chip, { backgroundColor: colors.surface }]}>
                      <AppText style={[styles.chipText, { color: colors[tone] || colors.textSecondary }]}>{label}</AppText>
                    </View>
                  </View>
                  {b.specialRequest ? (
                    <View style={styles.noteRow}>
                      <MessageSquare color={colors.textSecondary} size={14} />
                      <AppText style={[styles.meta, { flex: 1 }]}>{b.specialRequest}</AppText>
                    </View>
                  ) : null}
                  {b.reason ? <AppText style={styles.meta}>{`Reason: ${b.reason}`}</AppText> : null}
                  <View style={styles.actions}>
                    {b.customerPhone ? (
                      <TouchableOpacity onPress={() => Linking.openURL(`tel:${b.customerPhone}`)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={`Call ${b.customerName || 'the guest'}`}>
                        <Phone color={colors.primary} size={18} />
                      </TouchableOpacity>
                    ) : null}
                    {(ACTIONS[b.status] || []).map(([st, text], i) => (
                      <TouchableOpacity key={st} disabled={busy === b.id} onPress={() => move(b, st)} accessibilityRole="button"
                        style={[styles.actBtn, i === 0 ? { backgroundColor: colors.primary, borderColor: colors.primary } : null, busy === b.id && { opacity: 0.5 }]}>
                        <AppText style={[styles.actText, { color: i === 0 ? colors.white : colors.text }]}>{text}</AppText>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              );
            })
          ) : (
            <>
              {slots.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.slots}>
                  {slots.map(t => {
                    const on = t === slot;
                    return (
                      <TouchableOpacity key={t} onPress={() => setSlot(t)} style={[styles.slotChip, on && { backgroundColor: colors.primary, borderColor: colors.primary }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                        <AppText style={[styles.dateText, { color: on ? colors.white : colors.text }]}>{t}</AppText>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <AppText style={styles.stateText}>No bookings on this day: the floor is all free.</AppText>
              )}
              {floorErr ? <AppText style={[styles.stateText, { color: colors.danger }]}>{floorErr}</AppText> : null}
              {floor ? <Floor floor={floor} styles={styles} colors={colors} /> : slots.length ? <Skeleton height={220} radius={radius.lg} /> : null}
            </>
          )}
        </ScrollView>
      )}

      <Modal visible={!!asking} transparent animationType="fade" onRequestClose={() => setAsking(null)}>
        <View style={styles.modalWrap}>
          <View style={styles.modal}>
            <AppText style={styles.stateTitle}>{asking?.status === 'rejected' ? 'Decline this booking?' : 'Cancel this booking?'}</AppText>
            <AppText style={styles.stateText}>The guest is told why in the app.</AppText>
            <TextInput
              value={asking?.reason || ''}
              onChangeText={t => setAsking(a => ({ ...a, reason: t.slice(0, 200) }))}
              placeholder="e.g. Fully booked for a private event"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              multiline
              accessibilityLabel="Reason"
            />
            <View style={styles.actions}>
              <TouchableOpacity onPress={() => setAsking(null)} style={styles.actBtn} accessibilityRole="button"><AppText style={styles.actText}>Keep it</AppText></TouchableOpacity>
              <TouchableOpacity disabled={!asking?.reason?.trim() || busy === asking?.booking?.id} onPress={() => move(asking.booking, asking.status, asking.reason.trim())}
                style={[styles.actBtn, { backgroundColor: colors.danger, borderColor: colors.danger }, !asking?.reason?.trim() && { opacity: 0.5 }]} accessibilityRole="button">
                <AppText style={[styles.actText, { color: colors.white }]}>{asking?.status === 'rejected' ? 'Decline' : 'Cancel booking'}</AppText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** The floor at the chosen time: booked tables in the brand colour with the guest's name, free ones plain. */
function Floor({ floor, styles, colors }) {
  const { width } = useWindowDimensions();
  const tables = floor.tables || [];
  if (!tables.length) {
    return (
      <View style={styles.empty}>
        <Armchair color={colors.textSecondary} size={28} />
        <AppText style={styles.stateTitle}>No tables set up</AppText>
      </View>
    );
  }
  const minX = Math.min(...tables.map(t => t.x));
  const minY = Math.min(...tables.map(t => t.y));
  const cols = Math.max(...tables.map(t => t.x)) - minX + 1;
  const rows = Math.max(...tables.map(t => t.y)) - minY + 1;
  const cell = Math.min(80, Math.floor((width - 56) / Math.max(cols, 4)));
  const booked = tables.filter(t => t.status === 'booked').length;
  return (
    <View style={styles.floorCard}>
      <AppText style={styles.meta}>{`${booked} of ${tables.length} tables booked at ${floor.slot}`}</AppText>
      <View style={{ width: cols * cell, height: rows * cell, marginTop: 10, alignSelf: 'center' }}>
        {tables.map(t => {
          const held = t.status === 'booked';
          const off = t.status === 'off';
          return (
            <View key={t.id} accessibilityLabel={`Table ${t.label}, ${t.seats} seats, ${held ? `booked by ${t.booking?.name || 'a guest'}` : off ? 'off' : 'free'}`}
              style={[styles.table, {
                left: (t.x - minX) * cell + 3, top: (t.y - minY) * cell + 3, width: cell - 6, height: cell - 6,
                borderRadius: t.shape === 'round' ? (cell - 6) / 2 : radius.md,
                backgroundColor: held ? colors.primary : colors.cardBg, borderColor: held ? colors.primary : colors.cardBorder, opacity: off ? 0.4 : 1,
              }]}>
              <AppText style={[styles.tableLabel, { color: held ? colors.white : colors.text }]} numberOfLines={1}>{t.label}</AppText>
              <AppText style={[styles.tableSub, { color: held ? colors.white : colors.textSecondary }]} numberOfLines={1}>{held ? (t.booking?.name || 'Booked').split(' ')[0] : `${t.seats} seats`}</AppText>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <Users color={colors.textSecondary} size={14} />
        <AppText style={styles.meta}>Filled: booked at this time. Plain: free.</AppText>
      </View>
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  page: { flex: 1 },
  pad: { padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dates: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  dateChip: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.cardBg, alignItems: 'center', justifyContent: 'center' },
  dateText: { fontSize: fs.secondary, fontWeight: fw.semibold },
  tabs: { flexDirection: 'row', marginHorizontal: 16, marginTop: 12, padding: 4, borderRadius: radius.md, backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1 },
  tab: { flex: 1, minHeight: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: fs.secondary, fontWeight: fw.semibold },
  statsRow: { flexDirection: 'row' },
  stat: { flex: 1, backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: fs.amount, fontWeight: fw.bold },
  statLabel: { color: colors.textSecondary, fontSize: fs.label, marginTop: 2 },
  card: { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.md, padding: 12, marginTop: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  timeBox: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 12, paddingHorizontal: 8, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.surface },
  time: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.bold },
  name: { color: colors.text, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  meta: { color: colors.textSecondary, fontSize: fs.label, marginTop: 2 },
  chip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 8 },
  chipText: { fontSize: fs.label, fontWeight: fw.semibold },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 12 },
  iconBtn: { width: 44, height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  actBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  actText: { fontSize: fs.secondary, fontWeight: fw.semibold, color: colors.text },
  slots: { gap: 8, marginTop: 12, marginBottom: 12 },
  slotChip: { minHeight: 44, minWidth: 72, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.cardBg, alignItems: 'center', justifyContent: 'center' },
  floorCard: { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: radius.lg, padding: 12 },
  table: { position: 'absolute', borderWidth: 2, alignItems: 'center', justifyContent: 'center', padding: 2 },
  tableLabel: { fontSize: fs.secondary, fontWeight: fw.bold },
  tableSub: { fontSize: 10 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  empty: { alignItems: 'center', padding: 24 },
  stateTitle: { color: colors.text, fontSize: fs.section, fontWeight: fw.semibold, marginTop: 10 },
  stateText: { color: colors.textSecondary, fontSize: fs.body, textAlign: 'center', marginTop: 4, marginBottom: 8 },
  btn: { minHeight: 44, minWidth: 120, paddingHorizontal: 20, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnText: { color: colors.white, fontSize: fs.cardTitle, fontWeight: fw.semibold },
  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', backgroundColor: colors.cardBg, borderRadius: radius.lg, padding: 20 },
  input: { minHeight: 80, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.md, padding: 12, color: colors.text, fontSize: fs.body, textAlignVertical: 'top', marginTop: 8 },
});
