// UI tests: tournament details (js/views/details.js)
import {
  describe, test, assert, assertEqual, stub, app, dialog, $, $$, text,
  click, typeInto, waitFor, answerDialog, captureDownloads,
} from './utils.js';
import {
  WTL_310, classicTournament, teamTournament, FINISHED_CLASSIC_SCORES, FINISHED_TEAM_SCORES,
} from './fixtures.js';
import { applyLanguage } from '../js/i18n.js';
import { getTournament, saveTournament } from '../js/storage.js';
import { isFinished } from '../js/ranking.js';
import { leaderboardCsv, matchesCsv, leaderboardText } from '../js/export.js';
import { renderDetails } from '../js/views/details.js';

const tabs = () => $$('.tab');
const activeTab = () => $('.tab.active');
const scoreInputs = (card = $('.match-card')) => $$('.score-input', card);
const stateBadge = () => $('.title-bar-right .badge');

function openDetails(tournament, tab = 'lb') {
  saveTournament(tournament);
  renderDetails(app, tournament.id, tab);
}

describe('UI: details – tabs and leaderboard', () => {
  test('unknown tournament shows "not found"', () => {
    renderDetails(app, 'missing', 'lb');
    assertEqual(text($('h1')), 'Tournament');
    assertEqual(text($('.empty-title')), 'Tournament not found');
    click($('.empty-state button'));
    assertEqual(location.hash, '#/');
  });

  test('has a leaderboard tab plus one tab per round', () => {
    openDetails(classicTournament());
    assertEqual(text($('h1')), 'Friday Americano');
    assertEqual(tabs().map(text), ['Leaderboard', 'R1', 'R2', 'R3']);
    assertEqual(text(activeTab()), 'Leaderboard');
    assertEqual(activeTab().getAttribute('aria-selected'), 'true');
  });

  test('opens the tab given in the route, falling back to the leaderboard', () => {
    openDetails(classicTournament(), 'r2');
    assertEqual(text(activeTab()), 'R2');
    assertEqual(text($('.round-head .section-title')), 'Round 2');
    app.replaceChildren();
    renderDetails(app, 'tc', 'r9');
    assertEqual(text(activeTab()), 'Leaderboard');
  });

  test('clicking a tab switches content and updates the URL', () => {
    openDetails(classicTournament());
    click(tabs()[3]);
    assertEqual(text(activeTab()), 'R3');
    assertEqual(location.hash, '#/t/tc/r3');
    assertEqual(text($('.round-head .section-title')), 'Round 3');
    assertEqual(text($('.round-head .muted')), '1 match');
    click(tabs()[0]);
    assert($('table.leaderboard'), 'leaderboard shown again');
    assertEqual(location.hash, '#/t/tc/lb');
  });

  test('status badge shows Open', () => {
    openDetails(classicTournament({ scores: [[20, 12]] }));
    assertEqual(text(stateBadge()), 'Open');
    assert(stateBadge().classList.contains('badge-open'), 'open class');
  });

  test('leaderboard rows, columns and meta info', () => {
    openDetails(classicTournament({ scores: [[20, 12], [18, 14]] }));
    assertEqual($$('.leaderboard th').map(text), ['#', 'Player', 'W/T/L', 'Points', '+/−']);
    assertEqual($$('.leaderboard-meta span').map(text), ['Classic Americano', '2 / 3 matches played']);
    const rows = $$('.leaderboard tbody tr').map((tr) => $$('td', tr).map(text));
    assertEqual(rows, [
      ['1', 'Alice', '2/0/0', '38', '+12'],
      ['2', 'Bob', '1/0/1', '34', '+4'],
      ['3', 'Cara', '1/0/1', '30', '-4'],
      ['4', 'Dan', '0/0/2', '26', '-12'],
    ]);
  });

  test('top three rows get podium classes once they have played', () => {
    openDetails(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    assertEqual($$('.leaderboard tbody tr').map((tr) => tr.className), ['podium podium-1', 'podium podium-2', 'podium podium-3', '']);
    app.replaceChildren();
    openDetails(classicTournament({ id: 'fresh' }));
    assert($$('.leaderboard tbody tr').every((tr) => tr.className === ''), 'no podium before any match');
  });

  test('the column of the rank mode is highlighted', () => {
    const highlighted = () => $$('.leaderboard th').findIndex((th) => th.classList.contains('col-highlight'));
    openDetails(classicTournament({ rankMode: 'points' }));
    assertEqual(highlighted(), 3);
    app.replaceChildren();
    openDetails(classicTournament({ rankMode: 'wins' }));
    assertEqual(highlighted(), 2);
    app.replaceChildren();
    openDetails(classicTournament({ rankMode: 'diff' }));
    assertEqual(highlighted(), 4);
    assert($$('.leaderboard tbody tr').every((tr) => tr.children[4].classList.contains('col-highlight')), 'cells highlighted too');
  });

  test('note explains the ranking and points (per round)', () => {
    openDetails(classicTournament());
    assertEqual(text($('.leaderboard-note')), 'Ranked by Won points, tie break: Point difference. 32 points per round.');
  });

  test('note explains the ranking and points (win / tie / loss)', () => {
    openDetails(classicTournament({ points: WTL_310, rankMode: 'wins', tieBreak: 'diff' }));
    assertEqual(text($('.leaderboard-note')), 'Ranked by Number of wins, tie break: Point difference. Win 3 · Tie 1 · Loss 0 points.');
    assertEqual($$('.leaderboard th')[3].getAttribute('title'), 'Points from wins / ties / losses');
  });

  test('team leaderboard shows team names and members', () => {
    openDetails(teamTournament());
    assertEqual($$('.leaderboard th')[1].textContent, 'Team');
    assertEqual($$('.lb-name').map(text), ['Aces', 'Blasters', 'Comets', 'Drops']);
    assertEqual($$('.lb-members').map(text), ['Anna & Ben', 'Cleo & Dave', 'Emma & Finn', 'Gina & Hugo']);
    assertEqual(text($$('.leaderboard-meta span')[0]), 'Team Americano');
  });

  test('no winner banner or export while the tournament is open', () => {
    openDetails(classicTournament({ scores: [[20, 12], [18, 14]] }));
    assertEqual($('.winner-banner'), null);
    assertEqual($('.leaderboard-export'), null);
  });

  test('delete: OK removes the tournament and returns to the list', async () => {
    saveTournament(classicTournament({ id: 'keep', title: 'Keep me' }));
    openDetails(classicTournament());
    click($('button[aria-label="Delete tournament"]'));
    await waitFor(() => dialog.open, 'dialog to open');
    assertEqual(text(dialog.querySelector('.dialog-message')), '"Friday Americano" and all its results will be deleted permanently.');
    await answerDialog('ok');
    await waitFor(() => location.hash === '#/', 'navigation to the list');
    assertEqual(getTournament('tc'), null);
    assert(getTournament('keep'), 'other tournaments stay');
  });

  test('delete: Cancel keeps the tournament', async () => {
    openDetails(classicTournament());
    click($('button[aria-label="Delete tournament"]'));
    await answerDialog('cancel');
    assert(getTournament('tc'), 'tournament still stored');
    assertEqual(location.hash, '');
  });

  test('back button returns to the list', () => {
    openDetails(classicTournament());
    click($('button[aria-label="Back to tournaments"]'));
    assertEqual(location.hash, '#/');
  });
});

describe('UI: details – entering scores', () => {
  test('classic match card shows players, team labels and empty inputs', () => {
    openDetails(classicTournament(), 'r1');
    const card = $('.match-card');
    assertEqual(text($('.match-label', card)), 'Match 1');
    assertEqual([text($('.match-team.left', card)), text($('.match-team.right', card))], ['Team 1', 'Team 2']);
    assertEqual($$('.match-player', card).map(text), ['Alice', 'Bob', 'Cara', 'Dan']);
    assertEqual(text($('.match-vs', card)), 'VS');
    assertEqual(scoreInputs().map((i) => i.value), ['', '']);
    assertEqual(scoreInputs().map((i) => i.getAttribute('max')), ['32', '32']);
    assertEqual(scoreInputs()[0].getAttribute('aria-label'), 'Score Team 1');
    assert(!card.classList.contains('complete'), 'not complete');
  });

  test('team match card shows team names', () => {
    openDetails(teamTournament(), 'r1');
    const cards = $$('.match-card');
    assertEqual(cards.length, 2);
    assertEqual([text($('.match-team.left', cards[0])), text($('.match-team.right', cards[0]))], ['Aces', 'Blasters']);
    assertEqual($$('.match-player', cards[0]).map(text), ['Anna', 'Ben', 'Cleo', 'Dave']);
    assertEqual(scoreInputs(cards[0])[1].getAttribute('aria-label'), 'Score Blasters');
  });

  test('per round: entering one score fills in the other and saves', () => {
    openDetails(classicTournament(), 'r1');
    const [s1, s2] = scoreInputs();
    typeInto(s1, '20');
    assertEqual(s2.value, '12');
    const stored = getTournament('tc').rounds[0][0];
    assertEqual([stored.score1, stored.score2], [20, 12]);
    typeInto(s2, '30');
    assertEqual(s1.value, '2');
    const updated = getTournament('tc').rounds[0][0];
    assertEqual([updated.score1, updated.score2], [2, 30]);
  });

  test('per round: scores above the round total are capped', () => {
    openDetails(classicTournament(), 'r1');
    const [s1, s2] = scoreInputs();
    typeInto(s1, '40');
    assertEqual([s1.value, s2.value], ['32', '0']);
    assertEqual(getTournament('tc').rounds[0][0].score1, 32);
  });

  test('per round: clearing a score clears both', () => {
    openDetails(classicTournament({ scores: [[20, 12]] }), 'r1');
    const [s1, s2] = scoreInputs();
    assertEqual([s1.value, s2.value], ['20', '12']);
    typeInto(s1, '');
    assertEqual(s2.value, '');
    const stored = getTournament('tc').rounds[0][0];
    assertEqual([stored.score1, stored.score2], [null, null]);
  });

  test('win / tie / loss: scores are independent and capped at 999', () => {
    openDetails(classicTournament({ points: WTL_310 }), 'r1');
    const [s1, s2] = scoreInputs();
    assertEqual(s1.getAttribute('max'), '999');
    typeInto(s1, '6');
    assertEqual(s2.value, '', 'other score is not filled in');
    assertEqual(getTournament('tc').rounds[0][0].score2, null);
    assert(!$('.match-card').classList.contains('complete'), 'incomplete with one score');
    typeInto(s2, '1500');
    assertEqual(s2.value, '999');
    const stored = getTournament('tc').rounds[0][0];
    assertEqual([stored.score1, stored.score2], [6, 999]);
  });

  test('win / tie / loss: clearing one score keeps the other', () => {
    openDetails(classicTournament({ points: WTL_310, scores: [[6, 3]] }), 'r1');
    const [s1, s2] = scoreInputs();
    typeInto(s1, '');
    assertEqual(s2.value, '3');
    const stored = getTournament('tc').rounds[0][0];
    assertEqual([stored.score1, stored.score2], [null, 3]);
    assert(!$('.match-card').classList.contains('complete'), 'incomplete with one score');
  });

  test('a scored match is marked complete and the winner highlighted', () => {
    openDetails(classicTournament(), 'r1');
    const card = $('.match-card');
    typeInto(scoreInputs()[0], '20');
    assert(card.classList.contains('complete'), 'card complete');
    assert($('.match-team.left', card).classList.contains('winner'), 'left side wins');
    assert(!$('.match-team.right', card).classList.contains('winner'), 'right side does not');
    typeInto(scoreInputs()[0], '16');
    assert(!$('.match-team.left', card).classList.contains('winner') && !$('.match-team.right', card).classList.contains('winner'), 'tie: no winner');
  });

  test('a completed round gets a check mark on its tab', () => {
    openDetails(teamTournament(), 'r1');
    const r1 = tabs()[1];
    const [m1, m2] = $$('.match-card');
    typeInto(scoreInputs(m1)[0], '20');
    assert(!r1.classList.contains('complete'), 'one of two matches scored');
    typeInto(scoreInputs(m2)[0], '10');
    assert(r1.classList.contains('complete'), 'round complete');
    assert($('.tab-check .icon', r1), 'tab has a check icon');
  });

  test('scoring the last match marks the tournament finished', () => {
    openDetails(classicTournament({ scores: [[20, 12], [18, 14]] }), 'r3');
    assertEqual(text(stateBadge()), 'Open');
    typeInto(scoreInputs()[0], '16');
    assertEqual(text(stateBadge()), 'Finished');
    assert(stateBadge().classList.contains('badge-finished'), 'finished class');
    assert(isFinished(getTournament('tc')), 'stored tournament is finished');
  });

  test('the leaderboard reflects newly entered scores', () => {
    openDetails(classicTournament(), 'r1');
    typeInto(scoreInputs()[0], '25');
    click(tabs()[0]);
    assertEqual(text($('.leaderboard-meta span:last-child')), '1 / 3 matches played');
    const firstRow = $$('.leaderboard tbody tr')[0];
    assertEqual(text($('.lb-name', firstRow)), 'Alice');
    assertEqual(text(firstRow.children[3]), '25');
  });
});

describe('UI: details – winner and export', () => {
  test('shows the winner below a trophy when finished', () => {
    openDetails(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    const banner = $('.winner-banner');
    assert(banner, 'winner banner shown');
    assertEqual($('.winner-trophy', banner).getAttribute('src'), 'assets/trophy.svg');
    assertEqual(text($('.winner-label', banner)), 'Winner');
    assertEqual(text($('.winner-name', banner)), 'Congratulations, Alice!');
    assertEqual(text($('.winner-stats', banner)), '54 points · 2W 1T 0L');
    assertEqual(text(stateBadge()), 'Finished');
  });

  test('joint winners are all congratulated', () => {
    openDetails(classicTournament({ scores: [[16, 16], [16, 16], [16, 16]] }));
    const banner = $('.winner-banner');
    assertEqual(text($('.winner-label', banner)), 'Joint winners');
    assertEqual(text($('.winner-name', banner)), 'Congratulations, Alice & Bob & Cara & Dan!');
    assertEqual(text($('.winner-stats', banner)), '48 points · 0W 3T 0L');
  });

  test('team winner banner lists the team members', () => {
    openDetails(teamTournament({ scores: FINISHED_TEAM_SCORES }));
    const banner = $('.winner-banner');
    assertEqual(text($('.winner-name', banner)), 'Congratulations, Aces!');
    assertEqual($$('p.muted', banner).map(text), ['Anna & Ben']);
  });

  test('winner banner in German', () => {
    applyLanguage('de');
    openDetails(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    assertEqual(text($('.winner-name')), 'Herzlichen Glückwunsch, Alice!');
  });

  test('finished tournaments offer CSV downloads and copy', () => {
    openDetails(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    assertEqual($$('.leaderboard-export button').map(text), ['Leaderboard CSV', 'Matches CSV', 'Copy leaderboard']);
  });

  test('CSV buttons download the leaderboard and the matches', async () => {
    const downloads = captureDownloads();
    const t = classicTournament({ scores: FINISHED_CLASSIC_SCORES });
    openDetails(t);
    const [lbButton, matchesButton] = $$('.leaderboard-export button');
    click(lbButton);
    click(matchesButton);
    assertEqual(downloads.map((d) => d.name), ['Friday Americano - leaderboard.csv', 'Friday Americano - matches.csv']);
    const decode = async (blob) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blob.arrayBuffer());
    assertEqual(await decode(downloads[0].blob), leaderboardCsv(t));
    assertEqual(await decode(downloads[1].blob), matchesCsv(t));
  });

  test('copy puts the leaderboard text on the clipboard', async () => {
    let written = null;
    stub(navigator, 'clipboard', { writeText: async (value) => { written = value; } });
    const t = classicTournament({ scores: FINISHED_CLASSIC_SCORES });
    openDetails(t);
    const button = $$('.leaderboard-export button')[2];
    click(button);
    await waitFor(() => text(button) === 'Copied!', '"Copied!" label');
    assertEqual(written, leaderboardText(t));
  });

  test('copy shows an error when the clipboard is unavailable', async () => {
    stub(navigator, 'clipboard', { writeText: async () => { throw new Error('denied'); } });
    openDetails(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    const button = $$('.leaderboard-export button')[2];
    click(button);
    await waitFor(() => text(button) === 'Copy failed', '"Copy failed" label');
  });
});
