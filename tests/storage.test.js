// Logic tests: js/storage.js
import { describe, test, assert, assertEqual, stub } from './utils.js';
import { classicTournament, teamTournament, wizardDraft } from './fixtures.js';
import {
  loadTournaments, saveTournaments, getTournament, saveTournament, deleteTournament,
  loadDraft, saveDraft, clearDraft, loadTheme, saveTheme, loadLanguage, saveLanguage, uid,
} from '../js/storage.js';

describe('storage.js: localStorage persistence', () => {
  test('loadTournaments returns [] when nothing is stored', () => {
    assertEqual(loadTournaments(), []);
  });

  test('saveTournaments / loadTournaments round-trip', () => {
    const list = [classicTournament({ id: 'a' }), teamTournament({ id: 'b' })];
    saveTournaments(list);
    assertEqual(loadTournaments(), list);
    assertEqual(JSON.parse(localStorage.getItem('ptm.tournaments')), list);
  });

  test('corrupt or non-array data falls back to []', () => {
    localStorage.setItem('ptm.tournaments', '{oops');
    assertEqual(loadTournaments(), []);
    localStorage.setItem('ptm.tournaments', '{"a":1}');
    assertEqual(loadTournaments(), []);
  });

  test('getTournament finds by id or returns null', () => {
    saveTournaments([classicTournament({ id: 'a' }), classicTournament({ id: 'b', title: 'B' })]);
    assertEqual(getTournament('b').title, 'B');
    assertEqual(getTournament('zzz'), null);
  });

  test('saveTournament inserts new and updates existing tournaments', () => {
    saveTournament(classicTournament({ id: 'a', title: 'First' }));
    saveTournament(classicTournament({ id: 'b', title: 'Second' }));
    saveTournament(classicTournament({ id: 'a', title: 'First (edited)' }));
    const list = loadTournaments();
    assertEqual(list.map((t) => t.id), ['a', 'b']);
    assertEqual(list[0].title, 'First (edited)');
  });

  test('deleteTournament removes only the given tournament', () => {
    saveTournaments([classicTournament({ id: 'a' }), classicTournament({ id: 'b' })]);
    deleteTournament('a');
    assertEqual(loadTournaments().map((t) => t.id), ['b']);
  });

  test('draft save / load / clear', () => {
    assertEqual(loadDraft(), null);
    const draft = wizardDraft({ step: 2 });
    saveDraft(draft);
    assertEqual(loadDraft(), draft);
    clearDraft();
    assertEqual(loadDraft(), null);
    assertEqual(localStorage.getItem('ptm.draft'), null);
  });

  test('corrupt draft falls back to null', () => {
    localStorage.setItem('ptm.draft', 'not json');
    assertEqual(loadDraft(), null);
  });

  test('theme defaults to dark; only "light" means light', () => {
    assertEqual(loadTheme(), 'dark');
    saveTheme('light');
    assertEqual(loadTheme(), 'light');
    saveTheme('dark');
    assertEqual(loadTheme(), 'dark');
    localStorage.setItem('ptm.theme', 'purple');
    assertEqual(loadTheme(), 'dark');
  });

  test('language save / load', () => {
    assertEqual(loadLanguage(), null);
    saveLanguage('de');
    assertEqual(loadLanguage(), 'de');
  });

  test('uid returns unique, non-empty strings', () => {
    const ids = Array.from({ length: 200 }, uid);
    assert(ids.every((id) => typeof id === 'string' && id.length > 0), 'every id is a non-empty string');
    assertEqual(new Set(ids).size, ids.length, 'ids are unique');
  });

  test('uid works without crypto.randomUUID', () => {
    stub(globalThis.crypto, 'randomUUID', undefined);
    const ids = Array.from({ length: 50 }, uid);
    assert(ids.every((id) => typeof id === 'string' && id.length > 0), 'every id is a non-empty string');
    assertEqual(new Set(ids).size, ids.length, 'ids are unique');
  });
});
