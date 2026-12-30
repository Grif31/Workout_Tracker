import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import SettingsHeader from '../../components/settings/SettingsHeader';
import AchievementBadge from '../../components/achievements/AchievementBadge';
import BadgeBack from '../../components/achievements/BadgeBack';
import {
  badge3dLook, badgeLog, drawInfo, forgetAllSnapshots, forgetSnapshot, onBadgeLog, requestSnapshot,
  snapshotFileSizes, snapshotName, trophyHallSpecs, useBadgeSnapshot, type BadgeSpec,
} from '../../components/achievements/badge3d/snapshots';
import { PAD, detailBadgeSize, largePicturePx } from '../../components/achievements/badge3d/frame';
import { badgeLook } from '../../constants/achievements';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { ProfileStackParamsList } from '../../navigation/types';
import { spacing, radius } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { appCache } from '../../utils/appCache';
import { ACHIEVEMENTS_CACHE_KEY, fetchAchievements, type AchievementsData } from '../../utils/achievements';

type Props = NativeStackScreenProps<ProfileStackParamsList, 'BadgeDebug'>;

/** How often the stacked view swaps picture and live badge */
const BLINK_MS = 500;
const GAP = spacing.sm;

const kb = (bytes: number | null) => (bytes == null ? 'missing' : `${Math.round(bytes / 1024)} KB`);
const time = (at: number) => new Date(at).toLocaleTimeString();

/**
 * Dev builds only (Settings, under Developer). Each badge's saved 3D picture
 * next to its live 3D badge at rest, or stacked and swapped back and forth so
 * any difference blinks; what's saved for it; the badge warnings from this
 * session; and redrawing one picture or all of them. Jest can't run GL, so
 * this is where a change to the badge's look is checked.
 */
export default function BadgeDebugScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width, height } = useWindowDimensions();
  const [data, setData] = useState<AchievementsData | null>(() => appCache.get<AchievementsData>(ACHIEVEMENTS_CACHE_KEY));
  const [at, setAt] = useState(0);
  const [mode, setMode] = useState<'side' | 'blink'>('side');
  // Bumped by a redraw: remounts the comparison, and changes the picture's
  // address so the image cache doesn't hand back the old one
  const [nonce, setNonce] = useState(0);
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  useEffect(() => { fetchAchievements().then(fresh => { if (fresh) setData(fresh); }); }, []);
  useEffect(() => onBadgeLog(refresh), []);
  // Sizes and times are read straight from the store: look again now and then
  useEffect(() => {
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, []);

  const specs = useMemo(() => (data ? trophyHallSpecs(data) : []), [data]);
  // One per picture: badges that look alike share one
  const unique = useMemo(() => {
    const seen = new Set<string>();
    return specs.filter(s => {
      const name = snapshotName(s);
      if (seen.has(name)) return false;
      seen.add(name);
      return true;
    });
  }, [specs]);
  const spec = unique[Math.min(at, unique.length - 1)];

  const step = (by: number) => setAt(i => (i + by + unique.length) % unique.length);
  const redraw = () => {
    if (!spec) return;
    forgetSnapshot(spec);
    requestSnapshot(spec, 'urgent');
    setNonce(n => n + 1);
  };
  const redrawAll = () => {
    forgetAllSnapshots();
    for (const s of unique) requestSnapshot(s, 'shown');
    setNonce(n => n + 1);
  };

  const detail = detailBadgeSize(width, height);
  const half = Math.floor((width - spacing.md * 2 - GAP) / 2 / (1 + 2 * PAD));

  return (
    <View style={styles.root}>
      <SettingsHeader title="Badge debug" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.page}>
        {!spec ? (
          <Text style={styles.muted}>{data ? 'No badges.' : 'Loading badges…'}</Text>
        ) : (
          <>
            <View style={styles.row}>
              <Button label="‹ Prev" onPress={() => step(-1)} styles={styles} />
              <Text style={styles.counter}>{at + 1} of {unique.length}</Text>
              <Button label="Next ›" onPress={() => step(1)} styles={styles} />
            </View>
            <Text style={styles.name} selectable>{snapshotName(spec)}</Text>
            <View style={styles.row}>
              <Button label="Side by side" onPress={() => setMode('side')} active={mode === 'side'} styles={styles} />
              <Button label="Blink" onPress={() => setMode('blink')} active={mode === 'blink'} styles={styles} />
            </View>
            <Compare
              key={`${snapshotName(spec)}-${nonce}-${mode}`}
              spec={spec} mode={mode} size={mode === 'side' ? half : detail} nonce={nonce} styles={styles}
            />
            <Status spec={spec} styles={styles} />
            <View style={styles.row}>
              <Button label="Redraw this" onPress={redraw} styles={styles} />
              <Button label="Redraw all" onPress={redrawAll} styles={styles} />
            </View>
          </>
        )}
        <Text style={styles.section}>Warnings this session</Text>
        {badgeLog().length === 0
          ? <Text style={styles.muted}>None.</Text>
          : badgeLog().map((e, i) => (
            <Text key={i} style={styles.log} selectable>{time(e.at)}  {e.message}</Text>
          ))}
      </ScrollView>
    </View>
  );
}

