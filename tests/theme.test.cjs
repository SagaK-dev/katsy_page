const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'katsy-lab_page.html'), 'utf8');

for (const withTailwind of [false, true]) {
  test(`theme toggles both ways (Tailwind present: ${withTailwind})`, () => {
    let dark = false;
    const icon = {
      textContent: '☀',
      parentElement: { setAttribute(k, v) { this[k] = v; } },
      classList: { remove() {}, add() {} }
    };
    const context = vm.createContext({
      window: withTailwind ? { tailwind: {} } : {},
      document: {
        documentElement: { classList: { toggle() { dark = !dark; return dark; } } },
        getElementById: () => icon
      }
    });
    for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/gi)) {
      vm.runInContext(match[1], context);
    }
    vm.runInContext('toggleDarkMode()', context);
    assert.equal(dark, true);
    assert.equal(icon.textContent, '☾');
    assert.equal(icon.parentElement['aria-pressed'], 'true');
    vm.runInContext('toggleDarkMode()', context);
    assert.equal(dark, false);
    assert.equal(icon.textContent, '☀');
    assert.equal(icon.parentElement['aria-pressed'], 'false');
  });
}
