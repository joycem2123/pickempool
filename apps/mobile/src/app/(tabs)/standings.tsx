import {
  formatSpread,
  leagueSpread,
  seasonStandings,
  spreadFor,
  teamCode,
  weeklyStandings,
  whatIf,
  type LeagueRules,
  type Side,
} from '@pickpool/engine';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import type { WeekData } from '@/lib/model';
import { useLeagues } from '@/lib/useLeague';
import { Ring, visibleTeamColor } from '@/ui/charts';
import { Avatar, Body, Button, Card, Display, Empty, Icon, Label, Loading, Num, Row, Screen, Segmented, Spacer, Tap, TeamBadge } from '@/ui/kit';
import { C, F, R, S, alpha, themed } from '@/ui/theme';

type Tab = 'weekly' | 'season' | 'whatif';

export default function Standings() {
  const { current } = useLeagues();
  const me = useLoad(() => api.me(), []);
  const [tab, setTab] = useState<Tab>('weekly');
  const week = useLoad(() => (current ? api.week(current.id) : Promise.resolve(null)), [current?.id]);
  const season = useLoad(() => (current ? api.seasonWeeks(current.id) : Promise.resolve([] as WeekData[])), [current?.id]);

  if (!current) return <Screen><Body>Join or create a league to see standings.</Body></Screen>;

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Label>
          {current.name} · {current.rules.mode === 'ats' ? 'Against the spread' : 'Straight-up'}
        </Label>
        <Display size={40}>Standings</Display>
      </View>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'weekly', label: `Week ${week.data?.week ?? ''}` },
          { value: 'season', label: 'Season' },
          { value: 'whatif', label: 'What-if' },
        ]}
      />
      {!week.data && (week.loading ? <Loading /> : <Empty icon="trophy" title="No standings yet" body="Standings fill in once the first games of the week kick off." />)}
      {tab === 'weekly' && week.data && <Weekly data={week.data} rules={current.rules} myId={me.data?.id} />}
      {tab === 'season' && (season.loading || !week.data ? <Loading /> : <Season weeks={(season.data ?? []).filter((w) => w.week >= current.startWeek)} rules={current.rules} myId={me.data?.id} />)}
      {tab === 'whatif' && week.data && <WhatIf data={week.data} rules={current.rules} myId={me.data?.id} />}
    </Screen>
  );
}

function nameOf(data: { members: { id: string; name: string }[] }, id: string) {
  return data.members.find((m) => m.id === id)?.name ?? 'Player';
}

function PlayerRow({
  rank,
  name,
  me,
  primary,
  secondary,
  right,
  change,
}: {
  rank: string;
  name: string;
  me: boolean;
  primary: string;
  secondary?: string;
  right?: React.ReactNode;
  change?: number;
}) {
  return (
    <View style={[styles.row, me && { borderColor: alpha(C.accent, 0.5), backgroundColor: alpha(C.accent, 0.06) }]}>
      <View style={{ width: 34, alignItems: 'center' }}>
        <Num size={20} color={rank.replace('T', '') === '1' ? C.gold : C.sub}>
          {rank}
        </Num>
        {change != null && change !== 0 && (
          <Row gap={1}>
            <Icon name={change > 0 ? 'arrowUp' : 'arrowDown'} size={9} color={change > 0 ? C.win : C.loss} />
            <Text style={{ fontFamily: F.bold, fontSize: 9, color: change > 0 ? C.win : C.loss }}>{Math.abs(change)}</Text>
          </Row>
        )}
      </View>
      <Avatar name={name} size={34} ring={me ? C.accent : undefined} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
          {me ? <Text style={{ color: C.accent }}> · You</Text> : null}
        </Text>
        {secondary && <Text style={styles.secondary}>{secondary}</Text>}
      </View>
      {right}
      <Num size={24} style={{ minWidth: 40, textAlign: 'right' }}>
        {primary}
      </Num>
    </View>
  );
}

