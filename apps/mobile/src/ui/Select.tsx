import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { Icon, Tap, tick } from '@/ui/kit';
import { C, F, R, S, themed } from '@/ui/theme';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  help?: string;
}

/** A dropdown: a field showing the choice, opening a list to pick from. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose…',
}: {
  label: string;
  value: T | null | undefined;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);
  return (
    <>
      <Tap
        accessibilityLabel={`${label}: ${chosen?.label ?? 'not chosen'}`}
        onPress={() => {
          tick();
          setOpen(true);
        }}
        style={styles.field}>
        <Text style={[styles.value, !chosen && { color: C.dim }]} numberOfLines={1}>
          {chosen?.label ?? placeholder}
        </Text>
        <Icon name="chevronDown" size={15} color={C.accent} />
      </Tap>
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.title}>{label}</Text>
            <ScrollView style={{ maxHeight: 440 }}>
              {options.map((o) => {
                const on = o.value === value;
                return (
                  <Pressable
                    key={o.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setOpen(false);
                      onChange(o.value);
                    }}
                    style={[styles.item, on && { backgroundColor: C.accentSoft }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.itemLabel, on && { color: C.accent }]}>{o.label}</Text>
                      {o.help && <Text style={styles.help}>{o.help}</Text>}
                    </View>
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
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 14, backgroundColor: C.card },
  value: { flex: 1, fontFamily: F.semi, fontSize: 15, color: C.text },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: S.xl },
  sheet: { width: '100%', maxWidth: 400, backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, gap: S.sm },
  title: { fontFamily: F.bold, fontSize: 18, color: C.text, paddingHorizontal: S.sm, paddingBottom: S.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: 12, paddingHorizontal: S.sm, borderRadius: R.sm },
  itemLabel: { fontFamily: F.semi, fontSize: 15, color: C.text },
  help: { fontFamily: F.medium, fontSize: 12, color: C.dim },
}));
