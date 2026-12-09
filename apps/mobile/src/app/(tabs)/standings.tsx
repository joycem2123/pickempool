import {
  formatSpread,
  isPickPublic,
  leagueSpread,
  seasonStandings,
  spreadFor,
  sundayReveal,
  teamCode,
  weeklyStandings,
  whatIf,
  type LeagueRules,
  type SeasonRow,
  type Side,
  type StandingRow,
} from '@pickpool/engine';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { api, useLoad } from '@/lib/api';
import { autoPicksOf, type LeagueStory, type WeekData } from '@/lib/model';
import { localStory } from '@/lib/story';
import { useLeagues } from '@/lib/useLeague';
import { Ring, visibleTeamColor } from '@/ui/charts';
import { now } from '@/lib/clock';
import { Avatar, Body, Button, Card, Display, Empty, Icon, Label, Loading, Num, Row, Screen, Segmented, Spacer, Tap, TeamBadge } from '@/ui/kit';
import { C, F, R, S, alpha, themed } from '@/ui/theme';
import { StoryCard } from '@/ui/StoryCard';
import { WeekPicker } from '@/ui/WeekPicker';

type Tab = 'weekly' | 'season' | 'picks' | 'whatif';

const weekRows = (w: WeekData, rules: LeagueRules) =>
  weeklyStandings({
    memberIds: w.members.map((m) => m.id),
    games: w.games,
    lines: w.lines,
    picks: w.picks,
    rules,
    tiebreak: w.tiebreak ?? undefined,
    autoPicks: autoPicksOf(w),
  });

export default function Standings() {
  const { current } = useLeagues();
  const me = useLoad(() => api.me(), [], 'me');
  const [tab, setTab] = useState<Tab>('weekly');
  const [weekNo, setWeekNo] = useState<number | undefined>();
  const [thisWeek, setThisWeek] = useState<number>();
  const weeks = useLoad(() => (current ? api.weeks(current.id) : Promise.resolve([])), [current?.id], 'weeks');
  const week = useLoad(() => (current ? api.week(current.id, weekNo) : Promise.resolve(null)), [current?.id, weekNo], 'week');
  const season = useLoad(() => (current ? api.seasonWeeks(current.id) : Promise.resolve([] as WeekData[])), [current?.id], 'seasonWeeks');
  if (weekNo == null && week.data && thisWeek !== week.data.week) setThisWeek(week.data.week);

  const counted = useMemo(
    () => (current ? (season.data ?? []).filter((w) => w.week >= current.startWeek && w.week <= current.endWeek) : []),
    [season.data, current],
  );
  const seasonRows = useMemo(() => {
    if (!current) return { rows: [] as SeasonRow[], before: [] as SeasonRow[] };
    const per = counted.map((w) => ({ week: w.week, rows: weekRows(w, current.rules) }));
    return { rows: seasonStandings(per, current.rules), before: seasonStandings(per.slice(0, -1), current.rules) };
  }, [counted, current]);

  // Stories: a finished week (and the season so far) come from the server, written once and
  // saved; a week still in play gets the plain recap worked out on the device.
  const shownWeek = week.data;
  const weekCounts = !!current && !!shownWeek && shownWeek.week >= current.startWeek && shownWeek.week <= current.endWeek;
  const weekFinal = !!shownWeek && shownWeek.games.length > 0 && shownWeek.games.every((g) => g.status === 'final');
  const serverWeekStory = useLoad(
    () => (current && shownWeek && weekCounts && weekFinal ? api.story(current.id, 'week', shownWeek.week) : Promise.resolve(null)),
    [current?.id, shownWeek?.week, weekCounts && weekFinal],
    'story',
  );
  const seasonStory = useLoad(() => (current ? api.story(current.id, 'season') : Promise.resolve(null)), [current?.id, counted.length], 'story');
  const weekStory = useMemo((): { story: LeagueStory | null | undefined; loading: boolean } => {
    if (!current || !shownWeek || !weekCounts) return { story: null, loading: false };
    if (weekFinal && !serverWeekStory.error) return { story: serverWeekStory.data, loading: serverWeekStory.loading };
    const weeks = [...counted.filter((w) => w.week !== shownWeek.week), shownWeek];
    return { story: localStory(weeks, current.rules, 'week', shownWeek.week), loading: false };
  }, [current, shownWeek, weekCounts, weekFinal, serverWeekStory.data, serverWeekStory.error, serverWeekStory.loading, counted]);
  const seasonStoryShown = useMemo(
    () => (seasonStory.error && current ? localStory(counted, current.rules, 'season') : seasonStory.data),
    [seasonStory.error, seasonStory.data, counted, current],
  );

  if (!current) return <Screen><Body>Join or create a league to see standings.</Body></Screen>;
  const showWeek = tab !== 'season';

  return (
    <Screen wide={tab === 'picks'}>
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
          { value: 'weekly', label: 'Weekly' },
          { value: 'season', label: 'Season' },
          { value: 'picks', label: 'All picks' },
          { value: 'whatif', label: 'What-if' },
        ]}
      />
      {showWeek && <WeekPicker weeks={weeks.data ?? []} value={week.data?.week ?? weekNo} current={thisWeek} onChange={setWeekNo} />}
      {showWeek && !week.data && (week.loading ? <Loading /> : <Empty icon="trophy" title="No standings yet" body="Standings fill in once the first games of the week kick off." />)}
      {tab === 'weekly' && week.data && <Weekly data={week.data} rules={current.rules} myId={me.data?.id} story={weekStory.story} storyLoading={weekStory.loading} />}
      {tab === 'season' &&
        (season.loading ? <Loading /> : <Season
            weeks={counted}
            rows={seasonRows.rows}
            before={seasonRows.before}
            myId={me.data?.id}
            story={seasonStoryShown}
            storyLoading={seasonStory.loading}
          />)}
      {tab === 'picks' && week.data && <AllPicks data={week.data} rules={current.rules} myId={me.data?.id} season={seasonRows.rows} />}
      {tab === 'whatif' && week.data && <WhatIf data={week.data} rules={current.rules} myId={me.data?.id} seasonWeeks={counted} />}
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
  autoPicks,
}: {
  autoPicks?: number;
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
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 }}>
        <Text style={[styles.name, { flexShrink: 1 }]} numberOfLines={1}>
          {name}
          {me ? <Text style={{ color: C.accent }}> · You</Text> : null}
        </Text>
        {!!autoPicks && (
          <View style={styles.auto} accessibilityLabel={`${autoPicks} auto picks`}>
            <Icon name="robot" size={11} color={C.sub} />
            <Text style={styles.autoText}>{autoPicks} auto</Text>
          </View>
        )}
        {secondary && <Text style={[styles.secondary, { width: '100%' }]}>{secondary}</Text>}
      </View>
      {right}
      <Num size={24} style={{ minWidth: 40, textAlign: 'right' }}>
        {primary}
      </Num>
    </View>
  );
}

