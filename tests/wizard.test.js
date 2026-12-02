// UI tests: tournament wizard (js/views/wizard.js)
import {
  describe, test, assert, assertEqual, assertMatch, show, app, $, $$, text,
  click, typeInto, choose, pressKey, waitFor, answerDialog, sorted,
} from './utils.js';
import { CLASSIC_NAMES, TEAM_PLAYER_NAMES, wizardDraft, assignedTeams } from './fixtures.js';
import {
  checkClassicRounds, checkTeamRounds, assertPartnersExactlyOnce, assertPartnersAtMostOnce,
} from './scheduleAssertions.js';
import { loadTournaments, loadDraft, saveDraft } from '../js/storage.js';
import { renderWizard } from '../js/views/wizard.js';
import { TIME_BUDGET_MS } from '../js/schedule.js';

// Creating a tournament can use the whole schedule time budget.
const CREATE_TIMEOUT_MS = TIME_BUDGET_MS + 2000;

const nextButton = () => $('.wizard-nav .btn:last-child');
const backButton = () => $('.wizard-nav .btn-secondary');
const addRowInput = () => $('.add-row input');
const addRowButton = () => $('.add-row button');

function addPlayers(...playerNames) {
  for (const name of playerNames) {
    typeInto(addRowInput(), name);
    click(addRowButton());
  }
}

describe('UI: wizard step 1 (format)', () => {
  test('starts a new draft at step 1 with both formats', () => {
    renderWizard(app);
    assertEqual(text($('h1')), 'Add Tournament');
    assertEqual($$('.stepper .step-label').map(text), ['Format', 'Players', 'Points', 'Settings']);
    assert($$('.stepper .step')[0].classList.contains('active'), 'first step is active');
    assertEqual($$('.choice-card .choice-title').map(text), ['Classic Americano', 'Team Americano']);
  });

  test('the new draft is saved right away with defaults', () => {
    renderWizard(app);
    const draft = loadDraft();
    assertEqual(draft.step, 1);
    assertEqual(draft.format, null);
    assertEqual(draft.players, []);
    assertEqual(draft.points, { mode: 'perRound', perRound: '32', win: '3', tie: '1', loss: '0' });
    assertEqual(draft.rankMode, 'points');
    assertEqual(draft.tieBreak, 'diff');
    assertMatch(draft.title, /^Americano \S/);
  });

  test('choosing a format moves to step 2', () => {
    renderWizard(app);
    click($$('.choice-card')[0]);
    assertEqual(loadDraft().format, 'classic');
    assertEqual(loadDraft().step, 2);
    assertEqual(text($('.section-title')), 'Players');
    const steps = $$('.stepper .step');
    assert(steps[0].classList.contains('done'), 'step 1 is done');
    assert($('.step-dot .icon', steps[0]), 'done step shows a check icon');
    assert(steps[1].classList.contains('active'), 'step 2 is active');
  });

  test('the selected format is highlighted when going back', () => {
    saveDraft(wizardDraft({ step: 1, format: 'team' }));
    renderWizard(app);
    const cards = $$('.choice-card');
    assert(!cards[0].classList.contains('selected') && cards[1].classList.contains('selected'), 'team card selected');
  });

  test('changing the format resets the teams', () => {
    saveDraft(wizardDraft({ step: 1, format: 'team', names: TEAM_PLAYER_NAMES, teams: assignedTeams() }));
    renderWizard(app);
    click($$('.choice-card')[0]);
    assertEqual(loadDraft().format, 'classic');
    assertEqual(loadDraft().teams, []);
  });

  test('keeping the same format keeps the teams', () => {
    saveDraft(wizardDraft({ step: 1, format: 'team', names: TEAM_PLAYER_NAMES, teams: assignedTeams() }));
    renderWizard(app);
    click($$('.choice-card')[1]);
    assertEqual(loadDraft().teams, assignedTeams());
  });

  test('discard: OK clears the draft and returns to the list', async () => {
    renderWizard(app);
    click($('button[aria-label="Discard tournament"]'));
    await answerDialog('ok');
    await waitFor(() => location.hash === '#/', 'navigation to the list');
    assertEqual(loadDraft(), null);
  });

  test('discard: Cancel keeps the draft', async () => {
    saveDraft(wizardDraft({ step: 2 }));
    renderWizard(app);
    click($('button[aria-label="Discard tournament"]'));
    await answerDialog('cancel');
    assertEqual(loadDraft().players.length, 4);
    assertEqual(location.hash, '');
  });
});

