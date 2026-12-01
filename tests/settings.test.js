// UI tests: settings page (js/views/settings.js)
import { describe, test, assertEqual, app, $, $$, text, click } from './utils.js';
import { currentLanguage, LANGUAGES } from '../js/i18n.js';
import { saveTheme } from '../js/storage.js';
import { renderSettings } from '../js/views/settings.js';

describe('UI: settings page', () => {
  test('dark mode and English are selected by default', () => {
    renderSettings(app);
    assertEqual(text($('h1')), 'Settings');
    assertEqual($('input[name="theme"]:checked').value, 'dark');
    assertEqual($('input[name="language"]:checked').value, 'en');
    assertEqual($$('input[name="language"]').length, LANGUAGES.length);
    assertEqual($$('.radio-label').map(text), ['Dark', 'Light', 'English', 'Deutsch']);
  });

  test('reflects a stored light theme', () => {
    saveTheme('light');
    renderSettings(app);
    assertEqual($('input[name="theme"]:checked').value, 'light');
  });

  test('switching to light mode saves and applies it', () => {
    renderSettings(app);
    click($('input[name="theme"][value="light"]'));
    assertEqual(localStorage.getItem('ptm.theme'), 'light');
    assertEqual(document.documentElement.getAttribute('data-theme'), 'light');
    assertEqual(document.querySelector('meta[name="theme-color"]').getAttribute('content'), '#f4f6fa');
    click($('input[name="theme"][value="dark"]'));
    assertEqual(localStorage.getItem('ptm.theme'), 'dark');
    assertEqual(document.documentElement.getAttribute('data-theme'), 'dark');
  });

  test('switching to German saves it and re-renders in German', () => {
    renderSettings(app);
    click($('input[name="language"][value="de"]'));
    assertEqual(localStorage.getItem('ptm.language'), 'de');
    assertEqual(currentLanguage(), 'de');
    assertEqual(text($('h1')), 'Einstellungen');
    assertEqual($('input[name="language"]:checked').value, 'de');
    assertEqual(document.activeElement, $('input[name="language"]:checked'), 'focus stays on the selected language');
  });

  test('back button returns to the list', () => {
    renderSettings(app);
    click($('button[aria-label="Back to tournaments"]'));
    assertEqual(location.hash, '#/');
  });
});
