// Logic tests: js/schedule.js
import { describe, test, assert, assertEqual, sorted, useSeed, expireTimeBudget } from './utils.js';
import {
  pairKey, checkClassicRounds, checkTeamRounds, assertPartnersExactlyOnce, assertPartnersAtMostOnce,
  assertOpponentRange, opponentExcess,
} from './scheduleAssertions.js';
import {
  generateClassicSchedule, generateTeamSchedule, maxRounds, TIME_BUDGET_MS, WHIST_TIME_MS,
  circleRounds, starterRounds, randomStarter, patternedStarter, searchStarter, optimizeOpponents,
  findWhistRound, searchWhistRound, whistRounds,
} from '../js/schedule.js';

const playerIds = (n) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const teamIds = (n) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const numeric = (list) => list.slice().sort((a, b) => a - b);

// The tournament sizes the wizard allows go up to 32 players (16 teams).
const CLASSIC_SIZES = [4, 8, 12, 16, 20, 24, 28, 32];
const TEAM_SIZES = [2, 4, 6, 8, 10, 12, 14, 16];
// Allowed overrun on top of the time budget (the last iteration batch, building the result).
const TIME_MARGIN_MS = 500;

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

/** Checks the guarantees of a complete Classic schedule and returns the opponent counts. */
function checkCompleteClassic(n, { ids, rounds } = cachedClassicSchedule(n), context = `${n} players`) {
  const { partners, opponents } = checkClassicRounds(ids, rounds, n - 1, context);
  assertPartnersExactlyOnce(ids, partners, context);
  return { ids, opponents };
}

describe('schedule.js: Team Americano', () => {
  for (const n of TEAM_SIZES) {
    test(`${n} teams: every team plays every other team exactly once`, () => {
      const ids = teamIds(n);
      checkTeamRounds(ids, generateTeamSchedule(ids), n - 1, true, `${n} teams`);
    });
  }

  test('every size and every number of rounds: pairings at most once, everyone plays every round (3 runs each)', () => {
    for (const n of TEAM_SIZES) {
      const ids = teamIds(n);
      for (let roundCount = 1; roundCount <= n - 1; roundCount++) {
        for (let run = 0; run < 3; run++) {
          const seed = n * 1000 + roundCount * 10 + run;
          useSeed(seed);
          checkTeamRounds(ids, generateTeamSchedule(ids, roundCount), roundCount, roundCount === n - 1,
            `${n} teams, ${roundCount} rounds, seed ${seed}`);
        }
      }
    }
  });

  test('does not modify the input list', () => {
    const ids = ['a', 'b', 'c', 'd'];
    generateTeamSchedule(ids);
    assertEqual(ids, ['a', 'b', 'c', 'd']);
  });

  test('two calls with the same teams give different schedules', () => {
    const ids = teamIds(8);
    const first = JSON.stringify(generateTeamSchedule(ids));
    const second = JSON.stringify(generateTeamSchedule(ids));
    assert(first !== second, 'both schedules are identical');
  });
});

