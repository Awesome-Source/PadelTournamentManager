/**
 * Test data: tournaments with deterministic schedules and wizard drafts.
 */

export const CLASSIC_NAMES = ['Alice', 'Bob', 'Cara', 'Dan'];
export const TEAM_PLAYER_NAMES = ['Anna', 'Ben', 'Cleo', 'Dave', 'Emma', 'Finn', 'Gina', 'Hugo'];

export const PER_ROUND_32 = { mode: 'perRound', perRound: 32 };
export const WTL_310 = { mode: 'wtl', win: 3, tie: 1, loss: 0 };

function score(match, s) {
  return { ...match, score1: s ? s[0] : null, score2: s ? s[1] : null };
}

/**
 * Classic Americano with 4 players and 3 rounds of one match each:
 * R1 Alice+Bob vs Cara+Dan, R2 Alice+Cara vs Bob+Dan, R3 Alice+Dan vs Bob+Cara.
 * `scores` holds [score1, score2] per round (missing = not played).
 */
export function classicTournament({
  id = 'tc', title = 'Friday Americano', createdAt = 1000, scores = [], points = PER_ROUND_32,
  rankMode = 'points', tieBreak = 'diff', names = CLASSIC_NAMES,
} = {}) {
  const players = names.map((name, i) => ({ id: `p${i + 1}`, name }));
  const layout = [
    [['p1', 'p2'], ['p3', 'p4']],
    [['p1', 'p3'], ['p2', 'p4']],
    [['p1', 'p4'], ['p2', 'p3']],
  ];
  const rounds = layout.map(([side1, side2], r) => [score({ id: `${id}-m${r + 1}`, side1, side2 }, scores[r])]);
  return { id, title, createdAt, format: 'classic', players, teams: [], points, rankMode, tieBreak, rounds };
}

/**
 * Team Americano with 4 teams (Aces, Blasters, Comets, Drops) of 8 players, 3 rounds of 2 matches:
 * R1 A-B, C-D; R2 A-C, B-D; R3 A-D, B-C. `scores` is a flat list of 6 [score1, score2] entries.
 */
export function teamTournament({
  id = 'tt', title = 'Team Night', createdAt = 1000, scores = [], points = PER_ROUND_32,
  rankMode = 'points', tieBreak = 'diff',
} = {}) {
  const players = TEAM_PLAYER_NAMES.map((name, i) => ({ id: `p${i + 1}`, name }));
  const teams = ['Aces', 'Blasters', 'Comets', 'Drops'].map((name, i) => ({
    id: `t${i + 1}`, name, playerIds: [`p${2 * i + 1}`, `p${2 * i + 2}`],
  }));
  const byId = new Map(teams.map((t) => [t.id, t]));
  const layout = [[['t1', 't2'], ['t3', 't4']], [['t1', 't3'], ['t2', 't4']], [['t1', 't4'], ['t2', 't3']]];
  let k = 0;
  const rounds = layout.map((round) => round.map(([a, b]) => score({
    id: `${id}-m${k + 1}`, team1Id: a, team2Id: b,
    side1: byId.get(a).playerIds.slice(), side2: byId.get(b).playerIds.slice(),
  }, scores[k++])));
  return { id, title, createdAt, format: 'team', players, teams, points, rankMode, tieBreak, rounds };
}

/**
 * Team tournament built to separate the ranking rules:
 *   Wolves 25 pts, 1W 1T 0L, diff +6
 *   Xenon  20 pts, 1W 0T 1L, diff -5
 *   Yetis  20 pts, 0W 2T 0L, diff  0
 *   Zebras 20 pts, 0W 1T 1L, diff -1
 */
export function rankingTournament({ rankMode = 'points', tieBreak = 'diff', points = PER_ROUND_32 } = {}) {
  const teams = [['tW', 'Wolves'], ['tX', 'Xenon'], ['tY', 'Yetis'], ['tZ', 'Zebras']].map(([id, name], i) => ({
    id, name, playerIds: [`q${2 * i + 1}`, `q${2 * i + 2}`],
  }));
  const players = teams.flatMap((t) => t.playerIds.map((id) => ({ id, name: `${t.name} ${id}` })));
  const m = (id, a, b, s1, s2) => ({ id, team1Id: a, team2Id: b, side1: [], side2: [], score1: s1, score2: s2 });
  return {
    id: 'tr', title: 'Ranking', createdAt: 1, format: 'team', players, teams, points, rankMode, tieBreak,
    rounds: [
      [m('r1', 'tX', 'tZ', 11, 10), m('r2', 'tY', 'tW', 10, 10)],
      [m('r3', 'tX', 'tW', 9, 15), m('r4', 'tY', 'tZ', 10, 10)],
    ],
  };
}

export const FINISHED_CLASSIC_SCORES = [[20, 12], [18, 14], [16, 16]];
export const FINISHED_TEAM_SCORES = [[20, 12], [16, 16], [20, 12], [16, 16], [20, 12], [16, 16]];

/** A wizard draft as stored in localStorage. */
export function wizardDraft({
  step, format = 'classic', names = CLASSIC_NAMES, teams = [],
  points = { mode: 'perRound', perRound: '32', win: '3', tie: '1', loss: '0' },
  title = 'Club Night', rankMode = 'points', tieBreak = 'diff', roundLimit = null,
} = {}) {
  return {
    step, format, players: names.map((name, i) => ({ id: `p${i + 1}`, name })), teams,
    points, title, rankMode, tieBreak, roundLimit,
  };
}

export function assignedTeams() {
  return ['Aces', 'Blasters', 'Comets', 'Drops'].map((name, i) => ({
    id: `t${i + 1}`, name, playerIds: [`p${2 * i + 1}`, `p${2 * i + 2}`],
  }));
}