function Compare({ spec, mode, size, nonce, styles }: {
  spec: BadgeSpec; mode: 'side' | 'blink'; size: number; nonce: number; styles: Styles;
}) {
  const pictures = useBadgeSnapshot(spec, true);
  const [pictureOnTop, setPictureOnTop] = useState(true);
  useEffect(() => {
    if (mode !== 'blink') return;
    const timer = setInterval(() => setPictureOnTop(p => !p), BLINK_MS);
    return () => clearInterval(timer);
  }, [mode]);

  const look = badge3dLook(spec);
  const full = size * (1 + 2 * PAD);
  const picture = pictures && (
    <Image
      source={{ uri: nonce ? `${pictures.large}?v=${nonce}` : pictures.large }}
      style={[styles.picture, { left: -size * PAD, top: -size * PAD, width: full, height: full }]}
      fadeDuration={0}
    />
  );
  const Badge3D = (require('../../components/achievements/Badge3D') as typeof import('../../components/achievements/Badge3D')).default;
  // At rest, face up and not tipped with the phone, as the picture is: no
  // saved picture to hand over from, so what shows is the live badge itself
  const live = (
    <Badge3D
      front={<AchievementBadge {...spec} size={size} />}
      // An earned back is the badge's metal, engraved; with no earned details it's the locked one
      back={<BadgeBack
        badgeKey={spec.badgeKey} title={spec.badgeKey ?? 'Hidden'} size={size} threshold={spec.threshold} weightUnit={spec.weightUnit}
        earned={spec.locked ? undefined : { date: 'Debug date' }}
      />}
      flipped={false} size={size} shape={look.shape} metal={look.metal} crown={look.crown}
      savedFront={pictures && { face: pictures.face, relief: pictures.relief }}
      onDragStart={() => {}} onDragEnd={() => {}} still
    />
  );

  // What the 3D badge paints its front from: art missing here was never
  // captured; art here but not in the picture was lost drawing it
  const bust = (uri: string) => (nonce ? `${uri}?v=${nonce}` : uri);
  const captured = pictures && (
    <View style={styles.side}>
      <View style={styles.cell}>
        <Text style={styles.label}>Captured face</Text>
        <Image source={{ uri: bust(pictures.face) }} style={[styles.capture, { width: size, height: size }]} fadeDuration={0} />
      </View>
      <View style={styles.cell}>
        <Text style={styles.label}>Captured relief</Text>
        <Image source={{ uri: bust(pictures.relief) }} style={[styles.capture, { width: size, height: size }]} fadeDuration={0} />
      </View>
    </View>
  );

  if (mode === 'side') {
    return (
      <>
      <View style={styles.side}>
        <View style={styles.cell}>
          <Text style={styles.label}>Picture</Text>
          <View style={[styles.box, { width: size, height: size, margin: size * PAD }]}>
            {picture ?? <Text style={styles.muted}>Not drawn</Text>}
          </View>
        </View>
        <View style={styles.cell}>
          <Text style={styles.label}>Live</Text>
          <View style={[styles.box, { width: size, height: size, margin: size * PAD }]}>{live}</View>
        </View>
      </View>
      {captured}
      </>
    );
  }
  return (
    <View style={styles.cell}>
      <Text style={styles.label}>{pictureOnTop && picture ? 'Picture' : 'Live'}</Text>
      <View style={[styles.box, { width: size, height: size, margin: size * PAD }]}>
        {live}
        {picture && <View style={[StyleSheet.absoluteFill, { opacity: pictureOnTop ? 1 : 0 }]}>{picture}</View>}
      </View>
    </View>
  );
}

function Status({ spec, styles }: { spec: BadgeSpec; styles: Styles }) {
  const sizes = snapshotFileSizes(spec);
  const info = drawInfo(snapshotName(spec));
  const look = spec.badgeKey ? badgeLook(spec.badgeKey, spec) : null;
  const rows: [string, string][] = [
    ['Badge', `${spec.badgeKey ?? 'unfound hidden'}${spec.locked ? ' (locked)' : ''}`],
    ['Look', look ? `${look.art}, ${look.metal}${look.stamp ? `, "${look.stamp}"` : ''}${look.top ? ', top' : ''}` : 'unfound'],
    ['Large picture', `${kb(sizes.large)}, drawn at ${largePicturePx()} px here`],
    ['Small picture', kb(sizes.small)],
    ['Front art', `${kb(sizes.face)}, relief ${kb(sizes.relief)}`],
    ['Drawn', info ? `${time(info.at)}${info.retries ? `, blank ${info.retries}× first` : ''}` : 'not this session'],
  ];
  return (
    <View style={styles.status}>
      {rows.map(([k, v]) => (
        <View key={k} style={styles.statusRow}>
          <Text style={styles.statusKey}>{k}</Text>
          <Text style={styles.statusValue} selectable>{v}</Text>
        </View>
      ))}
    </View>
  );
}

function Button({ label, onPress, active = false, styles }: { label: string; onPress: () => void; active?: boolean; styles: Styles }) {
  return (
    <TouchableOpacity style={[styles.button, active && styles.buttonActive]} onPress={onPress} accessibilityRole="button">
      <Text style={[styles.buttonText, active && styles.buttonTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

type Styles = ReturnType<typeof createStyles>;

const createStyles = (colors: Colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  page: { padding: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  counter: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary },
  name: { fontSize: typography.fontSize.xs, color: colors.textSecondary, textAlign: 'center' },
  side: { flexDirection: 'row', justifyContent: 'space-between' },
  cell: { alignItems: 'center' },
  label: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase' },
  box: { alignItems: 'center', justifyContent: 'center' },
  picture: { position: 'absolute' },
  capture: { borderWidth: 1, borderColor: colors.border },
  status: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  statusKey: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
  statusValue: { flexShrink: 1, fontSize: typography.fontSize.sm, color: colors.textPrimary, textAlign: 'right' },
  button: {
    flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  buttonActive: { borderColor: colors.accent },
  buttonText: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
  buttonTextActive: { color: colors.accent },
  section: { marginTop: spacing.md, fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
  muted: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
  log: { fontSize: typography.fontSize.xs, color: colors.textPrimary },
});