function Weekly({ data, rules, myId }: { data: WeekData; rules: LeagueRules; myId?: string }) {
  const rows = weeklyStandings({
    memberIds: data.members.map((m) => m.id),
    games: data.games,
    lines: data.lines,
    picks: data.picks,
    rules,
    tiebreak: data.tiebreak ?? undefined,
  });
  const remaining = data.games.filter((g) => g.status !== 'final').length;
  const leader = rows[0];
  return (
    <>
      {leader && (
        <Card glow={C.gold} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <Avatar name={nameOf(data, leader.userId)} size={48} ring={C.gold} />
          <View style={{ flex: 1, gap: 2 }}>
            <Label color={C.gold}>{remaining ? 'Leading the week' : `Week ${data.week} winner`}</Label>
            <Text style={styles.big}>{leader.userId === myId ? 'You' : nameOf(data, leader.userId)}</Text>
            <Text style={styles.secondary}>
              {leader.wins}-{leader.losses} · {remaining ? `${remaining} games still to play` : 'Final'}
            </Text>
          </View>
          <Icon name="trophy" color={C.gold} size={28} />
        </Card>
      )}
      <Row>
        <Label>Player</Label>
        <Spacer />
        <Label>{rules.noPush || rules.mode === 'su' ? 'W-L · Pts' : 'W-L-P · Pts'}</Label>
      </Row>
      {rows.map((r) => (
        <PlayerRow
          key={r.userId}
          rank={r.rankLabel}
          name={nameOf(data, r.userId)}
          me={r.userId === myId}
          primary={String(r.points)}
          secondary={`${r.wins}-${r.losses}${rules.noPush || rules.mode === 'su' ? '' : `-${r.pushes}`}${r.pending ? ` · ${r.pending} in play` : ''}`}
        />
      ))}
    </>
  );
}

function Season({ weeks, rules, myId }: { weeks: WeekData[]; rules: LeagueRules; myId?: string }) {
  const first = weeks[0];
  if (!first) return <Body>No completed weeks yet.</Body>;
  const perWeek = weeks.map((w) =>
    weeklyStandings({ memberIds: w.members.map((m) => m.id), games: w.games, lines: w.lines, picks: w.picks, rules, tiebreak: w.tiebreak ?? undefined }),
  );
  const rows = seasonStandings(perWeek);
  const before = seasonStandings(perWeek.slice(0, -1));
  const rankBefore = new Map(before.map((r) => [r.userId, r.rank]));
  const podium = rows.slice(0, 3);
  return (
    <>
      <View style={styles.podium}>
        {[podium[1], podium[0], podium[2]].map((r, i) =>
          r ? (
            <View key={r.userId} style={[styles.step, { height: [118, 146, 104][i] }]}>
              <Avatar name={nameOf(first, r.userId)} size={i === 1 ? 54 : 44} ring={[C.sub, C.gold, C.bronze][i]} />
              <Text style={styles.podiumName} numberOfLines={1}>
                {r.userId === myId ? 'You' : nameOf(first, r.userId)}
              </Text>
              <Num size={i === 1 ? 26 : 22} color={[C.sub, C.gold, C.bronze][i]}>
                {r.points}
              </Num>
            </View>
          ) : (
            <View key={i} style={{ flex: 1 }} />
          ),
        )}
      </View>
      <Row>
        <Label>Player · weeks won</Label>
        <Spacer />
        <Label>Back · Pts</Label>
      </Row>
      {rows.map((r) => (
        <PlayerRow
          key={r.userId}
          rank={r.rankLabel}
          name={nameOf(first, r.userId)}
          me={r.userId === myId}
          primary={String(r.points)}
          secondary={`${r.weeksWon} week${r.weeksWon === 1 ? '' : 's'} won`}
          change={rankBefore.has(r.userId) ? rankBefore.get(r.userId)! - r.rank : 0}
          right={<Text style={styles.back}>{r.back ? `-${r.back}` : '—'}</Text>}
        />
      ))}
      <Body style={{ fontSize: 12, color: C.dim }}>Through week {weeks[weeks.length - 1]!.week}. This week counts once every game is final.</Body>
    </>
  );
}