describe('schedule.js: Classic Americano', () => {
  for (const n of CLASSIC_SIZES) {
    test(`${n} players: everyone partners everyone else exactly once`, () => { checkCompleteClassic(n); });
  }

  // Without any time the whist search is skipped, so this covers the starter fallback.
  test('every size, 10 runs each without time (starter fallback): everyone partners everyone else exactly once', () => {
    expireTimeBudget();
    for (const n of CLASSIC_SIZES) {
      const ids = playerIds(n);
      for (let run = 0; run < 10; run++) {
        const seed = n * 100 + run;
        useSeed(seed);
        checkCompleteClassic(n, { ids, rounds: generateClassicSchedule(ids) }, `${n} players, seed ${seed}`);
      }
    }
  });

  // A complete schedule is a whist schedule: every pair faces each other exactly twice.
  for (const n of CLASSIC_SIZES) {
    test(`${n} players: everyone faces every other player exactly twice`, () => {
      const { ids, opponents } = checkCompleteClassic(n);
      assertOpponentRange(ids, opponents, 2, 2);
    });
  }

  test('every size, 5 runs each: everyone faces every other player exactly twice', () => {
    // Collect every failure, so one failing size does not hide the others.
    const failures = [];
    for (const n of CLASSIC_SIZES) {
      for (let run = 0; run < 5; run++) {
        const context = `${n} players, run ${run + 1}`;
        try {
          const { ids, opponents } = checkCompleteClassic(n, timedClassicSchedule(n), context);
          assertOpponentRange(ids, opponents, 2, 2, context);
        } catch (e) {
          failures.push(e.message);
        }
      }
    }
    assert(failures.length === 0, failures.join('\n'));
  });

  for (const n of [16, 32]) {
    test(`${n} players: schedule is generated within the time budget`, () => {
      const { elapsed } = cachedClassicSchedule(n);
      assert(elapsed < TIME_BUDGET_MS + TIME_MARGIN_MS, `took ${Math.round(elapsed)} ms, budget ${TIME_BUDGET_MS} ms`);
    });
  }

  test('4 players: returns at once, because every arrangement is already optimal', () => {
    for (const roundCount of [3, 2, 1]) {
      const start = performance.now();
      generateClassicSchedule(playerIds(4), roundCount);
      const elapsed = performance.now() - start;
      assert(elapsed < 100, `${roundCount} rounds took ${Math.round(elapsed)} ms`);
    }
  });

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

// Calibrate: the worst accepted opponentExcess for 12 players and 8 rounds. The ideal (excess 0) is
// that every pair meets once or twice. Set this to the worst value observed over several runs plus a margin.
const LIMITED_12_8_MAX_EXCESS = 16;

describe('schedule.js: limited number of rounds', () => {
  test('maxRounds gives the size of the complete schedule', () => {
    assertEqual(maxRounds('classic', 12), 11);
    assertEqual(maxRounds('classic', 4), 3);
    assertEqual(maxRounds('classic', 32), 31);
    assertEqual(maxRounds('team', 12), 5);
    assertEqual(maxRounds('team', 8), 3);
    assertEqual(maxRounds('team', 4), 1);
    assertEqual(maxRounds('team', 32), 15);
  });

  for (const [n, roundCount] of [[12, 8], [8, 1], [16, 5]]) {
    test(`${n} players, ${roundCount} rounds: partners are unique and everyone plays every round`, () => {
      const ids = playerIds(n);
      const { partners } = checkClassicRounds(ids, generateClassicSchedule(ids, roundCount), roundCount);
      assertPartnersAtMostOnce(partners);
    });
  }

  test('every size, several round limits, 5 runs each without time (starter fallback): partners are unique', () => {
    expireTimeBudget();
    for (const n of CLASSIC_SIZES) {
      const ids = playerIds(n);
      const max = n - 1;
      for (const roundCount of new Set([1, Math.floor(max / 2), max - 1])) {
        for (let run = 0; run < 5; run++) {
          const seed = n * 1000 + roundCount * 10 + run;
          useSeed(seed);
          const context = `${n} players, ${roundCount} rounds, seed ${seed}`;
          const { partners } = checkClassicRounds(ids, generateClassicSchedule(ids, roundCount), roundCount, context);
          assertPartnersAtMostOnce(partners, context);
        }
      }
    }
  });

  test('12 players, 8 rounds: opponents are spread evenly (every pair meets at most 3 times)', () => {
    const ids = playerIds(12);
    const { partners, opponents } = checkClassicRounds(ids, generateClassicSchedule(ids, 8), 8);
    assertPartnersAtMostOnce(partners);
    assertOpponentRange(ids, opponents, 0, 3);
    const excess = opponentExcess(ids, opponents, 8);
    assert(excess <= LIMITED_12_8_MAX_EXCESS, `opponent excess ${excess} (accepted: ${LIMITED_12_8_MAX_EXCESS})`);
  });
});

// ---------- Internals ----------

const STARTER_MODULI = CLASSIC_SIZES.map((n) => n - 1);

/** A starter of Z_m pairs 1..m-1, and every difference ±1..±(m-1)/2 occurs exactly once. */
function checkStarter(m, pairs, context) {
  assertEqual(pairs.length, (m - 1) / 2, `${context}: number of pairs`);
  assertEqual(numeric(pairs.flat()), range(1, m - 1), `${context}: every element 1..${m - 1} exactly once`);
  const diffs = pairs.map(([a, b]) => {
    const d = Math.abs(a - b) % m;
    return Math.min(d, m - d);
  });
  assertEqual(numeric(diffs), range(1, (m - 1) / 2), `${context}: every difference exactly once`);
}

/** n - 1 rounds, each a perfect matching of the items, every pair exactly once. */
function checkRoundRobin(items, rounds, context) {
  const n = items.length;
  assertEqual(rounds.length, n - 1, `${context}: number of rounds`);
  const seen = new Map();
  for (const round of rounds) {
    assertEqual(round.length, n / 2, `${context}: pairs per round`);
    assertEqual(sorted(round.flat()), sorted(items), `${context}: every item once per round`);
    for (const [a, b] of round) seen.set(pairKey(a, b), (seen.get(pairKey(a, b)) || 0) + 1);
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      assertEqual(seen.get(pairKey(items[i], items[j])), 1, `${context}: ${items[i]} and ${items[j]} paired exactly once`);
    }
  }
}

const indices = (n) => range(0, n - 1);

function shuffled(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A random arrangement as optimizeOpponents expects it: rounds of partner pairs, pairs 2k and 2k+1 form match k. */
function randomArrangement(n, roundCount) {
  return shuffled(starterRounds(shuffled(indices(n)))).slice(0, roundCount).map(shuffled);
}

/** Converts rounds of partner pairs (pairs 2k and 2k+1 form match k) into rounds of matches. */
const toMatches = (rounds) => rounds.map((round) => {
  const list = [];
  for (let k = 0; k < round.length; k += 2) list.push({ side1: round[k], side2: round[k + 1] });
  return list;
});

/** Opponent excess of an arrangement, recomputed from scratch (also checks its structure). */
function arrangementCost(n, rounds) {
  const { opponents } = checkClassicRounds(indices(n), toMatches(rounds), rounds.length, 'arrangement');
  return opponentExcess(indices(n), opponents, rounds.length);
}

/**
 * Checks a whist initial round on Z_m ∪ {∞} (∞ = m): (m+1)/4 tables using every element once,
 * ∞ partnered with 0 in the first table, every difference once between partners and twice between opponents.
 */
function checkWhistRound(m, tables, context) {
  const half = (m - 1) / 2;
  const cls = (a, b) => {
    const d = Math.abs(a - b);
    return Math.min(d, m - d);
  };
  assertEqual(tables.length, (m + 1) / 4, `${context}: number of tables`);
  assertEqual(numeric(tables.flat(2)), range(0, m), `${context}: every element exactly once`);
  assertEqual(tables[0][0], [m, 0], `${context}: ∞ partners 0 in the first table`);
  const partnerDiffs = tables.flat().filter(([a]) => a !== m).map(([a, b]) => cls(a, b));
  assertEqual(numeric(partnerDiffs), range(1, half), `${context}: every difference once between partners`);
  const opponentDiffs = [];
  for (const [p, q] of tables) {
    for (const a of p) {
      for (const b of q) if (a !== m && b !== m) opponentDiffs.push(cls(a, b));
    }
  }
  assertEqual(numeric(opponentDiffs), numeric([...range(1, half), ...range(1, half)]),
    `${context}: every difference twice between opponents`);
}

const partnerSets = (rounds) => rounds.map((round) => sorted(round.map(([a, b]) => pairKey(a, b))));
const copyRounds = (rounds) => rounds.map((round) => round.map((pair) => pair.slice()));

describe('schedule.js: internals', () => {
  test('randomStarter gives a valid starter for every tournament size (20 runs each)', () => {
    for (const m of STARTER_MODULI) {
      for (let run = 0; run < 20; run++) {
        const seed = m * 100 + run;
        useSeed(seed);
        checkStarter(m, randomStarter(m), `m = ${m}, seed ${seed}`);
      }
    }
  });

  test('patternedStarter gives a valid starter for every tournament size', () => {
    for (const m of STARTER_MODULI) checkStarter(m, patternedStarter(m), `m = ${m}`);
  });

  test('searchStarter gives up when the step limit is reached', () => {
    for (const m of STARTER_MODULI) assertEqual(searchStarter(m, 0), null, `m = ${m}`);
  });

  test('randomStarter falls back to the patterned starter when every search fails', () => {
    assertEqual(randomStarter(7, 1, 0), patternedStarter(7));
    assertEqual(randomStarter(31, 0), patternedStarter(31));
  });

  test('starterRounds is a complete round robin for every tournament size (5 runs each)', () => {
    for (const n of CLASSIC_SIZES) {
      for (let run = 0; run < 5; run++) {
        const seed = n * 100 + run;
        useSeed(seed);
        const items = playerIds(n);
        checkRoundRobin(items, starterRounds(items), `${n} items, seed ${seed}`);
        assertEqual(items, playerIds(n), 'input is not modified');
      }
    }
  });

  test('circleRounds is a complete round robin for every team count', () => {
    for (const n of TEAM_SIZES) {
      const items = teamIds(n);
      checkRoundRobin(items, circleRounds(items), `${n} items`);
      assertEqual(items, teamIds(n), 'input is not modified');
    }
  });

  test('optimizeOpponents returns the cost of the arrangement it leaves and keeps every partner pair', () => {
    for (const n of [8, 12, 16]) {
      for (const roundCount of [n - 1, Math.floor(n / 2)]) {
        for (let run = 0; run < 3; run++) {
          const seed = n * 1000 + roundCount * 10 + run;
          useSeed(seed);
          const context = `${n} players, ${roundCount} rounds, seed ${seed}`;
          const rounds = randomArrangement(n, roundCount);
          const before = partnerSets(rounds);
          const initialCost = arrangementCost(n, rounds);
          const cost = optimizeOpponents(rounds, n, performance.now() + 200);
          assertEqual(cost, arrangementCost(n, rounds), `${context}: returned cost matches the arrangement`);
          assert(cost <= initialCost, `${context}: cost ${cost} is not worse than the initial ${initialCost}`);
          assertEqual(partnerSets(rounds), before, `${context}: partner pairs per round are unchanged`);
        }
      }
    }
  });

  test('the ideal spread is a lower bound: the cost is never negative', () => {
    for (const n of [8, 12, 16, 32]) {
      for (const roundCount of [1, Math.floor(n / 2), n - 1]) {
        for (let run = 0; run < 20; run++) {
          const seed = n * 1000 + roundCount * 100 + run;
          useSeed(seed);
          const cost = arrangementCost(n, randomArrangement(n, roundCount));
          assert(cost >= 0, `${n} players, ${roundCount} rounds, seed ${seed}: cost ${cost}`);
        }
      }
    }
  });

  test('optimizeOpponents leaves the arrangement unchanged when the deadline has passed', () => {
    useSeed(42);
    const rounds = randomArrangement(12, 11);
    const before = copyRounds(rounds);
    const cost = optimizeOpponents(rounds, 12, performance.now() - 1);
    assertEqual(rounds, before);
    assertEqual(cost, arrangementCost(12, before));
  });

  test('findWhistRound finds a valid whist round for every tournament size (5 runs each)', () => {
    // Collect every failure, so one slow size does not hide the others.
    const failures = [];
    for (const m of STARTER_MODULI) {
      for (let run = 0; run < 5; run++) {
        const seed = m * 100 + run;
        useSeed(seed);
        const context = `${m + 1} players, seed ${seed}`;
        const start = performance.now();
        const tables = findWhistRound(m, start + WHIST_TIME_MS);
        if (!tables) {
          failures.push(`${context}: no whist round found within ${WHIST_TIME_MS} ms`);
          continue;
        }
        checkWhistRound(m, tables, context);
      }
    }
    assert(failures.length === 0, failures.join('\n'));
  });

  test('searchWhistRound gives up when the step limit is reached', () => {
    for (const m of STARTER_MODULI) assertEqual(searchWhistRound(m, 0), null, `m = ${m}`);
  });

  test('findWhistRound returns null when the deadline has passed', () => {
    assertEqual(findWhistRound(31, performance.now() - 1), null);
  });

  test('whistRounds develops a whist round into a perfect schedule for every tournament size', () => {
    for (const m of STARTER_MODULI) {
      useSeed(m);
      const n = m + 1;
      const context = `${n} players`;
      const tables = findWhistRound(m, performance.now() + WHIST_TIME_MS);
      assert(tables, `${context}: no whist round found within ${WHIST_TIME_MS} ms`);
      const rounds = whistRounds(m, tables);
      const { partners, opponents } = checkClassicRounds(indices(n), toMatches(rounds), n - 1, context);
      assertPartnersExactlyOnce(indices(n), partners, context);
      assertOpponentRange(indices(n), opponents, 2, 2, context);
    }
  });

  test('optimizeOpponents returns 0 for 4 players', () => {
    for (const roundCount of [1, 2, 3]) {
      useSeed(roundCount);
      assertEqual(optimizeOpponents(randomArrangement(4, roundCount), 4, performance.now() + 100), 0, `${roundCount} rounds`);
    }
  });
});