function Weekly({
  data,
  rules,
  myId,
  story,
  storyLoading,
}: {
  data: WeekData;
  rules: LeagueRules;
  myId?: string;
  story?: LeagueStory | null;
  storyLoading?: boolean;
}) {
  const rows = weekRows(data, rules);
  const remaining = data.games.filter((g) => g.status !== 'final').length;
  // No leader to show until a game has been graded.
  const leader = data.games.some((g) => g.status === 'final') ? rows[0] : undefined;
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
      <StoryCard title={remaining ? `Week ${data.week} so far` : `Week ${data.week} in review`} story={story} loading={storyLoading} />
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
          autoPicks={r.autoPicks}
          secondary={`${r.wins}-${r.losses}${rules.noPush || rules.mode === 'su' ? '' : `-${r.pushes}`}${r.pending ? ` · ${r.pending} in play` : ''}${
            data.tiebreak?.guesses[r.userId] != null && (r.userId === myId || data.games.find((g) => g.id === data.tiebreak!.gameId)?.status !== 'scheduled')
              ? ` · TB ${data.tiebreak.guesses[r.userId]}`
              : ''
          }`}
        />
      ))}
      {rows.some((r) => r.autoPicks) && (
        <Row gap={6}>
          <Icon name="robot" size={12} color={C.dim} />
          <Text style={styles.secondary}>Auto: games picked for a player who didn&apos;t submit.</Text>
        </Row>
      )}
    </>
  );
}

function Season({
  weeks,
  rows,
  before,
  myId,
  story,
  storyLoading,
}: {
  weeks: WeekData[];
  rows: SeasonRow[];
  before: SeasonRow[];
  myId?: string;
  story?: LeagueStory | null;
  storyLoading?: boolean;
}) {
  const first = weeks[weeks.length - 1];
  if (!first) return <Body>No completed weeks yet.</Body>;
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
      <StoryCard title={story ? `Season so far · through Week ${story.week}` : 'Season so far'} story={story} loading={storyLoading} />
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
          autoPicks={r.autoPicks}
          secondary={`${r.wins}-${r.losses} · ${r.weeksWon} week${r.weeksWon === 1 ? '' : 's'} won${r.dropped.length ? ` · dropped wk ${r.dropped.join(', ')}` : ''}`}
          change={rankBefore.has(r.userId) ? rankBefore.get(r.userId)! - r.rank : 0}
          right={<Text style={styles.back}>{r.back ? `-${r.back}` : '—'}</Text>}
        />
      ))}
      <Body style={{ fontSize: 12, color: C.dim }}>Through week {weeks[weeks.length - 1]!.week}. This week counts once every game is final.</Body>
    </>
  );
}

