import {
  formatSpread,
  leagueSpread,
  seasonStandings,
  spreadFor,
  teamCode,
  weeklyStandings,
  whatIf,
  type Side,
} from '@pickpool/engine';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import type { WeekData } from '@/lib/model';
import { useLeagues } from '@/lib/useLeague';
import { Body, Button, Eyebrow, H1, Screen, Segmented } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type View_ = 'weekly' | 'season' | 'whatif';

export default function Standings() {
  const { current } = useLeagues();
  const me = useLoad(() => api.me(), []);
  const [view, setView] = useState<View_>('weekly');
  const week = useLoad(() => (current ? api.week(current.id) : Promise.resolve(null)), [current?.id]);
  const season = useLoad(
    () => (current && view === 'season' ? api.seasonWeeks(current.id) : Promise.resolve([] as WeekData[])),
    [current?.id, view],
  );

  if (!current) return <Screen><Body>Join or create a league to see standings.</Body></Screen>;

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Eyebrow>
          {current.name} · {current.rules.mode === 'ats' ? 'ATS' : 'Straight-up'}
        </Eyebrow>
        <H1>Standings</H1>
      </View>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'weekly', label: 'Weekly' },
          { value: 'season', label: 'Season' },
          { value: 'whatif', label: 'What-if' },
        ]}
      />
      {view === 'weekly' && week.data && <Weekly data={week.data} rules={current.rules} myId={me.data?.id} />}
      {view === 'season' && (season.loading ? <Body>Loading…</Body> : <Season weeks={season.data ?? []} rules={current.rules} myId={me.data?.id} />)}
      {view === 'whatif' && week.data && <WhatIf data={week.data} rules={current.rules} myId={me.data?.id} />}
    </Screen>
  );
}

type Rules = NonNullable<ReturnType<typeof useLeagues>['current']>['rules'];

function nameOf(data: { members: { id: string; name: string }[] }, id: string, myId?: string) {
  const n = data.members.find((m) => m.id === id)?.name ?? 'Player';
  return id === myId ? `${n} (you)` : n;
}

