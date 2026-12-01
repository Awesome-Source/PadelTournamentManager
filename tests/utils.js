/**
 * Test utilities: a mini test runner (describe / test / assertions), stubs,
 * DOM interaction helpers, localStorage isolation and the HTML report.
 */
import { applyLanguage } from '../js/i18n.js';
import { applyTheme } from '../js/ui.js';

// =====================================================================================
// Mini test runner
// =====================================================================================

const suites = [];
let currentSuite = null;

export function describe(name, fn) {
  currentSuite = { name, tests: [] };
  suites.push(currentSuite);
  fn();
  currentSuite = null;
}

export function test(name, fn) {
  currentSuite.tests.push({ name, fn });
}

class AssertionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AssertionError';
  }
}

export function show(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}

export function assert(condition, message = 'Expected condition to be true') {
  if (!condition) throw new AssertionError(message);
}

export function assertEqual(actual, expected, message = '') {
  if (!deepEqual(actual, expected)) {
    throw new AssertionError(`${message ? `${message}\n` : ''}Expected: ${show(expected)}\nActual:   ${show(actual)}`);
  }
}

export function assertMatch(text, regex, message = '') {
  if (!regex.test(text)) {
    throw new AssertionError(`${message ? `${message}\n` : ''}Expected ${show(text)} to match ${regex}`);
  }
}

// ---------- Stubs (auto-restored after each test) ----------

const stubRestorers = [];

export function stub(obj, prop, value) {
  const own = Object.getOwnPropertyDescriptor(obj, prop);
  Object.defineProperty(obj, prop, { value, configurable: true, writable: true, enumerable: own ? own.enumerable : false });
  stubRestorers.push(() => {
    if (own) Object.defineProperty(obj, prop, own);
    else delete obj[prop];
  });
}

function restoreStubs() {
  while (stubRestorers.length) stubRestorers.pop()();
}

/** Deterministic PRNG (mulberry32) returning numbers in [0, 1), like Math.random. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Replaces Math.random with a seeded PRNG for the rest of the test, so failures are reproducible. */
export function useSeed(seed) {
  stub(Math, 'random', seededRandom(seed));
}

/**
 * Makes every time budget expire immediately: performance.now advances 10 s per call.
 * Schedule generation then makes a single pass without optimization time.
 */
export function expireTimeBudget() {
  let now = 0;
  stub(performance, 'now', () => (now += 10000));
}

// ---------- DOM helpers ----------

export const app = document.getElementById('app');
export const dialog = document.getElementById('confirm-dialog');

export const $ = (selector, root = app) => root.querySelector(selector);
export const $$ = (selector, root = app) => [...root.querySelectorAll(selector)];
export const text = (el) => (el ? el.textContent.trim() : null);
export const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

export function click(el) {
  assert(el, 'Element to click was not found');
  el.click();
}

