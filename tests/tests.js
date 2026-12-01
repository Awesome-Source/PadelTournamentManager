/**
 * Entry point of the in-browser test suite, loaded by test.html.
 *
 * Open test.html over HTTP (e.g. `npx serve .`, then /test.html). All tests run on load.
 * The page shares the app's origin, so every `ptm.*` localStorage entry is backed up
 * before the run and restored afterwards: your real tournaments are not touched.
 *
 * Each *.test.js file registers its suites when imported; suites run in import order.
 */
import { run } from './utils.js';

// Logic
import './i18n.test.js';
import './storage.test.js';
import './schedule.test.js';
import './ranking.test.js';
import './export.test.js';
import './ui.test.js';

// Rendered UI
import './list.test.js';
import './settings.test.js';
import './wizard.test.js';
import './details.test.js';
import './app.test.js'; // must stay last, see app.test.js

run();
