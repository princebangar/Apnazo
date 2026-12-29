import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Armchair, CalendarDays, Clock, Minus, Plus, Users, Lock, CheckCircle2, XCircle, MapPin } from 'lucide-react-native';
import { useTheme, useThemedStyles, radius, shadow } from '../theme';
import { useAsync } from '../hooks/useAsync';
import { usePullRefresh } from '../hooks/usePullRefresh';
import AppRefreshControl from '../components/AppRefreshControl';
import Press from '../components/Pressable';
import NetImage from '../components/NetImage';
import { ScreenHeader, GuestPrompt } from '../components/Common';
import { Btn, EmptyState, ErrorState, Skeleton, useToast, useDialog } from '../components/Kit';
import { useAuth } from '../navigation/AuthContext';
import { getTableBookingInfo, getTableSlots, getTableFloor, bookTable, listTableBookings, getTableBooking, cancelTableBooking } from '../api/commerce';
import { seatsCheck, bookingStatus } from '../utils/tableBooking';

/**
 * Dine-in table booking, as in a cinema: pick the day, how many people and a time, then a table on the restaurant's floor map.
 * Taken tables are greyed out with a lock; the ones that seat the party are marked. Booking is free and the bill is paid at the
 * restaurant. Everything comes from the server, which checks it all again when the booking is made.
 */
