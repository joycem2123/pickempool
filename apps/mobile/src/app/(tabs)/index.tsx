import { isPickLocked, pickLockTime, teamCode, teamInfo, type Badge } from '@pickpool/engine';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { api } from '@/lib/api';
import { now } from '@/lib/clock';
import { countdown, kickoffLabel, pct, record } from '@/lib/format';
import { liveStatus } from '@/lib/games';
import type { League } from '@/lib/model';
import { useLeagues } from '@/lib/useLeague';
import { useSeason } from '@/lib/useSeason';
import { useApp } from '@/store/app';
import { RankLine, WeeklyBars } from '@/ui/charts';
import { useWide } from '@/ui/layout';
import { LeagueSelect } from '@/ui/LeagueSelect';
import { BRAND, Lockup } from '@/ui/Logo';
import { MyInvites } from '@/ui/MyInvites';
import {
  Avatar,
  Body,
  Button,
  Card,
  Chip,
  Display,
  Icon,
  Label,
  LiveDot,
  Loading,
  Num,
  Row,
  Screen,
  SectionTitle,
  Spacer,
  Stat,
  Tap,
  TeamBadge,
  type IconName,
} from '@/ui/kit';
import { C, F, R, S, alpha, inkOn, themed } from '@/ui/theme';

export default function Home() {
  const { list, current, setLeague, loading: leaguesLoading } = useLeagues();
  const { me, week: w, stats, loading } = useSeason(current);
  const favorite = useApp((st) => st.favoriteTeam);
  const desktop = useWide();
  const [clock, setClock] = useState(now);
  useEffect(() => {
    const t = setInterval(() => setClock(now()), 30000);
    return () => clearInterval(t);
  }, []);

  if (leaguesLoading) return <Screen><Loading /></Screen>;

  const myPicks = new Map((w?.picks ?? []).filter((p) => p.userId === me?.id).map((p) => [p.gameId, p.side]));
  const weekGames = w?.games ?? [];
  const open = current ? weekGames.filter((g) => !isPickLocked(g, weekGames, current.rules, clock)) : [];
  const tbOpen = !!w?.tiebreak && open.some((g) => g.id === w.tiebreak!.gameId);
  const follower = current?.myRole === 'follower';
  // All or nothing: either every open game (and the tiebreaker) is submitted, or the picks aren't in.
  const submitted = open.every((g) => myPicks.has(g.id)) && (!tbOpen || (me != null && w?.tiebreak?.guesses[me.id] != null));
  const nextLock = current ? open.map((g) => pickLockTime(g, weekGames, current.rules)).sort((a, b) => a - b)[0] : undefined;
  const live = (w?.games ?? []).filter((g) => g.status === 'live' && myPicks.has(g.id));

  return (
    <Screen
      wide
      banner={
        <View style={styles.bar}>
          <Tap onPress={() => router.push('/team')} accessibilityLabel="Choose your team" style={styles.barSide}>
            <Avatar name={me?.name ?? '?'} size={36} ring={BRAND.lace} color={favorite ? teamInfo(favorite).color : undefined} />
          </Tap>
          <View accessibilityRole="image" accessibilityLabel="Laces Out">
            <Lockup size={26} />
          </View>
          <View style={[styles.barSide, { alignItems: 'flex-end' }]}>
            <Tap onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={styles.gear}>
              <Icon name="gear" color={BRAND.lace} size={20} />
            </Tap>
          </View>
        </View>
      }>
      {desktop ? (
        <View style={styles.columns}>
          <View style={styles.mainCol}>
          {current && loading && !w && <Loading />}

          {current && w && (
            <LinearGradient colors={[C.heroFrom, C.heroTo, C.card]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { borderColor: alpha(C.accent, 0.22) }]}>
              <Row gap={S.lg} style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Label color={C.accent}>
                    Week {w.week} · {w.season}
                  </Label>
                  <Display size={38}>{follower ? 'Following' : !open.length ? 'Picks locked' : submitted ? 'Picks submitted' : 'Picks not submitted'}</Display>
                  {nextLock && !follower ? (
                    <Row gap={6}>
                      <Icon name="clock" color={C.sub} size={14} />
                      <Text style={styles.heroSub}>
                        {submitted ? 'You can still change them. ' : ''}Picks lock in{' '}
                        <Text style={{ color: C.text, fontFamily: F.bold }}>{countdown(nextLock - clock.getTime())}</Text>
                      </Text>
                    </Row>
                  ) : (
                    <Text style={styles.heroSub}>
                      {open[0] ? `Next kickoff ${kickoffLabel(open[0].kickoff)} ET` : 'Every game has kicked off. Follow along live.'}
                    </Text>
                  )}
                </View>
                <View style={[styles.heroBadge, { backgroundColor: alpha(submitted || !open.length ? C.win : C.loss, 0.14) }]}>
                  <Icon name={!open.length ? 'lock' : submitted ? 'check' : 'clock'} size={34} color={submitted || !open.length ? C.win : C.loss} />
                </View>
              </Row>
              <Button label={open.length && !submitted && !follower ? 'Make your picks' : 'See your picks'} icon={open.length && !submitted && !follower ? 'bolt' : 'check'} onPress={() => router.push('/picks')} />
            </LinearGradient>
          )}

          {current && w && live.length > 0 && (
            <>
              <SectionTitle title="Live now" action="All games" onAction={() => router.push('/picks')} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
                {live.map((g) => {
                  const side = myPicks.get(g.id)!;
                  const st = liveStatus(g, side, w.lines.find((l) => l.gameId === g.id), current.rules);
                  const tone = st?.state === 'ahead' ? C.win : st?.state === 'behind' ? C.loss : C.push;
                  const team = side === 'home' ? g.homeTeam : g.awayTeam;
                  return (
                    <Tap key={g.id} onPress={() => router.push('/picks')} style={[styles.liveCard, { borderColor: tone }]}>
                      <Row gap={6}>
                        <LiveDot />
                        <Label color={C.live}>Live</Label>
                      </Row>
                      {(['away', 'home'] as const).map((s) => {
                        const t = s === 'home' ? g.homeTeam : g.awayTeam;
                        return (
                          <Row key={s} gap={8}>
                            <TeamBadge team={t} size={22} />
                            <Text style={[styles.liveTeam, s === side && { color: C.text }]}>{teamCode(t)}</Text>
                            <Spacer />
                            <Num size={20} color={s === side ? C.text : C.sub}>
                              {s === 'home' ? g.homeScore : g.awayScore}
                            </Num>
                          </Row>
                        );
                      })}
                      <Text style={{ fontFamily: F.semi, fontSize: 12, color: tone }} numberOfLines={1}>
                        {teamInfo(team).nickname}{' '}
                        {st?.state === 'ahead'
                          ? current.rules.mode === 'ats'
                            ? `covering by ${st.by}`
                            : `up ${st.by}`
                          : st?.state === 'behind'
                            ? current.rules.mode === 'ats'
                              ? `need ${st.by} more`
                              : `down ${st.by}`
                            : 'right on the number'}
                      </Text>
                    </Tap>
                  );
                })}
              </ScrollView>
            </>
          )}

            {current && stats && (
              <Season
                slot="main"
                stats={stats}
                memberCount={w?.members.length ?? current.memberCount}
                league={current}
                currentWeek={w?.week}
              />
            )}
          </View>
          <View style={styles.sideCol}>
          {api.demo && <Chip label="Demo data" tone="gold" />}
          <MyInvites />
          {!current && <NoLeague />}

          {!favorite && (
            <Tap onPress={() => router.push('/team')} haptic style={styles.teamPrompt}>
              <View style={{ flexDirection: 'row' }}>
                {['KC', 'PHI', 'DET'].map((t, i) => (
                  <View key={t} style={{ marginLeft: i ? -8 : 0, transform: [{ rotate: `${(i - 1) * 8}deg` }] }}>
                    <TeamBadge team={t} size={32} />
                  </View>
                ))}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Pick your team</Text>
                <Text style={styles.insightText}>Their colours become your app’s colours.</Text>
              </View>
              <Icon name="chevronRight" color={C.dim} />
            </Tap>
          )}

          {current && <LeagueSelect list={list} current={current} onChange={setLeague} />}
            {current && stats && (
              <Season
                slot="side"
                stats={stats}
                memberCount={w?.members.length ?? current.memberCount}
                league={current}
                currentWeek={w?.week}
              />
            )}
          </View>
        </View>
      ) : (
        <>
          {api.demo && <Chip label="Demo data" tone="gold" />}
          <MyInvites />
          {!current && <NoLeague />}

          {!favorite && (
            <Tap onPress={() => router.push('/team')} haptic style={styles.teamPrompt}>
              <View style={{ flexDirection: 'row' }}>
                {['KC', 'PHI', 'DET'].map((t, i) => (
                  <View key={t} style={{ marginLeft: i ? -8 : 0, transform: [{ rotate: `${(i - 1) * 8}deg` }] }}>
                    <TeamBadge team={t} size={32} />
                  </View>
                ))}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Pick your team</Text>
                <Text style={styles.insightText}>Their colours become your app’s colours.</Text>
              </View>
              <Icon name="chevronRight" color={C.dim} />
            </Tap>
          )}

          {current && <LeagueSelect list={list} current={current} onChange={setLeague} />}
          {current && loading && !w && <Loading />}

          {current && w && (
            <LinearGradient colors={[C.heroFrom, C.heroTo, C.card]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { borderColor: alpha(C.accent, 0.22) }]}>
              <Row gap={S.lg} style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Label color={C.accent}>
                    Week {w.week} · {w.season}
                  </Label>
                  <Display size={38}>{follower ? 'Following' : !open.length ? 'Picks locked' : submitted ? 'Picks submitted' : 'Picks not submitted'}</Display>
                  {nextLock && !follower ? (
                    <Row gap={6}>
                      <Icon name="clock" color={C.sub} size={14} />
                      <Text style={styles.heroSub}>
                        {submitted ? 'You can still change them. ' : ''}Picks lock in{' '}
                        <Text style={{ color: C.text, fontFamily: F.bold }}>{countdown(nextLock - clock.getTime())}</Text>
                      </Text>
                    </Row>
                  ) : (
                    <Text style={styles.heroSub}>
                      {open[0] ? `Next kickoff ${kickoffLabel(open[0].kickoff)} ET` : 'Every game has kicked off. Follow along live.'}
                    </Text>
                  )}
                </View>
                <View style={[styles.heroBadge, { backgroundColor: alpha(submitted || !open.length ? C.win : C.loss, 0.14) }]}>
                  <Icon name={!open.length ? 'lock' : submitted ? 'check' : 'clock'} size={34} color={submitted || !open.length ? C.win : C.loss} />
                </View>
              </Row>
              <Button label={open.length && !submitted && !follower ? 'Make your picks' : 'See your picks'} icon={open.length && !submitted && !follower ? 'bolt' : 'check'} onPress={() => router.push('/picks')} />
            </LinearGradient>
          )}

          {current && w && live.length > 0 && (
            <>
              <SectionTitle title="Live now" action="All games" onAction={() => router.push('/picks')} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
                {live.map((g) => {
                  const side = myPicks.get(g.id)!;
                  const st = liveStatus(g, side, w.lines.find((l) => l.gameId === g.id), current.rules);
                  const tone = st?.state === 'ahead' ? C.win : st?.state === 'behind' ? C.loss : C.push;
                  const team = side === 'home' ? g.homeTeam : g.awayTeam;
                  return (
                    <Tap key={g.id} onPress={() => router.push('/picks')} style={[styles.liveCard, { borderColor: tone }]}>
                      <Row gap={6}>
                        <LiveDot />
                        <Label color={C.live}>Live</Label>
                      </Row>
                      {(['away', 'home'] as const).map((s) => {
                        const t = s === 'home' ? g.homeTeam : g.awayTeam;
                        return (
                          <Row key={s} gap={8}>
                            <TeamBadge team={t} size={22} />
                            <Text style={[styles.liveTeam, s === side && { color: C.text }]}>{teamCode(t)}</Text>
                            <Spacer />
                            <Num size={20} color={s === side ? C.text : C.sub}>
                              {s === 'home' ? g.homeScore : g.awayScore}
                            </Num>
                          </Row>
                        );
                      })}
                      <Text style={{ fontFamily: F.semi, fontSize: 12, color: tone }} numberOfLines={1}>
                        {teamInfo(team).nickname}{' '}
                        {st?.state === 'ahead'
                          ? current.rules.mode === 'ats'
                            ? `covering by ${st.by}`
                            : `up ${st.by}`
                          : st?.state === 'behind'
                            ? current.rules.mode === 'ats'
                              ? `need ${st.by} more`
                              : `down ${st.by}`
                            : 'right on the number'}
                      </Text>
                    </Tap>
                  );
                })}
              </ScrollView>
            </>
          )}

          {current && stats && <Season stats={stats} memberCount={w?.members.length ?? current.memberCount} league={current} currentWeek={w?.week} />}
        </>
      )}

    </Screen>
  );
}

