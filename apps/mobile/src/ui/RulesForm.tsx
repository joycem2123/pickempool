import type { LeagueRules } from '@pickpool/engine';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Segmented } from './kit';
import { C, F, S } from './theme';

/** League rule settings, shared by Create league and the commissioner centre. */
export function RulesForm({ rules, onChange }: { rules: LeagueRules; onChange: (r: LeagueRules) => void }) {
  const set = (patch: Partial<LeagueRules>) => onChange({ ...rules, ...patch });
  return (
    <View style={{ gap: S.lg }}>
      <Row label="How do you pick?">
        <Segmented
          value={rules.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: 'ats', label: 'Against the spread' },
            { value: 'su', label: 'Straight-up' },
          ]}
        />
      </Row>

      {rules.mode === 'ats' && (
        <>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.label}>No pushes</Text>
              <Text style={styles.help}>Half-point lines: +3 becomes +3.5. Every game is a win or a loss.</Text>
            </View>
            <Switch
              accessibilityLabel="No pushes"
              value={rules.noPush}
              onValueChange={(noPush) => set({ noPush })}
              trackColor={{ true: C.accent, false: C.line }}
            thumbColor={C.text}
            />
          </View>
          {rules.noPush ? (
            <Row label="Half point goes to">
              <Segmented
                value={rules.halfPointTo}
                onChange={(halfPointTo) => set({ halfPointTo })}
                options={[
                  { value: 'underdog', label: 'Underdog (+3 → +3.5)' },
                  { value: 'favorite', label: 'Favorite (+3 → +2.5)' },
                ]}
              />
            </Row>
          ) : (
            <Row label="A push is worth">
              <Segmented
                value={String(rules.pushPoints)}
                onChange={(v) => set({ pushPoints: Number(v) })}
                options={['0', '0.5', '1'].map((v) => ({ value: v, label: `${v} pt` }))}
              />
            </Row>
          )}
        </>
      )}

      <Row label="When do picks lock?">
        <Segmented
          value={rules.pickLock}
          onChange={(pickLock) => set({ pickLock })}
          options={[
            { value: 'kickoff', label: 'At each kickoff' },
            { value: 'first-game', label: 'First game of week' },
          ]}
        />
      </Row>

      <Row label="If someone forgets a pick">
        <Segmented
          value={rules.missedPick}
          onChange={(missedPick) => set({ missedPick })}
          options={[
            { value: 'loss', label: 'Loss' },
            { value: 'favorite', label: 'Favorite' },
            { value: 'home', label: 'Home team' },
          ]}
        />
      </Row>
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: S.sm }}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontFamily: F.semi, color: C.text },
  help: { fontSize: 12, color: C.sub, lineHeight: 17 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderRadius: 12,
    padding: S.md,
  },
});
