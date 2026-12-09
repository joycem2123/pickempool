import { teamInfo } from '@pickpool/engine';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { SITE_WIDTH, useWide } from './layout';
import { BRAND } from './Logo';
import { C, F, R, S, alpha, inkOn, themeMode, themed } from './theme';

// ---------------------------------------------------------------- layout

export function Screen({
  children,
  scroll = true,
  header,
  banner,
  bg,
  wide,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Pinned above the scrolling content */
  header?: ReactNode;
  /** A full-width leather bar pinned at the top, running under the status bar */
  banner?: ReactNode;
  /** Paint the whole screen this colour */
  bg?: string;
  /** On the website, use the full content width (for dashboards and tables) */
  wide?: boolean;
}) {
  const desktop = useWide();
  // The website has its own navigation bar, so page banners are phone-only.
  if (desktop) banner = undefined;
  const column = [styles.column, desktop && { maxWidth: wide ? SITE_WIDTH : 880, paddingHorizontal: S.xxl, paddingTop: S.xl, gap: S.lg }];
  if (banner)
    return (
      <View style={styles.flex}>
        <BannerBar>{banner}</BannerBar>
        <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={column}>{children}</View>
        </ScrollView>
      </View>
    );
  return (
    <SafeAreaView style={[styles.flex, bg != null && { backgroundColor: bg }]} edges={desktop ? [] : ['top']}>
      {header && <View style={column}>{header}</View>}
      {scroll ? (
        <ScrollView style={[styles.flex, bg != null && { backgroundColor: bg }]} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={column}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.flex, ...column]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

function BannerBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  // Light status bar text while a leather banner is on screen.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle(themeMode() === 'dark' ? 'light' : 'dark');
    }, []),
  );
  return (
    <View style={{ backgroundColor: BRAND.leather, paddingTop: insets.top }}>
      <View style={[styles.column, { paddingTop: S.sm, paddingBottom: S.md }]}>{children}</View>
    </View>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <View style={{ paddingVertical: 60, alignItems: 'center', gap: S.md }}>
      <ActivityIndicator color={C.accent} />
      <Text style={[styles.body, { color: C.dim }]}>{label}</Text>
    </View>
  );
}

/** A friendly empty state: an icon, a short title and one line of help. */
export function Empty({ icon = 'calendar', title, body }: { icon?: IconName; title: string; body?: string }) {
  return (
    <View style={{ paddingVertical: 48, paddingHorizontal: S.lg, alignItems: 'center', gap: S.sm }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: S.xs }}>
        <Icon name={icon} size={26} color={C.accent} />
      </View>
      <Text style={[styles.body, { color: C.text, fontFamily: F.bold, fontSize: 17, textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: C.sub, textAlign: 'center', maxWidth: 300 }]}>{body}</Text> : null}
    </View>
  );
}

export function Row({ children, gap = S.sm, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spacer() {
  return <View style={{ flex: 1 }} />;
}

// ---------------------------------------------------------------- type

export function Display({ children, size = 40, color = C.text, style }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return (
    <Text accessibilityRole="header" style={[{ fontFamily: F.displayHeavy, fontSize: size, lineHeight: size * 1.02, color, textTransform: 'uppercase', letterSpacing: 0.2 }, style]}>
      {children}
    </Text>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return <Display size={34}>{children}</Display>;
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.title, style]}>{children}</Text>;
}

export function Label({ children, color = C.dim, style }: { children: ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.label, { color }, style]}>{children}</Text>;
}
/** Kept for older screens */
export const Eyebrow = Label;

export function Body({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return (
    <Text style={[styles.body, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

export function Num({ children, size = 22, color = C.text, style }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ fontFamily: F.display, fontSize: size, color, fontVariant: ['tabular-nums'] }, style]}>{children}</Text>;
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ marginTop: S.md }}>
      <Text style={styles.section}>{title}</Text>
      <Spacer />
      {action && (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10}>
          <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.accent }}>{action}</Text>
        </Pressable>
      )}
    </Row>
  );
}

// ---------------------------------------------------------------- surfaces

export function Card({ children, style, glow }: { children: ReactNode; style?: StyleProp<ViewStyle>; glow?: string }) {
  return <View style={[styles.card, glow && { borderColor: alpha(glow, 0.55), backgroundColor: C.cardHi }, style]}>{children}</View>;
}