function NoLeague() {
  return (
    <LinearGradient colors={[C.heroFrom, C.heroTo, C.card]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { borderColor: alpha(C.accent, 0.22), paddingVertical: S.xxl }]}>
      <View style={{ alignItems: 'center', gap: S.sm }}>
        <View style={styles.noLeagueIcon}>
          <Icon name="trophy" color={C.accent} size={32} />
        </View>
        <Display size={34} style={{ textAlign: 'center' }}>
          Get in the game
        </Display>
        <Body style={{ textAlign: 'center' }}>Start a pool for your group, or join one with a code or invite link from your commissioner. Free to play.</Body>
      </View>
      <Button label="Create a league" icon="plus" onPress={() => router.push('/new-league')} />
      <Button label="Join with code" icon="link" kind="secondary" onPress={() => router.push('/join-league')} />
    </LinearGradient>
  );
}

type Stats = NonNullable<ReturnType<typeof useSeason>['stats']>;

const BADGES: { id: Badge['id']; label: string; how: string; icon: IconName }[] = [
  { id: 'week-winner', label: 'Week winner', how: 'Win a week in your league', icon: 'trophy' },
  { id: 'hot-streak', label: 'On fire', how: 'Finish top 3 two weeks in a row', icon: 'flame' },
  { id: 'underdog-hunter', label: 'Underdog hunter', how: 'Hit 58%+ with underdogs', icon: 'target' },
  { id: 'contrarian', label: 'Contrarian', how: 'Win 55%+ going against the league', icon: 'swap' },
  { id: 'sharp', label: 'Sharp', how: 'Hit 57%+ over 40 picks', icon: 'bolt' },
  { id: 'iron-man', label: 'Iron man', how: 'Never miss a pick', icon: 'shield' },
  { id: 'perfect-week', label: 'Perfect week', how: 'Go a whole week without a loss', icon: 'star' },
];

