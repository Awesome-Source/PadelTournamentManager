// UI tests: app start and routing (js/app.js).
// Must be imported last: importing app.js starts the app on #app and keeps listening to hash changes.
import { describe, test, assert, assertEqual, $, $$, text, setHash } from './utils.js';
import { classicTournament } from './fixtures.js';
import { tr, currentLanguage } from '../js/i18n.js';
import { saveTournament, saveTheme, saveLanguage } from '../js/storage.js';

const activeTab = () => $('.tab.active');

describe('UI: app start and routing (app.js)', () => {
  test('starts with the stored theme and language and shows the list', async () => {
    saveTheme('light');
    saveLanguage('de');
    saveTournament(classicTournament());
    await import('../js/app.js');
    assertEqual(document.documentElement.getAttribute('data-theme'), 'light');
    assertEqual(currentLanguage(), 'de');
    assertEqual(document.documentElement.getAttribute('lang'), 'de');
    assertEqual(text($('h1')), tr('list.title'));
    assertEqual($$('.tournament-card').length, 1);
  });

  test('#/settings shows the settings page', async () => {
    await setHash('#/settings');
    assertEqual(text($('h1')), 'Settings');
    assert($('input[name="theme"]'), 'theme options');
  });

  test('#/new shows the wizard', async () => {
    await setHash('#/new');
    assertEqual(text($('h1')), 'Add Tournament');
    assert($('.stepper'), 'stepper');
  });

  test('#/t/<id>/<tab> opens the tournament at that tab', async () => {
    saveTournament(classicTournament());
    await setHash('#/t/tc/r2');
    assertEqual(text($('h1')), 'Friday Americano');
    assertEqual(text(activeTab()), 'R2');
  });

  test('#/t/<id> defaults to the leaderboard', async () => {
    saveTournament(classicTournament());
    await setHash('#/t/tc');
    assertEqual(text(activeTab()), 'Leaderboard');
  });

  test('ids in the URL are decoded', async () => {
    saveTournament(classicTournament({ id: 'a b', title: 'Spaced' }));
    await setHash('#/t/a%20b/lb');
    assertEqual(text($('h1')), 'Spaced');
  });

  test('unknown tournament ids show "not found"', async () => {
    await setHash('#/t/missing');
    assertEqual(text($('.empty-title')), 'Tournament not found');
  });

  test('unknown routes show the list, replacing the previous view', async () => {
    await setHash('#/settings');
    await setHash('#/nowhere');
    assertEqual(text($('h1')), 'Tournaments');
    assertEqual($$('h1').length, 1, 'only one view rendered');
  });
});
