import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Linking } from 'react-native';
import { LocateFixed, Map as MapIcon, BookmarkCheck, ChevronRight, Plus } from 'lucide-react-native';
import { radius, useTheme, useThemedStyles } from '../theme';
import { useAuth } from '../navigation/AuthContext';
import { BottomSheet } from './Kit';
import Press from './Pressable';

function Row({ icon: Icon, tint, title, sub, onPress, busy, last }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Press onPress={onPress} disabled={busy} style={[s.row, !last && s.line]} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} accessibilityState={{ busy: !!busy }}>
      <View style={[s.icon, { backgroundColor: tint + '1F' }]}>
        {busy ? <ActivityIndicator size="small" color={tint} /> : <Icon size={20} color={tint} strokeWidth={2.2} />}
      </View>
      <View style={s.text}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.sub} numberOfLines={2}>{sub}</Text>
      </View>
      <ChevronRight size={18} color={colors.muted} />
    </Press>
  );
}

/**
 * What a tap on the location in the Home header opens for someone with no saved address (a guest, or a new account): the phone's own
 * location, a place on the map, and the way to saved addresses. Nobody has to log in to choose where to look for food.
 * `onDetect()` resolves { ok, kind, message }.
 */
export default function LocationSheet({ visible, current, onClose, onDetect, onUseDevice, onMap, onAddAddress }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { user, requireAuth } = useAuth();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const open = useRef(visible);
  open.current = visible;

  useEffect(() => {
    if (visible) setProblem(null);
  }, [visible]);

  const useMine = async () => {
    setBusy(true);
    setProblem(null);
    const r = await onDetect();
    setBusy(false);
    if (!open.current) return; // closed while the phone was looking: leave the choice as it was
    if (r?.ok) {
      onUseDevice();
      onClose();
    } else setProblem(r || { message: 'Could not get your location.' });
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Where should we deliver?">
      <Text style={s.lead} numberOfLines={2}>
        {current ? `Showing places near ${current}` : 'Pick a location to see what delivers to you'}
      </Text>
      <View style={s.card}>
        <Row
          icon={LocateFixed}
          tint={colors.verticals.food.ink}
          title="Use my current location"
          sub={busy ? 'Finding you…' : 'Fastest way, uses your phone’s GPS'}
          busy={busy}
          onPress={useMine}
        />
        <Row icon={MapIcon} tint={colors.verticals.grocery.ink} title="Choose on the map" sub="Search an area or drop a pin" onPress={onMap} last />
      </View>
      {problem ? (
        <View style={s.problem} accessibilityLiveRegion="polite">
          <Text style={s.problemText}>{problem.message}</Text>
          {problem.kind === 'blocked' ? (
            <Press onPress={() => Linking.openSettings()} hitSlop={10} accessibilityRole="button">
              <Text style={s.problemLink}>Open settings</Text>
            </Press>
          ) : null}
        </View>
      ) : null}
      <View style={[s.card, s.cardGap]}>
        {user ? (
          <Row icon={Plus} tint={colors.blueBright} title="Add a delivery address" sub="Save Home or Work for faster checkout" onPress={onAddAddress} last />
        ) : (
          <Row
            icon={BookmarkCheck}
            tint={colors.blueBright}
            title="Use a saved address"
            sub="Log in to see your Home, Work and other addresses"
            onPress={() => {
              onClose();
              requireAuth(() => {});
            }}
            last
          />
        )}
      </View>
    </BottomSheet>
  );
}

const makeStyles = colors =>
  StyleSheet.create({
    lead: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginBottom: 14 },
    card: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, backgroundColor: colors.surface, overflow: 'hidden' },
    cardGap: { marginTop: 12, marginBottom: 20 },
    row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14, gap: 12, minHeight: 68 },
    line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight },
    icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    text: { flex: 1 },
    title: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
    sub: { fontSize: 12.5, lineHeight: 17, color: colors.textSecondary, marginTop: 2 },
    problem: { marginTop: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.primary + '14', gap: 8 },
    problemText: { fontSize: 13, lineHeight: 18, color: colors.text },
    problemLink: { fontSize: 13, fontWeight: '700', color: colors.primary },
  });