function Table({ head, rows }: { head: string[]; rows: { key: string; cells: (string | number)[]; mine?: boolean }[] }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.row, styles.headRow]}>
        {head.map((h, i) => (
          <Text key={h} style={[styles.headText, i === 1 ? styles.nameCol : styles.numCol, i === 0 && styles.rankCol]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.key} style={[styles.row, styles.bodyRow, r.mine && styles.mine]}>
          {r.cells.map((c, i) => (
            <Text
              key={i}
              numberOfLines={1}
              style={[styles.cell, i === 1 ? styles.nameCol : styles.numCol, i === 0 && styles.rankCol, (i === 0 || i === r.cells.length - 1) && { fontWeight: '700' }]}>
              {c}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function Weekly({ data, rules, myId }: { data: WeekData; rules: Rules; myId?: string }) {
  const rows = weeklyStandings({
    memberIds: data.members.map((m) => m.id),
    games: data.games,
    lines: data.lines,
    picks: data.picks,
    rules,
    tiebreak: data.tiebreak ?? undefined,
  });
  const done = data.games.every((g) => g.status === 'final');
  const leader = rows[0];
  return (
    <>
      <View style={styles.banner}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>
          {leader ? `${nameOf(data, leader.userId, myId)} ${done ? 'wins' : 'leads'} week ${data.week}` : `Week ${data.week}`}
        </Text>
        <Text style={{ color: C.navyText, fontSize: 12 }}>
          {done ? 'Final' : `${data.games.filter((g) => g.status !== 'final').length} games still to finish`}
        </Text>
      </View>
      <Table
        head={['RK', 'PLAYER', rules.noPush || rules.mode === 'su' ? 'W-L' : 'W-L-P', 'PTS']}
        rows={rows.map((r) => ({
          key: r.userId,
          mine: r.userId === myId,
          cells: [r.rankLabel, nameOf(data, r.userId, myId), rules.noPush || rules.mode === 'su' ? `${r.wins}-${r.losses}` : `${r.wins}-${r.losses}-${r.pushes}`, r.points],
        }))}
      />
    </>
  );
}

function Season({ weeks, rules, myId }: { weeks: WeekData[]; rules: Rules; myId?: string }) {
  const first = weeks[0];
  if (!first) return <Body>No completed weeks yet.</Body>;
  const perWeek = weeks.map((w) =>
    weeklyStandings({ memberIds: w.members.map((m) => m.id), games: w.games, lines: w.lines, picks: w.picks, rules, tiebreak: w.tiebreak ?? undefined }),
  );
  const rows = seasonStandings(perWeek);
  return (
    <Table
      head={['RK', 'PLAYER', 'WKS', 'PTS']}
      rows={rows.map((r) => ({
        key: r.userId,
        mine: r.userId === myId,
        cells: [r.rankLabel, nameOf(first, r.userId, myId), r.weeksWon, r.points],
      }))}
    />
  );
}

function WhatIf({ data, rules, myId }: { data: WeekData; rules: Rules; myId?: string }) {
  const [scenario, setScenario] = useState<Record<string, Side>>({});
  const open = data.games.filter((g) => g.status !== 'final');
  const input = { memberIds: data.members.map((m) => m.id), games: data.games, lines: data.lines, picks: data.picks, rules };
  const result = useMemo(() => whatIf(input, scenario), [data, scenario]); // eslint-disable-line react-hooks/exhaustive-deps
  const me = result.standings.find((r) => r.userId === myId);

  if (!open.length) return <Body>Every game this week is final. What-if opens again when next week's games start.</Body>;

  return (
    <>
      <Eyebrow>TAP WHO {rules.mode === 'ats' ? 'COVERS' : 'WINS'} IN THE {open.length} GAMES LEFT</Eyebrow>
      {open.map((g) => {
        const line = data.lines.find((l) => l.gameId === g.id);
        const spread = line ? leagueSpread(line, rules) : 0;
        return (
          <View key={g.id} style={styles.toggleRow}>
            {(['away', 'home'] as const).map((side) => {
              const on = scenario[g.id] === side;
              const team = teamCode(side === 'away' ? g.awayTeam : g.homeTeam);
              return (
                <Pressable
                  key={side}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    const next = { ...scenario };
                    if (on) delete next[g.id];
                    else next[g.id] = side;
                    setScenario(next);
                  }}
                  style={[styles.toggle, on && styles.toggleOn]}>
                  <Text style={[styles.toggleText, on && { color: '#fff' }]}>
                    {team}
                    {rules.mode === 'ats' && line ? ` ${formatSpread(spreadFor(side, spread))}` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        );
      })}
      <View style={styles.banner}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>
          {me ? `You'd be ${me.rankLabel.replace('T', 'tied ')} in this scenario` : 'Scenario'}
        </Text>
        <Text style={{ color: C.navyText, fontSize: 12 }}>
          You win or tie for 1st in {myId ? result.firstPlaceOutcomes[myId] ?? 0 : 0} of {result.outcomes} remaining outcomes
        </Text>
      </View>
      <Table
        head={['RK', 'PLAYER', 'NOW', 'IF']}
        rows={result.standings.map((r) => {
          const now = weeklyStandings(input).find((x) => x.userId === r.userId)?.points ?? 0;
          return { key: r.userId, mine: r.userId === myId, cells: [r.rankLabel, nameOf(data, r.userId, myId), now, r.points] };
        })}
      />
      <Button label="Reset to live" kind="secondary" onPress={() => setScenario({})} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.md, gap: S.sm },
  headRow: { paddingVertical: 2 },
  headText: { fontSize: 11, fontWeight: '600', color: C.muted, letterSpacing: 0.4 },
  bodyRow: { minHeight: 44, backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.border },
  mine: { backgroundColor: C.greenSoft, borderColor: C.greenLine },
  cell: { fontSize: 14, color: C.ink },
  rankCol: { width: 34, textAlign: 'left' },
  nameCol: { flex: 1, fontWeight: '600' },
  numCol: { width: 56, textAlign: 'right' },
  banner: { backgroundColor: C.navy, borderRadius: R.lg, padding: S.md, gap: 2 },
  toggleRow: { flexDirection: 'row', gap: 6, backgroundColor: C.surface, borderRadius: R.md, borderWidth: 1, borderColor: C.border, padding: S.sm },
  toggle: { flex: 1, minHeight: 44, borderRadius: R.sm, borderWidth: 2, borderColor: C.border, backgroundColor: C.ground, alignItems: 'center', justifyContent: 'center' },
  toggleOn: { backgroundColor: C.green, borderColor: C.green },
  toggleText: { fontSize: 14, fontWeight: '700', color: C.ink },
});
