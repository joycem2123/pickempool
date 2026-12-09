import type { LeagueRules, SeasonTiebreaker, WeeklyTiebreaker } from '@pickpool/engine';
import type { ReactNode } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import { Icon, Segmented, tick } from './kit';
import { C, F, R, S, themed } from './theme';

export const WEEKLY_TIEBREAKERS: Record<WeeklyTiebreaker, string> = {
  tiebreak_total: 'Closest to the tiebreaker total',
  wins: 'Most wins',
  tiebreak_pick: 'Won the tiebreaker game pick',
  fewest_autopicks: 'Fewest auto picks',
};
export const SEASON_TIEBREAKERS: Record<SeasonTiebreaker, string> = {
  weeks_won: 'Most weeks won',
  wins: 'Most total wins',
  fewest_autopicks: 'Fewest auto picks',
};

export type RulesSection = 'basic' | 'scoring' | 'picksheet' | 'tiebreakers';

/**
 * League rules. Create league shows the basics; the commissioner centre shows one
 * section at a time (scoring, picksheet, tiebreakers).
 */
export function RulesForm({
  rules,
  onChange,
  section = 'basic',
  weeks = [1, 18],
}: {
  rules: LeagueRules;
  onChange: (r: LeagueRules) => void;
  section?: RulesSection;
  /** Weeks the league plays (for weighted scoring). */
  weeks?: [number, number];
}) {
  const set = (patch: Partial<LeagueRules>) => onChange({ ...rules, ...patch });
  return (
    <View style={{ gap: S.lg }}>
      {(section === 'basic' || section === 'scoring') && <ScoringMode rules={rules} set={set} />}
      {section === 'scoring' && <Weighting rules={rules} set={set} weeks={weeks} />}
      {(section === 'basic' || section === 'picksheet') && <Picksheet rules={rules} set={set} />}
      {section === 'tiebreakers' && <Tiebreakers rules={rules} set={set} />}
    </View>
  );
}

type Part = { rules: LeagueRules; set: (p: Partial<LeagueRules>) => void };

function ScoringMode({ rules, set }: Part) {
  const ats = rules.mode === 'ats';
  return (
    <>
      <Field label="Scoring mode">
        <Segmented
          value={rules.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: 'ats', label: 'Against the spread' },
            { value: 'su', label: 'Straight-up' },
          ]}
        />
      </Field>

      {ats ? (
        <>
          <Toggle
            label="No pushes"
            help="Half-point lines: +3 becomes +3.5. Every game is a win or a loss."
            value={rules.noPush}
            onChange={(noPush) => set({ noPush })}
          />
          {rules.noPush ? (
            <Field label="Half point goes to">
              <Segmented
                value={rules.halfPointTo}
                onChange={(halfPointTo) => set({ halfPointTo })}
                options={[
                  { value: 'underdog', label: 'Underdog (+3.5)' },
                  { value: 'favorite', label: 'Favorite (+2.5)' },
                ]}
              />
            </Field>
          ) : (
            <Field label="A push is worth">
              <Segmented
                value={String(rules.pushPoints)}
                onChange={(v) => set({ pushPoints: Number(v) })}
                options={['0', '0.5', '1'].map((v) => ({ value: v, label: `${v} pt` }))}
              />
            </Field>
          )}
        </>
      ) : (
        <Toggle
          label="Show spreads"
          help="Show the DraftKings line on each game for reference. Picks are still winners only."
          value={rules.showSpreads}
          onChange={(showSpreads) => set({ showSpreads })}
        />
      )}
    </>
  );
}