/** A pressable that springs down slightly when touched. */
export function Tap({
  children,
  style,
  onPress,
  haptic,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & { children: ReactNode; style?: StyleProp<ViewStyle>; haptic?: boolean }) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  // Sizing that has to sit on the outer pressable for the item to stretch in a row.
  const flat = StyleSheet.flatten(style) ?? {};
  const outer = { flex: flat.flex, flexGrow: flat.flexGrow, width: flat.width, minWidth: flat.minWidth, maxWidth: flat.maxWidth, alignSelf: flat.alignSelf };
  return (
    <Pressable
      accessibilityRole="button"
      style={outer}
      {...rest}
      onPressIn={() => scale.set(withSpring(0.97, { damping: 18, stiffness: 400 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 14, stiffness: 300 }))}
      onPress={(e) => {
        if (haptic) tick();
        onPress?.(e);
      }}>
      <Animated.View style={[style, { flex: undefined, flexGrow: undefined, width: '100%' }, flat.width != null && { width: flat.width }, anim]}>{children}</Animated.View>
    </Pressable>
  );
}

export function tick() {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
}

export function success() {
  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

// ---------------------------------------------------------------- controls

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  small,
  icon,
}: {
  label: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'bright' | 'danger' | 'lace';
  disabled?: boolean;
  small?: boolean;
  icon?: IconName;
}) {
  const look = {
    primary: { bg: C.accent, fg: C.accentInk, border: C.accent },
    bright: { bg: C.accent, fg: C.accentInk, border: C.accent },
    secondary: { bg: 'transparent', fg: C.text, border: C.line },
    ghost: { bg: 'transparent', fg: C.accent, border: 'transparent' },
    danger: { bg: C.lossSoft, fg: C.loss, border: C.lossSoft },
    lace: { bg: BRAND.lace, fg: BRAND.leather, border: BRAND.lace },
  }[kind];
  return (
    <Tap
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        small && { minHeight: 38, paddingHorizontal: S.md },
        { backgroundColor: look.bg, borderColor: look.border, opacity: disabled ? 0.4 : 1 },
      ]}>
      {icon && <Icon name={icon} color={look.fg} size={small ? 15 : 18} />}
      <Text style={[styles.buttonText, small && { fontSize: 13 }, { color: look.fg }]}>{label}</Text>
    </Tap>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** @deprecated the control is dark everywhere now */
  dark?: boolean;
}) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) tick();
              onChange(o.value);
            }}
            style={[styles.segmentItem, on && styles.segmentOn]}>
            <Text style={[styles.segmentText, { color: on ? C.text : C.dim }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Horizontal filter pills */
export function Pills<T extends string>({ options, value, onChange }: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) tick();
              onChange(o.value);
            }}
            style={[styles.pill, on && { backgroundColor: C.text, borderColor: C.text }]}>
            <Text style={{ fontFamily: F.semi, fontSize: 13, color: on ? C.bg : C.sub }}>
              {o.label}
              {o.count != null ? <Text style={{ color: on ? C.dim : C.dim }}> {o.count}</Text> : null}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export type Tone = 'accent' | 'win' | 'loss' | 'push' | 'info' | 'live' | 'neutral' | 'gold';
const tones = (): Record<Tone, [string, string]> => ({
  accent: [C.accentSoft, C.accent],
  win: [C.winSoft, C.win],
  loss: [C.lossSoft, C.loss],
  push: [C.pushSoft, C.push],
  info: [C.infoSoft, C.info],
  live: [C.liveSoft, C.live],
  neutral: [C.overlay, C.sub],
  gold: [C.goldSoft, C.gold],
});

