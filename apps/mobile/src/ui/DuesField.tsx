import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Toggle } from '@/ui/RulesForm';
import { C, F, R, S, themed } from '@/ui/theme';

/** Whether the league collects dues, and how much each player owes (in cents; null = no dues). */
export function DuesField({ value, onChange }: { value: number | null; onChange: (cents: number | null) => void }) {
  const [text, setText] = useState(value != null ? String(value / 100) : '');
  return (
    <Toggle
      label="Collect dues"
      help="Players pay you directly (cash, Venmo…). Laces Out only keeps track of who has paid."
      value={value != null}
      onChange={(on) => {
        if (!on) return onChange(null);
        const cents = Math.round((Number(text) || 20) * 100);
        setText(String(cents / 100));
        onChange(cents);
      }}>
      {value != null && (
        <View style={styles.row}>
          <Text style={styles.label}>Amount per player</Text>
          <View style={styles.money}>
            <Text style={styles.dollar}>$</Text>
            <TextInput
              accessibilityLabel="Dues amount per player"
              keyboardType="decimal-pad"
              value={text}
              onChangeText={(t) => {
                const clean = t.replace(/[^0-9.]/g, '');
                setText(clean);
                const n = Number(clean);
                if (clean && Number.isFinite(n)) onChange(Math.min(100000, Math.round(n * 100)));
              }}
              style={styles.input}
              placeholderTextColor={C.sub}
              placeholder="20"
            />
          </View>
        </View>
      )}
    </Toggle>
  );
}

/** "$20" or "$12.50". */
export function formatDues(cents: number): string {
  return `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S.md },
  label: { fontSize: 14, fontFamily: F.semi, color: C.text },
  money: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: 10, backgroundColor: C.card, height: 40 },
  dollar: { fontSize: 16, fontFamily: F.semi, color: C.sub },
  input: { width: 80, fontSize: 16, color: C.text, paddingLeft: 4 },
}));
