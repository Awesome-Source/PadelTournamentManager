export const TIME_BUDGET_MS = 5000;
const ITERATIONS_PER_RESTART = 20000;

/**
 * Number of rounds of a complete schedule: in Classic everyone partners everyone once
 * (players - 1 rounds), in Team every team plays every other team once (teams - 1 rounds).
 */
export function maxRounds(format, playerCount) {
  return format === 'team' ? playerCount / 2 - 1 : playerCount - 1;
}

function shuffle(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Round-robin circle method: for an even number of items returns items.length - 1 rounds,
 * each containing items.length / 2 pairs. Every pair of items occurs exactly once.
 */
export function circleRounds(items) {
  const n = items.length;
  const fixed = items[0];
  const rest = items.slice(1);
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [[fixed, rest[0]]];
    for (let i = 1; i < n / 2; i++) {
      pairs.push([rest[i], rest[rest.length - i]]);
    }
    rounds.push(pairs);
    rest.unshift(rest.pop());
  }
  return rounds;
}

const STARTER_ATTEMPTS = 20;
const STARTER_STEPS_PER_ATTEMPT = 5000;

/**
 * Random starter of Z_m (m odd): pairs the elements 1..m-1 so that every difference
 * ±1..±(m-1)/2 occurs exactly once. Returns the pairs as [a, b].
 * The randomized backtracking search is restarted when it takes too many steps; if every
 * attempt fails, the patterned starter {i, m-i} (the circle method) is returned.
 * `attempts` and `steps` default to the production limits; tests lower them to force the fallback.
 */
export function randomStarter(m, attempts = STARTER_ATTEMPTS, steps = STARTER_STEPS_PER_ATTEMPT) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const pairs = searchStarter(m, steps);
    if (pairs) return pairs;
  }
  return patternedStarter(m);
}

/** The patterned starter {i, m-i} of Z_m (m odd), which corresponds to the circle method. */
export function patternedStarter(m) {
  const pairs = [];
  for (let i = 1; i <= (m - 1) / 2; i++) pairs.push([i, m - i]);
  return pairs;
}

/** One randomized backtracking attempt; returns null when the step limit is reached. */
export function searchStarter(m, maxSteps) {
  const partner = new Array(m).fill(-1);
  const usedDiff = new Array((m + 1) / 2).fill(false);
  let steps = 0;
  const solve = () => {
    if (++steps > maxSteps) return false;
    let x = 1;
    while (x < m && partner[x] !== -1) x++;
    if (x === m) return true;
    const candidates = [];
    for (let y = x + 1; y < m; y++) if (partner[y] === -1) candidates.push(y);
    for (const y of shuffle(candidates)) {
      const d = Math.min(y - x, m - (y - x));
      if (usedDiff[d]) continue;
      partner[x] = y;
      partner[y] = x;
      usedDiff[d] = true;
      if (solve()) return true;
      partner[x] = -1;
      partner[y] = -1;
      usedDiff[d] = false;
      if (steps > maxSteps) return false;
    }
    return false;
  };
  if (!solve()) return null;
  const pairs = [];
  for (let x = 1; x < m; x++) if (partner[x] > x) pairs.push([x, partner[x]]);
  return pairs;
}

/**
 * 1-rotational round robin from a random starter: for an even number of items returns
 * items.length - 1 rounds, each containing items.length / 2 pairs. Every pair of items
 * occurs exactly once. Unlike the circle method (which always yields the same structure
 * up to relabelling), different starters yield structurally different schedules, so the
 * opponent optimizer gets genuinely different partner structures to work with.
 */
export function starterRounds(items) {
  const m = items.length - 1;
  const fixed = items[m];
  const starter = randomStarter(m);
  const rounds = [];
  for (let r = 0; r < m; r++) {
    const pairs = [[fixed, items[r]]];
    for (const [a, b] of starter) pairs.push([items[(a + r) % m], items[(b + r) % m]]);
    rounds.push(pairs);
  }
  return rounds;
}

// Part of the time budget spent searching for a perfect (whist) schedule before falling back
// to optimizing a starter schedule.
export const WHIST_TIME_MS = 2000;
const WHIST_STEPS_PER_ATTEMPT = 100000;

/**
 * Searches for the initial round of a 1-rotational whist tournament on Z_m ∪ {∞}
 * (m = players - 1, ∞ represented by m) until one is found or the deadline passes.
 * Returns null if none was found in time. Developing the round (whistRounds) gives a
 * complete schedule in which every pair partners exactly once and faces each other exactly twice.
 */
export function findWhistRound(m, deadline) {
  while (performance.now() < deadline) {
    const tables = searchWhistRound(m, WHIST_STEPS_PER_ATTEMPT);
    if (tables) return tables;
  }
  return null;
}