describe('UI: wizard step 2 (players and teams)', () => {
  test('starts with no players and Next disabled', () => {
    saveDraft(wizardDraft({ step: 2, names: [] }));
    renderWizard(app);
    assertEqual(text($('.empty-inline')), 'No players added yet.');
    assert(nextButton().disabled, 'Next is disabled');
    assertEqual(text($('.hint')), 'The player count has to be a multiple of 4 between 4 and 32. Currently: 0');
  });

  test('adds players with the button and with Enter', () => {
    saveDraft(wizardDraft({ step: 2, names: [] }));
    renderWizard(app);
    addPlayers('Alice');
    typeInto(addRowInput(), '  Bob  ');
    pressKey(addRowInput(), 'Enter');
    assertEqual($$('tbody tr td:nth-child(2)').map(text), ['Alice', 'Bob']);
    assertEqual($$('tbody tr td:first-child').map(text), ['1', '2']);
    assertEqual(loadDraft().players.map((p) => p.name), ['Alice', 'Bob'], 'names are trimmed and saved');
    assertEqual(addRowInput().value, '', 'input is cleared');
  });

  test('rejects empty names', () => {
    saveDraft(wizardDraft({ step: 2, names: [] }));
    renderWizard(app);
    typeInto(addRowInput(), '   ');
    click(addRowButton());
    assertEqual(text($('.field-error')), 'Please enter a name.');
    assertEqual(loadDraft().players.length, 0);
  });

  test('rejects duplicate names regardless of case', () => {
    saveDraft(wizardDraft({ step: 2, names: [] }));
    renderWizard(app);
    addPlayers('Alice', 'alice');
    assertEqual(text($('.field-error')), '"alice" has already been added.');
    assertEqual(loadDraft().players.length, 1);
    typeInto(addRowInput(), 'x');
    assertEqual(text($('.field-error')), '', 'typing clears the error');
  });

  test('Next is enabled only for a multiple of 4 players', () => {
    saveDraft(wizardDraft({ step: 2, names: [] }));
    renderWizard(app);
    addPlayers('A', 'B', 'C');
    assert(nextButton().disabled, '3 players: disabled');
    assert($('.hint').classList.contains('hint-warning'), 'warning hint');
    addPlayers('D');
    assert(!nextButton().disabled, '4 players: enabled');
    assertEqual(text($('.hint')), '4 players. Ready to continue.');
    assert($('.hint').classList.contains('hint-ok'), 'ok hint');
    addPlayers('E', 'F');
    assert(nextButton().disabled, '6 players: disabled');
    addPlayers('G', 'H');
    assert(!nextButton().disabled, '8 players: enabled');
  });

  test('allows at most 32 players', () => {
    const names = Array.from({ length: 32 }, (_, i) => `Player ${i + 1}`);
    saveDraft(wizardDraft({ step: 2, names }));
    renderWizard(app);
    assert(!nextButton().disabled, '32 players: enabled');
    addPlayers('One too many');
    assertEqual(text($('.field-error')), 'A tournament can have at most 32 players.');
    assertEqual(loadDraft().players.length, 32, 'the 33rd player is not added');
  });

  test('Next is disabled for a saved draft with more than 32 players', () => {
    const names = Array.from({ length: 36 }, (_, i) => `Player ${i + 1}`);
    saveDraft(wizardDraft({ step: 2, names }));
    renderWizard(app);
    assert(nextButton().disabled, '36 players: disabled');
    assertEqual(text($('.hint')), 'The player count has to be a multiple of 4 between 4 and 32. Currently: 36');
  });

  test('removes a player', () => {
    saveDraft(wizardDraft({ step: 2 }));
    renderWizard(app);
    click($('button[aria-label="Remove Bob"]'));
    assertEqual($$('tbody tr td:nth-child(2)').map(text), ['Alice', 'Cara', 'Dan']);
    assertEqual(loadDraft().players.map((p) => p.name), ['Alice', 'Cara', 'Dan']);
    assert(nextButton().disabled, 'Next disabled with 3 players');
  });

  test('Next moves to step 3, Back to step 1', () => {
    saveDraft(wizardDraft({ step: 2 }));
    renderWizard(app);
    click(nextButton());
    assertEqual(loadDraft().step, 3);
    assertEqual(text($('legend .section-title')), 'Points');
    click(backButton());
    assertEqual(loadDraft().step, 2);
    click(backButton());
    assertEqual(loadDraft().step, 1);
    assertEqual(text($('.section-title')), 'Select the tournament format');
  });

  test('team format creates one team per two players', () => {
    saveDraft(wizardDraft({ step: 2, format: 'team', names: TEAM_PLAYER_NAMES }));
    renderWizard(app);
    assertEqual(text($('.section-head .section-title')), 'Teams');
    assertEqual($$('.team-row').length, 4);
    assertEqual($$('.team-name').map((i) => i.value), ['Team 1', 'Team 2', 'Team 3', 'Team 4']);
    assertEqual($$('.team-row select').length, 8);
    assertEqual(text($('.hint')), 'Assign two players and a unique name to every team.');
    assert(nextButton().disabled, 'Next disabled until teams are complete');
  });

  test('team count follows the player list', () => {
    saveDraft(wizardDraft({ step: 2, format: 'team', names: CLASSIC_NAMES }));
    renderWizard(app);
    assertEqual($$('.team-row').length, 2);
    addPlayers('Eve', 'Finn');
    assertEqual($$('.team-row').length, 3);
    assertEqual(loadDraft().teams.length, 3);
  });

  test('a player assigned to a team disappears from the other selects', () => {
    saveDraft(wizardDraft({ step: 2, format: 'team', names: TEAM_PLAYER_NAMES }));
    renderWizard(app);
    const optionCount = (select) => select.querySelectorAll('option').length;
    assertEqual(optionCount($$('.team-row select')[2]), 9, 'placeholder + 8 players');
    choose($$('.team-row select')[0], 'p1');
    const selects = $$('.team-row select');
    assertEqual(selects[0].value, 'p1');
    assertEqual(optionCount(selects[0]), 9, 'own select keeps its player');
    assertEqual(optionCount(selects[2]), 8, 'other selects lose the player');
    assert(![...selects[2].options].some((o) => o.value === 'p1'), 'p1 not offered elsewhere');
    assertEqual(loadDraft().teams[0].playerIds, ['p1', null]);
  });

  test('random pairing assigns every player once and enables Next', () => {
    saveDraft(wizardDraft({ step: 2, format: 'team', names: TEAM_PLAYER_NAMES }));
    renderWizard(app);
    click($('.section-head button'));
    const values = $$('.team-row select').map((s) => s.value);
    assert(values.every(Boolean), 'every slot filled');
    assertEqual(sorted(values), sorted(TEAM_PLAYER_NAMES.map((_, i) => `p${i + 1}`)));
    assertEqual(text($('.hint')), '8 players, 4 teams. Ready to continue.');
    assert(!nextButton().disabled, 'Next enabled');
  });

  test('team names must be filled in and unique', () => {
    saveDraft(wizardDraft({ step: 2, format: 'team', names: TEAM_PLAYER_NAMES, teams: assignedTeams() }));
    renderWizard(app);
    assert(!nextButton().disabled, 'valid teams');
    typeInto($$('.team-name')[1], ' aces ');
    assert(nextButton().disabled, 'duplicate name (case-insensitive) disables Next');
    assertEqual(text($('.hint')), 'Assign two players and a unique name to every team.');
    typeInto($$('.team-name')[1], '');
    assert(nextButton().disabled, 'empty name disables Next');
    typeInto($$('.team-name')[1], 'Bombers');
    assert(!nextButton().disabled, 'unique name enables Next');
    assertEqual(loadDraft().teams[1].name, 'Bombers');
  });

  test('removing a player clears their team slot', () => {
    saveDraft(wizardDraft({ step: 2, format: 'team', names: TEAM_PLAYER_NAMES, teams: assignedTeams() }));
    renderWizard(app);
    click($('button[aria-label="Remove Ben"]'));
    const teams = loadDraft().teams;
    assertEqual(teams.length, 3);
    assertEqual(teams[0].playerIds, ['p1', null]);
  });
});

