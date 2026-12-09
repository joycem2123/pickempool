import type { AutoPick } from '@pickpool/engine';
import { Text, TextInput, View } from 'react-native';

import { Select, type SelectOption } from '@/ui/Select';
import { C, F, R, S, themed } from '@/ui/theme';

export const AUTOPICK_OPTIONS: SelectOption<AutoPick>[] = [
  { value: 'favorite', label: 'Pick the favorite', help: 'The team favored by the line' },
  { value: 'underdog', label: 'Pick the underdog', help: 'The team getting points' },
  { value: 'home', label: 'Pick the home team' },
  { value: 'away', label: 'Pick the away team' },
  { value: 'random', label: 'Random', help: 'A coin flip for each game you miss' },
];

export const autoPickLabel = (a: AutoPick | null | undefined) => AUTOPICK_OPTIONS.find((o) => o.value === a)?.label ?? 'Not set';

export interface Entry {
  name: string;
  autoPick: AutoPick | null;
}

export const entryReady = (e: Entry) => e.name.trim().length >= 2 && e.name.trim().length <= 30 && !!e.autoPick;

/** Your entry in a league: the name others see there, and your autopick. Both required. */
export function EntryForm({ value, onChange }: { value: Entry; onChange: (e: Entry) => void }) {
  return (
    <View style={{ gap: S.md }}>
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Your name in this league</Text>
        <TextInput
          accessibilityLabel="Your name in this league"
          value={value.name}
          onChangeText={(name) => onChange({ ...value, name: name.slice(0, 30) })}
          placeholder="e.g. Big Dog Dave"
          style={styles.input}
          placeholderTextColor={C.dim}
        />
        <Text style={styles.help}>What the league sees in standings and picks. It can be different from your username.</Text>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Autopick</Text>
        <Select label="Autopick" value={value.autoPick} options={AUTOPICK_OPTIONS} onChange={(autoPick) => onChange({ ...value, autoPick })} placeholder="Choose your autopick" />
        <Text style={styles.help}>
          If you forget to submit a week, any game you missed, Thursday included, is picked this way.
        </Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  label: { fontSize: 13, fontFamily: F.semi, color: C.text },
  help: { fontSize: 12, fontFamily: F.medium, color: C.dim, lineHeight: 17 },
  input: { height: 48, borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 14, fontSize: 16, backgroundColor: C.card, color: C.text },
}));
