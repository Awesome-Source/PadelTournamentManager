// Logic tests: js/schedule.js
import { describe, test, assert, assertEqual, sorted } from './utils.js';
import { generateClassicSchedule, generateTeamSchedule, maxRounds, TIME_BUDGET_MS } from '../js/schedule.js';

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const playerIds = (n) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

// The tournament sizes the wizard allows go up to 32 players (16 teams).
const CLASSIC_SIZES = [4, 8, 12, 16, 20, 24, 28, 32];
const TEAM_SIZES = [2, 4, 6, 8, 10, 12, 14, 16];
// Allowed overrun on top of the time budget (the last iteration batch, building the result).
const TIME_MARGIN_MS = 500;

function checkTeamSchedule(n) {
  const ids = Array.from({ length: n }, (_, i) => `t${i + 1}`);
  const rounds = generateTeamSchedule(ids);
  assertEqual(rounds.length, n - 1, `${n} teams: number of rounds`);
  const meetings = new Map();
  for (const round of rounds) {
    assertEqual(round.length, n / 2, `${n} teams: matches per round`);
    assertEqual(sorted(round.flatMap((m) => [m.team1Id, m.team2Id])), sorted(ids), `${n} teams: every team plays once per round`);
    for (const m of round) {
      assert(m.team1Id !== m.team2Id, 'a team never plays itself');
      const key = pairKey(m.team1Id, m.team2Id);
      meetings.set(key, (meetings.get(key) || 0) + 1);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      assertEqual(meetings.get(pairKey(ids[i], ids[j])), 1, `${ids[i]} meets ${ids[j]} exactly once`);
    }
  }
}

/**
 * Classic schedules can use the full time budget, so each size is generated once and
 * shared by the tests that only inspect the result.
 */
const classicCache = new Map();
function cachedClassicSchedule(n) {
  if (!classicCache.has(n)) classicCache.set(n, timedClassicSchedule(n));
  return classicCache.get(n);
}

function timedClassicSchedule(n) {
  const ids = playerIds(n);
  const start = performance.now();
  const rounds = generateClassicSchedule(ids);
  return { ids, rounds, elapsed: performance.now() - start };
}

/** Checks the structural guarantees of a Classic schedule and returns the opponent counts. */
function checkClassicSchedule(n, { ids, rounds } = cachedClassicSchedule(n)) {
  assertEqual(rounds.length, n - 1, `${n} players: number of rounds`);
  const partners = new Map();
  const opponents = new Map();
  const slots = new Map(ids.map((id) => [id, 0]));
  for (const round of rounds) {
    assertEqual(round.length, n / 4, `${n} players: matches per round`);
    assertEqual(sorted(round.flatMap((m) => [...m.side1, ...m.side2])), sorted(ids), `${n} players: everyone plays once per round`);
    for (const m of round) {
      assertEqual(m.side1.length, 2, 'two players per side');
      assertEqual(m.side2.length, 2, 'two players per side');
      for (const side of [m.side1, m.side2]) {
        const key = pairKey(side[0], side[1]);
        partners.set(key, (partners.get(key) || 0) + 1);
      }
      for (const a of m.side1) {
        for (const b of m.side2) {
          const key = pairKey(a, b);
          opponents.set(key, (opponents.get(key) || 0) + 1);
          slots.set(a, slots.get(a) + 1);
          slots.set(b, slots.get(b) + 1);
        }
      }
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      assertEqual(partners.get(pairKey(ids[i], ids[j])), 1, `${ids[i]} partners ${ids[j]} exactly once`);
    }
  }
  for (const [id, count] of slots) assertEqual(count, 2 * (n - 1), `${id} has 2(n-1) opponent slots`);
  return { ids, opponents };
}

/** Asserts that every pair of players meets between min and max times as opponents. */
function assertOpponentRange({ ids, opponents }, min, max) {
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const count = opponents.get(pairKey(ids[i], ids[j])) || 0;
      assert(count >= min && count <= max, `${ids[i]} vs ${ids[j]} meet ${count} times (expected ${min} to ${max})`);
    }
  }
}

describe('schedule.js: Team Americano', () => {
  for (const n of TEAM_SIZES) {
    test(`${n} teams: every team plays every other team exactly once`, () => checkTeamSchedule(n));
  }

  test('does not modify the input list', () => {
    const ids = ['a', 'b', 'c', 'd'];
    generateTeamSchedule(ids);
    assertEqual(ids, ['a', 'b', 'c', 'd']);
  });
});