export function typeInto(input, value) {
  assert(input, 'Input to type into was not found');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function choose(select, value) {
  assert(select, 'Select was not found');
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

export function pressKey(el, key) {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

export async function waitFor(condition, what = 'condition', timeout = 2000) {
  const start = performance.now();
  while (!condition()) {
    if (performance.now() - start > timeout) throw new AssertionError(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** Clicks OK or Cancel in the confirmation dialog once it is open. */
export async function answerDialog(answer) {
  await waitFor(() => dialog.open, 'the confirmation dialog to open');
  click(dialog.querySelector(answer === 'ok' ? '.dialog-ok' : '.dialog-cancel'));
  await waitFor(() => !dialog.open, 'the confirmation dialog to close');
  await tick();
}

/** Sets location.hash and waits until the hashchange listeners have run. */
export async function setHash(hash) {
  const changed = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
  location.hash = hash;
  await changed;
  await tick();
}

export function resetHash() {
  history.replaceState(null, '', location.pathname + location.search);
}

/** Stubs object URLs and anchor clicks so downloads are captured instead of saved. */
export function captureDownloads() {
  const downloads = [];
  const blobs = new Map();
  stub(URL, 'createObjectURL', (blob) => {
    const url = `blob:test/${blobs.size}`;
    blobs.set(url, blob);
    return url;
  });
  stub(URL, 'revokeObjectURL', () => {});
  stub(HTMLAnchorElement.prototype, 'click', function captureClick() {
    downloads.push({ name: this.download, blob: blobs.get(this.getAttribute('href')) });
  });
  return downloads;
}

// ---------- Storage isolation ----------

function ptmKeys() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('ptm.')) keys.push(key);
  }
  return keys;
}

function clearPtmStorage() {
  for (const key of ptmKeys()) localStorage.removeItem(key);
}

function backupStorage() {
  return ptmKeys().map((key) => [key, localStorage.getItem(key)]);
}

function restoreStorage(backup) {
  clearPtmStorage();
  for (const [key, value] of backup) localStorage.setItem(key, value);
}

function resetState() {
  if (dialog.open) dialog.close();
  app.replaceChildren();
  clearPtmStorage();
  resetHash();
  applyLanguage('en');
  applyTheme('dark');
}

export const sorted = (list) => list.slice().sort();

// =====================================================================================
// Run and report
// =====================================================================================

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) if (child != null) node.append(child);
  return node;
}

function renderReport(results, totalMs) {
  const report = document.getElementById('report');
  const summary = document.getElementById('summary');
  const status = document.getElementById('status');
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;

  summary.classList.add(failed ? 'fail' : 'pass');
  status.replaceWith(el('span', 'counts',
    el('span', 'passed', `${passed} passed`),
    el('span', failed ? 'failed' : 'muted', `${failed} failed`),
    el('span', 'muted', `${results.length} total · ${(totalMs / 1000).toFixed(2)} s`),
  ));
  document.title = failed ? `✗ ${failed} failed – Tests` : `✓ ${passed} passed – Tests`;

  report.replaceChildren(...suites.map((suite) => {
    const suiteResults = results.filter((r) => r.suite === suite);
    const suiteFailed = suiteResults.filter((r) => !r.ok).length;
    const section = el('section', `suite${suiteFailed ? ' has-fail' : ''}`,
      el('div', 'suite-head',
        el('span', '', suite.name),
        el('span', 'muted', `${suiteResults.length - suiteFailed}/${suiteResults.length}`),
      ),
    );
    for (const r of suiteResults) {
      const body = el('div', 'body', r.test.name);
      if (!r.ok) {
        body.append(el('pre', 'error', r.error?.message || String(r.error)));
        if (r.error?.stack && !(r.error instanceof AssertionError)) body.append(el('pre', '', r.error.stack));
      }
      section.append(el('div', `test ${r.ok ? 'pass' : 'fail'}`,
        el('span', 'mark', r.ok ? '✓' : '✗'),
        body,
        el('span', 'time', `${r.ms.toFixed(0)} ms`),
      ));
    }
    return section;
  }));
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Test timed out after ${ms} ms`)), ms); }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * Waits until the browser has painted, so progress updates become visible between
 * synchronous tests. requestAnimationFrame does not fire in background tabs, so a
 * timeout keeps the run going there.
 */
function nextPaint() {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 100);
    requestAnimationFrame(() => setTimeout(() => { clearTimeout(timer); resolve(); }, 0));
  });
}

/** Runs every registered test in order and renders the report. */
export async function run() {
  document.getElementById('failures-only').addEventListener('change', (e) => {
    document.getElementById('report').classList.toggle('failures-only', e.target.checked);
  });

  const status = document.getElementById('status');
  const progress = document.getElementById('progress');
  const progressBar = document.getElementById('progress-bar');
  const currentTest = document.getElementById('current-test');
  const all = suites.flatMap((suite) => suite.tests.map((t) => ({ suite, test: t })));
  const results = [];
  const backup = backupStorage();
  const start = performance.now();
  let failedSoFar = 0;

  const updateStatus = () => {
    const failedText = failedSoFar ? ` · ${failedSoFar} failed` : '';
    status.textContent = `Running… ${results.length} / ${all.length} done${failedText}`;
  };

  try {
    for (const { suite, test: t } of all) {
      updateStatus();
      currentTest.textContent = `${suite.name} › ${t.name}`;
      await nextPaint();
      resetState();
      const testStart = performance.now();
      let ok = true;
      let error = null;
      try {
        await withTimeout(Promise.resolve().then(() => t.fn()), 10000);
      } catch (e) {
        ok = false;
        error = e;
      } finally {
        restoreStubs();
      }
      results.push({ suite, test: t, ok, error, ms: performance.now() - testStart });
      if (ok) console.log(`✓ ${suite.name} › ${t.name}`);
      else console.error(`✗ ${suite.name} › ${t.name}\n`, error);
      if (!ok) {
        failedSoFar++;
        progress.classList.add('has-fail');
      }
      const percent = Math.round((results.length / all.length) * 100);
      progressBar.style.width = `${percent}%`;
      progress.setAttribute('aria-valuenow', String(percent));
    }
  } finally {
    currentTest.hidden = true;
    resetState();
    restoreStorage(backup);
  }

  const totalMs = performance.now() - start;
  renderReport(results, totalMs);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} passed, ${failed} failed (${results.length} total)`);
}