export function TableBookingScreen() {
  const nav = useNavigation();
  const route = useRoute();
  const storeId = String(route.params?.storeId || '');
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const toast = useToast();
  const info = useAsync(`tables:info:${storeId}`, () => getTableBookingInfo(storeId), { enabled: !!storeId });
  const d = info.data;
  const [date, setDate] = useState('');
  const [guests, setGuests] = useState(2);
  const [slot, setSlot] = useState('');
  const [picked, setPicked] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // the first open day is chosen for the customer; a party bigger than the restaurant allows is brought down to its limit
  useEffect(() => {
    if (!d) return;
    if (!date) setDate((d.dates.find(x => x.open) || d.dates[0] || {}).date || '');
    if (guests > d.maxGuests) setGuests(d.maxGuests);
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps

  const slots = useAsync(date ? `tables:slots:${storeId}:${date}:${guests}` : null, () => getTableSlots(storeId, date, guests), { enabled: !!(d?.enabled && date) });
  const floor = useAsync(slot ? `tables:floor:${storeId}:${date}:${slot}:${guests}` : null, () => getTableFloor(storeId, date, slot, guests), { enabled: !!(d?.enabled && date && slot) });
  const pull = usePullRefresh(() => [info.reload(), slots.reload(), floor.reload()]);

  // a new day, party size or time clears what was picked: those tables may not be free then
  useEffect(() => { setSlot(''); setPicked([]); }, [date, guests]);
  useEffect(() => { setPicked([]); }, [slot]);
  // a time that is no longer offered for this party is dropped
  useEffect(() => {
    if (slot && slots.data && !slots.data.some(x => x.time === slot && x.available)) setSlot('');
  }, [slots.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const tables = floor.data?.tables || [];
  const chosen = tables.filter(t => picked.includes(t.id));
  const check = seatsCheck(chosen, guests);

  const toggle = t => {
    if (t.status !== 'free') return;
    setPicked(p => (p.includes(t.id) ? p.filter(x => x !== t.id) : p.length >= 4 ? p : [...p, t.id]));
  };

  const book = async () => {
    if (!user) {
      nav.navigate('Login');
      return;
    }
    if (!check.ok || busy) return;
    setBusy(true);
    try {
      const b = await bookTable({ storeId, date, slot, guests, tableIds: picked, note: note.trim() });
      toast.show(b.status === 'pending' ? 'Request sent to the restaurant' : 'Table booked', { tone: 'success' });
      nav.replace('TableBookingDetail', { id: b.id, booking: b });
    } catch (e) {
      toast.show(e?.message || 'Could not book the table', { tone: 'error' });
      if (e?.data?.code === 'TABLE_TAKEN' || /booked that table/i.test(e?.message || '')) {
        setPicked([]);
        floor.reload();
        slots.reload();
      }
    }
    setBusy(false);
  };

  if (info.loading && !d) {
    return (
      <View style={s.page}>
        <ScreenHeader title="Book a table" />
        <View style={s.pad} accessibilityRole="progressbar" accessibilityLabel="Loading">
          <Skeleton height={64} rounded={radius.md} />
          <View style={s.gap16} />
          <Skeleton height={44} rounded={radius.md} />
          <View style={s.gap16} />
          <Skeleton height={220} rounded={radius.lg} />
        </View>
      </View>
    );
  }
  if (info.error && !d) {
    return (
      <View style={s.page}>
        <ScreenHeader title="Book a table" />
        <ErrorState title="Could not load the restaurant" body={info.error} onAction={info.reload} />
      </View>
    );
  }
  if (!d?.enabled) {
    return (
      <View style={s.page}>
        <ScreenHeader title="Book a table" />
        <EmptyState icon={Armchair} title="No table booking here" body="This restaurant does not take table bookings in the app right now." actionLabel="Go back" onAction={() => nav.goBack()} />
      </View>
    );
  }

  return (
    <View style={s.page}>
      <ScreenHeader title="Book a table" />
      <ScrollView
        refreshControl={<AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 140 }]}
      >
        <View style={s.storeRow}>
          <NetImage uri={d.store.image} style={s.storeImg} />
          <View style={s.flex}>
            <Text style={s.storeName} numberOfLines={1}>{d.store.name}</Text>
            {d.store.address ? <Text style={s.muted} numberOfLines={1}>{d.store.address}</Text> : null}
            <Text style={s.free}>Free to book · pay the bill at the restaurant</Text>
          </View>
        </View>

        <Text style={s.h}>Day</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {d.dates.map(x => {
            const on = x.date === date;
            return (
              <Press
                key={x.date}
                disabled={!x.open}
                onPress={() => setDate(x.date)}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: !x.open }}
                accessibilityLabel={`${x.label}${x.open ? '' : ', no tables'}`}
                style={[s.dayChip, on && s.chipOn, !x.open && s.chipOff]}
              >
                <Text style={[s.dayText, on && s.textOn, !x.open && s.textOff]}>{x.label}</Text>
                {!x.open ? <Text style={s.closedText}>Closed</Text> : null}
              </Press>
            );
          })}
        </ScrollView>

        <Text style={s.h}>People</Text>
        <View style={s.guestRow}>
          <Users size={20} color={colors.textSecondary} />
          <Text style={[s.flex, s.guestText]}>{`${guests} ${guests === 1 ? 'person' : 'people'}`}</Text>
          <Press onPress={() => setGuests(g => Math.max(1, g - 1))} disabled={guests <= 1} accessibilityRole="button" accessibilityLabel="One person less" style={[s.step, guests <= 1 && s.chipOff]}>
            <Minus size={18} color={colors.text} />
          </Press>
          <Press onPress={() => setGuests(g => Math.min(d.maxGuests, g + 1))} disabled={guests >= d.maxGuests} accessibilityRole="button" accessibilityLabel="One more person" style={[s.step, guests >= d.maxGuests && s.chipOff]}>
            <Plus size={18} color={colors.text} />
          </Press>
        </View>
        <Text style={s.hint}>{`Up to ${d.maxGuests} people online. A table is held for ${d.durationMinutes} minutes.`}</Text>

        <Text style={s.h}>Time</Text>
        {slots.loading && !slots.data ? (
          <View style={s.slotGrid}>{[0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} width={84} height={44} rounded={radius.md} />)}</View>
        ) : slots.error && !slots.data ? (
          <ErrorState title="Could not load the times" body={slots.error} onAction={slots.reload} compact />
        ) : !(slots.data || []).length ? (
          <EmptyState icon={Clock} compact title="No times left on this day" body="Try another day." />
        ) : (
          <View style={s.slotGrid}>
            {slots.data.map(x => {
              const on = x.time === slot;
              return (
                <Press
                  key={x.time}
                  disabled={!x.available}
                  onPress={() => setSlot(x.time)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: !x.available }}
                  accessibilityLabel={`${x.time}${x.available ? '' : ', full'}`}
                  style={[s.slotChip, on && s.chipOn, !x.available && s.chipOff]}
                >
                  <Text style={[s.slotText, on && s.textOn, !x.available && s.textOff]}>{x.time}</Text>
                  {!x.available ? <Text style={s.closedText}>Full</Text> : null}
                </Press>
              );
            })}
          </View>
        )}

        {slot ? (
          <>
            <Text style={s.h}>Pick your table</Text>
            {floor.loading && !floor.data ? (
              <Skeleton height={240} rounded={radius.lg} />
            ) : floor.error && !floor.data ? (
              <ErrorState title="Could not load the tables" body={floor.error} onAction={floor.reload} compact />
            ) : (
              <>
                <FloorMap tables={tables} picked={picked} onToggle={toggle} />
                <Legend />
              </>
            )}
            <Text style={s.h}>Anything the restaurant should know? (optional)</Text>
            <TextInput
              value={note}
              onChangeText={t => setNote(t.slice(0, 300))}
              placeholder="A birthday, a high chair, a window seat..."
              placeholderTextColor={colors.muted}
              multiline
              style={s.note}
              accessibilityLabel="Note for the restaurant"
            />
          </>
        ) : null}
      </ScrollView>

      <View style={[s.bar, { paddingBottom: insets.bottom + 12 }]}>
        <View style={s.flex}>
          <Text style={s.barTitle} numberOfLines={1}>
            {!slot ? 'Pick a time' : !chosen.length ? 'Pick a table' : `Table ${chosen.map(t => t.label).join(' + ')} · ${check.seats} seats`}
          </Text>
          <Text style={[s.barSub, !check.ok && chosen.length ? { color: colors.danger } : null]} numberOfLines={2}>
            {chosen.length ? check.message : `${guests} ${guests === 1 ? 'person' : 'people'}${slot ? ` at ${slot}` : ''}`}
          </Text>
        </View>
        <Btn title={user ? (d.autoConfirm ? 'Book table' : 'Send request') : 'Log in to book'} onPress={book} loading={busy} disabled={!!user && !check.ok} style={s.barBtn} />
      </View>
    </View>
  );
}

