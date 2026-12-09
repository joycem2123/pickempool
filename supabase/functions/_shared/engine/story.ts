// Facts for the weekly and season-to-date league stories, and a plain template story
// built from them. The Edge Function hands the same facts to Claude to write the
// published story; the template is what the app shows when that isn't available.
import { coverFor } from './grade.ts';
import { leagueSpread, formatSpread } from './lines.ts';
import { seasonStandings, weeklyStandings, type SeasonRow, type StandingRow } from './standings.ts';
import { teamCode } from './teams.ts';
import type { AutoPick, Game, LeagueRules, LockedLine, Pick } from './types.ts';
import { tiebreakGame } from './week.ts';

export interface StoryWeekInput {
  week: number;
  games: Game[];
  lines: LockedLine[];
  picks: Pick[];
  memberIds: string[];
  tiebreak?: { gameId: string; guesses: Record<string, number> };
  autoPicks?: Record<string, AutoPick>;
}

export interface StoryInput {
  rules: LeagueRules;
  /** Member id → display name. */
  names: Record<string, string>;
  /** The weeks that count for the league, any order. */
  weeks: StoryWeekInput[];
}

export interface Story {
  headline: string;
  body: string;
}

export interface PlayerLine {
  rank: string;
  name: string;
  record: string;
  points: number;
}

export interface GameNote {
  /** "BUF 27 @ KC 24" */
  matchup: string;
  away: string;
  home: string;
  /** The playing line, e.g. "KC -3.5" (null in straight-up leagues). */
  line: string | null;
  /** Team that covered (or won straight-up), or "push". */
  result: string;
  /** Share of the league's picks on that game that were right, 0–100. */
  pickedRight: number;
  /** Members who were right when few were (at most 2 and at most a quarter of picks). */
  loneWolves: string[];
}

export interface WeekFacts {
  kind: 'week';
  week: number;
  mode: 'against the spread' | 'straight-up';
  final: boolean;
  players: number;
  gamesFinal: number;
  gamesTotal: number;
  /** Rank 1 (shared when the tiebreakers can't separate them). */
  winners: PlayerLine[];
  decidedBy: 'points' | 'tiebreaker' | 'shared';
  tiebreak: { game: string; actualTotal: number; winnerGuess: number | null; runnerUp: string | null; runnerUpGuess: number | null } | null;
  top: PlayerLine[];
  last: PlayerLine[];
  perfect: string[];
  averageWins: number;
  upsets: GameNote[];
  lock: GameNote | null;
  autoPicked: string[];
  season: {
    leader: string;
    leaderPoints: number;
    leaderChanged: boolean;
    previousLeader: string | null;
    climber: { name: string; from: number; to: number } | null;
    faller: { name: string; from: number; to: number } | null;
  } | null;
}

export interface SeasonFacts {
  kind: 'season';
  throughWeek: number;
  weeksPlayed: number;
  mode: 'against the spread' | 'straight-up';
  players: number;
  top: (PlayerLine & { weeksWon: number; back: number })[];
  bottom: PlayerLine[];
  mostWeeksWon: { names: string[]; count: number } | null;
  bestWeek: { names: string[]; week: number; record: string } | null;
  hottest: { name: string; record: string; weeks: number } | null;
  coldest: { name: string; record: string; weeks: number } | null;
  climber: { name: string; from: number; to: number; weeks: number } | null;
  leaderWeeksOnTop: number;
}

const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0);
const isFinalWeek = (w: StoryWeekInput) => w.games.length > 0 && w.games.every((g) => g.status === 'final');

function weekRows(w: StoryWeekInput, rules: LeagueRules): StandingRow[] {
  return weeklyStandings({ memberIds: w.memberIds, games: w.games, lines: w.lines, picks: w.picks, rules, tiebreak: w.tiebreak, autoPicks: w.autoPicks });
}

function recordOf(r: { wins: number; losses: number; pushes: number }, rules: LeagueRules) {
  return rules.noPush || rules.mode === 'su' || !r.pushes ? `${r.wins}-${r.losses}` : `${r.wins}-${r.losses}-${r.pushes}`;
}

function nameFor(input: StoryInput, id: string) {
  return input.names[id] ?? 'A player';
}

function playerLine(input: StoryInput, r: StandingRow | SeasonRow): PlayerLine {
  return { rank: r.rankLabel, name: nameFor(input, r.userId), record: recordOf(r, input.rules), points: r.points };
}

function sorted(input: StoryInput) {
  return [...input.weeks].sort((a, b) => a.week - b.week);
}

