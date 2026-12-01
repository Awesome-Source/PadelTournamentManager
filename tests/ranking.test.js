// Logic tests: js/ranking.js
import { describe, test, assert, assertEqual } from './utils.js';
import {
  WTL_310, classicTournament, teamTournament, rankingTournament, FINISHED_CLASSIC_SCORES, FINISHED_TEAM_SCORES,
} from './fixtures.js';
import { hasScore, allMatches, isRoundComplete, isFinished, formatDiff, computeLeaderboard } from '../js/ranking.js';

const names = (rows) => rows.map((r) => r.name);

describe('ranking.js: match and tournament state', () => {
  test('hasScore requires two integer scores', () => {
    assertEqual(hasScore({ score1: 3, score2: 0 }), true);
    assertEqual(hasScore({ score1: 0, score2: 0 }), true);
    assertEqual(hasScore({ score1: null, score2: 2 }), false);
    assertEqual(hasScore({ score1: 1.5, score2: 2 }), false);
    assertEqual(hasScore({ score1: '3', score2: 2 }), false);
  });

  test('allMatches flattens the rounds', () => {
    assertEqual(allMatches(teamTournament()).length, 6);
  });

  test('isRoundComplete', () => {
    assertEqual(isRoundComplete([{ score1: 1, score2: 2 }, { score1: 0, score2: 0 }]), true);
    assertEqual(isRoundComplete([{ score1: 1, score2: 2 }, { score1: null, score2: null }]), false);
  });

  test('isFinished only when every match has a score', () => {
    assertEqual(isFinished(classicTournament()), false);
    assertEqual(isFinished(classicTournament({ scores: [[1, 2], [3, 4]] })), false);
    assertEqual(isFinished(classicTournament({ scores: FINISHED_CLASSIC_SCORES })), true);
  });

  test('a tournament without matches is not finished', () => {
    assertEqual(isFinished({ ...classicTournament(), rounds: [] }), false);
  });

  test('formatDiff adds a plus sign to positive values', () => {
    assertEqual(formatDiff(3), '+3');
    assertEqual(formatDiff(0), '0');
    assertEqual(formatDiff(-2), '-2');
  });
});