/** The restaurant's floor, drawn on its grid: only the part with tables, scaled to the screen. */
function FloorMap({ tables, picked, onToggle }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  if (!tables.length) return <EmptyState icon={Armchair} compact title="No tables yet" body="The restaurant has not set up its tables." />;
  const xs = tables.map(t => t.x);
  const ys = tables.map(t => t.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const cols = Math.max(...xs) - minX + 1;
  const rowsUsed = Math.max(...ys) - minY + 1;
  const cell = Math.min(72, Math.floor((width - 32 - 24) / Math.max(cols, 4)));
  return (
    <View style={s.floorWrap} accessibilityRole="grid" accessibilityLabel="Tables">
      <View style={{ width: cols * cell, height: rowsUsed * cell }}>
        {tables.map(t => {
          const on = picked.includes(t.id);
          const taken = t.status === 'booked';
          const off = t.status === 'off';
          const bg = on ? colors.primary : taken || off ? colors.borderLight : colors.surface;
          const border = on ? colors.primary : taken || off ? colors.border : t.fits ? colors.success : colors.border;
          const ink = on ? colors.onPrimary : taken || off ? colors.muted : colors.text;
          return (
            <Press
              key={t.id}
              disabled={t.status !== 'free'}
              onPress={() => onToggle(t)}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: t.status !== 'free' }}
              accessibilityLabel={`Table ${t.label}, ${t.seats} seats${t.area ? `, ${t.area}` : ''}, ${taken ? 'booked' : off ? 'not available' : on ? 'selected' : 'free'}`}
              style={[
                s.table,
                {
                  left: (t.x - minX) * cell + 3,
                  top: (t.y - minY) * cell + 3,
                  width: cell - 6,
                  height: cell - 6,
                  borderRadius: t.shape === 'round' ? (cell - 6) / 2 : radius.md,
                  backgroundColor: bg,
                  borderColor: border,
                },
                off && s.dashed,
              ]}
            >
              {taken ? <Lock size={12} color={colors.muted} /> : null}
              <Text style={[s.tableLabel, { color: ink }]} numberOfLines={1}>{t.label}</Text>
              <Text style={[s.tableSeats, { color: ink }]}>{`${t.seats} seats`}</Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

function Legend() {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const item = (bg, border, label) => (
    <View style={s.legendItem} key={label}>
      <View style={[s.legendBox, { backgroundColor: bg, borderColor: border }]} />
      <Text style={s.legendText}>{label}</Text>
    </View>
  );
  return (
    <View style={s.legend}>
      {item(colors.surface, colors.success, 'Seats your party')}
      {item(colors.surface, colors.border, 'Free')}
      {item(colors.primary, colors.primary, 'Your pick')}
      {item(colors.borderLight, colors.border, 'Booked')}
    </View>
  );
}

/** The customer's table bookings: upcoming first, then past ones. */
export function TableBookingsScreen() {
  const nav = useNavigation();
  const s = useThemedStyles(makeStyles);
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const list = useAsync(user ? `tables:mine:${user.id || user.phone}` : null, listTableBookings, { enabled: !!user });
  const pull = usePullRefresh(() => [list.reload()]);
  if (!user) {
    return (
      <View style={s.page}>
        <ScreenHeader title="Table bookings" />
        <GuestPrompt icon={CalendarDays} title="Log in to see your bookings" body="Your table bookings show here once you log in." />
      </View>
    );
  }
  const data = list.data;
  const all = data ? [...data.upcoming, ...data.past] : [];
  return (
    <View style={s.page}>
      <ScreenHeader title="Table bookings" />
      <ScrollView refreshControl={<AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} />} contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 32 }]}>
        {list.loading && !data ? (
          [0, 1, 2].map(i => <View key={i} style={s.mb12}><Skeleton height={92} rounded={radius.lg} /></View>)
        ) : list.error && !data ? (
          <ErrorState title="Could not load your bookings" body={list.error} onAction={list.reload} />
        ) : !all.length ? (
          <EmptyState icon={Armchair} title="No table bookings yet" body="Open a restaurant that takes bookings and tap Book a table." />
        ) : (
          <>
            {data.upcoming.length ? <Text style={s.h}>Upcoming</Text> : null}
            {data.upcoming.map(b => <BookingCard key={b.id} b={b} onPress={() => nav.navigate('TableBookingDetail', { id: b.id, booking: b })} />)}
            {data.past.length ? <Text style={s.h}>Past</Text> : null}
            {data.past.map(b => <BookingCard key={b.id} b={b} onPress={() => nav.navigate('TableBookingDetail', { id: b.id, booking: b })} />)}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function StatusPill({ status }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const st = bookingStatus(status);
  const tone = { good: [colors.success, colors.successLight || colors.borderLight], wait: [colors.warning || colors.textSecondary, colors.borderLight], bad: [colors.danger, colors.borderLight], done: [colors.textSecondary, colors.borderLight] }[st.tone];
  return (
    <View style={[s.pill, { backgroundColor: tone[1] }]}>
      <Text style={[s.pillText, { color: tone[0] }]}>{st.label}</Text>
    </View>
  );
}

function BookingCard({ b, onPress }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={`${b.storeName}, ${b.date} at ${b.slot}`} style={s.card}>
      <NetImage uri={b.storeImage} style={s.cardImg} />
      <View style={s.flex}>
        <Text style={s.storeName} numberOfLines={1}>{b.storeName}</Text>
        <View style={s.metaRow}>
          <CalendarDays size={14} color={colors.textSecondary} />
          <Text style={s.muted}>{`${b.date} · ${b.slot}`}</Text>
        </View>
        <View style={s.metaRow}>
          <Users size={14} color={colors.textSecondary} />
          <Text style={s.muted}>{`${b.guests} · table ${b.tables.join(' + ')}`}</Text>
        </View>
      </View>
      <StatusPill status={b.status} />
    </Press>
  );
}

/** One booking: what, when, where, and cancel while it has not started. */
export function TableBookingDetailScreen() {
  const route = useRoute();
  const nav = useNavigation();
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const toast = useToast();
  const dialog = useDialog();
  const insets = useSafeAreaInsets();
  const id = String(route.params?.id || '');
  const req = useAsync(`tables:booking:${id}`, () => getTableBooking(id), { enabled: !!id });
  const [busy, setBusy] = useState(false);
  const b = req.data || route.params?.booking || null;
  const pull = usePullRefresh(() => [req.reload()]);
  const cancellable = !!b && ['pending', 'confirmed'].includes(b.status) && b.startAt > Date.now();
  const st = useMemo(() => (b ? bookingStatus(b.status) : null), [b]);

  const cancel = async () => {
    const ok = await dialog.confirm({ title: 'Cancel this booking?', body: 'The table goes back to the restaurant for others to book.', confirmLabel: 'Cancel booking', cancelLabel: 'Keep booking', destructive: true });
    if (!ok) return;
    setBusy(true);
    try {
      await cancelTableBooking(b.id);
      toast.show('Booking cancelled', { tone: 'success' });
      req.reload();
    } catch (e) {
      toast.show(e?.message || 'Could not cancel', { tone: 'error' });
    }
    setBusy(false);
  };

  if (!b) {
    return (
      <View style={s.page}>
        <ScreenHeader title="Table booking" />
        {req.error ? <ErrorState title="Could not load the booking" body={req.error} onAction={req.reload} /> : <View style={s.pad}><Skeleton height={260} rounded={radius.lg} /></View>}
      </View>
    );
  }
  const Icon = st.tone === 'bad' ? XCircle : CheckCircle2;
  return (
    <View style={s.page}>
      <ScreenHeader title="Table booking" />
      <ScrollView refreshControl={<AppRefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} />} contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 32 }]}>
        <View style={s.hero}>
          <Icon size={36} color={st.tone === 'bad' ? colors.danger : st.tone === 'wait' ? colors.textSecondary : colors.success} />
          <Text style={s.heroTitle}>{st.title}</Text>
          <Text style={s.muted}>{`Booking ${b.code}`}</Text>
        </View>
        <View style={s.detailCard}>
          <Text style={s.storeName}>{b.storeName}</Text>
          {b.address ? (
            <View style={s.metaRow}>
              <MapPin size={14} color={colors.textSecondary} />
              <Text style={[s.muted, s.flex]}>{b.address}</Text>
            </View>
          ) : null}
          <View style={s.hr} />
          {[['Day', b.date], ['Time', b.slot], ['People', String(b.guests)], ['Table', b.tables.join(' + ')]].map(([k, v]) => (
            <View key={k} style={s.kv}>
              <Text style={s.muted}>{k}</Text>
              <Text style={s.kvValue}>{v}</Text>
            </View>
          ))}
          {b.note ? (
            <View style={s.kv}>
              <Text style={s.muted}>Your note</Text>
              <Text style={[s.kvValue, s.flex, s.right]}>{b.note}</Text>
            </View>
          ) : null}
          {b.reason ? <Text style={[s.muted, s.mt8]}>{`${b.cancelledBy === 'restaurant' ? 'The restaurant said' : 'Reason'}: ${b.reason}`}</Text> : null}
        </View>
        <Text style={s.hint}>Booking is free. You pay the bill at the restaurant. Please arrive on time: the table is held for you.</Text>
        {cancellable ? <Btn title="Cancel booking" outline onPress={cancel} loading={busy} style={s.mt16} /> : null}
        <Btn title="See all my bookings" outline onPress={() => nav.navigate('TableBookings')} style={s.mt12} />
      </ScrollView>
    </View>
  );
}