/**
 * One attempt to find the initial round of a whist tournament on Z_m ∪ {∞}; returns null if it fails.
 * The round is a list of tables [[a, b], [c, d]]: partners a, b against partners c, d. ∞ is
 * represented by m and is in the first table, partnered with 0.
 * Every difference ±1..±(m-1)/2 between elements of Z_m must occur exactly once between partners
 * and exactly twice between opponents; pairings with ∞ carry no difference. Developing such a round
 * over Z_m then pairs every two players exactly once as partners and exactly twice as opponents
 * (∞ faces every element twice because its two opponents differ).
 *
 * The partners are a random starter, which satisfies the partner condition, plus the pair {∞, 0}.
 * A backtracking search then pairs these pairs up into tables so that no opponent difference occurs
 * more than twice (all of them then occur exactly twice). The attempt fails if this starter allows
 * no such pairing or the step limit is reached.
 */
export function searchWhistRound(m, maxSteps) {
  const half = (m - 1) / 2;
  const pairs = [[m, 0], ...randomStarter(m)];
  const matched = new Array(pairs.length).fill(false);
  const opponentCount = new Array(half + 1).fill(0);
  const diff = (a, b) => {
    const d = Math.abs(a - b);
    return Math.min(d, m - d);
  };
  // Only the first pair contains ∞ (and is always the first side of its table).
  const opponentDiffs = ([a, b], [c, d]) =>
    (a === m ? [diff(b, c), diff(b, d)] : [diff(a, c), diff(a, d), diff(b, c), diff(b, d)]);
  const tables = [];
  let steps = 0;

  const solve = () => {
    const i = matched.indexOf(false);
    if (i === -1) return true;
    matched[i] = true;
    const candidates = [];
    for (let j = i + 1; j < pairs.length; j++) if (!matched[j]) candidates.push(j);
    for (const j of shuffle(candidates)) {
      if (++steps > maxSteps) break;
      const diffs = opponentDiffs(pairs[i], pairs[j]);
      for (const d of diffs) opponentCount[d]++;
      if (diffs.every((d) => opponentCount[d] <= 2)) {
        matched[j] = true;
        tables.push([pairs[i], pairs[j]]);
        if (solve()) return true;
        tables.pop();
        matched[j] = false;
      }
      for (const d of diffs) opponentCount[d]--;
    }
    matched[i] = false;
    return false;
  };

  return solve() ? tables.map(([p, q]) => [p.slice(), q.slice()]) : null;
}

/**
 * Develops a whist initial round over Z_m: round r adds r (mod m) to every element except ∞ (m).
 * Returns m rounds of partner pairs; pairs at positions 2k and 2k+1 form match k.
 */
export function whistRounds(m, tables) {
  const shift = (x, r) => (x === m ? m : (x + r) % m);
  const rounds = [];
  for (let r = 0; r < m; r++) {
    rounds.push(tables.flatMap(([p, q]) => [p.map((x) => shift(x, r)), q.map((x) => shift(x, r))]));
  }
  return rounds;
}

/** Shuffles the matches of a round (pairs 2k and 2k+1), the two sides of each match and the players of each side. */
function shuffleMatches(pairs) {
  const flip = (a, b) => (Math.random() < 0.5 ? [a, b] : [b, a]);
  const matches = [];
  for (let k = 0; k < pairs.length; k += 2) {
    matches.push(flip(flip(...pairs[k]), flip(...pairs[k + 1])));
  }
  return shuffle(matches).flat();
}

/**
 * Team Americano: every team plays every other team at most once. With the default
 * roundCount (teams - 1) every team plays every other team exactly once.
 * Returns roundCount rounds of matches: [{ team1Id, team2Id }].
 */
export function generateTeamSchedule(teamIds, roundCount = teamIds.length - 1) {
  return shuffle(circleRounds(shuffle(teamIds))).slice(0, roundCount).map((pairs) =>
    shuffle(pairs).map(([a, b]) => (Math.random() < 0.5 ? { team1Id: a, team2Id: b } : { team1Id: b, team2Id: a })),
  );
}

/**
 * Classic Americano: every player partners every other player at most once and
 * opponents are spread as evenly as possible. With the default roundCount (players - 1)
 * everyone partners everyone exactly once and faces everyone exactly twice (a whist schedule),
 * provided the whist search succeeds in time; otherwise the opponents are optimized.
 * Returns roundCount rounds of matches: [{ side1: [a, b], side2: [c, d] }].
 */