describe('schedule.js: Classic Americano', () => {
  for (const n of CLASSIC_SIZES) {
    test(`${n} players: everyone partners everyone else exactly once`, () => { checkClassicSchedule(n); });
  }

  test('4 players: everyone faces every other player exactly twice', () => {
    assertOpponentRange(checkClassicSchedule(4), 2, 2);
  });

  test('8 players: everyone faces every other player exactly twice (5 runs)', () => {
    for (let run = 0; run < 5; run++) {
      assertOpponentRange(checkClassicSchedule(8, timedClassicSchedule(8)), 2, 2);
    }
  });

  test('12 players: opponents are spread evenly (every pair meets 1 to 3 times)', () => {
    assertOpponentRange(checkClassicSchedule(12), 1, 3);
  });

  for (const n of [16, 32]) {
    test(`${n} players: schedule is generated within the time budget`, () => {
      const { elapsed } = cachedClassicSchedule(n);
      assert(elapsed < TIME_BUDGET_MS + TIME_MARGIN_MS, `took ${Math.round(elapsed)} ms, budget ${TIME_BUDGET_MS} ms`);
    });
  }

  test('does not modify the input list', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    generateClassicSchedule(ids);
    assertEqual(ids, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  });

  test('uses the given player ids', () => {
    const ids = ['x1', 'x2', 'x3', 'x4'];
    const used = new Set(generateClassicSchedule(ids).flat().flatMap((m) => [...m.side1, ...m.side2]));
    assertEqual(sorted([...used]), ids);
  });

  test('two calls with the same players give different schedules', () => {
    const ids = playerIds(8);
    const first = JSON.stringify(generateClassicSchedule(ids));
    const second = JSON.stringify(generateClassicSchedule(ids));
    assert(first !== second, 'both schedules are identical');
  });
});

/** Checks a schedule limited to fewer rounds: count, everyone plays each round, no repeated pairings. */
function checkLimitedSchedule(rounds, ids, roundCount, pairsOfMatch) {
  assertEqual(rounds.length, roundCount, 'number of rounds');
  const seen = new Map();
  for (const round of rounds) {
    assertEqual(sorted(round.flatMap((m) => pairsOfMatch(m).flat())), sorted(ids), 'everyone plays once per round');
    for (const [a, b] of round.flatMap(pairsOfMatch)) {
      const key = pairKey(a, b);
      seen.set(key, (seen.get(key) || 0) + 1);
    }
  }
  for (const [key, count] of seen) assertEqual(count, 1, `${key} occurs only once`);
}

describe('schedule.js: limited number of rounds', () => {
  test('maxRounds gives the size of the complete schedule', () => {
    assertEqual(maxRounds('classic', 12), 11);
    assertEqual(maxRounds('classic', 4), 3);
    assertEqual(maxRounds('team', 12), 5);
    assertEqual(maxRounds('team', 8), 3);
  });

  for (const [n, roundCount] of [[12, 8], [8, 1], [16, 5]]) {
    test(`${n} players, ${roundCount} rounds: partners are unique and everyone plays every round`, () => {
      const ids = playerIds(n);
      const rounds = generateClassicSchedule(ids, roundCount);
      checkLimitedSchedule(rounds, ids, roundCount, (m) => [m.side1, m.side2]);
      for (const round of rounds) assertEqual(round.length, n / 4, 'matches per round');
    });
  }

  test('12 players, 8 rounds: opponents are spread evenly (every pair meets 0 to 3 times)', () => {
    const ids = playerIds(12);
    const opponents = new Map();
    for (const m of generateClassicSchedule(ids, 8).flat()) {
      for (const a of m.side1) {
        for (const b of m.side2) opponents.set(pairKey(a, b), (opponents.get(pairKey(a, b)) || 0) + 1);
      }
    }
    for (const count of opponents.values()) assert(count <= 3, `a pair meets ${count} times`);
  });

  for (const [n, roundCount] of [[8, 4], [16, 7], [4, 1]]) {
    test(`${n} teams, ${roundCount} rounds: every pairing at most once and every team plays every round`, () => {
      const ids = Array.from({ length: n }, (_, i) => `t${i + 1}`);
      const rounds = generateTeamSchedule(ids, roundCount);
      checkLimitedSchedule(rounds, ids, roundCount, (m) => [[m.team1Id, m.team2Id]]);
    });
  }
});