function Picksheet({ rules, set }: Part) {
  return (
    <>
      <Field label="Pick deadline">
        <Segmented
          value={rules.pickLock}
          onChange={(pickLock) => set({ pickLock })}
          options={[
            { value: 'kickoff', label: 'Each game' },
            { value: 'sunday', label: 'Sunday start' },
            { value: 'first-game', label: 'Week start' },
          ]}
        />
        <Text style={styles.help}>
          {rules.pickLock === 'kickoff'
            ? 'Each game locks when it kicks off.'
            : rules.pickLock === 'sunday'
              ? 'Thursday and Saturday games lock at their kickoff. Everything else locks at the first Sunday kickoff.'
              : 'Every game locks at the first kickoff of the week, usually Thursday night.'}
        </Text>
      </Field>

      <Toggle
        label="Autopick"
        help="If someone hasn't submitted, Sunday and Monday games are picked for them. A missed Thursday game is always a loss."
        value={rules.missedPick !== 'loss'}
        onChange={(on) => set({ missedPick: on ? 'favorite' : 'loss' })}>
        {rules.missedPick !== 'loss' && (
          <Segmented
            value={rules.missedPick}
            onChange={(missedPick) => set({ missedPick })}
            options={[
              { value: 'favorite', label: 'Pick the favorite' },
              { value: 'home', label: 'Pick the home team' },
            ]}
          />
        )}
      </Toggle>
    </>
  );
}