/** Season standings through each week, from the counted weeks up to `through`. */
function seasonThrough(input: StoryInput, through: number) {
  const per = sorted(input)
    .filter((w) => w.week <= through)
    .map((w) => ({ week: w.week, rows: weekRows(w, input.rules) }));
  return { per, rows: seasonStandings(per, input.rules) };
}

function gameNote(g: Game, line: LockedLine | undefined, picks: Pick[], input: StoryInput): GameNote | null {
  const cover = coverFor(g, line, input.rules);
  if (!cover) return null;
  const home = teamCode(g.homeTeam);
  const away = teamCode(g.awayTeam);
  let lineText: string | null = null;
  if (input.rules.mode === 'ats' && line) {
    const spread = leagueSpread(line, input.rules);
    lineText = spread <= 0 ? `${home} ${formatSpread(spread)}` : `${away} ${formatSpread(-spread)}`;
  }
  const onGame = picks.filter((p) => p.gameId === g.id);
  const right = cover === 'push' ? [] : onGame.filter((p) => p.side === cover);
  const lone = right.length > 0 && right.length <= 2 && right.length / Math.max(1, onGame.length) <= 0.25;
  return {
    matchup: `${away} ${g.awayScore} @ ${home} ${g.homeScore}`,
    away,
    home,
    line: lineText,
    result: cover === 'push' ? 'push' : cover === 'home' ? home : away,
    pickedRight: pct(right.length, onGame.length),
    loneWolves: lone ? right.map((p) => nameFor(input, p.userId)) : [],
  };
}

export function weekStoryFacts(input: StoryInput, weekNo: number): WeekFacts | null {
  const w = input.weeks.find((x) => x.week === weekNo);
  if (!w || !w.games.length) return null;
  const { rules } = input;
  const rows = weekRows(w, rules);
  if (!rows.length) return null;
  const final = isFinalWeek(w);
  // Nothing to tell until a game has been graded.
  if (!w.games.some((g) => g.status === 'final')) return null;
  const lines = new Map(w.lines.map((l) => [l.gameId, l]));
  const notes = w.games
    .map((g) => gameNote(g, lines.get(g.id), w.picks, input))
    .filter((n): n is GameNote => n != null);

  const winners = rows.filter((r) => r.rank === 1);
  const topPoints = rows[0]!.points;
  const tiedOnPoints = rows.filter((r) => r.points === topPoints);
  const decidedBy = winners.length > 1 ? 'shared' : tiedOnPoints.length > 1 ? 'tiebreaker' : 'points';

  let tiebreak: WeekFacts['tiebreak'] = null;
  const tg = tiebreakGame(w.games);
  if (tg && tg.status === 'final' && tg.homeScore != null && tg.awayScore != null && w.tiebreak) {
    const runnerUp = decidedBy === 'tiebreaker' ? tiedOnPoints.find((r) => r.rank !== 1) : undefined;
    tiebreak = {
      game: `${teamCode(tg.awayTeam)} @ ${teamCode(tg.homeTeam)}`,
      actualTotal: tg.homeScore + tg.awayScore,
      winnerGuess: w.tiebreak.guesses[winners[0]!.userId] ?? null,
      runnerUp: runnerUp ? nameFor(input, runnerUp.userId) : null,
      runnerUpGuess: runnerUp ? (w.tiebreak.guesses[runnerUp.userId] ?? null) : null,
    };
  }

  const lastRank = rows[rows.length - 1]!.rank;
  const graded = notes.length;
  let season: WeekFacts['season'] = null;
  if (final) {
    const after = seasonThrough(input, weekNo).rows;
    const before = seasonThrough(input, weekNo - 1).rows;
    const rankBefore = new Map(before.map((r) => [r.userId, r.rank]));
    const moves = after
      .filter((r) => rankBefore.has(r.userId))
      .map((r) => ({ name: nameFor(input, r.userId), from: rankBefore.get(r.userId)!, to: r.rank }));
    const up = [...moves].sort((a, b) => b.from - b.to - (a.from - a.to))[0];
    const down = [...moves].sort((a, b) => a.from - a.to - (b.from - b.to))[0];
    const leader = after[0];
    const prevLeader = before.find((r) => r.rank === 1);
    if (leader) {
      season = {
        leader: after.filter((r) => r.rank === 1).map((r) => nameFor(input, r.userId)).join(' and '),
        leaderPoints: leader.points,
        leaderChanged: !!prevLeader && !after.some((r) => r.rank === 1 && r.userId === prevLeader.userId),
        previousLeader: prevLeader ? nameFor(input, prevLeader.userId) : null,
        climber: up && up.from - up.to >= 2 ? up : null,
        faller: down && down.to - down.from >= 2 ? down : null,
      };
    }
  }

  return {
    kind: 'week',
    week: weekNo,
    mode: rules.mode === 'ats' ? 'against the spread' : 'straight-up',
    final,
    players: rows.length,
    gamesFinal: w.games.filter((g) => g.status === 'final').length,
    gamesTotal: w.games.length,
    winners: winners.map((r) => playerLine(input, r)),
    decidedBy,
    tiebreak,
    top: rows.slice(0, 5).map((r) => playerLine(input, r)),
    last: rows.length > 3 ? rows.filter((r) => r.rank === lastRank).slice(0, 3).map((r) => playerLine(input, r)) : [],
    perfect: graded > 0 ? rows.filter((r) => r.losses === 0 && r.pushes === 0 && r.wins === graded).map((r) => nameFor(input, r.userId)) : [],
    averageWins: Math.round((10 * rows.reduce((n, r) => n + r.wins, 0)) / rows.length) / 10,
    upsets: [...notes].filter((n) => n.result !== 'push' && n.pickedRight < 50).sort((a, b) => a.pickedRight - b.pickedRight).slice(0, 3),
    lock: [...notes].filter((n) => n.pickedRight >= 80).sort((a, b) => b.pickedRight - a.pickedRight)[0] ?? null,
    autoPicked: rows.filter((r) => r.autoPicks > 0).map((r) => nameFor(input, r.userId)),
    season,
  };
}