describe('ranking.js: computeLeaderboard', () => {
  test('per-round points: won points are the scored points', () => {
    const rows = computeLeaderboard(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    assertEqual(names(rows), ['Alice', 'Bob', 'Cara', 'Dan']);
    assertEqual(rows.map((r) => r.wonPoints), [54, 50, 46, 42]);
    assertEqual(rows.map((r) => r.diff), [12, 4, -4, -12]);
    assertEqual(rows.map((r) => r.rank), [1, 2, 3, 4]);
    const alice = rows[0];
    assertEqual([alice.played, alice.wins, alice.ties, alice.losses, alice.scored, alice.conceded], [3, 2, 1, 0, 54, 42]);
    const dan = rows[3];
    assertEqual([dan.wins, dan.ties, dan.losses], [0, 1, 2]);
  });

  test('win / tie / loss points', () => {
    const rows = computeLeaderboard(classicTournament({ scores: FINISHED_CLASSIC_SCORES, points: WTL_310 }));
    assertEqual(rows.map((r) => [r.name, r.wonPoints]), [['Alice', 7], ['Bob', 4], ['Cara', 4], ['Dan', 1]]);
  });

  test('custom win / tie / loss values are applied', () => {
    const rows = computeLeaderboard(rankingTournament({ points: { mode: 'wtl', win: 2, tie: 5, loss: 1 } }));
    const byName = Object.fromEntries(rows.map((r) => [r.name, r.wonPoints]));
    assertEqual(byName, { Wolves: 7, Xenon: 3, Yetis: 10, Zebras: 6 });
    assertEqual(rows[0].name, 'Yetis');
  });

  test('unscored matches are ignored', () => {
    const rows = computeLeaderboard(classicTournament({ scores: [[20, 12]] }));
    assert(rows.every((r) => r.played === 1), 'everyone played one match');
    assertEqual(rows.find((r) => r.name === 'Alice').wonPoints, 20);
    assertEqual(rows.find((r) => r.name === 'Cara').wonPoints, 12);
  });

  test('before any match everyone shares rank 1, ordered by name', () => {
    const rows = computeLeaderboard(classicTournament({ names: ['Dan', 'cara', 'Bob', 'Alice'] }));
    assertEqual(names(rows), ['Alice', 'Bob', 'cara', 'Dan']);
    assertEqual(rows.map((r) => r.rank), [1, 1, 1, 1]);
  });

  test('rows with equal metrics share a rank and the next rank is skipped', () => {
    const rows = computeLeaderboard(classicTournament({ scores: [[30, 2], [17, 15], [15, 17]] }));
    assertEqual(rows.map((r) => [r.name, r.rank]), [['Alice', 1], ['Bob', 1], ['Cara', 3], ['Dan', 4]]);
  });

  test('rank mode "points" with tie break "wins"', () => {
    const rows = computeLeaderboard(rankingTournament({ rankMode: 'points', tieBreak: 'wins' }));
    assertEqual(names(rows), ['Wolves', 'Xenon', 'Yetis', 'Zebras']);
    assertEqual(rows.map((r) => r.rank), [1, 2, 3, 4]);
  });

  test('rank mode "points" with tie break "diff"', () => {
    const rows = computeLeaderboard(rankingTournament({ rankMode: 'points', tieBreak: 'diff' }));
    assertEqual(names(rows), ['Wolves', 'Yetis', 'Zebras', 'Xenon']);
  });

  test('rank mode "wins" ranks by number of wins first', () => {
    const rows = computeLeaderboard(rankingTournament({ rankMode: 'wins', tieBreak: 'diff' }));
    assertEqual(names(rows), ['Wolves', 'Xenon', 'Yetis', 'Zebras']);
    assertEqual(rows.map((r) => r.wins), [1, 1, 0, 0]);
  });

  test('rank mode "diff" ranks by point difference first', () => {
    const rows = computeLeaderboard(rankingTournament({ rankMode: 'diff', tieBreak: 'wins' }));
    assertEqual(names(rows), ['Wolves', 'Yetis', 'Zebras', 'Xenon']);
    assertEqual(rows.map((r) => r.diff), [6, 0, -1, -5]);
  });

  test('a tie break equal to the rank mode falls through to the remaining metrics', () => {
    // Wolves and Xenon both have 1 win (Wolves more points); Yetis and Zebras both 0 wins and 20 points (Yetis better diff).
    const rows = computeLeaderboard(rankingTournament({ rankMode: 'wins', tieBreak: 'wins' }));
    assertEqual(names(rows), ['Wolves', 'Xenon', 'Yetis', 'Zebras']);
    assertEqual(rows.map((r) => r.rank), [1, 2, 3, 4]);
  });

  test('an unknown rank mode falls back to won points', () => {
    const rows = computeLeaderboard(rankingTournament({ rankMode: 'bogus', tieBreak: 'diff' }));
    assertEqual(names(rows), ['Wolves', 'Yetis', 'Zebras', 'Xenon']);
  });

  test('team rows carry the member names', () => {
    const rows = computeLeaderboard(teamTournament());
    assertEqual(rows.find((r) => r.name === 'Aces').members, ['Anna', 'Ben']);
    assertEqual(rows.find((r) => r.name === 'Drops').members, ['Gina', 'Hugo']);
  });

  test('team results count once per team, not per player', () => {
    const rows = computeLeaderboard(teamTournament({ scores: FINISHED_TEAM_SCORES }));
    assertEqual(rows[0].name, 'Aces');
    assertEqual([rows[0].played, rows[0].wins, rows[0].wonPoints, rows[0].diff], [3, 3, 60, 24]);
    assertEqual(rows.length, 4);
  });

  test('matches with unknown ids are skipped', () => {
    const t = classicTournament();
    t.rounds.push([{ id: 'x', side1: ['ghost', 'p1'], side2: ['p2', 'p3'], score1: 10, score2: 5 }]);
    const rows = computeLeaderboard(t);
    assertEqual(rows.length, 4);
    assertEqual(rows.find((r) => r.name === 'Alice').wonPoints, 10);
  });
});