function Season({
  stats: s,
  memberCount,
  league,
  currentWeek,
  slot,
}: {
  stats: Stats;
  memberCount: number;
  league: League;
  currentWeek?: number;
  /** On the website the season splits: numbers and chart in the main column, edge and badges at the side */
  slot?: 'main' | 'side';
}) {
  const ats = league.rules.mode === 'ats';
  const edge = s.winPct - s.leagueWinPct;
  const insights: { icon: IconName; color: string; title: string; text: string; team?: string }[] = [];
  if (s.bestTeam)
    insights.push({
      icon: 'flame',
      color: C.win,
      team: s.bestTeam.team,
      title: `Your lucky team: ${teamInfo(s.bestTeam.team).nickname}`,
      text: `You're ${record(s.bestTeam)} when you pick them. Trust it.`,
    });
  if (s.worstTeam)
    insights.push({
      icon: 'snow',
      color: C.loss,
      team: s.worstTeam.team,
      title: `Your kryptonite: ${teamInfo(s.worstTeam.team).nickname}`,
      text: `Just ${record(s.worstTeam)} picking them. Consider fading.`,
    });
  const fav = s.favorite.w + s.favorite.l ? s.favorite.w / (s.favorite.w + s.favorite.l) : 0;
  const dog = s.underdog.w + s.underdog.l ? s.underdog.w / (s.underdog.w + s.underdog.l) : 0;
  if (s.favorite.w + s.favorite.l + s.underdog.w + s.underdog.l >= 10)
    insights.push({
      icon: 'target',
      color: C.info,
      title: fav >= dog ? 'You read favorites best' : 'You have a nose for underdogs',
      text: `${record(s.favorite)} with favorites (${pct(fav, 0)}) · ${record(s.underdog)} with dogs (${pct(dog, 0)})`,
    });
  if (s.contrarian.w + s.contrarian.l >= 6) {
    const c = s.contrarian.w / (s.contrarian.w + s.contrarian.l);
    insights.push({
      icon: 'swap',
      color: c >= 0.5 ? C.win : C.push,
      title: c >= 0.5 ? 'Fading the crowd pays off' : 'The crowd has been right',
      text: `${record(s.contrarian)} when you go against most of the league.`,
    });
  }
  const home = s.home.w + s.home.l ? s.home.w / (s.home.w + s.home.l) : 0;
  const away = s.away.w + s.away.l ? s.away.w / (s.away.w + s.away.l) : 0;
  if (Math.abs(home - away) >= 0.05 && s.home.w + s.home.l >= 10)
    insights.push({
      icon: 'chart',
      color: C.gold,
      title: home > away ? 'Home cooking' : 'Road warrior',
      text: `${record(s.home)} picking home teams · ${record(s.away)} picking road teams`,
    });

  const earned = new Set(s.badges.map((b) => b.id));
  // The chart shows finished weeks; this week is still being played.
  const weekly = s.weekly.filter((x) => x.week !== currentWeek);
  const lastWeek = weekly[weekly.length - 1];

  const showMain = slot !== 'side';
  const showSide = slot !== 'main';
  return (
    <>
      {showMain && (
        <>
      <SectionTitle title="Your season" action="Standings" onAction={() => router.push('/standings')} />
      <View style={styles.grid}>
        <Stat
          label="League rank"
          value={s.rankLabel ? `#${s.rankLabel}` : '-'}
          tone={C.accent}
          sub={
            <Row gap={4}>
              {s.rankChange !== 0 && <Icon name={s.rankChange > 0 ? 'arrowUp' : 'arrowDown'} size={12} color={s.rankChange > 0 ? C.win : C.loss} />}
              <Text style={{ fontFamily: F.medium, fontSize: 12, color: s.rankChange > 0 ? C.win : s.rankChange < 0 ? C.loss : C.dim }}>
                {s.rankChange === 0 ? `of ${memberCount}` : `${Math.abs(s.rankChange)} this week · of ${memberCount}`}
              </Text>
            </Row>
          }
        />
        <Stat label={ats ? 'Record ATS' : 'Record'} value={`${s.wins}-${s.losses}${s.pushes ? `-${s.pushes}` : ''}`} sub={`${s.points} points`} />
        <Stat
          label="Win rate"
          value={pct(s.winPct)}
          sub={
            <Text style={{ fontFamily: F.medium, fontSize: 12, color: edge >= 0 ? C.win : C.loss }}>
              {edge >= 0 ? '+' : ''}
              {(edge * 100).toFixed(1)} vs league avg
            </Text>
          }
        />
        <Stat label="Points back" value={s.pointsBack ? String(s.pointsBack) : 'Leader'} tone={s.pointsBack ? C.text : C.gold} sub={s.weeksWon ? `${s.weeksWon} weekly win${s.weeksWon > 1 ? 's' : ''}` : 'No weekly wins yet'} />
      </View>

      <Card>
        <Row>
          <View style={{ flex: 1 }}>
            <Label>Weekly points</Label>
            <Text style={styles.cardTitle}>
              {lastWeek ? `Week ${lastWeek.week}: ${lastWeek.points} pts` : 'No weeks yet'}
              {lastWeek ? <Text style={{ color: C.dim, fontFamily: F.medium }}> · league avg {lastWeek.leagueAvg.toFixed(1)}</Text> : null}
            </Text>
          </View>
          <RankLine ranks={s.rankHistory} size={memberCount} width={90} height={36} />
        </Row>
        <WeeklyBars data={weekly} />
        <Row gap={S.lg}>
          <Row gap={6}>
            <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: C.accent }} />
            <Text style={styles.legend}>Your points</Text>
          </Row>
          <Row gap={6}>
            <View style={{ width: 12, height: 2, backgroundColor: C.avgLine }} />
            <Text style={styles.legend}>League average</Text>
          </Row>
          <Spacer />
          <Text style={styles.legend}>Line: your rank</Text>
        </Row>
      </Card>
        </>
      )}

      {showSide && insights.length > 0 && (
        <>
          <SectionTitle title="Your edge" />
          {insights.map((i) => (
            <Card key={i.title} style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
              {i.team ? (
                <TeamBadge team={i.team} size={42} />
              ) : (
                <View style={[styles.insightIcon, { backgroundColor: `${i.color}22` }]}>
                  <Icon name={i.icon} color={i.color} size={20} />
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cardTitle}>{i.title}</Text>
                <Text style={styles.insightText}>{i.text}</Text>
              </View>
            </Card>
          ))}
        </>
      )}

      {showSide && (
        <>
      <SectionTitle title="Badges" />
      <ScrollView
        horizontal={!slot}
        scrollEnabled={!slot}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={slot ? styles.badgeGrid : { gap: S.sm }}>
        {BADGES.map((b) => {
          const got = earned.has(b.id);
          const detail = s.badges.find((x) => x.id === b.id)?.detail;
          return (
            <View key={b.id} style={[styles.badge, got && { borderColor: alpha(C.gold, 0.5), backgroundColor: C.goldSoft }]}>
              <View style={[styles.badgeIcon, { backgroundColor: got ? C.gold : C.cardHi }]}>
                <Icon name={b.icon} color={got ? inkOn(C.gold) : C.dim} size={20} />
              </View>
              <Text style={[styles.badgeLabel, !got && { color: C.sub }]}>{b.label}</Text>
              <Text style={styles.badgeHow} numberOfLines={2}>
                {got ? detail : b.how}
              </Text>
            </View>
          );
        })}
      </ScrollView>
        </>
      )}
    </>
  );
}

