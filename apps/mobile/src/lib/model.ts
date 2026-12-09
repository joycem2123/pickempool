import type { AutoPick, Game, LeagueRules, LockedLine, Pick, Side } from '@pickpool/engine';

export type Role = 'commissioner' | 'co_commissioner' | 'member';

export interface Me {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
}

export interface SignUpInput {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  password: string;
}

export interface Person {
  id: string;
  name: string;
  username: string | null;
  following: boolean;
}

/** An invite to a league sent to you in the app. */
export interface UserInvite {
  leagueId: string;
  leagueName: string;
  invitedBy: string;
  memberCount: number;
}

/** A league on someone's profile, and your relationship to it. */
export interface PersonLeague {
  id: string;
  name: string;
  season: number;
  mode: 'ats' | 'su';
  memberCount: number;
  commissioner: string;
  myStatus: 'member' | 'following' | 'requested' | null;
  open: boolean;
}

export interface JoinRequest {
  userId: string;
  name: string;
  username: string | null;
  createdAt: string;
}

export interface Member {
  id: string;
  /** Their name in this league (falls back to their profile name). */
  name: string;
  role: Role;
  /** Their autopick choice (null until they finish joining). */
  autoPick?: AutoPick | null;
}

/** Each member's autopick choice, for the scoring engine. */
export function autoPicksOf(w: { members: Member[] }): Record<string, AutoPick> {
  const out: Record<string, AutoPick> = {};
  for (const m of w.members) if (m.autoPick) out[m.id] = m.autoPick;
  return out;
}

export interface League {
  id: string;
  name: string;
  inviteCode: string;
  season: number;
  /** 'follower' = following the league read-only (not playing). */
  myRole: Role | 'follower';
  rules: LeagueRules;
  memberCount: number;
  feeStatus: 'unpaid' | 'paid';
  duesAmountCents: number | null;
  /** First week that counts for members; earlier weeks only feed team form and insights. */
  startWeek: number;
  endWeek: number;
  /** Your name in this league and your autopick (null until you finish joining). */
  myName: string | null;
  myAutoPick: AutoPick | null;
  /** Commissioner closed the league to new members. */
  entriesLocked: boolean;
  /** Entries close when this week kicks off (null = open all season). */
  entriesCloseWeek: number | null;
}

/** Everything the commissioner can change: scoring rules plus schedule and entries. */
export interface LeagueSettings {
  rules: LeagueRules;
  startWeek: number;
  endWeek: number;
  entriesLocked: boolean;
  entriesCloseWeek: number | null;
  duesAmountCents: number | null;
}

export interface WeekSummary {
  week: number;
  firstKickoff: string;
}

/** A league's weekly or season-to-date story. */
export interface LeagueStory {
  headline: string;
  body: string;
  /** 'claude' = written by Claude and saved; 'template' = the plain built-in recap. */
  source: 'claude' | 'template';
  week: number;
}

export interface WeekData {
  season: number;
  week: number;
  linesLockAt: string;
  linesLockedAt: string | null;
  games: Game[];
  lines: LockedLine[];
  /** Your picks, plus others' picks on games that have locked. */
  picks: Pick[];
  members: Member[];
  tiebreak: { gameId: string; guesses: Record<string, number> } | null;
}

export interface DuesRow {
  userId: string;
  name: string;
  paid: boolean;
  note: string | null;
}

export interface Invite {
  id: string;
  email: string;
  firstName: string | null;
  status: 'queued' | 'sent' | 'opened' | 'signed_up' | 'joined' | 'bounced' | 'failed';
  sentAt: string | null;
}

export interface NewLeague {
  name: string;
  rules: LeagueRules;
  duesAmountCents: number | null;
}

export interface Api {
  readonly demo: boolean;
  me(): Promise<Me | null>;
  signUp(input: SignUpInput): Promise<void>;
  usernameAvailable(username: string): Promise<boolean>;
  updateProfile(p: { firstName: string; lastName: string; username: string }): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Leagues you play in, then leagues you follow. */
  leagues(): Promise<League[]>;
  /** The season's weeks (for the week picker). */
  weeks(leagueId: string): Promise<WeekSummary[]>;
  /** One week; without a week number, the current one. */
  week(leagueId: string, week?: number): Promise<WeekData | null>;
  /** Week-by-week data for season standings (every week that has kicked off). */
  seasonWeeks(leagueId: string): Promise<WeekData[]>;
  /** Submit the whole week at once: every open game plus the tiebreaker. All or nothing. */
  submitPicks(leagueId: string, season: number, week: number, picks: Record<string, Side>, tiebreak: number | null): Promise<void>;
  createLeague(input: NewLeague): Promise<League>;
  joinLeague(codeOrToken: { code?: string; token?: string }): Promise<string>;
  /** Set your name in a league and your autopick choice. */
  setEntry(leagueId: string, name: string, autoPick: AutoPick): Promise<void>;
  updateLeague(leagueId: string, s: LeagueSettings): Promise<void>;
  deleteLeague(leagueId: string): Promise<void>;
  joinRequests(leagueId: string): Promise<JoinRequest[]>;
  decideJoinRequest(leagueId: string, userId: string, approve: boolean): Promise<void>;
  searchPeople(q: string): Promise<Person[]>;
  following(): Promise<Person[]>;
  follow(userId: string, on: boolean): Promise<void>;
  personLeagues(userId: string): Promise<PersonLeague[]>;
  person(userId: string): Promise<Person | null>;
  followLeague(leagueId: string, on: boolean): Promise<void>;
  requestJoin(leagueId: string): Promise<void>;
  dues(leagueId: string): Promise<DuesRow[]>;
  setDues(leagueId: string, userId: string, paid: boolean, note?: string): Promise<void>;
  invites(leagueId: string): Promise<Invite[]>;
  addInvites(leagueId: string, rows: { email: string; firstName?: string }[]): Promise<number>;
  sendInvites(leagueId: string, note?: string): Promise<number>;
  /** Invite people already on Laces Out (no email needed). Returns how many were new. */
  inviteUsers(leagueId: string, userIds: string[]): Promise<number>;
  /** People invited in the app who haven't joined yet (commissioners). */
  pendingUserInvites(leagueId: string): Promise<Person[]>;
  myUserInvites(): Promise<UserInvite[]>;
  answerUserInvite(leagueId: string, accept: boolean): Promise<void>;
  /** The story for a finished week, or the season so far (through the last finished week). */
  story(leagueId: string, kind: 'week' | 'season', week?: number): Promise<LeagueStory | null>;
}
