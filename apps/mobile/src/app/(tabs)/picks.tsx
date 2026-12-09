import {
  formatSpread,
  gradePick,
  isPickLocked,
  leagueSpread,
  spreadFor,
  teamCode,
  type Game,
  type Side,
} from '@pickpool/engine';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { useLeagues } from '@/lib/useLeague';
import { useApp } from '@/store/app';
import { Body, Chip, Eyebrow, H1, Screen } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

const BOOKS: Record<string, string> = { williamhill_us: 'Caesars', draftkings: 'DraftKings', fanduel: 'FanDuel' };

function kickoffLabel(iso: string) {
  return new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
}

export default function Picks() {
  const { current } = useLeagues();
  const me = useLoad(() => api.me(), []);
  const week = useLoad(() => (current ? api.week(current.id) : Promise.resolve(null)), [current?.id]);
  const pending = useApp((s) => (current ? s.pending[current.id] : undefined));
  const queuePick = useApp((s) => s.queuePick);
  const clearPick = useApp((s) => s.clearPick);
  const [now, setNow] = useState(() => new Date());
  const [guess, setGuess] = useState('');

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // Send picks saved while offline.
  useEffect(() => {
    if (!current || !pending) return;
    for (const [gameId, side] of Object.entries(pending)) {
      api.savePick(current.id, gameId, side).then(() => clearPick(current.id, gameId), () => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const w = week.data;
  const myId = me.data?.id;
  const mine = useMemo(() => {
    const m: Record<string, Side> = {};
    for (const p of w?.picks ?? []) if (p.userId === myId) m[p.gameId] = p.side;
    return { ...m, ...pending };
  }, [w, myId, pending]);

  useEffect(() => {
    if (w?.tiebreak && myId && w.tiebreak.guesses[myId] != null) setGuess(String(w.tiebreak.guesses[myId]));
  }, [w, myId]);

  if (!current) return <Screen><Body>Join or create a league to make picks.</Body></Screen>;
  if (!w) return <Screen><Body>{week.loading ? 'Loading…' : 'No games scheduled yet.'}</Body></Screen>;

  const rules = current.rules;
  const ats = rules.mode === 'ats';
  const picked = Object.keys(mine).length;

  async function pick(g: Game, side: Side) {
    if (!current) return;
    queuePick(current.id, g.id, side);
    try {
      await api.savePick(current.id, g.id, side);
      clearPick(current.id, g.id);
    } catch {
      // Stays queued and is sent next time (offline, or the server refused after a lock).
    }
    week.reload();
  }

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <View style={{ gap: 2, flexShrink: 1 }}>
            <Eyebrow color={C.navyText}>{current.name}</Eyebrow>
            <H1 light>Week {w.week} picks</H1>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.count}>
              {picked}/{w.games.length}
            </Text>
            <Text style={{ color: C.navyText, fontSize: 11 }}>picked</Text>
          </View>
        </View>
        <Text style={styles.lockNote}>
          {!ats
            ? 'Straight-up: pick the winner · picks lock at kickoff'
            : rules.noPush
              ? 'No pushes: whole-number lines get a half point'
              : 'Lines locked Tuesday 12:00 PM ET · picks lock at kickoff'}
        </Text>
      </View>

      {w.games.map((g) => {
        const line = w.lines.find((l) => l.gameId === g.id);
        const locked = isPickLocked(g, w.games, rules, now);
        const spread = line ? leagueSpread(line, rules) : null;
        const noLine = ats && !line;
        const graded = gradePick(g, line, mine[g.id] ? { userId: myId ?? '', gameId: g.id, side: mine[g.id]! } : undefined, rules);
        const meta =
          ats && line
            ? `${BOOKS[line.source] ?? line.source} · ${teamCode(g.homeTeam)} ${formatSpread(line.homeSpread)}${spread !== line.homeSpread ? ` → ${formatSpread(spread!)}` : ''}`
            : ats
              ? 'Line not posted yet'
              : 'Pick the winner';
        return (
          <View key={g.id} style={[styles.game, locked && { opacity: 0.92 }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.meta}>{g.status === 'scheduled' ? kickoffLabel(g.kickoff) : g.status === 'live' ? 'LIVE' : 'FINAL'}</Text>
              <Text style={styles.meta}>{meta}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              {(['away', 'home'] as const).map((side) => {
                const on = mine[g.id] === side;
                const team = side === 'away' ? g.awayTeam : g.homeTeam;
                const score = side === 'away' ? g.awayScore : g.homeScore;
                return (
                  <Pressable
                    key={side}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: locked || noLine }}
                    accessibilityLabel={`${team}${spread != null && ats ? ' ' + formatSpread(spreadFor(side, spread)) : ''}`}
                    disabled={locked || noLine}
                    onPress={() => pick(g, side)}
                    style={[styles.side, on && styles.sideOn, (locked || noLine) && !on && { opacity: 0.6 }]}>
                    <Text style={[styles.team, on && { color: '#fff' }]}>
                      {side === 'home' ? '@ ' : ''}
                      {teamCode(team)}
                      {score != null ? `  ${score}` : ''}
                    </Text>
                    {ats && spread != null && (
                      <Text style={[styles.spread, on && { color: '#fff' }]}>{formatSpread(spreadFor(side, spread))}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
            {graded.result !== 'pending' && mine[g.id] && (
              <Chip
                label={graded.result === 'win' ? `WIN +${graded.points}` : graded.result === 'push' ? `PUSH +${graded.points}` : 'LOSS'}
                tone={graded.result === 'win' ? 'green' : graded.result === 'push' ? 'gray' : 'orange'}
              />
            )}
            {locked && !mine[g.id] && <Chip label={rules.missedPick === 'loss' ? 'MISSED · COUNTS AS A LOSS' : 'MISSED · AUTO-PICKED'} tone="red" />}
          </View>
        );
      })}

      {w.tiebreak && (
        <View style={[styles.game, styles.rowBetween]}>
          <Text style={{ fontWeight: '600', color: C.ink, flexShrink: 1 }}>
            Tiebreaker: total points in{' '}
            {(() => {
              const g = w.games.find((x) => x.id === w.tiebreak!.gameId);
              return g ? `${teamCode(g.awayTeam)} @ ${teamCode(g.homeTeam)}` : 'the last game';
            })()}
          </Text>
          <TextInput
            accessibilityLabel="Tiebreaker total points"
            keyboardType="number-pad"
            value={guess}
            onChangeText={setGuess}
            onEndEditing={() => guess && api.saveTiebreak(current.id, w.season, w.week, Number(guess)).catch(() => {})}
            onBlur={() => guess && api.saveTiebreak(current.id, w.season, w.week, Number(guess)).catch(() => {})}
            style={styles.guess}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: C.navy, borderRadius: R.xl, padding: S.lg, gap: S.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: S.sm },
  count: { color: '#fff', fontSize: 22, fontWeight: '700' },
  lockNote: { color: C.amber, fontSize: 12, fontWeight: '600' },
  game: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: R.lg, padding: S.md, gap: S.sm },
  meta: { fontSize: 12, color: C.muted, fontWeight: '500', flexShrink: 1 },
  side: {
    flex: 1,
    minHeight: 56,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: C.border,
    backgroundColor: C.ground,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  sideOn: { backgroundColor: C.green, borderColor: C.green },
  team: { fontSize: 16, fontWeight: '700', color: C.ink },
  spread: { fontSize: 13, fontWeight: '600', color: C.ink },
  guess: { width: 72, height: 44, borderWidth: 1, borderColor: C.inputBorder, borderRadius: 10, textAlign: 'center', fontSize: 16, fontWeight: '700', color: C.ink },
});