describe('UI: wizard step 3 (points)', () => {
  test('per-round mode with 32 points is the default', () => {
    saveDraft(wizardDraft({ step: 3 }));
    renderWizard(app);
    const cards = $$('.choice-card');
    assertEqual(cards.map((c) => text($('.choice-title', c))), ['Points per round', 'Win / Tie / Loss Points']);
    assert(cards[0].classList.contains('selected'), 'per round selected');
    assert($('input[type="radio"]', cards[0]).checked, 'per round radio checked');
    assertEqual($('input[type="number"]', cards[0]).value, '32');
    assertEqual($$('input[type="number"]', cards[1]).map((i) => i.value), ['3', '1', '0']);
    assert(!nextButton().disabled, 'Next enabled');
  });

  test('stepper marks steps 1 and 2 as done', () => {
    saveDraft(wizardDraft({ step: 3 }));
    renderWizard(app);
    assertEqual($$('.stepper .step').map((s) => s.className.trim()), ['step done', 'step done', 'step active', 'step']);
  });

  test('invalid points per round show an error and disable Next', () => {
    saveDraft(wizardDraft({ step: 3 }));
    renderWizard(app);
    const input = $('.choice-card input[type="number"]');
    for (const bad of ['0', '1000', '', '2.5']) {
      typeInto(input, bad);
      assertEqual(text($('.field-error')), 'Points per round must be a whole number between 1 and 999.', `value ${show(bad)}`);
      assert(nextButton().disabled, `Next disabled for ${show(bad)}`);
    }
    typeInto(input, '24');
    assertEqual(text($('.field-error')), '');
    assert(!nextButton().disabled, 'Next enabled for 24');
    assertEqual(loadDraft().points.perRound, '24');
  });

  test('focusing a win/tie/loss input switches the mode', () => {
    saveDraft(wizardDraft({ step: 3 }));
    renderWizard(app);
    const cards = $$('.choice-card');
    $$('input[type="number"]', cards[1])[0].dispatchEvent(new FocusEvent('focus'));
    assertEqual(loadDraft().points.mode, 'wtl');
    assert(cards[1].classList.contains('selected') && !cards[0].classList.contains('selected'), 'W/T/L card selected');
    assert($('input[type="radio"]', cards[1]).checked, 'W/T/L radio checked');
  });

  test('clicking a mode card or its radio selects the mode', () => {
    saveDraft(wizardDraft({ step: 3 }));
    renderWizard(app);
    click($('input[type="radio"][value="wtl"]'));
    assertEqual(loadDraft().points.mode, 'wtl');
    click($$('.choice-card')[0]);
    assertEqual(loadDraft().points.mode, 'perRound');
  });

  test('invalid win/tie/loss points show an error', () => {
    saveDraft(wizardDraft({ step: 3, points: { mode: 'wtl', perRound: '32', win: '3', tie: '1', loss: '0' } }));
    renderWizard(app);
    const [win, , loss] = $$('.choice-card')[1].querySelectorAll('input[type="number"]');
    typeInto(win, '');
    assertEqual(text($('.field-error')), 'Win, tie and loss points must be whole numbers between 0 and 999.');
    assert(nextButton().disabled, 'Next disabled');
    typeInto(win, '2');
    typeInto(loss, '1000');
    assert(nextButton().disabled, 'Next disabled for 1000');
    typeInto(loss, '0');
    assert(!nextButton().disabled, 'Next enabled');
  });

  test('an invalid value in the inactive mode does not block Next', () => {
    saveDraft(wizardDraft({ step: 3, points: { mode: 'perRound', perRound: '32', win: '', tie: '1', loss: '0' } }));
    renderWizard(app);
    assert(!nextButton().disabled, 'Next enabled');
  });

  test('Next moves to step 4, Back to step 2', () => {
    saveDraft(wizardDraft({ step: 3 }));
    renderWizard(app);
    click(nextButton());
    assertEqual(loadDraft().step, 4);
    click(backButton());
    click(backButton());
    assertEqual(loadDraft().step, 2);
    assertEqual(text($('.section-title')), 'Players');
  });
});

