/**
 * Shared checks for generated schedules, used by the schedule logic tests and the wizard tests.
 * Every check takes an optional `context` that prefixes its failure messages (e.g. the seed).
 */
import { assert, assertEqual, sorted } from './utils.js';

export const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const increment = (map, key) => map.set(key, (map.get(key) || 0) + 1);
const prefix = (context) => (context ? `${context}: ` : '');

/**
 * Checks the structure of Classic rounds ([{ side1, side2 }]): the number of rounds, n / 4 matches
 * per round, two players per side and every given player exactly once per round.
 * Returns the partner and opponent counts per player pair (keyed by pairKey).
 */
export function checkClassicRounds(ids, rounds, roundCount, context = '') {
  const label = prefix(context);
  assertEqual(rounds.length, roundCount, `${label}number of rounds`);
  const partners = new Map();
  const opponents = new Map();
  rounds.forEach((round, r) => {
    assertEqual(round.length, ids.length / 4, `${label}round ${r + 1}: matches per round`);
    for (const m of round) {
      assertEqual(m.side1.length, 2, `${label}round ${r + 1}: two players per side`);
      assertEqual(m.side2.length, 2, `${label}round ${r + 1}: two players per side`);
      increment(partners, pairKey(m.side1[0], m.side1[1]));
      increment(partners, pairKey(m.side2[0], m.side2[1]));
      for (const a of m.side1) {
        for (const b of m.side2) increment(opponents, pairKey(a, b));
      }
    }
    assertEqual(sorted(round.flatMap((m) => [...m.side1, ...m.side2])), sorted(ids),
      `${label}round ${r + 1}: everyone plays exactly once`);
  });
  return { partners, opponents };
}

/** Every pair of players partners exactly once (complete Classic schedule). */
export function assertPartnersExactlyOnce(ids, partners, context = '') {
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      assertEqual(partners.get(pairKey(ids[i], ids[j])), 1, `${prefix(context)}${ids[i]} partners ${ids[j]} exactly once`);
    }
  }
}

/** No pair of players partners more than once (Classic schedule with a round limit). */
export function assertPartnersAtMostOnce(partners, context = '') {
  for (const [key, count] of partners) assertEqual(count, 1, `${prefix(context)}${key} partners only once`);
}

/** Every pair of players (including pairs that never meet) faces each other between min and max times. */
export function assertOpponentRange(ids, opponents, min, max, context = '') {
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const count = opponents.get(pairKey(ids[i], ids[j])) || 0;
      assert(count >= min && count <= max,
        `${prefix(context)}${ids[i]} vs ${ids[j]} meet ${count} times (expected ${min} to ${max})`);
    }
  }
}

/**
 * Sum of squared opponent counts minus the ideal spread (the n * rounds opponent pairings
 * distributed over all player pairs so that every count is q or q + 1). 0 means the opponents
 * are spread perfectly evenly; it can never be negative.
 */
export function opponentExcess(ids, opponents, roundCount) {
  const n = ids.length;
  const pairCount = (n * (n - 1)) / 2;
  const total = n * roundCount;
  const q = Math.floor(total / pairCount);
  const r = total - q * pairCount;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) sum += (opponents.get(pairKey(ids[i], ids[j])) || 0) ** 2;
  }
  return sum - (r * (q + 1) ** 2 + (pairCount - r) * q ** 2);
}

/**
 * Checks Team rounds ([{ team1Id, team2Id }]): the number of rounds, every team exactly once per
 * round, no team playing itself, and every pairing exactly once (`exact`) or at most once.
 */
export function checkTeamRounds(ids, rounds, roundCount, exact, context = '') {
  const label = prefix(context);
  assertEqual(rounds.length, roundCount, `${label}number of rounds`);
  const meetings = new Map();
  rounds.forEach((round, r) => {
    assertEqual(round.length, ids.length / 2, `${label}round ${r + 1}: matches per round`);
    assertEqual(sorted(round.flatMap((m) => [m.team1Id, m.team2Id])), sorted(ids),
      `${label}round ${r + 1}: every team plays exactly once`);
    for (const m of round) {
      assert(m.team1Id !== m.team2Id, `${label}a team never plays itself`);
      increment(meetings, pairKey(m.team1Id, m.team2Id));
    }
  });
  if (exact) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        assertEqual(meetings.get(pairKey(ids[i], ids[j])), 1, `${label}${ids[i]} meets ${ids[j]} exactly once`);
      }
    }
  } else {
    for (const [key, count] of meetings) assertEqual(count, 1, `${label}${key} meet only once`);
  }
}
