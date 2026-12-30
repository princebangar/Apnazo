import React, { useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Share2 } from 'lucide-react-native';
import { fs, fw, lh } from '../theme/typography';
import { radius, useTheme } from '../theme';
import AppText from './AppText';

/**
 * Top of every Refer & Earn page: a short gradient card (icon, what you earn, two or three numbers) and one row with the code and its
 * Share button. The customer and rider apps use the same shape.
 */
export default function ReferCard({ Icon, title, note, stats, code, onShare, shareLabel }) {
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  return (
    <View>
      <LinearGradient colors={[colors.primary, colors.primaryDark || colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <View style={s.row}>
          <View style={s.icon}><Icon color={colors.white} size={22} /></View>
          <View style={s.grow}>
            <AppText style={s.title}>{title}</AppText>
            <AppText style={s.note}>{note}</AppText>
          </View>
        </View>
        <View style={s.stats}>
          {stats.map(([label, value]) => (
            <View key={label} style={s.stat}>
              <AppText style={s.value} numberOfLines={1}>{value}</AppText>
              <AppText style={s.label}>{label}</AppText>
            </View>
          ))}
        </View>
      </LinearGradient>
      <View style={s.codeRow}>
        <View style={s.grow}>
          <AppText style={s.codeLabel}>Your invite code</AppText>
          <AppText style={s.code} selectable numberOfLines={1} accessibilityLabel={`Your invite code is ${code || 'not ready'}`}>{code || '-'}</AppText>
        </View>
        <TouchableOpacity style={[s.btn, !code && { opacity: 0.5 }]} disabled={!code} onPress={onShare} accessibilityRole="button" accessibilityLabel={shareLabel}>
          <Share2 color={colors.white} size={16} />
          <AppText style={s.btnText}>Share</AppText>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  hero: { borderRadius: radius.lg, padding: 16, overflow: 'hidden' },
  icon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  title: { color: colors.white, fontSize: fs.amount, lineHeight: lh.amount, fontWeight: fw.bold },
  note: { color: 'rgba(255,255,255,0.92)', fontSize: fs.secondary, lineHeight: lh.secondary, marginTop: 2 },
  stats: { flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.22)' },
  stat: { flex: 1, alignItems: 'center' },
  value: { color: colors.white, fontSize: fs.section, lineHeight: lh.section, fontWeight: fw.bold },
  label: { color: 'rgba(255,255,255,0.92)', fontSize: fs.label, lineHeight: lh.label },
  codeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.lg, backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.cardBorder },
  codeLabel: { color: colors.textSecondary, fontSize: fs.label, lineHeight: lh.label },
  code: { color: colors.text, fontSize: fs.title, lineHeight: lh.title, fontWeight: fw.bold, letterSpacing: 2 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 18, marginLeft: 12, borderRadius: radius.pill, backgroundColor: colors.primary },
  btnText: { color: colors.white, fontSize: fs.body, fontWeight: fw.semibold, marginLeft: 8 },
});
