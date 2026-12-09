import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { C, HEADLINE, R, S } from './theme';

export function Screen({ children, scroll = true, dark = false }: { children: ReactNode; scroll?: boolean; dark?: boolean }) {
  const bg = { backgroundColor: dark ? C.navy : C.ground };
  return (
    <SafeAreaView style={[styles.flex, bg]} edges={['top']}>
      {scroll ? (
        <ScrollView style={styles.flex} contentContainerStyle={styles.scroll}>
          <View style={styles.column}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.column]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function H1({ children, light }: { children: ReactNode; light?: boolean }) {
  return <Text style={[styles.h1, light && { color: '#fff' }]} accessibilityRole="header">{children}</Text>;
}

export function Eyebrow({ children, color = C.muted }: { children: ReactNode; color?: string }) {
  return <Text style={[styles.eyebrow, { color }]}>{children}</Text>;
}

export function Body({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.body, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'bright';
  disabled?: boolean;
}) {
  const look = {
    primary: { bg: C.green, fg: '#fff', border: C.green },
    secondary: { bg: C.surface, fg: C.green, border: C.green },
    bright: { bg: C.greenBright, fg: C.navy, border: C.greenBright },
  }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: look.bg, borderColor: look.border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}>
      <Text style={[styles.buttonText, { color: look.fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Segmented control (Weekly / Season / What-if, Spread / Straight-up …). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  dark,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  dark?: boolean;
}) {
  return (
    <View style={[styles.segment, dark && { backgroundColor: C.navyRaised }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, on && styles.segmentOn]}>
            <Text style={[styles.segmentText, { color: on ? (dark ? C.navy : C.ink) : dark ? C.navyText : C.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, tone = 'green' }: { label: string; tone?: 'green' | 'orange' | 'blue' | 'red' | 'gray' }) {
  const t = {
    green: [C.greenSoft, C.green],
    orange: [C.orangeSoft, C.orangeText],
    blue: [C.blueSoft, C.blueText],
    red: [C.redSoft, C.redText],
    gray: ['#F3F4F6', '#374151'],
  }[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t[0] }]}>
      <Text style={[styles.chipText, { color: t[1] }]}>{label}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: 40 },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: S.lg, paddingTop: S.md, gap: S.md },
  h1: { ...HEADLINE, fontSize: 26, color: C.ink },
  eyebrow: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  body: { fontSize: 15, lineHeight: 22, color: C.muted },
  card: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: R.lg, padding: S.lg, gap: S.sm },
  button: { minHeight: 50, borderRadius: R.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.lg },
  buttonText: { fontSize: 16, fontWeight: '700' },
  segment: { flexDirection: 'row', backgroundColor: C.segment, borderRadius: 10, padding: 3, gap: 3 },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.sm },
  segmentOn: { backgroundColor: C.surface },
  segmentText: { fontSize: 13, fontWeight: '600' },
  chip: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  chipText: { fontSize: 11, fontWeight: '700' },
});