/** The last counted week whose games are all final, or null. */
export function lastFinalWeek(input: StoryInput): number | null {
  const done = sorted(input).filter(isFinalWeek);
  return done.length ? done[done.length - 1]!.week : null;
}

export function seasonStoryFacts(input: StoryInput, throughWeek?: number): SeasonFacts | null {
  const through = throughWeek ?? lastFinalWeek(input);
  if (through == null) return null;
  const { per, rows } = seasonThrough(input, through);
  if (!rows.length || !per.length) return null;
  const { rules } = input;

  const most = Math.max(...rows.map((r) => r.weeksWon));
  let bestWeek: SeasonFacts['bestWeek'] = null;
  for (const { week, rows: wr } of per) {
    const top = wr.filter((r) => r.pending === 0).sort((a, b) => b.wins - a.wins)[0];
    if (!top) continue;
    if (!bestWeek || top.wins > Number(bestWeek.record.split('-')[0])) {
      bestWeek = { names: wr.filter((r) => r.wins === top.wins).slice(0, 3).map((r) => nameFor(input, r.userId)), week, record: recordOf(top, rules) };
    }
  }

  const recent = per.slice(-3);
  const form = rows.map((r) => {
    const sums = { wins: 0, losses: 0, pushes: 0 };
    for (const w of recent) {
      const x = w.rows.find((y) => y.userId === r.userId);
      if (x) {
        sums.wins += x.wins;
        sums.losses += x.losses;
        sums.pushes += x.pushes;
      }
    }
    return { name: nameFor(input, r.userId), ...sums };
  });
  const byForm = [...form].sort((a, b) => b.wins - a.wins || a.losses - b.losses);
  const hot = byForm[0];
  const cold = byForm[byForm.length - 1];

  let climber: SeasonFacts['climber'] = null;
  if (per.length > 3) {
    const earlier = seasonStandings(per.slice(0, -3), rules);
    const rankThen = new Map(earlier.map((r) => [r.userId, r.rank]));
    for (const r of rows) {
      const from = rankThen.get(r.userId);
      if (from != null && from - r.rank >= 3 && (!climber || from - r.rank > climber.from - climber.to)) {
        climber = { name: nameFor(input, r.userId), from, to: r.rank, weeks: 3 };
      }
    }
  }

  // How many weeks in a row the current leader has been alone on top.
  const leader = rows[0]!;
  let onTop = 0;
  if (rows.filter((r) => r.rank === 1).length === 1) {
    for (let i = per.length; i > 0; i--) {
      const standing = seasonStandings(per.slice(0, i), rules);
      const firsts = standing.filter((r) => r.rank === 1);
      if (firsts.length === 1 && firsts[0]!.userId === leader.userId) onTop++;
      else break;
    }
  }

  const lastRank = rows[rows.length - 1]!.rank;
  return {
    kind: 'season',
    throughWeek: through,
    weeksPlayed: per.length,
    mode: rules.mode === 'ats' ? 'against the spread' : 'straight-up',
    players: rows.length,
    top: rows.slice(0, 5).map((r) => ({ ...playerLine(input, r), weeksWon: r.weeksWon, back: r.back })),
    bottom: rows.length > 5 ? rows.filter((r) => r.rank === lastRank).slice(0, 2).map((r) => playerLine(input, r)) : [],
    mostWeeksWon: most > 0 ? { names: rows.filter((r) => r.weeksWon === most).slice(0, 3).map((r) => nameFor(input, r.userId)), count: most } : null,
    bestWeek,
    hottest: hot && recent.length ? { name: hot.name, record: recordOf(hot, rules), weeks: recent.length } : null,
    coldest: cold && cold !== hot && recent.length ? { name: cold.name, record: recordOf(cold, rules), weeks: recent.length } : null,
    climber,
    leaderWeeksOnTop: onTop,
  };
}

