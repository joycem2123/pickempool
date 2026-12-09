import type { Game, LeagueRules, LockedLine, Pick, Side } from '@pickpool/engine';

export type Role = 'commissioner' | 'co_commissioner' | 'member';

export interface Me {
  id: string;
  name: string;
}

export interface Member {
  id: string;
  name: string;
  role: Role;
}

export interface League {
  id: string;
  name: string;
  inviteCode: string;
  season: number;
  myRole: Role;
  rules: LeagueRules;
  memberCount: number;
  feeStatus: 'unpaid' | 'paid';
  duesAmountCents: number | null;
  /** First week that counts for members; earlier weeks only feed team form and insights. */
  startWeek: number;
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
}

export interface Api {
  readonly demo: boolean;
  me(): Promise<Me | null>;
  signUp(name: string, email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  leagues(): Promise<League[]>;
  week(leagueId: string, week?: number): Promise<WeekData | null>;
  /** Week-by-week data for season standings (completed weeks only). */
  seasonWeeks(leagueId: string): Promise<WeekData[]>;
  savePick(leagueId: string, gameId: string, side: Side): Promise<void>;
  saveTiebreak(leagueId: string, season: number, week: number, total: number): Promise<void>;
  createLeague(input: NewLeague): Promise<League>;
  joinLeague(codeOrToken: { code?: string; token?: string }): Promise<string>;
  updateRules(leagueId: string, rules: Partial<League['rules']>): Promise<void>;
  dues(leagueId: string): Promise<DuesRow[]>;
  setDues(leagueId: string, userId: string, paid: boolean, note?: string): Promise<void>;
  invites(leagueId: string): Promise<Invite[]>;
  addInvites(leagueId: string, rows: { email: string; firstName?: string }[]): Promise<number>;
  sendInvites(leagueId: string, note?: string): Promise<number>;
}