const styles = themed(() => ({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  barSide: { flex: 1, minWidth: 0 },
  gear: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  teamPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.line,
    borderRadius: R.lg,
    padding: S.md,
  },
  switcher: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderRadius: R.pill,
    paddingHorizontal: S.md,
    paddingVertical: 10,
  },
  switcherText: { fontFamily: F.semi, fontSize: 14, color: C.text, flexShrink: 1 },
  hero: { borderRadius: R.xl, padding: S.xl, gap: S.lg, borderWidth: 1 },
  heroSub: { fontFamily: F.medium, fontSize: 13, color: C.sub, flexShrink: 1 },
  noLeagueIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  heroBadge: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  liveCard: { width: 168, backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, padding: S.md, gap: 8 },
  liveTeam: { fontFamily: F.bold, fontSize: 14, color: C.sub },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  columns: { flexDirection: 'row', gap: S.xl, alignItems: 'flex-start' },
  mainCol: { flex: 1, minWidth: 0, gap: S.lg },
  sideCol: { width: 360, gap: S.md },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  cardTitle: { fontFamily: F.bold, fontSize: 15, color: C.text },
  legend: { fontFamily: F.medium, fontSize: 11, color: C.dim },
  insightIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  insightText: { fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.sub },
  badge: { width: 132, backgroundColor: C.card, borderWidth: 1, borderColor: C.lineSoft, borderRadius: R.lg, padding: S.md, gap: 6 },
  badgeIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  badgeLabel: { fontFamily: F.bold, fontSize: 13, color: C.text },
  badgeHow: { fontFamily: F.body, fontSize: 11, lineHeight: 15, color: C.dim },
  league: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderRadius: R.lg,
    padding: S.md,
  },
  leagueIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  leagueName: { fontFamily: F.bold, fontSize: 15, color: C.text },
  leagueMeta: { fontFamily: F.medium, fontSize: 12, color: C.dim },
}));