describe('UI: wizard step 4 (settings) and creation', () => {
  test('shows title, rank mode and tie break', () => {
    saveDraft(wizardDraft({ step: 4, title: 'Club Night' }));
    renderWizard(app);
    assertEqual($('input[type="text"]').value, 'Club Night');
    assertEqual($$('input[name="rank-mode"]').map((i) => i.value), ['points', 'wins', 'diff']);
    assertEqual($$('input[name="tie-break"]').map((i) => i.value), ['wins', 'diff']);
    assertEqual($('input[name="rank-mode"]:checked').value, 'points');
    assertEqual($('input[name="tie-break"]:checked').value, 'diff');
    assertEqual(text(nextButton()), 'Create tournament');
  });

  test('an empty title shows an error and disables Create', () => {
    saveDraft(wizardDraft({ step: 4 }));
    renderWizard(app);
    typeInto($('input[type="text"]'), '   ');
    assertEqual(text($('.field-error')), 'Please enter a title.');
    assert(nextButton().disabled, 'Create disabled');
    typeInto($('input[type="text"]'), 'Cup');
    assert(!nextButton().disabled, 'Create enabled');
    assertEqual(loadDraft().title, 'Cup');
  });

  test('rank mode and tie break choices are saved', () => {
    saveDraft(wizardDraft({ step: 4 }));
    renderWizard(app);
    click($('input[name="rank-mode"][value="diff"]'));
    click($('input[name="tie-break"][value="wins"]'));
    assertEqual(loadDraft().rankMode, 'diff');
    assertEqual(loadDraft().tieBreak, 'wins');
  });

  test('a reload continues where the wizard was left', () => {
    saveDraft(wizardDraft({ step: 4, title: 'Halfway' }));
    renderWizard(app);
    assertEqual($('input[type="text"]').value, 'Halfway');
    app.replaceChildren();
    renderWizard(app);
    assertEqual($('input[type="text"]').value, 'Halfway');
    assert($$('.stepper .step')[3].classList.contains('active'), 'step 4 active after re-render');
  });

  test('a draft at a later step without a format falls back to step 1', () => {
    saveDraft({ ...wizardDraft({ step: 3 }), format: null });
    renderWizard(app);
    assertEqual(text($('.section-title')), 'Select the tournament format');
    assertEqual($$('.choice-card').length, 2);
  });

  test('creating a tournament shows the loading popup until it is saved', async () => {
    saveDraft(wizardDraft({ step: 4, names: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] }));
    renderWizard(app);
    click(nextButton());
    const popup = document.querySelector('.loading-dialog');
    assert(popup && popup.open, 'loading popup open');
    assert(popup.querySelector('.loading-ball'), 'spinning ball shown');
    assertEqual(text(popup.querySelector('.loading-label')), 'Creating tournament…');
    assertEqual(loadTournaments().length, 0);
    await waitFor(() => loadDraft() === null, 'the tournament to be created', CREATE_TIMEOUT_MS);
    assertEqual(loadTournaments().length, 1);
    assertEqual(document.querySelector('.loading-dialog'), null);
  });

  test('creating a Classic tournament saves it and clears the draft', async () => {
    const playerNames = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    saveDraft(wizardDraft({
      step: 4, names: playerNames, title: '  Club Night  ', rankMode: 'wins', tieBreak: 'wins',
      points: { mode: 'perRound', perRound: '24', win: '3', tie: '1', loss: '0' },
    }));
    renderWizard(app);
    click(nextButton());
    await waitFor(() => loadDraft() === null, 'the tournament to be created', CREATE_TIMEOUT_MS);
    const list = loadTournaments();
    assertEqual(list.length, 1);
    const t = list[0];
    assertEqual(t.title, 'Club Night');
    assertEqual(t.format, 'classic');
    assertEqual(t.players.map((p) => p.name), playerNames);
    assertEqual(t.teams, []);
    assertEqual(t.points, { mode: 'perRound', perRound: 24 });
    assertEqual([t.rankMode, t.tieBreak], ['wins', 'wins']);
    assert(typeof t.id === 'string' && t.id && typeof t.createdAt === 'number', 'id and createdAt');
    const ids = t.players.map((p) => p.id);
    assertEqual(ids, playerNames.map((_, i) => `p${i + 1}`), 'the draft player ids are kept');
    const { partners } = checkClassicRounds(ids, t.rounds, 7, 'saved schedule');
    assertPartnersExactlyOnce(ids, partners, 'saved schedule');
    assert(t.rounds.flat().every((m) => m.id && m.score1 === null && m.score2 === null), 'unplayed matches with ids');
    assertEqual(loadDraft(), null);
    assertEqual(location.hash, '#/');
  });

  test('creating a Team tournament uses the team players in every match', async () => {
    saveDraft(wizardDraft({
      step: 4, format: 'team', names: TEAM_PLAYER_NAMES, teams: assignedTeams(), title: 'Team Cup',
      points: { mode: 'wtl', perRound: '32', win: '3', tie: '1', loss: '0' },
    }));
    renderWizard(app);
    click(nextButton());
    await waitFor(() => loadDraft() === null, 'the tournament to be created', CREATE_TIMEOUT_MS);
    const [t] = loadTournaments();
    assertEqual(t.format, 'team');
    assertEqual(t.points, { mode: 'wtl', win: 3, tie: 1, loss: 0 });
    assertEqual(t.teams, assignedTeams());
    checkTeamRounds(assignedTeams().map((tm) => tm.id), t.rounds, 3, true, 'saved schedule');
    const teamById = new Map(t.teams.map((tm) => [tm.id, tm]));
    for (const m of t.rounds.flat()) {
      assertEqual(m.side1, teamById.get(m.team1Id).playerIds);
      assertEqual(m.side2, teamById.get(m.team2Id).playerIds);
    }
    assertEqual(loadDraft(), null);
  });

  test('the number of rounds defaults to the complete schedule', () => {
    saveDraft(wizardDraft({ step: 4, names: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] }));
    renderWizard(app);
    const input = $('input[name="round-count"]');
    assertEqual(input.value, '7');
    assertEqual(input.max, '7');
    assertEqual(text($$('.field-error')[1]), '');
    assert(!nextButton().disabled, 'Create enabled');
  });

  test('the maximum number of rounds of a Team tournament is teams - 1', () => {
    saveDraft(wizardDraft({ step: 4, format: 'team', names: TEAM_PLAYER_NAMES, teams: assignedTeams() }));
    renderWizard(app);
    const input = $('input[name="round-count"]');
    assertEqual(input.value, '3');
    assertEqual(input.max, '3');
    typeInto(input, '4');
    assertEqual(text($$('.field-error')[1]), 'Number of rounds must be a whole number between 1 and 3.');
    assert(nextButton().disabled, 'Create disabled for 4 rounds');
  });

  test('an invalid number of rounds shows an error and disables Create', () => {
    saveDraft(wizardDraft({ step: 4, names: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] }));
    renderWizard(app);
    const input = $('input[name="round-count"]');
    for (const value of ['0', '8', '', '2.5']) {
      typeInto(input, value);
      assertEqual(text($$('.field-error')[1]), 'Number of rounds must be a whole number between 1 and 7.', `value "${value}"`);
      assert(nextButton().disabled, `Create disabled for "${value}"`);
    }
    typeInto(input, '5');
    assertEqual(text($$('.field-error')[1]), '');
    assert(!nextButton().disabled, 'Create enabled');
    assertEqual(loadDraft().roundLimit, '5');
    typeInto(input, '7');
    assertEqual(loadDraft().roundLimit, null, 'the maximum is stored as all rounds');
  });

  test('a stored limit above the maximum falls back to all rounds', () => {
    saveDraft(wizardDraft({ step: 4, roundLimit: '9' }));
    renderWizard(app);
    assertEqual($('input[name="round-count"]').value, '3');
    assertEqual(loadDraft().roundLimit, null);
  });

  test('creating a Classic tournament with a round limit generates that many rounds', async () => {
    saveDraft(wizardDraft({ step: 4, names: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], roundLimit: '5' }));
    renderWizard(app);
    click(nextButton());
    await waitFor(() => loadDraft() === null, 'the tournament to be created', CREATE_TIMEOUT_MS);
    const [t] = loadTournaments();
    const ids = t.players.map((p) => p.id);
    const { partners } = checkClassicRounds(ids, t.rounds, 5, 'saved schedule');
    assertPartnersAtMostOnce(partners, 'saved schedule');
  });

  test('creating a Team tournament with a round limit generates that many rounds', async () => {
    saveDraft(wizardDraft({ step: 4, format: 'team', names: TEAM_PLAYER_NAMES, teams: assignedTeams(), roundLimit: '2' }));
    renderWizard(app);
    click(nextButton());
    await waitFor(() => loadDraft() === null, 'the tournament to be created', CREATE_TIMEOUT_MS);
    const [t] = loadTournaments();
    checkTeamRounds(assignedTeams().map((tm) => tm.id), t.rounds, 2, false, 'saved schedule');
  });

  test('Create does nothing when the draft is invalid', () => {
    saveDraft(wizardDraft({ step: 4, names: ['A', 'B', 'C'] }));
    renderWizard(app);
    click(nextButton());
    assertEqual(document.querySelector('.loading-dialog'), null);
    assertEqual(loadTournaments(), []);
    assert(loadDraft() !== null, 'draft kept');
  });
});