export function Chip({ label, tone = 'neutral', style }: { label: string; tone?: Tone | 'green' | 'orange' | 'blue' | 'red' | 'gray'; style?: StyleProp<ViewStyle> }) {
  const legacy: Record<string, Tone> = { green: 'win', orange: 'push', blue: 'info', red: 'loss', gray: 'neutral' };
  const t = tones()[(legacy[tone] ?? tone) as Tone];
  return (
    <View style={[styles.chip, { backgroundColor: t[0] }, style]}>
      <Text style={[styles.chipText, { color: t[1] }]}>{label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- icons

type SymbolName = Parameters<typeof SymbolView>[0]['name'];
const ICONS = {
  news: { ios: 'newspaper.fill', android: 'newspaper', web: 'newspaper' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  snow: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  chevronUp: { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  trophy: { ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  target: { ios: 'scope', android: 'my_location', web: 'my_location' },
  people: { ios: 'person.3.fill', android: 'groups', web: 'groups' },
  star: { ios: 'star.fill', android: 'star', web: 'star' },
  arrowUp: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  arrowDown: { ios: 'arrow.down', android: 'arrow_downward', web: 'arrow_downward' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  shield: { ios: 'shield.fill', android: 'shield', web: 'shield' },
  mail: { ios: 'envelope.fill', android: 'mail', web: 'mail' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  swap: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' },
  chart: { ios: 'chart.bar.fill', android: 'leaderboard', web: 'leaderboard' },
  gear: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  sun: { ios: 'sun.max.fill', android: 'light_mode', web: 'light_mode' },
  moon: { ios: 'moon.fill', android: 'dark_mode', web: 'dark_mode' },
  phone: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
  eye: { ios: 'eye.fill', android: 'visibility', web: 'visibility' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  upload: { ios: 'square.and.arrow.up.on.square', android: 'upload_file', web: 'upload_file' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  personAdd: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  robot: { ios: 'cpu', android: 'smart_toy', web: 'smart_toy' },
  link: { ios: 'link', android: 'link', web: 'link' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  grid: { ios: 'square.grid.3x3', android: 'grid_on', web: 'grid_on' },
} satisfies Record<string, SymbolName>;
export type IconName = keyof typeof ICONS;

export function Icon({ name, color = C.sub, size = 18 }: { name: IconName; color?: string; size?: number }) {
  return <SymbolView name={ICONS[name] as SymbolName} tintColor={color} size={size} />;
}

// ---------------------------------------------------------------- identity

export function TeamBadge({ team, size = 40 }: { team: string; size?: number }) {
  const t = teamInfo(team);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: t.color,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: C.badgeEdge,
        overflow: 'hidden',
      }}>
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: size * 0.16, backgroundColor: t.accent, opacity: 0.9 }} />
      <Text style={{ fontFamily: F.displayHeavy, fontSize: size * (t.code.length > 2 ? 0.38 : 0.44), color: inkOn(t.color), letterSpacing: 0.3, marginBottom: size * 0.06 }}>
        {t.code}
      </Text>
    </View>
  );
}

const AVATAR = ['#6E56CF', '#E5484D', '#12A594', '#F76B15', '#3E63DD', '#D6409F', '#30A46C', '#FFB224', '#0090FF', '#8E4EC6'];

export function Avatar({ name, size = 34, ring, color }: { name: string; size?: number; ring?: string; color?: string }) {
  const hash = [...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const bg = color ?? AVATAR[hash % AVATAR.length]!;
  const initials = name
    .replace(/\(.*\)/, '')
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 2 : 0,
        borderColor: ring,
      }}>
      <Text style={{ fontFamily: F.bold, fontSize: size * 0.38, color: color ? inkOn(color) : '#fff' }}>{initials}</Text>
    </View>
  );
}

/** Pulsing red dot for live games */
export function LiveDot({ size = 8 }: { size?: number }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.set(withRepeat(withSequence(withTiming(0.25, { duration: 700 }), withTiming(1, { duration: 700 })), -1));
  }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.live }, anim]} />;
}

export function Stat({ label, value, sub, tone, style }: { label: string; value: string; sub?: ReactNode; tone?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.stat, style]}>
      <Label>{label}</Label>
      <Num size={30} color={tone ?? C.text}>
        {value}
      </Num>
      {sub != null && (typeof sub === 'string' ? <Text style={{ fontFamily: F.medium, fontSize: 12, color: C.dim }}>{sub}</Text> : sub)}
    </View>
  );
}

// ---------------------------------------------------------------- styles

export const styles = themed(() => ({
  flex: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingBottom: 56 },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: S.lg, paddingTop: S.md, gap: S.md },
  title: { fontFamily: F.bold, fontSize: 17, color: C.text },
  label: { fontFamily: F.semi, fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' },
  body: { fontFamily: F.body, fontSize: 15, lineHeight: 22, color: C.sub },
  section: { fontFamily: F.displayHeavy, fontSize: 22, color: C.text, textTransform: 'uppercase', letterSpacing: 0.3 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.lg, padding: S.lg, gap: S.sm },
  button: {
    minHeight: 50,
    borderRadius: R.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: S.lg,
    flexDirection: 'row',
    gap: S.sm,
  },
  buttonText: { fontFamily: F.bold, fontSize: 15 },
  segment: { flexDirection: 'row', backgroundColor: C.bgRaised, borderRadius: R.md, padding: 4, gap: 4, borderWidth: 1, borderColor: C.lineSoft },
  segmentItem: { flex: 1, minHeight: 36, borderRadius: R.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.sm },
  segmentOn: { backgroundColor: C.cardHi, borderWidth: 1, borderColor: C.line },
  segmentText: { fontFamily: F.semi, fontSize: 13 },
  pill: { borderRadius: R.pill, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 8 },
  chip: { borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  chipText: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 0.6, textTransform: 'uppercase' },
  stat: { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.lg, padding: S.md, gap: 2, minWidth: 140 },
}));
