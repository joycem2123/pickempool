import {
  formatSpread,
  gameInsight,
  gradePick,
  isPickLocked,
  leagueSpread,
  spreadFor,
  teamCode,
  teamInfo,
  type Game,
  type GameInsight,
  type LeagueRules,
  type LockedLine,
  type Side,
  type Slate,
  type TeamForm,
} from '@pickpool/engine';
import { useEffect, useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { api } from '@/lib/api';
import { now } from '@/lib/clock';
import { dayLabel, kickoffLabel, pct, record, timeLabel } from '@/lib/format';
import { BOOKS, liveStatus } from '@/lib/games';
import { useLeagues } from '@/lib/useLeague';
import { useSeason } from '@/lib/useSeason';
import { useApp } from '@/store/app';
import { FormDots, Ring, SplitBar, visibleTeamColor } from '@/ui/charts';
import { Body, Card, Empty, Chip, Display, Icon, Label, LiveDot, Loading, Num, Pills, Row, Screen, Spacer, Tap, TeamBadge, success, tick } from '@/ui/kit';
import { C, F, R, S, alpha, themed } from '@/ui/theme';

type Filter = 'all' | 'open' | 'live' | 'final';

export default function Picks() {
  const { current } = useLeagues();
  const { me, week: w, slates, loading, reloadWeek } = useSeason(current);
  const pending = useApp((s) => (current ? s.pending[current.id] : undefined));
  const queuePick = useApp((s) => s.queuePick);
  const clearPick = useApp((s) => s.clearPick);
  const [clock, setClock] = useState(now);
  const [filter, setFilter] = useState<Filter>('all');
  const [guessDraft, setGuess] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setClock(now()), 30000);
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

  const myId = me?.id;
  const mine = useMemo(() => {
    const m: Record<string, Side> = {};
    for (const p of w?.picks ?? []) if (p.userId === myId) m[p.gameId] = p.side;
    return { ...m, ...pending };
  }, [w, myId, pending]);


  if (!current) return <Screen><Body>Join or create a league to make picks.</Body></Screen>;
  if (!w) return <Screen>{loading ? <Loading label="Loading this week's games" /> : <Empty icon="calendar" title="No games yet" body="This week's NFL games appear here as soon as the schedule syncs. Lines lock Tuesday at 12:00 PM ET." />}</Screen>;

  const rules = current.rules;
  const ats = rules.mode === 'ats';
  const savedGuess = w.tiebreak && myId ? w.tiebreak.guesses[myId] : undefined;
  const guess = guessDraft ?? (savedGuess != null ? String(savedGuess) : '');
  const picked = w.games.filter((g) => mine[g.id]).length;
  const isOpen = (g: Game) => !isPickLocked(g, w.games, rules, clock);
  const counts = {
    open: w.games.filter((g) => isOpen(g)).length,
    live: w.games.filter((g) => g.status === 'live').length,
    final: w.games.filter((g) => g.status === 'final').length,
  };
  const shown = w.games.filter((g) =>
    filter === 'all' ? true : filter === 'open' ? isOpen(g) : filter === 'live' ? g.status === 'live' : g.status === 'final',
  );
  const groups: { label: string; games: Game[] }[] = [];
  for (const g of shown) {
    const label = `${dayLabel(g.kickoff)} · ${timeLabel(g.kickoff)}`;
    const last = groups[groups.length - 1];
    if (last?.label === label) last.games.push(g);
    else groups.push({ label, games: [g] });
  }
  const wins = w.games.reduce((n, g) => {
    const side = mine[g.id];
    if (!side) return n;
    const r = gradePick(g, w.lines.find((l) => l.gameId === g.id), { userId: myId ?? '', gameId: g.id, side }, rules);
    return n + (r.result === 'win' ? 1 : 0);
  }, 0);
  const losses = w.games.reduce((n, g) => {
    const side = mine[g.id];
    const r = gradePick(g, w.lines.find((l) => l.gameId === g.id), side ? { userId: myId ?? '', gameId: g.id, side } : undefined, rules);
    return n + (r.result === 'loss' ? 1 : 0);
  }, 0);

  async function pick(g: Game, side: Side) {
    if (!current) return;
    if (mine[g.id] !== side) success();
    queuePick(current.id, g.id, side);
    try {
      await api.savePick(current.id, g.id, side);
      clearPick(current.id, g.id);
    } catch {
      // Stays queued and is sent next time (offline, or the server refused after a lock).
    }
    reloadWeek();
  }

  return (
    <Screen>
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Label>{current.name}</Label>
          <Display size={40}>Week {w.week}</Display>
          <Row gap={6}>
            <Icon name="lock" size={12} color={C.dim} />
            <Text style={styles.sub} numberOfLines={2}>
              {ats ? `Caesars lines locked ${kickoffLabel(w.linesLockedAt ?? w.linesLockAt)} ET` : 'Straight-up: pick the winner'}
              {ats && rules.noPush ? ' · No pushes' : ''}
            </Text>
          </Row>
        </View>
        <Ring value={picked} total={w.games.length} size={70} stroke={7}>
          <Num size={20}>
            {picked}
            <Text style={{ color: C.dim, fontSize: 14 }}>/{w.games.length}</Text>
          </Num>
        </Ring>
      </Row>

      <Row gap={S.sm}>
        <View style={[styles.tally, { backgroundColor: C.winSoft }]}>
          <Num size={20} color={C.win}>
            {wins}
          </Num>
          <Text style={[styles.tallyLabel, { color: C.win }]}>Won</Text>
        </View>
        <View style={[styles.tally, { backgroundColor: C.lossSoft }]}>
          <Num size={20} color={C.loss}>
            {losses}
          </Num>
          <Text style={[styles.tallyLabel, { color: C.loss }]}>Lost</Text>
        </View>
        <View style={[styles.tally, { backgroundColor: C.accentSoft }]}>
          <Num size={20} color={C.accent}>
            {w.games.length - picked}
          </Num>
          <Text style={[styles.tallyLabel, { color: C.accent }]}>To pick</Text>
        </View>
      </Row>

      <Pills
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All games', count: w.games.length },
          { value: 'open', label: 'Open', count: counts.open },
          { value: 'live', label: 'Live', count: counts.live },
          { value: 'final', label: 'Final', count: counts.final },
        ]}
      />

      {groups.map((grp) => (
        <View key={grp.label} style={{ gap: S.sm }}>
          <Label style={{ marginTop: S.sm }}>{grp.label}</Label>
          {grp.games.map((g) => (
            <GameCard
              key={g.id}
              game={g}
              line={w.lines.find((l) => l.gameId === g.id)}
              rules={rules}
              side={mine[g.id]}
              myId={myId}
              locked={!isOpen(g)}
              slates={slates}
              leaguePicks={w.picks.filter((p) => p.userId !== myId)}
              memberCount={w.members.length}
              onPick={(side) => pick(g, side)}
            />
          ))}
        </View>
      ))}
      {!shown.length && <Body style={{ textAlign: 'center', paddingVertical: S.xl }}>No games here right now.</Body>}

      {w.tiebreak && filter === 'all' && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Label color={C.gold}>Tiebreaker</Label>
            <Text style={styles.cardTitle}>
              Total points in{' '}
              {(() => {
                const g = w.games.find((x) => x.id === w.tiebreak!.gameId);
                return g ? `${teamCode(g.awayTeam)} @ ${teamCode(g.homeTeam)}` : 'the last game';
              })()}
            </Text>
            <Text style={styles.sub}>Closest guess wins a tied week.</Text>
          </View>
          <TextInput
            accessibilityLabel="Tiebreaker total points"
            keyboardType="number-pad"
            value={guess}
            onChangeText={(t) => setGuess(t.replace(/\D/g, '').slice(0, 3))}
            onEndEditing={() => guess && api.saveTiebreak(current.id, w.season, w.week, Number(guess)).catch(() => {})}
            onBlur={() => guess && api.saveTiebreak(current.id, w.season, w.week, Number(guess)).catch(() => {})}
            style={styles.guess}
            placeholder="--"
            placeholderTextColor={C.dim}
          />
        </Card>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------- game card

function GameCard({
  game: g,
  line,
  rules,
  side,
  myId,
  locked,
  slates,
  leaguePicks,
  memberCount,
  onPick,
}: {
  game: Game;
  line: LockedLine | undefined;
  rules: LeagueRules;
  side: Side | undefined;
  myId?: string;
  locked: boolean;
  slates: Slate[];
  leaguePicks: { userId: string; gameId: string; side: Side }[];
  memberCount: number;
  onPick: (s: Side) => void;
}) {
  const [open, setOpen] = useState(false);
  const ats = rules.mode === 'ats';
  const spread = line ? leagueSpread(line, rules) : null;
  const noLine = ats && !line;
  const insight = useMemo(() => gameInsight(g, line, slates, rules, leaguePicks), [g, line, slates, rules, leaguePicks]);
  const graded = gradePick(g, line, side ? { userId: myId ?? '', gameId: g.id, side } : undefined, rules);
  const live = g.status === 'live' && side ? liveStatus(g, side, line, rules) : null;
  const top = insight.facts[0];

  const border =
    graded.result === 'win' ? alpha(C.win, 0.55) : graded.result === 'loss' ? alpha(C.loss, 0.45) : live ? alpha(live.state === 'ahead' ? C.win : C.loss, 0.4) : side ? alpha(C.accent, 0.3) : C.lineSoft;

  return (
    <View style={[styles.game, { borderColor: border }]}>
      <Row>
        {g.status === 'live' ? (
          <Row gap={6}>
            <LiveDot />
            <Label color={C.live}>Live</Label>
          </Row>
        ) : g.status === 'final' ? (
          <Label color={C.sub}>Final</Label>
        ) : (
          <Row gap={6}>
            {locked && <Icon name="lock" size={11} color={C.dim} />}
            <Label>{kickoffLabel(g.kickoff)}</Label>
          </Row>
        )}
        {insight.tags.slice(0, 2).map((t) => (
          <Chip key={t} label={t} tone={t === 'Primetime' ? 'gold' : t === 'Division' ? 'info' : 'neutral'} />
        ))}
        <Spacer />
        <Text style={styles.book} numberOfLines={1}>
          {ats && line ? `${BOOKS[line.source] ?? line.source} ${teamCode(g.homeTeam)} ${formatSpread(line.homeSpread)}` : ats ? 'Line pending' : ''}
          {line?.total != null ? ` · O/U ${line.total}` : ''}
        </Text>
      </Row>

      {(['away', 'home'] as const).map((s) => (
        <TeamRow
          key={s}
          team={s === 'home' ? g.homeTeam : g.awayTeam}
          home={s === 'home'}
          form={s === 'home' ? insight.home : insight.away}
          score={s === 'home' ? g.homeScore : g.awayScore}
          otherScore={s === 'home' ? g.awayScore : g.homeScore}
          showScore={g.status !== 'scheduled'}
          spread={ats && spread != null ? spreadFor(s, spread) : null}
          ats={ats}
          chosen={side === s}
          disabled={locked || noLine}
          winProb={insight.winProb ? insight.winProb[s] : null}
          onPress={() => onPick(s)}
        />
      ))}

      {/* Result / status line */}
      {(graded.result !== 'pending' || live || (locked && !side) || top) && (
        <Row gap={8} style={{ marginTop: 2 }}>
          {graded.result !== 'pending' && side ? (
            <Chip
              label={graded.result === 'win' ? `Win +${graded.points}` : graded.result === 'push' ? `Push +${graded.points}` : 'Loss'}
              tone={graded.result === 'win' ? 'win' : graded.result === 'push' ? 'push' : 'loss'}
            />
          ) : live ? (
            <Chip
              label={
                live.state === 'ahead'
                  ? ats
                    ? `Covering by ${live.by}`
                    : `Up ${live.by}`
                  : live.state === 'behind'
                    ? ats
                      ? `Need ${live.by} more`
                      : `Down ${live.by}`
                    : 'On the number'
              }
              tone={live.state === 'ahead' ? 'win' : live.state === 'behind' ? 'loss' : 'push'}
            />
          ) : locked && !side ? (
            <Chip label={rules.missedPick === 'loss' ? 'Missed · counts as a loss' : 'Missed · auto-picked'} tone="loss" />
          ) : null}
          {top && graded.result === 'pending' && !live && (
            <Row gap={6} style={{ flex: 1 }}>
              <Icon name={top.tone === 'cold' ? 'snow' : top.tone === 'hot' ? 'flame' : 'info'} size={14} color={top.tone === 'cold' ? C.info : top.tone === 'hot' ? C.hot : C.sub} />
              <Text style={styles.headline} numberOfLines={2}>
                {top.text}
              </Text>
            </Row>
          )}
          <Spacer />
          <Tap
            onPress={() => {
              tick();
              setOpen(!open);
            }}
            accessibilityLabel={open ? 'Hide insights' : 'Show insights'}
            style={styles.more}>
            <Text style={{ fontFamily: F.semi, fontSize: 12, color: C.accent }}>{open ? 'Less' : 'Insights'}</Text>
            <Icon name={open ? 'chevronUp' : 'chevronDown'} size={13} color={C.accent} />
          </Tap>
        </Row>
      )}

      {open && <InsightPanel g={g} insight={insight} locked={Date.parse(g.kickoff) <= now().getTime()} memberCount={memberCount} ats={ats} />}
    </View>
  );
}

function TeamRow({
  team,
  home,
  form,
  score,
  otherScore,
  showScore,
  spread,
  ats,
  chosen,
  disabled,
  winProb,
  onPress,
}: {
  team: string;
  home: boolean;
  form: TeamForm;
  score?: number;
  otherScore?: number;
  showScore: boolean;
  spread: number | null;
  ats: boolean;
  chosen: boolean;
  disabled: boolean;
  winProb: number | null;
  onPress: () => void;
}) {
  const t = teamInfo(team);
  const leading = score != null && otherScore != null && score > otherScore;
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ selected: chosen, disabled }}
      accessibilityLabel={`${team}${spread != null ? ' ' + formatSpread(spread) : ''}`}
      style={[styles.teamRow, chosen && { backgroundColor: alpha(visibleTeamColor(team), 0.16), borderColor: alpha(visibleTeamColor(team), 0.7) }]}>
      <TeamBadge team={team} size={40} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={styles.market} numberOfLines={1}>
          {home ? '@ ' : ''}
          {t.market}
        </Text>
        <Text style={styles.nickname} numberOfLines={1}>
          {t.nickname}
        </Text>
        <Text style={styles.form} numberOfLines={1}>
          {form.su.w}-{form.su.l}
          {form.su.t ? `-${form.su.t}` : ''} · {record(form.ats)}
          {form.ats.p ? `-${form.ats.p}` : ''} ATS
        </Text>
      </View>
      {showScore && (
        <Num size={30} color={leading ? C.text : C.dim} style={{ minWidth: 36, textAlign: 'right' }}>
          {score ?? '-'}
        </Num>
      )}
      <View style={[styles.pickBtn, chosen && { backgroundColor: C.accent, borderColor: C.accent }, disabled && !chosen && { opacity: 0.45 }]}>
        {chosen && <Icon name="check" size={14} color={C.accentInk} />}
        <Text style={[styles.pickText, chosen && { color: C.accentInk }]}>
          {ats ? (spread != null ? formatSpread(spread) : '--') : winProb != null ? pct(winProb, 0) : 'Pick'}
        </Text>
      </View>
    </Tap>
  );
}