const list = (names: string[]) =>
  names.length > 3
    ? `${names.length} players`
    : names.length <= 1
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

/** A plain recap from the facts: instant and free, used while Claude's story isn't available. */
export function templateWeekStory(f: WeekFacts): Story {
  const winnerNames = f.winners.map((w) => w.name);
  const lead = f.winners[0]!;
  const parts: string[] = [];
  let headline: string;
  if (!f.final) {
    headline = `Week ${f.week} so far: ${list(winnerNames)} out front`;
    parts.push(
      `${list(winnerNames)} ${winnerNames.length > 1 ? 'share the lead' : 'leads'} at ${lead.record} with ${f.gamesTotal - f.gamesFinal} game${f.gamesTotal - f.gamesFinal === 1 ? '' : 's'} still to play.`,
    );
  } else if (f.decidedBy === 'shared') {
    headline = `${list(winnerNames)} share Week ${f.week}`;
    parts.push(`${list(winnerNames)} finished level at ${lead.record} and couldn't be separated.`);
  } else {
    headline = `${lead.name} takes Week ${f.week}`;
    let line = `${lead.name} went ${lead.record} to win Week ${f.week}`;
    if (f.decidedBy === 'tiebreaker' && f.tiebreak?.runnerUp) {
      line += `, edging ${f.tiebreak.runnerUp} on the tiebreaker (${f.tiebreak.game} finished with ${f.tiebreak.actualTotal} points; ${lead.name} said ${f.tiebreak.winnerGuess ?? '–'}, ${f.tiebreak.runnerUp} said ${f.tiebreak.runnerUpGuess ?? '–'})`;
    }
    parts.push(`${line}. The league averaged ${f.averageWins} wins.`);
  }
  if (f.perfect.length) parts.push(`${list(f.perfect)} ran the table: a perfect week.`);
  const upset = f.upsets[0];
  if (upset) {
    parts.push(
      `The surprise: ${upset.result} ${upset.line ? 'covering' : 'winning'} ${upset.result === upset.home ? `at home against ${upset.away}` : `at ${upset.home}`}. Only ${upset.pickedRight}% of the league had it${upset.loneWolves.length ? `, ${list(upset.loneWolves)} among them` : ''}.`,
    );
  }
  if (f.season) {
    if (f.season.leaderChanged) parts.push(`${f.season.leader} takes over first place in the season race.`);
    else parts.push(`${f.season.leader} stays on top of the season standings with ${f.season.leaderPoints} points.`);
    if (f.season.climber) parts.push(`${f.season.climber.name} climbed from ${ordinal(f.season.climber.from)} to ${ordinal(f.season.climber.to)}.`);
  }
  return { headline, body: parts.join(' ') };
}

export function templateSeasonStory(f: SeasonFacts): Story {
  const leader = f.top[0]!;
  const second = f.top.find((r) => r.back > 0);
  const parts: string[] = [];
  parts.push(
    `${leader.name} leads after Week ${f.throughWeek} with ${leader.points} points (${leader.record})${second ? `, ${second.back} ahead of ${second.name}` : ''}.`,
  );
  if (f.leaderWeeksOnTop > 1) parts.push(`That's ${f.leaderWeeksOnTop} straight weeks in first.`);
  if (f.mostWeeksWon) parts.push(`${list(f.mostWeeksWon.names)} ${f.mostWeeksWon.names.length > 1 ? 'have' : 'has'} won the most weeks (${f.mostWeeksWon.count}).`);
  if (f.hottest) parts.push(`Hottest lately: ${f.hottest.name}, ${f.hottest.record} over the last ${f.hottest.weeks} weeks.`);
  if (f.climber) parts.push(`${f.climber.name} has climbed from ${ordinal(f.climber.from)} to ${ordinal(f.climber.to)} in that time.`);
  return { headline: `${leader.name} leads after Week ${f.throughWeek}`, body: parts.join(' ') };
}
