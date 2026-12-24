import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Calendar } from 'lucide-react-native';
import { TextInput as PaperInput } from 'react-native-paper';
import Field from './Field';
import Press from './Pressable';
import { BottomSheet, Btn } from './Kit';
import { radius, useTheme, useThemedStyles } from '../theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ROW = 48;
const pad = n => String(n).padStart(2, '0');
const daysIn = (y, m) => new Date(Date.UTC(y || 2000, m + 1, 0)).getUTCDate(); // a missing year counts as a leap year, so 29 Feb stays pickable

/** "1995-03-05" (or a Date / ISO string from the server) -> { y, m, d }, or null. Read as the calendar day, never shifted by time zone. */
export const parseDay = v => {
  if (!v) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) };
};
export const formatDay = v => {
  const p = parseDay(v);
  return p ? `${p.d} ${MONTHS[p.m]} ${p.y}` : '';
};

/** One scrolling column of choices; the chosen one is filled and scrolled into view when the sheet opens. */
function Column({ label, items, value, onChange }) {
  const s = useThemedStyles(makeStyles);
  const ref = useRef(null);
  useEffect(() => {
    const i = items.findIndex(x => x.value === value);
    if (i > 2) setTimeout(() => ref.current?.scrollTo({ y: (i - 2) * ROW, animated: false }), 50);
    // only on first draw: scrolling under the finger while choosing would be jumpy
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={s.col}>
      <Text style={s.colLabel}>{label}</Text>
      <ScrollView ref={ref} style={s.colScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
        {items.map(it => {
          const on = it.value === value;
          return (
            <Press
              key={it.value}
              onPress={() => onChange(it.value)}
              disabled={it.disabled}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: !!it.disabled }}
              accessibilityLabel={`${label} ${it.label}`}
              style={[s.item, on && s.itemOn, it.disabled && s.itemOff]}
            >
              <Text style={[s.itemText, on && s.itemTextOn]}>{it.label}</Text>
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * A date the customer picks (date of birth, anniversary): looks like every other field and opens a sheet with
 * Day / Month / Year columns. No native picker package: the same on every phone, themed, and works with TalkBack.
 * value / onChange use "YYYY-MM-DD" ('' when cleared). Days after today cannot be picked.
 */
export default function DateField({ label, value, onChange, hint, error, minYear = 1920 }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const calendarIcon = useCallback(() => <Calendar size={20} color={colors.textSecondary} />, [colors.textSecondary]);
  const today = useMemo(() => {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() };
  }, []);
  const start = parseDay(value) || { y: null, m: null, d: null };
  const [pick, setPick] = useState(start);
  useEffect(() => {
    if (open) setPick(parseDay(value) || { y: null, m: null, d: null });
  }, [open, value]);

  const years = useMemo(() => {
    const out = [];
    for (let y = today.y; y >= minYear; y -= 1) out.push({ value: y, label: String(y) });
    return out;
  }, [today.y, minYear]);
  const months = MONTHS.map((n, i) => ({
    value: i,
    label: n.slice(0, 3),
    disabled: pick.y === today.y && i > today.m,
  }));
  const maxDay = pick.m === null ? 31 : daysIn(pick.y, pick.m);
  const days = Array.from({ length: 31 }, (_, i) => ({
    value: i + 1,
    label: String(i + 1),
    disabled: i + 1 > maxDay || (pick.y === today.y && pick.m === today.m && i + 1 > today.d),
  }));

  const setPart = patch => {
    const next = { ...pick, ...patch };
    // keep the day valid when the month or year changes (31 -> 30 June, 29 Feb -> 28 in a short year)
    if (next.m !== null && next.d !== null) next.d = Math.min(next.d, daysIn(next.y, next.m));
    if (next.y === today.y && next.m !== null && next.m > today.m) next.m = today.m;
    setPick(next);
  };
  const complete = pick.y !== null && pick.m !== null && pick.d !== null;
  const done = () => {
    if (!complete) return;
    onChange?.(`${pick.y}-${pad(pick.m + 1)}-${pad(pick.d)}`);
    setOpen(false);
  };

  return (
    <>
      <Press onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}${value ? `, ${formatDay(value)}` : ', not set'}`} accessibilityHint="Opens a date chooser">
        <View pointerEvents="none">
          <Field
            label={label}
            value={formatDay(value)}
            hint={hint}
            error={error}
            showSoftInputOnFocus={false}
            right={<PaperInput.Icon icon={calendarIcon} />}
          />
        </View>
      </Press>
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        footer={
          <View style={s.footer}>
            {value ? (
              <Btn
                title="Clear"
                outline
                onPress={() => {
                  onChange?.('');
                  setOpen(false);
                }}
                style={s.footBtn}
              />
            ) : null}
            <Btn title="Done" onPress={done} disabled={!complete} style={s.footBtn} />
          </View>
        }
      >
        <View style={s.cols}>
          <Column label="Day" items={days} value={pick.d} onChange={d => setPart({ d })} />
          <Column label="Month" items={months} value={pick.m} onChange={m => setPart({ m })} />
          <Column label="Year" items={years} value={pick.y} onChange={y => setPart({ y })} />
        </View>
        <Text style={s.preview} accessibilityLiveRegion="polite">
          {complete ? `${pick.d} ${MONTHS[pick.m]} ${pick.y}` : 'Choose the day, month and year'}
        </Text>
      </BottomSheet>
    </>
  );
}

const makeStyles = colors =>
  StyleSheet.create({
    cols: { flexDirection: 'row', gap: 8, paddingTop: 8 },
    col: { flex: 1 },
    colLabel: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, textAlign: 'center', marginBottom: 8 },
    colScroll: { height: ROW * 5, borderRadius: radius.md, backgroundColor: colors.chipBg },
    item: { height: ROW, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, marginHorizontal: 4 },
    itemOn: { backgroundColor: colors.primary },
    itemOff: { opacity: 0.35 },
    itemText: { fontSize: 16, color: colors.text },
    itemTextOn: { color: colors.onPrimary, fontWeight: '700' },
    preview: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginTop: 16, marginBottom: 8 },
    footer: { flexDirection: 'row', gap: 12 },
    footBtn: { flex: 1 },
  });
