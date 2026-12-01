// Logic tests: js/schedule.js
import { describe, test, assert, assertEqual, sorted } from './utils.js';
import { generateClassicSchedule, generateTeamSchedule } from '../js/schedule.js';

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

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

/** Checks the structural guarantees of a Classic schedule and returns the opponent counts. */
function checkClassicSchedule(n) {
  const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
  const rounds = generateClassicSchedule(ids);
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

describe('schedule.js: Team Americano', () => {
  for (const n of [2, 4, 6, 8]) {
    test(`${n} teams: every team plays every other team exactly once`, () => checkTeamSchedule(n));
  }

  test('does not modify the input list', () => {
    const ids = ['a', 'b', 'c', 'd'];
    generateTeamSchedule(ids);
    assertEqual(ids, ['a', 'b', 'c', 'd']);
  });
});

describe('schedule.js: Classic Americano', () => {
  for (const n of [4, 8, 12, 16]) {
    test(`${n} players: everyone partners everyone else exactly once`, () => { checkClassicSchedule(n); });
  }

  test('4 players: everyone faces every other player exactly twice', () => {
    const { ids, opponents } = checkClassicSchedule(4);
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) assertEqual(opponents.get(pairKey(ids[i], ids[j])), 2);
    }
  });

  test('8 players: opponents are spread evenly (every pair meets 1 to 3 times)', () => {
    const { ids, opponents } = checkClassicSchedule(8);
    for (let i = 0; i < 8; i++) {
      for (let j = i + 1; j < 8; j++) {
        const count = opponents.get(pairKey(ids[i], ids[j])) || 0;
        assert(count >= 1 && count <= 3, `${ids[i]} vs ${ids[j]} meet ${count} times`);
      }
    }
  });

  test('16 players: schedule is generated within about a second', () => {
    const start = performance.now();
    generateClassicSchedule(Array.from({ length: 16 }, (_, i) => `p${i}`));
    const elapsed = performance.now() - start;
    assert(elapsed < 1000, `took ${Math.round(elapsed)} ms`);
  });

  test('uses the given player ids', () => {
    const ids = ['x1', 'x2', 'x3', 'x4'];
    const used = new Set(generateClassicSchedule(ids).flat().flatMap((m) => [...m.side1, ...m.side2]));
    assertEqual(sorted([...used]), ids);
  });
});