function InsightPanel({ g, insight: i, locked, memberCount, ats }: { g: Game; insight: GameInsight; locked: boolean; memberCount: number; ats: boolean }) {
  const away = teamCode(g.awayTeam);
  const home = teamCode(g.homeTeam);
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.panel}>
      {i.winProb && (
        <View style={{ gap: 6 }}>
          <Row>
            <Label>Win probability</Label>
            <Spacer />
            <Text style={styles.panelMeta}>from Caesars moneyline</Text>
          </Row>
          <Row>
            <Num size={18}>
              {away} {pct(i.winProb.away, 0)}
            </Num>
            <Spacer />
            <Num size={18}>
              {pct(i.winProb.home, 0)} {home}
            </Num>
          </Row>
          <SplitBar left={i.winProb.away} right={i.winProb.home} leftTeam={g.awayTeam} rightTeam={g.homeTeam} />
        </View>
      )}

      {i.projected && (
        <Row style={styles.panelRow}>
          <Label>Projected score</Label>
          <Spacer />
          <Num size={18}>
            {away} {i.projected.away.toFixed(1)} · {home} {i.projected.home.toFixed(1)}
          </Num>
        </Row>
      )}

      <View style={{ gap: 8 }}>
        <Label>Last 5 against the spread</Label>
        {(['away', 'home'] as const).map((s) => {
          const f = s === 'home' ? i.home : i.away;
          const venue = s === 'home' ? f.homeAts : f.awayAts;
          return (
            <Row key={s} gap={S.sm}>
              <TeamBadge team={s === 'home' ? g.homeTeam : g.awayTeam} size={22} />
              <FormDots marks={f.atsResults.slice(-5)} size={18} />
              <Spacer />
              <Text style={styles.panelMeta}>
                {record(venue)} ATS {s === 'home' ? 'at home' : 'on road'}
              </Text>
            </Row>
          );
        })}
      </View>

      {i.facts.length > 0 && (
        <View style={{ gap: 8 }}>
          <Label>Key trends</Label>
          {i.facts.slice(0, 5).map((f) => (
            <Row key={f.text} gap={8} style={{ alignItems: 'flex-start' }}>
              <View style={[styles.factDot, { backgroundColor: f.tone === 'hot' ? C.hot : f.tone === 'cold' ? C.info : C.sub }]} />
              <Text style={styles.fact}>{f.text}</Text>
            </Row>
          ))}
        </View>
      )}

      <View style={{ gap: 6 }}>
        <Row>
          <Label>How your league picked</Label>
          <Spacer />
          {i.split && <Text style={styles.panelMeta}>{memberCount - 1} others</Text>}
        </Row>
        {locked && i.split ? (
          <>
            <Row>
              <Num size={18}>
                {away} {pct(i.split.away, 0)}
              </Num>
              <Spacer />
              <Num size={18}>
                {pct(i.split.home, 0)} {home}
              </Num>
            </Row>
            <SplitBar left={i.split.away} right={i.split.home} leftTeam={g.awayTeam} rightTeam={g.homeTeam} />
          </>
        ) : (
          <Row gap={6}>
            <Icon name="lock" size={12} color={C.dim} />
            <Text style={styles.panelMeta}>Revealed at kickoff, so nobody can copy {ats ? 'picks' : 'winners'}.</Text>
          </Row>
        )}
      </View>
    </Animated.View>
  );
}