export function generateClassicSchedule(playerIds, roundCount = playerIds.length - 1) {
  const n = playerIds.length;
  const indices = playerIds.map((_, i) => i);
  const deadline = performance.now() + TIME_BUDGET_MS;
  const whist = findWhistRound(n - 1, Math.min(deadline, performance.now() + WHIST_TIME_MS));

  let best = null;
  let bestCost = Infinity;
  do {
    // A subset of the rounds of a complete schedule keeps every partner pair unique;
    // the opponents are then optimized for exactly the rounds that will be played.
    // A complete whist schedule is already optimal; a subset of its rounds is a good start,
    // because no pair meets more than twice. Each restart relabels the players at random.
    let rounds;
    if (whist) {
      const labels = shuffle(indices);
      rounds = shuffle(whistRounds(n - 1, whist))
        .slice(0, roundCount)
        .map((round) => shuffleMatches(round.map((pair) => pair.map((i) => labels[i]))));
    } else {
      rounds = shuffle(starterRounds(shuffle(indices))).slice(0, roundCount).map(shuffle);
    }
    const cost = optimizeOpponents(rounds, n, deadline);
    if (cost < bestCost) {
      bestCost = cost;
      best = rounds.map((round) => round.map((pair) => pair.slice()));
    }
  } while (bestCost > 0 && performance.now() < deadline);

  return shuffle(best).map((pairs) => {
    const matches = [];
    for (let k = 0; k < pairs.length; k += 2) {
      matches.push({
        side1: pairs[k].map((i) => playerIds[i]),
        side2: pairs[k + 1].map((i) => playerIds[i]),
      });
    }
    return matches;
  });
}

/**
 * Each round is a list of partner pairs; pairs at positions 2k and 2k+1 form match k.
 * Swaps pairs between matches of the same round (simulated annealing) to minimise
 * the sum of squared opponent counts, i.e. to spread opponents as evenly as possible.
 * The cost is measured relative to the ideal spread (all counts differ by at most one),
 * so a cost of 0 means the arrangement is optimal. Mutates `rounds` into the best
 * arrangement found and returns its cost.
 */
export function optimizeOpponents(rounds, n, deadline) {
  const pairsPerRound = rounds[0].length;
  const counts = Array.from({ length: n }, () => new Array(n).fill(0));

  const addMatch = (p, q, d) => {
    for (const a of p) {
      for (const b of q) {
        counts[a][b] += d;
        counts[b][a] += d;
      }
    }
  };
  // Cost change when the opponent count between every player of p and every player of q changes by d.
  const deltaFor = (p, q, d) => {
    let delta = 0;
    for (const a of p) {
      for (const b of q) delta += 2 * d * counts[a][b] + 1;
    }
    return delta;
  };

  for (const round of rounds) {
    for (let k = 0; k < round.length; k += 2) addMatch(round[k], round[k + 1], 1);
  }

  // Ideal spread: the n * rounds opponent pairings distributed over all player pairs
  // so that every count is q or q + 1.
  const pairCount = (n * (n - 1)) / 2;
  const total = n * rounds.length;
  const q = Math.floor(total / pairCount);
  const r = total - q * pairCount;
  let cost = -(r * (q + 1) ** 2 + (pairCount - r) * q ** 2);
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) cost += counts[a][b] ** 2;
  }

  // With a single match per round there is nothing to rearrange.
  if (pairsPerRound <= 2) return cost;

  let bestCost = cost;
  let bestRounds = rounds.map((round) => round.slice());

  for (let iter = 0; iter < ITERATIONS_PER_RESTART && cost > 0; iter++) {
    if ((iter & 1023) === 0 && performance.now() > deadline) break;

    const round = rounds[Math.floor(Math.random() * rounds.length)];
    const p = Math.floor(Math.random() * pairsPerRound);
    let q = Math.floor(Math.random() * (pairsPerRound - 2));
    // Pick q from a different match than p.
    const matchStart = p - (p % 2);
    if (q >= matchStart) q += 2;

    const P = round[p];
    const Pp = round[p ^ 1];
    const Q = round[q];
    const Qq = round[q ^ 1];

    // The four affected player groupings are disjoint, so the deltas can be summed.
    const delta =
      deltaFor(P, Pp, -1) + deltaFor(Q, Qq, -1) + deltaFor(P, Qq, 1) + deltaFor(Q, Pp, 1);

    const temperature = 1.5 * (1 - iter / ITERATIONS_PER_RESTART) + 0.05;
    if (delta <= 0 || Math.random() < Math.exp(-delta / temperature)) {
      addMatch(P, Pp, -1);
      addMatch(Q, Qq, -1);
      addMatch(P, Qq, 1);
      addMatch(Q, Pp, 1);
      round[p] = Q;
      round[q] = P;
      cost += delta;
      if (cost < bestCost) {
        bestCost = cost;
        bestRounds = rounds.map((r) => r.slice());
      }
    }
  }

  bestRounds.forEach((round, i) => { rounds[i] = round; });
  return bestCost;
}