function WhatIf({ data, rules, myId, seasonWeeks }: { data: WeekData; rules: LeagueRules; myId?: string; seasonWeeks: WeekData[] }) {
  const [scenario, setScenario] = useState<Record<string, Side>>({});
  const [view, setView] = useState<'weekly' | 'season'>('weekly');
  const open = data.games.filter((g) => g.status !== 'final');
  const input = { memberIds: data.members.map((m) => m.id), games: data.games, lines: data.lines, picks: data.picks, rules, autoPicks: autoPicksOf(data) };
  const result = useMemo(() => whatIf(input, scenario), [data, scenario]); // eslint-disable-line react-hooks/exhaustive-deps
  const nowRows = useMemo(() => weeklyStandings(input), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const me = result.standings.find((r) => r.userId === myId);
  const mine = myId ? (result.firstPlaceOutcomes[myId] ?? 0) : 0;
  // Season standings with this week's what-if results in place of its live ones.
  const seasonView = useMemo(() => {
    const others = seasonWeeks.filter((w) => w.week !== data.week).map((w) => ({ week: w.week, rows: weekRows(w, rules) }));
    const withNow = [...others, { week: data.week, rows: nowRows }].sort((a, b) => a.week - b.week);
    const withIf = [...others, { week: data.week, rows: result.standings }].sort((a, b) => a.week - b.week);
    return { now: seasonStandings(withNow, rules), next: seasonStandings(withIf, rules) };
  }, [seasonWeeks, data.week, rules, nowRows, result.standings]);
  const reveal = sundayReveal(data.games);

  if (reveal != null && now().getTime() < reveal) {
    return (
      <Empty
        icon="lock"
        title="What-if opens Sunday at 1:00 PM ET"
        body="That's when everyone's Sunday and Monday picks go public, so you can play out the rest of the week."
      />
    );
  }
  if (!open.length) return <Body>Every game this week is final. What-if opens again when next week’s picks go public.</Body>;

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

      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'weekly', label: `Week ${data.week}` },
          { value: 'season', label: 'Season' },
        ]}
      />
      <Row>
        <Label>Player</Label>
        <Spacer />
        <Label>Now → If</Label>
      </Row>
      {view === 'season' &&
        seasonView.next.map((r) => {
          const before = seasonView.now.find((x) => x.userId === r.userId);
          return (
            <PlayerRow
              key={r.userId}
              rank={r.rankLabel}
              name={nameOf(data, r.userId)}
              me={r.userId === myId}
              primary={String(r.points)}
              secondary={before && before.rank !== r.rank ? `${before.rankLabel} now` : 'No change'}
              right={<Text style={styles.back}>{before?.points ?? 0} →</Text>}
            />
          );
        })}
      {view === 'weekly' && result.standings.map((r) => {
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

// ---------------------------------------------------------------- all picks grid

const CELL = 40;
const NAME_W = 128;

function AllPicks({ data, rules, myId, season }: { data: WeekData; rules: LeagueRules; myId?: string; season: SeasonRow[] }) {
  const [order, setOrder] = useState<'weekly' | 'season'>('weekly');
  const rows = useMemo(() => weekRows(data, rules), [data, rules]);
  const clock = now();
  const locked = new Map(data.games.map((g) => [g.id, isPickPublic(g, data.games, clock)]));
  const seasonRank = new Map(season.map((r) => [r.userId, r]));
  const sorted =
    order === 'weekly'
      ? rows
      : [...rows].sort((a, b) => (seasonRank.get(a.userId)?.rank ?? 999) - (seasonRank.get(b.userId)?.rank ?? 999));
  const label = (r: StandingRow) => (order === 'weekly' ? r.rankLabel : (seasonRank.get(r.userId)?.rankLabel ?? '–'));
  const pts = (r: StandingRow) => (order === 'weekly' ? r.points : (seasonRank.get(r.userId)?.points ?? 0));
  const tb = data.tiebreak;

  return (
    <>
      <Row>
        <Label>Order by</Label>
        <Spacer />
        <View style={{ width: 200 }}>
          <Segmented
            value={order}
            onChange={setOrder}
            options={[
              { value: 'weekly', label: 'Weekly' },
              { value: 'season', label: 'Season' },
            ]}
          />
        </View>
      </Row>
      <View style={styles.grid}>
        {/* Names stay put; games scroll sideways. */}
        <View style={{ width: NAME_W }}>
          <View style={[styles.gridHead, { alignItems: 'flex-start', paddingLeft: S.sm }]}>
            <Text style={styles.headText}>PLAYER</Text>
          </View>
          {sorted.map((r) => (
            <View key={r.userId} style={[styles.nameCell, r.userId === myId && { backgroundColor: alpha(C.accent, 0.08) }]}>
              <Text style={styles.gridRank}>{label(r)}</Text>
              <Text style={styles.gridName} numberOfLines={1}>
                {r.userId === myId ? 'You' : nameOf(data, r.userId).split(' ')[0]}
                {r.userId === myId ? '' : ` ${nameOf(data, r.userId).split(' ')[1]?.[0] ?? ''}`}
              </Text>
              {!!r.autoPicks && <Icon name="robot" size={11} color={C.dim} />}
            </View>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>
            <View style={{ flexDirection: 'row' }}>
              {data.games.map((g) => {
                const line = data.lines.find((l) => l.gameId === g.id);
                return (
                  <View key={g.id} style={[styles.gridHead, { width: CELL }]}>
                    <Text style={styles.headTeam}>{teamCode(g.awayTeam)}</Text>
                    <Text style={styles.headTeam}>{teamCode(g.homeTeam)}</Text>
                    {rules.mode === 'ats' && line && <Text style={styles.headLine}>{formatSpread(leagueSpread(line, rules))}</Text>}
                  </View>
                );
              })}
              <View style={[styles.gridHead, { width: 44 }]}>
                <Text style={styles.headText}>TB</Text>
              </View>
              <View style={[styles.gridHead, { width: 48 }]}>
                <Text style={styles.headText}>PTS</Text>
              </View>
            </View>
            {sorted.map((r) => (
              <View key={r.userId} style={[{ flexDirection: 'row' }, r.userId === myId && { backgroundColor: alpha(C.accent, 0.08) }]}>
                {data.games.map((g, i) => {
                  const p = r.picks[i]!;
                  const visible = r.userId === myId || locked.get(g.id);
                  const made = data.picks.some((x) => x.userId === r.userId && x.gameId === g.id);
                  const show = visible && (made || (locked.get(g.id) && p.side));
                  const team = p.side === 'home' ? g.homeTeam : g.awayTeam;
                  const bg = p.result === 'win' ? C.winSoft : p.result === 'loss' ? C.lossSoft : p.result === 'push' ? alpha(C.sub, 0.15) : 'transparent';
                  return (
                    <View key={g.id} style={[styles.cell, { backgroundColor: show ? bg : 'transparent' }]}>
                      {!visible ? (
                        <Icon name="lock" size={11} color={C.line} />
                      ) : show && p.side ? (
                        <View style={p.autoPicked ? { opacity: 0.55 } : undefined}>
                          <TeamBadge team={team} size={22} />
                        </View>
                      ) : (
                        <Text style={{ color: p.result === 'loss' ? C.loss : C.dim, fontFamily: F.bold }}>–</Text>
                      )}
                    </View>
                  );
                })}
                <View style={[styles.cell, { width: 44 }]}>
                  <Text style={styles.gridNum}>
                    {tb && (r.userId === myId || locked.get(tb.gameId)) ? (tb.guesses[r.userId] ?? '–') : '·'}
                  </Text>
                </View>
                <View style={[styles.cell, { width: 48 }]}>
                  <Text style={[styles.gridNum, { fontFamily: F.bold, color: C.text }]}>{pts(r)}</Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <Row gap={S.md} style={{ flexWrap: 'wrap' }}>
        <Legend color={C.winSoft} label="Won" />
        <Legend color={C.lossSoft} label="Lost" />
        <Row gap={4}>
          <Icon name="lock" size={11} color={C.dim} />
          <Text style={styles.secondary}>Hidden until the game locks</Text>
        </Row>
        <Row gap={4}>
          <Icon name="robot" size={11} color={C.dim} />
          <Text style={styles.secondary}>Faded logo = auto pick</Text>
        </Row>
      </Row>
    </>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row gap={4}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
      <Text style={styles.secondary}>{label}</Text>
    </Row>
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
  auto: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: C.bgRaised, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  autoText: { fontFamily: F.semi, fontSize: 10, color: C.sub },
  grid: { flexDirection: 'row', backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.lg, overflow: 'hidden' },
  gridHead: { height: 56, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: C.lineSoft },
  headText: { fontFamily: F.bold, fontSize: 10, color: C.dim, letterSpacing: 0.5 },
  headTeam: { fontFamily: F.bold, fontSize: 10, color: C.text, lineHeight: 12 },
  headLine: { fontFamily: F.medium, fontSize: 9, color: C.dim },
  nameCell: { height: CELL, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: S.sm, borderBottomWidth: 1, borderBottomColor: C.lineSoft, borderRightWidth: 1, borderRightColor: C.lineSoft },
  gridRank: { width: 22, fontFamily: F.bold, fontSize: 11, color: C.dim },
  gridName: { flex: 1, fontFamily: F.semi, fontSize: 12, color: C.text },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: C.lineSoft },
  gridNum: { fontFamily: F.semi, fontSize: 12, color: C.sub },
}));
