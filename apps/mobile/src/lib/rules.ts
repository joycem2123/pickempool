import type { LeagueRules } from '@pickpool/engine';

/** Plain-English summary of a league's rules. */
export function rulesSummary(r: LeagueRules) {
  return [
    r.mode === 'ats' ? 'Against the spread (DraftKings line, locked Tuesday)' : 'Straight-up: pick the winner',
    r.mode === 'ats' ? (r.noPush ? `No pushes: half point to the ${r.halfPointTo}` : `Push worth ${r.pushPoints} pt`) : `Tie worth ${r.tiePoints} pt`,
    r.pickLock === 'kickoff' ? 'Picks lock at each kickoff' : 'All picks lock at the first game of the week',
    r.missedPick === 'loss' ? 'Missed pick counts as a loss' : r.missedPick === 'favorite' ? 'Missed pick: auto-pick the favorite' : 'Missed pick: auto-pick the home team',
    r.tiebreaker === 'closest' ? 'Weekly tiebreaker: closest total in the last game' : 'Weekly tiebreaker: closest total without going over',
  ];
}