const makeStyles = colors =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg },
    gap16: { height: 16 },
    mb12: { marginBottom: 12 },
    mt8: { marginTop: 8 },
    mt12: { marginTop: 12 },
    mt16: { marginTop: 16 },
    right: { textAlign: 'right' },
    dashed: { borderStyle: 'dashed' },
    pad: { padding: 16 },
    flex: { flex: 1 },
    muted: { fontSize: 13, color: colors.textSecondary },
    hint: { fontSize: 12, color: colors.textSecondary, marginTop: 8 },
    h: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 20, marginBottom: 10 },
    storeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, ...shadow },
    storeImg: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: colors.borderLight },
    storeName: { fontSize: 16, fontWeight: '700', color: colors.text },
    free: { fontSize: 12, color: colors.success, marginTop: 2, fontWeight: '600' },
    chips: { gap: 8, paddingRight: 8 },
    dayChip: { minWidth: 84, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    dayText: { fontSize: 14, fontWeight: '600', color: colors.text },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipOff: { opacity: 0.45 },
    textOn: { color: colors.onPrimary },
    textOff: { color: colors.muted },
    closedText: { fontSize: 10, color: colors.muted, marginTop: 1 },
    guestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingLeft: 14, paddingRight: 6, minHeight: 56 },
    guestText: { fontSize: 15, fontWeight: '600', color: colors.text },
    step: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.borderLight },
    slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    slotChip: { minWidth: 84, minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
    slotText: { fontSize: 14, fontWeight: '600', color: colors.text },
    floorWrap: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, alignItems: 'center', ...shadow },
    table: { position: 'absolute', borderWidth: 2, alignItems: 'center', justifyContent: 'center', padding: 2 },
    tableLabel: { fontSize: 13, fontWeight: '700' },
    tableSeats: { fontSize: 10 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendBox: { width: 16, height: 16, borderRadius: 4, borderWidth: 2 },
    legendText: { fontSize: 12, color: colors.textSecondary },
    note: { minHeight: 72, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, fontSize: 14, color: colors.text, textAlignVertical: 'top' },
    bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.borderLight, ...shadow },
    barTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
    barSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    barBtn: { minWidth: 140 },
    card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, marginBottom: 12, ...shadow },
    cardImg: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: colors.borderLight },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    pillText: { fontSize: 11, fontWeight: '700' },
    hero: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, padding: 20, gap: 6, ...shadow },
    heroTitle: { fontSize: 20, fontWeight: '700', color: colors.text, textAlign: 'center' },
    detailCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, marginTop: 12, ...shadow },
    hr: { height: 1, backgroundColor: colors.borderLight, marginVertical: 12 },
    kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 },
    kvValue: { fontSize: 14, fontWeight: '600', color: colors.text },
  });
