// UI tests: tournament list (js/views/list.js)
import { describe, test, assert, assertEqual, app, $, $$, text, click, pressKey, resetHash } from './utils.js';
import { classicTournament, teamTournament, FINISHED_TEAM_SCORES } from './fixtures.js';
import { saveTournaments } from '../js/storage.js';
import { renderList } from '../js/views/list.js';

describe('UI: tournament list', () => {
  test('shows the title bar with settings and add buttons', () => {
    renderList(app);
    assertEqual(text($('h1')), 'Tournaments');
    assert($('button[aria-label="Settings"]'), 'settings button');
    assert($('button[aria-label="Add tournament"]'), 'add button');
  });

  test('shows an empty state without tournaments', () => {
    renderList(app);
    assertEqual(text($('.empty-title')), 'No tournaments yet');
    assertEqual($$('.tournament-card').length, 0);
  });

  test('lists tournaments newest first', () => {
    saveTournaments([
      classicTournament({ id: 'old', title: 'Old', createdAt: 1000 }),
      teamTournament({ id: 'new', title: 'New', createdAt: 3000 }),
      classicTournament({ id: 'mid', title: 'Mid', createdAt: 2000 }),
    ]);
    renderList(app);
    assertEqual($$('.tournament-card-title').map(text), ['New', 'Mid', 'Old']);
  });

  test('cards show format, status badge and counts', () => {
    saveTournaments([
      classicTournament({ id: 'a', title: 'Open one', createdAt: 2 }),
      teamTournament({ id: 'b', title: 'Done one', createdAt: 1, scores: FINISHED_TEAM_SCORES }),
    ]);
    renderList(app);
    const [open, done] = $$('.tournament-card');
    assertEqual(text($('.tournament-card-format', open)), 'Classic Americano');
    assertEqual(text($('.tournament-card-format', done)), 'Team Americano');
    const openBadge = $('.badge', open);
    const doneBadge = $('.badge', done);
    assertEqual(text(openBadge), 'Open');
    assert(openBadge.classList.contains('badge-open'), 'open badge class');
    assertEqual(text(doneBadge), 'Finished');
    assert(doneBadge.classList.contains('badge-finished'), 'finished badge class');
    assertEqual($$('.tournament-card-stats span', open).map(text), ['4 players', '3 matches']);
    assertEqual($$('.tournament-card-stats span', done).map(text), ['8 players', '6 matches']);
  });

  test('uses the singular for a single match', () => {
    const t = classicTournament();
    t.rounds = t.rounds.slice(0, 1);
    saveTournaments([t]);
    renderList(app);
    assertEqual($$('.tournament-card-stats span').map(text), ['4 players', '1 match']);
  });

  test('clicking a card opens its leaderboard', () => {
    saveTournaments([classicTournament({ id: 'abc' })]);
    renderList(app);
    click($('.tournament-card'));
    assertEqual(location.hash, '#/t/abc/lb');
  });

  test('Enter and Space on a focused card open it', () => {
    saveTournaments([classicTournament({ id: 'a b' })]);
    renderList(app);
    const card = $('.tournament-card');
    assertEqual(card.getAttribute('tabindex'), '0');
    assertEqual(card.getAttribute('role'), 'button');
    pressKey(card, 'Enter');
    assertEqual(location.hash, '#/t/a%20b/lb');
    resetHash();
    pressKey(card, ' ');
    assertEqual(location.hash, '#/t/a%20b/lb');
  });

  test('gear opens settings, plus opens the wizard', () => {
    renderList(app);
    click($('button[aria-label="Settings"]'));
    assertEqual(location.hash, '#/settings');
    click($('button[aria-label="Add tournament"]'));
    assertEqual(location.hash, '#/new');
  });
});