const styles = themed(() => ({
  sub: { fontFamily: F.medium, fontSize: 12, color: C.dim, flexShrink: 1 },
  tally: { flex: 1, borderRadius: R.md, paddingVertical: 8, paddingHorizontal: S.md, flexDirection: 'row', alignItems: 'center', gap: 8 },
  tallyLabel: { fontFamily: F.semi, fontSize: 12 },
  cardTitle: { fontFamily: F.bold, fontSize: 15, color: C.text },
  game: { backgroundColor: C.card, borderWidth: 1, borderRadius: R.lg, padding: S.md, gap: S.sm },
  book: { fontFamily: F.medium, fontSize: 11, color: C.dim, flexShrink: 1 },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    padding: S.sm,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: C.bgRaised,
  },
  market: { fontFamily: F.medium, fontSize: 11, color: C.dim },
  nickname: { fontFamily: F.displayHeavy, fontSize: 21, color: C.text, textTransform: 'uppercase', lineHeight: 22 },
  form: { fontFamily: F.medium, fontSize: 11, color: C.dim },
  pickBtn: {
    minWidth: 72,
    height: 42,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: S.sm,
  },
  pickText: { fontFamily: F.display, fontSize: 19, color: C.text },
  headline: { fontFamily: F.medium, fontSize: 12, color: C.sub, flexShrink: 1 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4, paddingHorizontal: 6 },
  panel: { borderTopWidth: 1, borderTopColor: C.lineSoft, paddingTop: S.md, marginTop: 2, gap: S.lg },
  panelRow: { paddingVertical: 2 },
  panelMeta: { fontFamily: F.medium, fontSize: 12, color: C.dim, flexShrink: 1 },
  factDot: { width: 6, height: 6, borderRadius: 3, marginTop: 6 },
  fact: { fontFamily: F.body, fontSize: 13, lineHeight: 19, color: C.text, flex: 1 },
  guess: {
    width: 76,
    height: 52,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: R.md,
    textAlign: 'center',
    fontFamily: F.display,
    fontSize: 26,
    color: C.text,
    backgroundColor: C.bgRaised,
  },
}));
