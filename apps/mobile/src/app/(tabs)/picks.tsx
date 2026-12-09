import {
  favoriteSide,
  formatSpread,
  gameInsight,
  gradePick,
  isPickLocked,
  leagueSpread,
  pickLockTime,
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
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { api, useLoad } from '@/lib/api';
import { now } from '@/lib/clock';
import { dayLabel, kickoffLabel, pct, record, timeLabel } from '@/lib/format';
import { BOOKS, liveStatus } from '@/lib/games';
import { useLeagues } from '@/lib/useLeague';
import { useSeason } from '@/lib/useSeason';
import { useDraft } from '@/store/draft';
import { FormDots, SplitBar } from '@/ui/charts';
import { useWide } from '@/ui/layout';
import { Body, Button, Card, Empty, Chip, Icon, Label, LiveDot, Loading, Num, Row, Screen, Spacer, Tap, TeamBadge, success, tick } from '@/ui/kit';
import { C, F, R, S, alpha, themed } from '@/ui/theme';
import { WeekPicker } from '@/ui/WeekPicker';


export default function Picks() {
  const desktop = useWide();
  const { current } = useLeagues();
  const [weekNo, setWeekNo] = useState<number | undefined>();
  const { me, week: w, slates, loading, reloadWeek } = useSeason(current, weekNo);
  const weeks = useLoad(() => (current ? api.weeks(current.id) : Promise.resolve([])), [current?.id], 'weeks');
  const [thisWeek, setThisWeek] = useState<number>();
  const [clock, setClock] = useState(now);
  // Unsubmitted changes for one league and week, shown on top of what's saved.
  // Once submitted they match what's saved, so nothing reads as changed (and nothing flickers).
  const [edit, setEdit] = useState<{ key: string; picks: Record<string, Side>; guess: string | null }>({ key: '', picks: {}, guess: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // What was just submitted, counted as saved straight away while the week reloads in the background.
  const [justSaved, setJustSaved] = useState<{ key: string; picks: Record<string, Side>; guess: number | null }>({ key: '', picks: {}, guess: null });
  const request = useDraft((s) => s.request);

  useEffect(() => {
    const t = setInterval(() => setClock(now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Remember which week is "this week" (what loads when no week is chosen).
  if (weekNo == null && w && thisWeek !== w.week) setThisWeek(w.week);

  const key = `${current?.id}:${w?.week}`;
  const draft = useMemo(() => (edit.key === key ? edit.picks : {}), [edit, key]);
  const guessDraft = edit.key === key ? edit.guess : null;
  const discard = useCallback(() => {
    setEdit({ key: '', picks: {}, guess: null });
    setError(null);
  }, []);

  // Leaving the screen without submitting puts picks back to what was last submitted.
  useFocusEffect(
    useCallback(
      () => () => {
        discard();
        setNotice(null);
      },
      [discard],
    ),
  );

  const myId = me?.id;
  const saved = useMemo(() => {
    const m: Record<string, Side> = {};
    for (const p of w?.picks ?? []) if (p.userId === myId) m[p.gameId] = p.side;
    return justSaved.key === key ? { ...m, ...justSaved.picks } : m;
  }, [w, myId, justSaved, key]);
  const mine = useMemo(() => ({ ...saved, ...draft }), [saved, draft]);

  const rules = current?.rules;
  const games = w?.games ?? [];
  const isOpen = (g: Game) => !!rules && !isPickLocked(g, games, rules, clock);
  const openGames = games.filter(isOpen);
  const tbGame = w?.tiebreak ? games.find((g) => g.id === w.tiebreak!.gameId) : undefined;
  const tbOpen = !!tbGame && isOpen(tbGame);
  const savedGuess = justSaved.key === key && justSaved.guess != null ? justSaved.guess : w?.tiebreak && myId ? w.tiebreak.guesses[myId] : undefined;
  const guess = guessDraft ?? (savedGuess != null ? String(savedGuess) : '');
  const awaitingLines = rules?.mode === 'ats' && openGames.some((g) => !w?.lines.some((l) => l.gameId === g.id));

  const dirty = Object.entries(draft).some(([id, s]) => saved[id] !== s) || (guessDraft != null && guessDraft !== (savedGuess != null ? String(savedGuess) : ''));
  const complete = !awaitingLines && openGames.every((g) => mine[g.id]) && (!tbOpen || guess !== '');
  const isSubmitted = openGames.every((g) => saved[g.id]) && (!tbOpen || savedGuess != null);

  const submit = useCallback(async () => {
    if (!current || !w || !complete) return false;
    setBusy(true);
    setError(null);
    try {
      const picks: Record<string, Side> = {};
      for (const g of openGames) picks[g.id] = mine[g.id]!;
      const tb = tbOpen ? Number(guess) : null;
      await api.submitPicks(current.id, w.season, w.week, picks, tb);
      success();
      // Show them as submitted right away (one confirmation: the bar below), then refresh quietly.
      setJustSaved({ key, picks, guess: tb });
      setEdit({ key: '', picks: {}, guess: null });
      reloadWeek();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
    // openGames is derived from w/clock/rules, all listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, w, complete, mine, tbOpen, guess, clock, reloadWeek, key]);

  // Let tab presses and week changes ask before throwing changes away.
  const setGuard = useDraft((s) => s.set);
  useEffect(() => {
    setGuard({ dirty, complete, submit, discard });
  }, [dirty, complete, submit, discard, setGuard]);
  useEffect(() => () => setGuard({ dirty: false, submit: null, discard: null }), [setGuard]);

  // Web: warn before closing or reloading the tab with unsubmitted changes.
  useEffect(() => {
    if (Platform.OS !== 'web' || !dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!current || !rules) return <Screen><Body>Join or create a league to make picks.</Body></Screen>;
  const follower = current.myRole === 'follower';

  const header = (
    <View style={{ gap: 4 }}>
      <Label>{current.name}</Label>
      <Row>
        <WeekPicker big weeks={weeks.data ?? []} value={w?.week ?? weekNo} current={thisWeek} onChange={(n) => request(() => setWeekNo(n))} />
        <Spacer />
        {w && !follower && <StatusPill open={openGames.length > 0} submitted={isSubmitted} dirty={dirty} picked={games.some((g) => saved[g.id])} />}
      </Row>
    </View>
  );

  if (!w)
    return (
      <Screen>
        {header}
        {loading ? <Loading label="Loading games" /> : <Empty icon="calendar" title="No games yet" body="This week's NFL games appear here as soon as the schedule syncs. Lines lock Tuesday at 12:00 PM ET." />}
      </Screen>
    );

  const ats = rules.mode === 'ats';
  const nextLock = openGames.map((g) => pickLockTime(g, games, rules)).sort((a, b) => a - b)[0];
  const shown = games;
  const groups: { label: string; games: Game[] }[] = [];
  for (const g of shown) {
    const label = `${dayLabel(g.kickoff)} · ${timeLabel(g.kickoff)}`;
    const last = groups[groups.length - 1];
    if (last?.label === label) last.games.push(g);
    else groups.push({ label, games: [g] });
  }
  const tally = { win: 0, loss: 0, pending: 0 };
  for (const g of games) {
    const side = saved[g.id];
    const r = gradePick(g, w.lines.find((l) => l.gameId === g.id), side ? { userId: myId ?? '', gameId: g.id, side } : undefined, rules, undefined, true, myId ?? '');
    if (r.result === 'win') tally.win++;
    else if (r.result === 'loss') tally.loss++;
    else if (side && r.result === 'pending') tally.pending++;
  }

  const submitBar =
    openGames.length > 0 && !follower ? (
      <SubmitBar
        busy={busy}
        dirty={dirty}
        complete={complete}
        submitted={isSubmitted}
        awaitingLines={awaitingLines}
        linesLockAt={w.linesLockAt}
        tiebreak={tbOpen}
        onSubmit={submit}
        onDiscard={discard}
      />
    ) : null;

  return (
    <Screen wide={desktop}>
      {header}
      <Row gap={6}>
        <Icon name="lock" size={12} color={C.dim} />
        <Text style={styles.sub} numberOfLines={2}>
          {ats ? `Lines locked ${kickoffLabel(w.linesLockedAt ?? w.linesLockAt)} ET` : 'Straight-up: pick the winner'}
          {ats && rules.noPush ? ' · No pushes' : ''}
          {nextLock ? ` · Next pick lock ${kickoffLabel(new Date(nextLock).toISOString())} ET` : ''}
        </Text>
      </Row>

      {tally.win + tally.loss + tally.pending > 0 && (
        <Text style={styles.tallyLine}>
          <Text style={{ color: C.win }}>{tally.win} won</Text>
          {'  ·  '}
          <Text style={{ color: C.loss }}>{tally.loss} lost</Text>
          {'  ·  '}
          <Text style={{ color: C.text }}>{tally.pending} to play</Text>
        </Text>
      )}

      {follower && (
        <Card style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>
          <Icon name="eye" size={16} color={C.sub} />
          <Text style={[styles.sub, { flex: 1 }]}>You follow this league. Members&apos; picks show here once each game locks.</Text>
        </Card>
      )}

      {notice && !dirty && (
        <Row gap={8} style={styles.notice}>
          <Icon name="check" size={15} color={C.win} />
          <Text style={[styles.sub, { color: C.win, flex: 1 }]}>{notice}</Text>
        </Row>
      )}
      {error && <Text style={{ color: C.loss, fontFamily: F.medium }}>{error}</Text>}
      {openGames.length > 0 && !follower && !awaitingLines && (
        <QuickPicks
          onPick={(how) => {
            tick();
            setNotice(null);
            const picks: Record<string, Side> = {};
            for (const g of openGames) {
              const line = w.lines.find((l) => l.gameId === g.id);
              const fav: Side = line ? favoriteSide(line) : 'home';
              picks[g.id] =
                how === 'favorites' ? fav
                : how === 'dogs' ? (fav === 'home' ? 'away' : 'home')
                : how === 'home' ? 'home'
                : how === 'away' ? 'away'
                : Math.random() < 0.5 ? 'home' : 'away';
            }
            setEdit((e) => ({ key, picks: { ...(e.key === key ? e.picks : {}), ...picks }, guess: e.key === key ? e.guess : null }));
          }}
        />
      )}

      {submitBar}

      {desktop ? (
        <View style={styles.cardGrid}>
          {groups.flatMap((grp) => grp.games).map((g) => (
            <View key={g.id} style={styles.cardCell}>
              <GameCard
                game={g}
                line={w.lines.find((l) => l.gameId === g.id)}
                rules={rules}
                side={follower ? undefined : mine[g.id]}
                changed={!!draft[g.id] && draft[g.id] !== saved[g.id]}
                myId={myId}
                locked={!isOpen(g) || follower}
                slates={slates}
                leaguePicks={w.picks.filter((p) => p.userId !== myId)}
                memberCount={w.members.length}
                onPick={(side) => {
                  if (mine[g.id] !== side) tick();
                  setNotice(null);
                  setEdit((e) => (e.key === key ? { ...e, picks: { ...e.picks, [g.id]: side } } : { key, picks: { [g.id]: side }, guess: null }));
                }}
              />
            </View>
          ))}
        </View>
      ) : (
        groups.map((grp) => (
          <View key={grp.label} style={{ gap: S.sm }}>
            <Label style={{ marginTop: S.sm }}>{grp.label}</Label>
            {grp.games.map((g) => (
              <GameCard
                key={g.id}
                game={g}
                line={w.lines.find((l) => l.gameId === g.id)}
                rules={rules}
                side={follower ? undefined : mine[g.id]}
                changed={!!draft[g.id] && draft[g.id] !== saved[g.id]}
                myId={myId}
                locked={!isOpen(g) || follower}
                slates={slates}
                leaguePicks={w.picks.filter((p) => p.userId !== myId)}
                memberCount={w.members.length}
                onPick={(side) => {
                  if (mine[g.id] !== side) tick();
                  setNotice(null);
                  setEdit((e) => (e.key === key ? { ...e, picks: { ...e.picks, [g.id]: side } } : { key, picks: { [g.id]: side }, guess: null }));
                }}
              />
            ))}
          </View>
        ))
      )}
      {!shown.length && <Body style={{ textAlign: 'center', paddingVertical: S.xl }}>No games here right now.</Body>}

      {w.tiebreak && tbGame && !follower && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Label color={C.gold}>Tiebreaker</Label>
            <Text style={styles.cardTitle}>
              Total points in {teamCode(tbGame.awayTeam)} @ {teamCode(tbGame.homeTeam)}
            </Text>
            <Text style={styles.sub}>The week&apos;s last game. Closest guess breaks a tie.</Text>
          </View>
          <TextInput
            accessibilityLabel="Tiebreaker total points"
            keyboardType="number-pad"
            value={guess}
            editable={tbOpen}
            onChangeText={(t) => {
              setNotice(null);
              const v = t.replace(/\D/g, '').slice(0, 3);
              setEdit((e) => (e.key === key ? { ...e, guess: v } : { key, picks: {}, guess: v }));
            }}
            style={[styles.guess, !tbOpen && { opacity: 0.5 }]}
            placeholder="--"
            placeholderTextColor={C.dim}
          />
        </Card>
      )}

      {submitBar}
    </Screen>
  );
}

type Quick = 'favorites' | 'dogs' | 'home' | 'away' | 'random';
const QUICK: { value: Quick; label: string }[] = [
  { value: 'favorites', label: 'Favourites' },
  { value: 'dogs', label: 'Dogs' },
  { value: 'home', label: 'Home' },
  { value: 'away', label: 'Away' },
  { value: 'random', label: 'Random' },
];

/** Fill every open game in one tap. Random reshuffles each time it's pressed. */
function QuickPicks({ onPick }: { onPick: (how: Quick) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick}>
      <Row gap={4}>
        <Icon name="bolt" size={13} color={C.accent} />
        <Text style={styles.quickLabel}>Quick</Text>
      </Row>
      {QUICK.map((q) => (
        <Tap key={q.value} onPress={() => onPick(q.value)} accessibilityLabel={`Quick pick: ${q.label}`} style={styles.quickBtn}>
          {q.value === 'random' && <Icon name="swap" size={12} color={C.text} />}
          <Text style={styles.quickText}>{q.label}</Text>
        </Tap>
      ))}
    </ScrollView>
  );
}

function StatusPill({ open, submitted, dirty, picked }: { open: boolean; submitted: boolean; dirty: boolean; picked: boolean }) {
  const [label, tone, icon] = !open
    ? picked
      ? (['Locked', C.sub, 'lock'] as const)
      : (['Locked', C.dim, 'lock'] as const)
    : dirty
      ? (['Not submitted', C.gold, 'clock'] as const)
      : submitted
        ? (['Submitted', C.win, 'check'] as const)
        : (['Not submitted', C.loss, 'clock'] as const);
  return (
    <View style={[styles.pill, { backgroundColor: alpha(tone, 0.12), borderColor: alpha(tone, 0.35) }]}>
      <Icon name={icon} size={13} color={tone} />
      <Text style={[styles.pillText, { color: tone }]}>{label}</Text>
    </View>
  );
}

function SubmitBar({
  busy,
  dirty,
  complete,
  submitted,
  awaitingLines,
  linesLockAt,
  tiebreak,
  onSubmit,
  onDiscard,
}: {
  busy: boolean;
  dirty: boolean;
  complete: boolean;
  submitted: boolean;
  awaitingLines: boolean;
  linesLockAt: string;
  tiebreak: boolean;
  onSubmit: () => void;
  onDiscard: () => void;
}) {
  if (awaitingLines)
    return (
      <Card style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>
        <Icon name="clock" size={16} color={C.sub} />
        <Text style={[styles.sub, { flex: 1 }]}>Picks open when lines lock {kickoffLabel(linesLockAt)} ET.</Text>
      </Card>
    );
  if (submitted && !dirty)
    return (
      <Row gap={8} style={[styles.submitted]}>
        <Icon name="check" size={16} color={C.win} />
        <Text style={[styles.cardTitle, { color: C.win, flex: 1, fontSize: 14 }]}>Your picks are in</Text>
        <Text style={styles.sub}>Change any game, then submit again</Text>
      </Row>
    );
  return (
    <View style={{ gap: 6 }}>
      <Row gap={S.sm}>
        <View style={{ flex: 1 }}>
          <Button label={busy ? 'Submitting…' : 'Submit picks'} icon="check" disabled={!complete || busy || (!dirty && submitted)} onPress={onSubmit} />
        </View>
        {dirty && <Button label="Discard" kind="secondary" disabled={busy} onPress={onDiscard} />}
      </Row>
      {!complete && (
        <Text style={[styles.sub, { textAlign: 'center' }]}>
          Pick every game{tiebreak ? ' and enter the tiebreaker' : ''} to submit.
        </Text>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- game card

function GameCard({
  game: g,
  line,
  rules,
  side,
  changed,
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
  changed: boolean;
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
  const graded = gradePick(g, line, side ? { userId: myId ?? '', gameId: g.id, side } : undefined, rules, undefined, true, myId ?? '');
  const live = g.status === 'live' && side ? liveStatus(g, side, line, rules) : null;
  const top = insight.facts[0];

  const border =
    graded.result === 'win' ? alpha(C.win, 0.55) : graded.result === 'loss' ? alpha(C.loss, 0.45) : live ? alpha(live.state === 'ahead' ? C.win : C.loss, 0.4) : changed ? alpha(C.gold, 0.7) : side ? alpha(C.accent, 0.3) : C.lineSoft;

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
          other={!!side && side !== s}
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
            <Chip label="Missed · auto-picked" tone="loss" />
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
  other,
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
  /** The other team was picked: shown plain so the pick stands out. */
  other?: boolean;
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
      style={[styles.teamRow, chosen && styles.teamChosen, other && styles.teamOther]}>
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
      <View style={[styles.pickBtn, chosen && { backgroundColor: C.accent, borderColor: C.accent }, other && styles.pickOther, disabled && !chosen && { opacity: 0.45 }]}>
        {chosen && <Icon name="check" size={14} color={C.accentInk} />}
        <Text style={[styles.pickText, chosen && { color: C.accentInk }, other && { color: C.dim }]}>
          {ats ? (spread != null ? formatSpread(spread) : '--') : winProb != null ? pct(winProb, 0) : 'Pick'}
        </Text>
      </View>
    </Tap>
  );
}

function InsightPanel({ g, insight: i, locked, memberCount, ats }: { g: Game; insight: GameInsight; locked: boolean; memberCount: number; ats: boolean }) {
  const desktop = useWide();
  const away = teamCode(g.awayTeam);
  const home = teamCode(g.homeTeam);
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.panel}>
      {i.winProb && (
        <View style={{ gap: 6 }}>
          <Row>
            <Label>Win probability</Label>
            <Spacer />
            <Text style={styles.panelMeta}>from the betting line</Text>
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
        <Row>
          <Label>Last 10 ATS</Label>
          <Spacer />
          <Label>Home / road ATS</Label>
        </Row>
        {(['away', 'home'] as const).map((s) => {
          const f = s === 'home' ? i.home : i.away;
          const venue = s === 'home' ? f.homeAts : f.awayAts;
          return (
            <Row key={s} gap={6} style={{ flexWrap: 'nowrap' }}>
              <TeamBadge team={s === 'home' ? g.homeTeam : g.awayTeam} size={20} />
              <FormDots marks={f.atsResults.slice(-10)} size={desktop ? 18 : 15} gap={desktop ? 4 : 3} />
              <Spacer />
              <Text style={styles.panelMeta} numberOfLines={1}>
                {record(venue)} {s === 'home' ? 'home' : 'road'}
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
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.md, alignItems: 'flex-start' },
  cardCell: { flexBasis: '45%', flexGrow: 1, maxWidth: '49.4%' },
  sub: { fontFamily: F.medium, fontSize: 12, color: C.dim, flexShrink: 1 },
  tally: { flex: 1, borderRadius: R.md, paddingVertical: 8, paddingHorizontal: S.md, flexDirection: 'row', alignItems: 'center', gap: 8 },
  tallyLabel: { fontFamily: F.semi, fontSize: 12 },
  tallyLine: { fontFamily: F.bold, fontSize: 13, color: C.dim },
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
  // Picked: accent outline and tint (not the team colour, which can match the other team's).
  teamChosen: { backgroundColor: C.accentSoft, borderColor: C.accent, borderWidth: 2 },
  teamOther: { backgroundColor: 'transparent', opacity: 0.5 },
  pickOther: { backgroundColor: 'transparent', borderColor: C.lineSoft },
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
  quick: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quickLabel: { fontFamily: F.bold, fontSize: 13, color: C.text },
  quickBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 11, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.bgRaised },
  quickText: { fontFamily: F.semi, fontSize: 13, color: C.text },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 10, borderRadius: R.pill, borderWidth: 1 },
  pillText: { fontFamily: F.semi, fontSize: 12 },
  notice: { backgroundColor: C.winSoft, borderRadius: R.md, padding: S.md },
  submitted: { backgroundColor: C.winSoft, borderRadius: R.md, padding: S.md, flexWrap: 'wrap' },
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
