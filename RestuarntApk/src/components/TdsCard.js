import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import { FileText, Percent, Upload } from 'lucide-react-native';
import AppText from './AppText';
import { Skeleton } from './Skeleton';
import { fetchTds, sendTdsDeclaration } from '../api/restaurant';
import { useToast } from '../context/ToastContext';
import { fs, fw, lh } from '../theme/typography';
import { radius, useTheme } from '../theme';

const MAX_BYTES = 10 * 1024 * 1024;
const rs = n => `₹${(Number(n) || 0).toFixed(2)}`;
const WHY = {
  rate: t => `${t.ratePercent}% of your sales before commission, without GST.`,
  no_pan: t => `${t.ratePercent}% because your PAN is not on file. Add it in Your Documents for the lower rate.`,
  declaration: t => `Nothing is deducted in ${t.fyLabel}: your declaration is approved.`,
  off: () => 'TDS is not being deducted at the moment.',
};

/** The seller's TDS: what comes off the next withdrawal, and the declaration that asks the admin not to deduct it for this financial year. */
export default function TdsCard({ refreshKey }) {
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const { showToast } = useToast() || {};
  const [tds, setTds] = useState(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    try {
      const d = await fetchTds();
      if (alive.current) { setTds(d); setFailed(false); }
    } catch {
      if (alive.current) setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const send = async () => {
    if (busy.current) return;
    busy.current = true;
    setError('');
    try {
      const [f] = await pick({ type: [types.pdf, types.images] });
      if (!f) return;
      if (f.size && f.size > MAX_BYTES) { setError('This file is too big. Choose one under 10 MB.'); return; }
      setSending(true);
      const d = await sendTdsDeclaration(f);
      if (!alive.current) return;
      setTds(d);
      showToast?.({ type: 'success', title: 'Declaration sent', message: 'TDS stops once the admin approves it.', duration: 4000 });
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return; // closed the picker
      if (alive.current) setError(e?.message || 'Could not send the declaration. Please try again.');
    } finally {
      busy.current = false;
      if (alive.current) setSending(false);
    }
  };

  if (!tds) {
    return (
      <View style={s.card}>
        {failed ? (
          <TouchableOpacity onPress={load} style={s.link} accessibilityRole="button">
            <AppText style={s.sub}>Could not load your TDS. <AppText style={s.linkText}>Try again</AppText></AppText>
          </TouchableOpacity>
        ) : <><Skeleton width={120} height={13} radius={4} /><Skeleton width="80%" height={12} radius={4} style={{ marginTop: 10 }} /></>}
      </View>
    );
  }

  const d = tds.declaration;
  const status = d && {
    pending: { text: 'Declaration sent. Waiting for the admin.', color: colors.warning },
    approved: { text: `Declaration approved for ${tds.fyLabel}.`, color: colors.success },
    rejected: { text: `Declaration not approved${d.reason ? `: ${d.reason}` : '.'}`, color: colors.danger },
  }[d.status];
  // Approved covers the whole year, so there is nothing to send; without a PAN the server does not take one.
  const canSend = tds.reason !== 'off' && d?.status !== 'approved' && tds.hasPan;

  return (
    <View style={s.card}>
      <View style={s.top}>
        <View style={s.icon}><Percent color={colors.primary} size={18} /></View>
        <View style={{ flex: 1 }}>
          <AppText style={s.title}>TDS on your payouts</AppText>
          <AppText style={s.sub}>{(WHY[tds.reason] || WHY.rate)(tds)}</AppText>
        </View>
      </View>
      {tds.reason !== 'off' && tds.reason !== 'declaration' && (
        <View style={s.row}>
          <AppText style={s.sub}>Comes off your next withdrawal</AppText>
          <AppText style={s.amount}>{rs(tds.due)}</AppText>
        </View>
      )}
      {status ? <AppText style={[s.status, { color: status.color }]}>{status.text}</AppText> : null}
      {d?.link ? (
        <TouchableOpacity style={s.link} onPress={() => Linking.openURL(d.link).catch(() => setError('Could not open the document.'))} accessibilityRole="button">
          <FileText color={colors.primary} size={15} />
          <AppText style={s.linkText}>View what you sent</AppText>
        </TouchableOpacity>
      ) : null}
      {canSend ? (
        <>
          {!d && <AppText style={[s.sub, { marginTop: 10 }]}>Do not want TDS deducted? Send your signed declaration as a photo or PDF. It is valid for {tds.fyLabel}.</AppText>}
          <TouchableOpacity style={[s.btn, sending && { opacity: 0.6 }]} onPress={send} disabled={sending} activeOpacity={0.85} accessibilityRole="button">
            <Upload color={colors.white} size={16} />
            <AppText style={s.btnText}>{sending ? 'Sending...' : d ? 'Send a new declaration' : 'Upload declaration'}</AppText>
          </TouchableOpacity>
        </>
      ) : null}
      {error ? <AppText style={[s.status, { color: colors.danger }]}>{error}</AppText> : null}
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  card: { backgroundColor: colors.surface, padding: 16, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, marginBottom: 16 },
  top: { flexDirection: 'row', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: radius.sm, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: fs.label, fontWeight: fw.semibold },
  sub: { color: colors.textSecondary, fontSize: fs.meta, lineHeight: lh.secondary, marginTop: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.borderLight },
  amount: { color: colors.text, fontSize: fs.label, fontWeight: fw.semibold },
  status: { fontSize: fs.meta, fontWeight: fw.semibold, lineHeight: lh.secondary, marginTop: 10 },
  link: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { color: colors.primary, fontSize: fs.meta, fontWeight: fw.semibold },
  btn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.sm, backgroundColor: colors.primary, marginTop: 12 },
  btnText: { color: colors.white, fontSize: fs.label, fontWeight: fw.semibold },
});