function Weighting({ rules, set, weeks }: Part & { weeks: [number, number] }) {
  const weighted = Object.keys(rules.weekWeights).length > 0;
  return (
    <>
      <Toggle
        label="Weighted scoring"
        help="Make some weeks worth more, like a playoff push at the end of the season."
        value={weighted}
        onChange={(on) => set({ weekWeights: on ? { 15: 2, 16: 2, 17: 2, 18: 2 } : {} })}>
        {weighted && (
          <View style={{ gap: 6 }}>
            {Array.from({ length: weeks[1] - weeks[0] + 1 }, (_, i) => i + weeks[0]).map((wk) => (
              <View key={wk} style={styles.weightRow}>
                <Text style={styles.weightLabel}>Week {wk}</Text>
                <View style={{ flex: 1 }}>
                  <Segmented
                    value={String(rules.weekWeights[wk] ?? 1)}
                    onChange={(v) => {
                      const next = { ...rules.weekWeights };
                      if (v === '1') delete next[wk];
                      else next[wk] = Number(v);
                      // Keep the toggle on even if every week is back to 1x.
                      set({ weekWeights: Object.keys(next).length ? next : { [wk]: 1 } });
                    }}
                    options={['1', '2', '3'].map((v) => ({ value: v, label: `${v}x` }))}
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </Toggle>

      <Field label="Drop worst weeks">
        <Segmented
          value={String(rules.dropWorst)}
          onChange={(v) => set({ dropWorst: Number(v) })}
          options={['0', '1', '2', '3'].map((v) => ({ value: v, label: v === '0' ? 'Off' : `${v} week${v === '1' ? '' : 's'}` }))}
        />
        <Text style={styles.help}>Each player&apos;s lowest-scoring finished weeks don&apos;t count toward the season.</Text>
      </Field>
    </>
  );
}

function Tiebreakers({ rules, set }: Part) {
  return (
    <>

      <View style={styles.box}>
        <Text style={styles.label}>Tiebreaker game</Text>
        <Text style={styles.help}>Always the week&apos;s last game, usually Monday night. Everyone guesses its total points.</Text>
        <Segmented
          value={rules.tiebreaker}
          onChange={(tiebreaker) => set({ tiebreaker })}
          options={[
            { value: 'closest', label: 'Closest' },
            { value: 'closest-without-going-over', label: 'Closest, not over' },
          ]}
        />
      </View>

      <OrderedList
        title="Weekly tiebreakers"
        help="After points, in this order."
        items={rules.weeklyTiebreakers}
        labels={WEEKLY_TIEBREAKERS}
        onChange={(weeklyTiebreakers) => set({ weeklyTiebreakers })}
      />
      <OrderedList
        title="Season tiebreakers"
        help="After total points, in this order."
        items={rules.seasonTiebreakers}
        labels={SEASON_TIEBREAKERS}
        onChange={(seasonTiebreakers) => set({ seasonTiebreakers })}
      />
    </>
  );
}

function OrderedList<T extends string>({
  title,
  help,
  items,
  labels,
  onChange,
}: {
  title: string;
  help: string;
  items: T[];
  labels: Record<T, string>;
  onChange: (items: T[]) => void;
}) {
  const unused = (Object.keys(labels) as T[]).filter((k) => !items.includes(k));
  const move = (i: number, d: number) => {
    const next = [...items];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    tick();
    onChange(next);
  };
  return (
    <View style={styles.box}>
      <Text style={styles.label}>{title}</Text>
      <Text style={styles.help}>{help}</Text>
      {items.map((t, i) => (
        <View key={t} style={styles.orderRow}>
          <Text style={styles.orderNum}>{i + 1}</Text>
          <Text style={styles.orderLabel}>{labels[t]}</Text>
          <SmallBtn icon="arrowUp" label={`Move ${labels[t]} up`} disabled={i === 0} onPress={() => move(i, -1)} />
          <SmallBtn icon="arrowDown" label={`Move ${labels[t]} down`} disabled={i === items.length - 1} onPress={() => move(i, 1)} />
          <SmallBtn icon="close" label={`Remove ${labels[t]}`} onPress={() => onChange(items.filter((x) => x !== t))} />
        </View>
      ))}
      {!items.length && <Text style={styles.help}>None. Tied players share the spot.</Text>}
      {unused.map((t) => (
        <Pressable key={t} accessibilityRole="button" onPress={() => onChange([...items, t])} style={styles.addRow}>
          <Icon name="plus" size={14} color={C.accent} />
          <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.accent }}>{labels[t]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function SmallBtn({ icon, label, onPress, disabled }: { icon: 'arrowUp' | 'arrowDown' | 'close'; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.small, disabled && { opacity: 0.3 }]}>
      <Icon name={icon} size={14} color={C.sub} />
    </Pressable>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: S.sm }}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

export function Toggle({ label, help, value, onChange, children }: { label: string; help?: string; value: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <View style={styles.box}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.label}>{label}</Text>
          {help && <Text style={styles.help}>{help}</Text>}
        </View>
        <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: C.accent, false: C.line }} thumbColor="#FFFFFF" />
      </View>
      {children}
    </View>
  );
}

/** − N + control for a number in a range. */
export function Stepper({ value, min, max, onChange, format = String, label }: { value: number; min: number; max: number; onChange: (v: number) => void; format?: (v: number) => string; label: string }) {
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} disabled={value <= min} onPress={() => onChange(value - 1)} style={[styles.stepBtn, value <= min && { opacity: 0.3 }]}>
        <Text style={styles.stepSign}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>{format(value)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} disabled={value >= max} onPress={() => onChange(value + 1)} style={[styles.stepBtn, value >= max && { opacity: 0.3 }]}>
        <Text style={styles.stepSign}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = themed(() => ({
  label: { fontSize: 14, fontFamily: F.semi, color: C.text },
  help: { fontSize: 12, color: C.sub, lineHeight: 17 },
  box: { gap: S.sm, backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.md, padding: S.md },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  weightLabel: { width: 64, fontFamily: F.medium, fontSize: 13, color: C.sub },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.bgRaised, borderRadius: R.sm, paddingVertical: 6, paddingHorizontal: S.sm },
  orderNum: { width: 20, fontFamily: F.bold, fontSize: 13, color: C.accent, textAlign: 'center' },
  orderLabel: { flex: 1, fontFamily: F.medium, fontSize: 13, color: C.text },
  small: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: R.sm },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: S.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: R.md, alignSelf: 'flex-start' },
  stepBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontSize: 20, color: C.text, fontFamily: F.semi },
  stepValue: { minWidth: 84, textAlign: 'center', fontFamily: F.semi, fontSize: 15, color: C.text },
}));
