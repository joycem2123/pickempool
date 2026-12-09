import type { LeagueRules } from '@pickpool/engine';

/** Plain-English summary of a league's rules. */
export function rulesSummary(r: LeagueRules) {
  return [
    r.mode === 'ats' ? 'Against the spread (DraftKings line, locked Tuesday)' : 'Straight-up: pick the winner',
    r.mode === 'ats' ? (r.noPush ? `No pushes: half point to the ${r.halfPointTo}` : `Push worth ${r.pushPoints} pt`) : `Tie worth ${r.tiePoints} pt`,
    r.pickLock === 'kickoff'
      ? 'Picks lock at each kickoff'
      : r.pickLock === 'sunday'
        ? 'Thursday games lock at kickoff; the rest at the first Sunday game'
        : 'All picks lock at the first game of the week',
    'Forget a week? Sunday and Monday games are picked with your own autopick choice; a missed Thursday game is a loss',
    r.tiebreaker === 'closest' ? 'Tiebreaker: closest total in the last game of the week' : 'Tiebreaker: closest total in the last game, without going over',
    ...(Object.keys(r.weekWeights).length
      ? [`Weighted weeks: ${Object.entries(r.weekWeights).filter(([, x]) => x !== 1).map(([w, x]) => `week ${w} ${x}x`).join(', ') || 'none yet'}`]
      : []),
    ...(r.dropWorst ? [`Each player's worst ${r.dropWorst === 1 ? 'week is' : `${r.dropWorst} weeks are`} dropped`] : []),
  ];
}