function WhatIf({ data, rules, myId }: { data: WeekData; rules: LeagueRules; myId?: string }) {
  const [scenario, setScenario] = useState<Record<string, Side>>({});
  const open = data.games.filter((g) => g.status !== 'final');
  const input = { memberIds: data.members.map((m) => m.id), games: data.games, lines: data.lines, picks: data.picks, rules };
  const result = useMemo(() => whatIf(input, scenario), [data, scenario]); // eslint-disable-line react-hooks/exhaustive-deps
  const nowRows = useMemo(() => weeklyStandings(input), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const me = result.standings.find((r) => r.userId === myId);
  const mine = myId ? (result.firstPlaceOutcomes[myId] ?? 0) : 0;

  if (!open.length) return <Body>Every game this week is final. What-if opens again when next week’s games start.</Body>;

  return (
    <>
      <Card glow={C.accent} style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
        <Ring value={mine} total={result.outcomes} size={82} stroke={8}>
          <Num size={20}>{result.outcomes ? Math.round((100 * mine) / result.outcomes) : 0}%</Num>
        </Ring>
        <View style={{ flex: 1, gap: 2 }}>
          <Label color={C.accent}>Your path to winning week {data.week}</Label>
          <Text style={styles.big}>{me ? (me.rank === 1 ? `You'd ${me.rankLabel.startsWith('T') ? 'tie for' : 'finish'} 1st` : `You'd finish ${me.rankLabel.replace('T', 'tied ')}`) : 'Scenario'}</Text>
          <Text style={styles.secondary}>
            You win or tie in {mine} of {result.outcomes} possible outcomes{Object.keys(scenario).length ? ' with your choices' : ''}.
          </Text>
        </View>
      </Card>

      <Label>
        Tap who {rules.mode === 'ats' ? 'covers' : 'wins'} in the {open.length} games left
      </Label>
      {open.map((g) => {
        const line = data.lines.find((l) => l.gameId === g.id);
        const spread = line ? leagueSpread(line, rules) : 0;
        return (
          <View key={g.id} style={styles.toggleRow}>
            {(['away', 'home'] as const).map((side) => {
              const on = scenario[g.id] === side;
              const team = side === 'away' ? g.awayTeam : g.homeTeam;
              return (
                <Tap
                  key={side}
                  haptic
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${teamCode(team)}${rules.mode === 'ats' && line ? ` ${formatSpread(spreadFor(side, spread))}` : ''}`}
                  onPress={() => {
                    const next = { ...scenario };
                    if (on) delete next[g.id];
                    else next[g.id] = side;
                    setScenario(next);
                  }}
                  style={[styles.toggle, on && { backgroundColor: alpha(visibleTeamColor(team), 0.2), borderColor: visibleTeamColor(team) }]}>
                  <TeamBadge team={team} size={26} />
                  <Text style={[styles.toggleText, on && { color: C.text }]}>
                    {teamCode(team)}
                    {rules.mode === 'ats' && line ? ` ${formatSpread(spreadFor(side, spread))}` : ''}
                  </Text>
                  {g.status === 'live' && <Text style={styles.liveScore}>{side === 'away' ? g.awayScore : g.homeScore}</Text>}
                </Tap>
              );
            })}
          </View>
        );
      })}

      <Row>
        <Label>Player</Label>
        <Spacer />
        <Label>Now → If</Label>
      </Row>
      {result.standings.map((r) => {
        const nowPts = nowRows.find((x) => x.userId === r.userId)?.points ?? 0;
        return (
          <PlayerRow
            key={r.userId}
            rank={r.rankLabel}
            name={nameOf(data, r.userId)}
            me={r.userId === myId}
            primary={String(r.points)}
            secondary={`${myId ? (result.firstPlaceOutcomes[r.userId] ?? 0) : 0} winning outcomes`}
            right={<Text style={styles.back}>{nowPts} →</Text>}
          />
        );
      })}
      <Button label="Reset to live scores" kind="secondary" onPress={() => setScenario({})} />
    </>
  );
}

const styles = themed(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderRadius: R.lg,
    paddingVertical: 10,
    paddingHorizontal: S.md,
  },
  name: { fontFamily: F.bold, fontSize: 15, color: C.text },
  secondary: { fontFamily: F.medium, fontSize: 12, color: C.dim },
  big: { fontFamily: F.bold, fontSize: 18, color: C.text },
  back: { fontFamily: F.semi, fontSize: 13, color: C.dim, minWidth: 34, textAlign: 'right' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: S.sm, marginTop: S.sm },
  step: {
    flex: 1,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderTopLeftRadius: R.lg,
    borderTopRightRadius: R.lg,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: S.md,
    gap: 4,
  },
  podiumName: { fontFamily: F.semi, fontSize: 13, color: C.text, maxWidth: '90%' },
  toggleRow: { flexDirection: 'row', gap: S.sm },
  toggle: {
    flex: 1,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm,
    paddingHorizontal: S.sm,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: C.lineSoft,
    backgroundColor: C.card,
  },
  toggleText: { fontFamily: F.display, fontSize: 18, color: C.sub, flex: 1 },
  liveScore: { fontFamily: F.display, fontSize: 18, color: C.dim },
}));
