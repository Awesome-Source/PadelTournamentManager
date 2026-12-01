// Logic tests: js/ui.js helpers
import {
  describe, test, assert, assertEqual, app, dialog, $, $$, text, click, waitFor, answerDialog,
} from './utils.js';
import { h, appendChildren, icon, iconButton, titleBar, radioGroup, confirmDialog, navigate, applyTheme } from '../js/ui.js';

describe('ui.js: DOM helpers', () => {
  test('h() sets class, attributes, dataset and properties', () => {
    const el = h('input', {
      class: 'input big', value: 'x', disabled: true, checked: false, required: true,
      title: null, placeholder: undefined, 'aria-label': 'Name', dataset: { id: '5' },
    });
    assertEqual(el.tagName, 'INPUT');
    assertEqual(el.className, 'input big');
    assertEqual(el.value, 'x');
    assertEqual(el.disabled, true);
    assertEqual(el.getAttribute('required'), '', 'true becomes an empty attribute');
    assert(!el.hasAttribute('title') && !el.hasAttribute('placeholder') && !el.hasAttribute('checked'), 'null/undefined/false are skipped');
    assertEqual(el.getAttribute('aria-label'), 'Name');
    assertEqual(el.dataset.id, '5');
  });

  test('h() attaches on* props as event listeners', () => {
    let clicks = 0;
    const el = h('button', { onClick: () => { clicks += 1; } }, 'Go');
    el.click();
    el.click();
    assertEqual(clicks, 2);
    assert(!el.hasAttribute('onclick'), 'no inline attribute');
  });

  test('h() appends nested children and skips empty ones', () => {
    const el = h('div', { className: 'x' }, 'a', null, undefined, false, ['b', [h('span', {}, 'c')]], 0);
    assertEqual(el.className, 'x');
    assertEqual(el.textContent, 'abc0');
    assertEqual(el.querySelectorAll('span').length, 1);
  });

  test('h() with html sets inner HTML', () => {
    assertEqual(h('div', { html: '<b>bold</b>' }).querySelector('b').textContent, 'bold');
  });

  test('appendChildren flattens arrays', () => {
    const el = document.createElement('p');
    appendChildren(el, [['x', ['y']], 'z']);
    assertEqual(el.textContent, 'xyz');
  });

  test('icon() renders an SVG inside .icon', () => {
    const el = icon('trash');
    assert(el.classList.contains('icon'), 'has class icon');
    assert(el.querySelector('svg path'), 'contains an svg path');
    assert(icon('unknown').querySelector('svg'), 'unknown icons still render an empty svg');
  });

  test('iconButton() has an accessible label and calls onClick', () => {
    let clicked = false;
    const btn = iconButton('plus', 'Add tournament', () => { clicked = true; }, 'icon-btn-primary');
    assertEqual(btn.getAttribute('aria-label'), 'Add tournament');
    assertEqual(btn.getAttribute('title'), 'Add tournament');
    assertEqual(btn.getAttribute('type'), 'button');
    assertEqual(btn.className, 'icon-btn icon-btn-primary');
    btn.click();
    assert(clicked, 'onClick was called');
  });

  test('titleBar() renders left element, logo, title and right elements', () => {
    const left = h('button', { id: 'left' });
    const bar = titleBar({ title: 'Hello', left, right: [h('span', { id: 'r1' }), h('span', { id: 'r2' })] });
    assertEqual(bar.tagName, 'HEADER');
    assertEqual(text(bar.querySelector('h1.title-bar-title')), 'Hello');
    assert(bar.querySelector('.title-bar-left #left'), 'left element');
    assertEqual(bar.querySelector('.title-bar-logo').getAttribute('src'), 'assets/logo.svg');
    assertEqual(bar.querySelectorAll('.title-bar-right span').length, 2);
  });

  test('radioGroup() checks the current value and reports changes', () => {
    let changed = null;
    const group = radioGroup({
      name: 'size', legend: 'Size', value: 'm',
      options: [{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }],
      onChange: (v) => { changed = v; },
    });
    app.append(group);
    assertEqual(text(group.querySelector('legend')), 'Size');
    const inputs = $$('input[name="size"]', group);
    assertEqual(inputs.map((i) => i.checked), [false, true]);
    assertEqual($$('.radio-label', group).map(text), ['Small', 'Medium']);
    click(inputs[0]);
    assertEqual(changed, 's');
  });

  test('confirmDialog() resolves true on OK', async () => {
    const result = confirmDialog({ title: 'Delete?', message: 'Really?', okLabel: 'Delete' });
    await waitFor(() => dialog.open, 'dialog to open');
    assertEqual(text(dialog.querySelector('.dialog-title')), 'Delete?');
    assertEqual(text(dialog.querySelector('.dialog-message')), 'Really?');
    assertEqual(text(dialog.querySelector('.dialog-ok')), 'Delete');
    assertEqual(text(dialog.querySelector('.dialog-cancel')), 'Cancel');
    assert(dialog.querySelector('.dialog-ok').classList.contains('btn-danger'), 'danger style by default');
    await answerDialog('ok');
    assertEqual(await result, true);
  });

  test('confirmDialog() resolves false on Cancel', async () => {
    const result = confirmDialog({ title: 'T', message: 'M', danger: false });
    await waitFor(() => dialog.open, 'dialog to open');
    assert(dialog.querySelector('.dialog-ok').classList.contains('btn-primary'), 'primary style when danger is false');
    assertEqual(text(dialog.querySelector('.dialog-ok')), 'OK');
    await answerDialog('cancel');
    assertEqual(await result, false);
  });

  test('navigate() changes the hash', () => {
    navigate('#/settings');
    assertEqual(location.hash, '#/settings');
  });

  test('navigate() to the current hash still fires hashchange', () => {
    navigate('#/settings');
    let fired = 0;
    const listener = () => { fired += 1; };
    window.addEventListener('hashchange', listener);
    try {
      navigate('#/settings');
    } finally {
      window.removeEventListener('hashchange', listener);
    }
    assertEqual(fired, 1);
  });

  test('applyTheme() sets data-theme and the theme-color meta tag', () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    applyTheme('light');
    assertEqual(document.documentElement.getAttribute('data-theme'), 'light');
    assertEqual(meta.getAttribute('content'), '#f4f6fa');
    applyTheme('dark');
    assertEqual(document.documentElement.getAttribute('data-theme'), 'dark');
    assertEqual(meta.getAttribute('content'), '#0b1626');
  });
});
