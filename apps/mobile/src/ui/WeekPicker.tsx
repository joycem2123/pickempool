import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { dateLabel } from '@/lib/format';
import type { WeekSummary } from '@/lib/model';
import { Icon, Tap, tick } from '@/ui/kit';
import { C, F, R, S, themed } from '@/ui/theme';

/** "Week 14 ▾" button that opens a list of the season's weeks. */
export function WeekPicker({
  weeks,
  value,
  current,
  onChange,
  big,
}: {
  weeks: WeekSummary[];
  value: number | undefined;
  /** This week, marked in the list. */
  current?: number;
  onChange: (week: number) => void;
  big?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tap
        accessibilityLabel={`Week ${value ?? ''}, choose a week`}
        onPress={() => {
          tick();
          setOpen(true);
        }}
        style={[styles.button, big && styles.big]}>
        <Text style={[styles.label, big && { fontSize: 34, lineHeight: 36, fontFamily: F.displayHeavy }]}>Week {value ?? '–'}</Text>
        <Icon name="chevronDown" size={big ? 20 : 15} color={C.accent} />
      </Tap>
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.title}>Choose a week</Text>
            <ScrollView style={{ maxHeight: 440 }}>
              {weeks.map((w) => {
                const on = w.week === value;
                return (
                  <Pressable
                    key={w.week}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setOpen(false);
                      if (!on) onChange(w.week);
                    }}
                    style={[styles.item, on && { backgroundColor: C.accentSoft }]}>
                    <Text style={[styles.itemLabel, on && { color: C.accent }]}>Week {w.week}</Text>
                    {w.week === current && (
                      <View style={styles.now}>
                        <Text style={styles.nowText}>THIS WEEK</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }} />
                    <Text style={styles.date}>{dateLabel(w.firstKickoff)}</Text>
                    {on && <Icon name="check" size={15} color={C.accent} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = themed(() => ({
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  big: { paddingVertical: 2, paddingHorizontal: 0, borderWidth: 0, backgroundColor: 'transparent' },
  label: { fontFamily: F.semi, fontSize: 14, color: C.text },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: S.xl },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, gap: S.sm },
  title: { fontFamily: F.bold, fontSize: 18, color: C.text, paddingHorizontal: S.sm, paddingBottom: S.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: 12, paddingHorizontal: S.md, borderRadius: R.md },
  itemLabel: { fontFamily: F.semi, fontSize: 15, color: C.text },
  date: { fontFamily: F.medium, fontSize: 13, color: C.dim },
  now: { backgroundColor: C.accent, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  nowText: { fontFamily: F.bold, fontSize: 9, color: C.accentInk, letterSpacing: 0.5 },
}));
