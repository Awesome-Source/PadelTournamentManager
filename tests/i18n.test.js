// Logic tests: js/i18n.js
import { describe, test, assertEqual } from './utils.js';
import { tr, applyLanguage, currentLanguage, LANGUAGES } from '../js/i18n.js';

describe('i18n.js: translations', () => {
  test('tr fills placeholders', () => {
    assertEqual(tr('common.teamNumber', { number: 3 }), 'Team 3');
    assertEqual(tr('wizard.playerCountInvalid', { count: 5 }),
      'The player count has to be a multiple of 4 between 4 and 32. Currently: 5');
  });

  test('tr keeps placeholders without a value', () => {
    assertEqual(tr('common.teamNumber'), 'Team {number}');
  });

  test('tr returns the key for unknown entries', () => {
    assertEqual(tr('does.not.exist'), 'does.not.exist');
  });

  test('tr picks the plural form from count', () => {
    assertEqual(tr('list.players', { count: 1 }), 'player');
    assertEqual(tr('list.players', { count: 4 }), 'players');
    assertEqual(tr('results.points', { count: 1 }), '1 point');
    assertEqual(tr('results.points', { count: 0 }), '0 points');
    assertEqual(tr('details.matchCount', { count: 2 }), '2 matches');
  });

  test('English is the default language', () => {
    assertEqual(currentLanguage(), 'en');
    assertEqual(tr('settings.title'), 'Settings');
  });

  test('applyLanguage("de") switches texts to German', () => {
    applyLanguage('de');
    assertEqual(currentLanguage(), 'de');
    assertEqual(tr('settings.title'), 'Einstellungen');
    assertEqual(tr('status.finished'), 'Beendet');
    assertEqual(tr('results.points', { count: 2 }), '2 Punkte');
    assertEqual(tr('results.points', { count: 1 }), '1 Punkt');
  });

  test('applyLanguage sets <html lang> and the document title', () => {
    applyLanguage('de');
    assertEqual(document.documentElement.getAttribute('lang'), 'de');
    assertEqual(document.title, 'Padel-Turnier-Manager');
    applyLanguage('en');
    assertEqual(document.documentElement.getAttribute('lang'), 'en');
    assertEqual(document.title, 'Padel Tournament Manager');
  });

  test('applyLanguage falls back to English for unknown or missing codes', () => {
    applyLanguage('xx');
    assertEqual(currentLanguage(), 'en');
    applyLanguage(null);
    assertEqual(currentLanguage(), 'en');
  });

  test('LANGUAGES lists English and German, named in their own language', () => {
    assertEqual(LANGUAGES.find((l) => l.code === 'en'), { code: 'en', name: 'English' });
    assertEqual(LANGUAGES.find((l) => l.code === 'de'), { code: 'de', name: 'Deutsch' });
    assertEqual(LANGUAGES[0].code, 'en', 'English comes first');
  });
});
