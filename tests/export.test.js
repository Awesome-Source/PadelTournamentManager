// Logic tests: js/export.js
import { describe, test, assert, assertEqual, captureDownloads, sorted } from './utils.js';
import {
  WTL_310, classicTournament, teamTournament, FINISHED_CLASSIC_SCORES, FINISHED_TEAM_SCORES,
} from './fixtures.js';
import { applyLanguage } from '../js/i18n.js';
import { leaderboardCsv, matchesCsv, leaderboardText, exportFileName, downloadCsv } from '../js/export.js';

const BOM = String.fromCharCode(0xfeff);
const csvLines = (csv) => (csv.startsWith(BOM) ? csv.slice(1) : csv).replace(/\r\n$/, '').split('\r\n');

describe('export.js: CSV and text export', () => {
  test('leaderboard CSV starts with a BOM and uses ";" and CRLF', () => {
    const csv = leaderboardCsv(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    assert(csv.startsWith(BOM), 'starts with BOM');
    assert(csv.endsWith('\r\n'), 'ends with CRLF');
    assert(!/[^\r]\n/.test(csv), 'all line breaks are CRLF');
  });

  test('classic leaderboard CSV content', () => {
    const lines = csvLines(leaderboardCsv(classicTournament({ scores: FINISHED_CLASSIC_SCORES })));
    assertEqual(lines, [
      'Rank;Player;Wins;Ties;Losses;Points;Point difference',
      '1;Alice;2;1;0;54;12',
      '2;Bob;1;1;1;50;4',
      '3;Cara;1;1;1;46;-4',
      '4;Dan;0;1;2;42;-12',
    ]);
  });

  test('team leaderboard CSV has a members column', () => {
    const lines = csvLines(leaderboardCsv(teamTournament({ scores: FINISHED_TEAM_SCORES })));
    assertEqual(lines[0], 'Rank;Team;Members;Wins;Ties;Losses;Points;Point difference');
    assertEqual(lines[1], '1;Aces;Anna & Ben;3;0;0;60;24');
    assertEqual(lines.length, 5);
  });

  test('leaderboard CSV headers follow the language', () => {
    applyLanguage('de');
    const lines = csvLines(leaderboardCsv(classicTournament({ scores: FINISHED_CLASSIC_SCORES })));
    assertEqual(lines[0], 'Rang;Spieler;Siege;Unentschieden;Niederlagen;Punkte;Punktedifferenz');
  });

  test('names that look like formulas are forced to text', () => {
    const lines = csvLines(leaderboardCsv(classicTournament({ names: ['=1+1', '+49', '-x', '@me'] })));
    const cells = lines.slice(1).map((line) => line.split(';')[1]);
    assertEqual(sorted(cells), sorted(["'=1+1", "'+49", "'-x", "'@me"]));
  });

  test('a name starting with a tab is forced to text', () => {
    const lines = csvLines(leaderboardCsv(classicTournament({ names: ['\tTab', 'Bob', 'Cara', 'Dan'] })));
    const cells = lines.slice(1).map((line) => line.split(';')[1]);
    assert(cells.includes("'\tTab"), `Expected the name to be prefixed with ', got: ${JSON.stringify(cells)}`);
  });

  test('quotes and commas are escaped', () => {
    const lines = csvLines(leaderboardCsv(classicTournament({ names: ['Say "hi"', 'Doe, Jane', 'Bob', 'Cara'] })));
    const body = lines.slice(1).join('\n');
    assert(body.includes('"Say ""hi"""'), `quoted name missing in:\n${body}`);
    assert(body.includes('"Doe, Jane"'), `comma name missing in:\n${body}`);
  });

  test('values containing the ";" separator are quoted', () => {
    const lines = csvLines(leaderboardCsv(classicTournament({ names: ['Doe; Jane', 'Bob', 'Cara', 'Dan'] })));
    const row = lines.find((line) => line.includes('Doe'));
    assert(row.includes('"Doe; Jane"'), `Expected the name to be quoted, got row: ${row}`);
  });

  test('classic matches CSV', () => {
    const lines = csvLines(matchesCsv(classicTournament({ scores: FINISHED_CLASSIC_SCORES })));
    assertEqual(lines, [
      'Round;Match;Team 1 Player 1;Team 1 Player 2;Team 2 Player 1;Team 2 Player 2;Score 1;Score 2',
      '1;1;Alice;Bob;Cara;Dan;20;12',
      '2;1;Alice;Cara;Bob;Dan;18;14',
      '3;1;Alice;Dan;Bob;Cara;16;16',
    ]);
  });

  test('team matches CSV includes team names', () => {
    const lines = csvLines(matchesCsv(teamTournament({ scores: FINISHED_TEAM_SCORES })));
    assertEqual(lines[0], 'Round;Match;Team 1;Team 1 Player 1;Team 1 Player 2;Team 2;Team 2 Player 1;Team 2 Player 2;Score 1;Score 2');
    assertEqual(lines[1], '1;1;Aces;Anna;Ben;Blasters;Cleo;Dave;20;12');
    assertEqual(lines[2], '1;2;Comets;Emma;Finn;Drops;Gina;Hugo;16;16');
    assertEqual(lines.length, 7);
  });

  test('leaderboard text for messengers (classic)', () => {
    assertEqual(leaderboardText(classicTournament({ scores: FINISHED_CLASSIC_SCORES })), [
      'Friday Americano',
      '',
      '1. Alice: 54 points, 2W 1T 0L, +12',
      '2. Bob: 50 points, 1W 1T 1L, +4',
      '3. Cara: 46 points, 1W 1T 1L, -4',
      '4. Dan: 42 points, 0W 1T 2L, -12',
    ].join('\n'));
  });

  test('leaderboard text lists team members', () => {
    const lines = leaderboardText(teamTournament({ scores: FINISHED_TEAM_SCORES })).split('\n');
    assertEqual(lines[0], 'Team Night');
    assertEqual(lines[2], '1. Aces (Anna & Ben): 60 points, 3W 0T 0L, +24');
  });

  test('leaderboard text uses the singular for one point', () => {
    const lines = leaderboardText(classicTournament({ scores: FINISHED_CLASSIC_SCORES, points: WTL_310 })).split('\n');
    assertEqual(lines[2], '1. Alice: 7 points, 2W 1T 0L, +12');
    assertEqual(lines[5], '4. Dan: 1 point, 0W 1T 2L, -12');
  });

  test('exportFileName strips characters not allowed in file names', () => {
    assertEqual(exportFileName({ title: 'Cup 1/2: "Final"?' }, 'leaderboard'), 'Cup 12 Final - leaderboard.csv');
    assertEqual(exportFileName({ title: 'a\\b*c<d>e|f' }, 'matches'), 'abcdef - matches.csv');
  });

  test('exportFileName falls back when nothing is left of the title', () => {
    assertEqual(exportFileName({ title: '???' }, 'matches'), 'tournament - matches.csv');
    assertEqual(exportFileName({ title: '   ' }, 'leaderboard'), 'tournament - leaderboard.csv');
  });

  test('downloadCsv saves a UTF-8 CSV file under the given name', async () => {
    const downloads = captureDownloads();
    const csv = leaderboardCsv(classicTournament({ scores: FINISHED_CLASSIC_SCORES }));
    downloadCsv('Cup - leaderboard.csv', csv);
    assertEqual(downloads.length, 1);
    assertEqual(downloads[0].name, 'Cup - leaderboard.csv');
    assertEqual(downloads[0].blob.type, 'text/csv;charset=utf-8');
    const bytes = new Uint8Array(await downloads[0].blob.arrayBuffer());
    assertEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], 'file starts with the UTF-8 BOM');
    assertEqual(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes), csv);
  });
});
