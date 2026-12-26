const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '..', 'katsy-lab_page.html'), 'utf8');
// Explicit offline profile: skip the external Tailwind script instead of
// contacting its CDN. All actual page JS/HTML and fallback CSS are unchanged.
const marker = 'BROWSER_SMOKE_' + process.pid;
const probe = '<style>*{transition:none!important;animation:none!important}</style><script>(' + (function(marker) {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  try {
    const button = document.querySelector('button[aria-label="ダークモード"]');
    const icon = document.getElementById('theme-icon');
    check(button && icon, 'missing theme button');
    check(button.getAttribute('aria-pressed') === 'false', 'initial ARIA state');
    button.click();
    check(document.documentElement.classList.contains('dark'), 'dark class');
    check(button.getAttribute('aria-pressed') === 'true' && icon.textContent === '☾', 'dark controls');
    check(getComputedStyle(document.body).backgroundColor === 'rgb(15, 23, 42)', 'dark CSS');
    button.click();
    check(!document.documentElement.classList.contains('dark'), 'light class');
    check(button.getAttribute('aria-pressed') === 'false' && icon.textContent === '☀', 'light controls');
    check(getComputedStyle(document.body).backgroundColor === 'rgb(240, 249, 255)', 'light CSS');
    document.documentElement.setAttribute('data-browser-smoke', marker + '_PASS');
  } catch (error) {
    document.documentElement.setAttribute('data-browser-smoke', marker + '_FAIL');
    document.documentElement.setAttribute('data-browser-error', error.message);
  }
}).toString() + ')(' + JSON.stringify(marker) + ');</script>';

const html = source.replace(/<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>/, '').replace(/<\/body>/i, probe + '</body>');
assert.notEqual(html, source);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'katsy-browser-'));
try {
  const file = path.join(temp, 'test.html');
  fs.writeFileSync(file, html);
  const result = spawnSync(process.env.CHROME_BIN || 'google-chrome', [
    '--headless', '--no-sandbox', '--disable-gpu', '--disable-background-networking',
    '--disable-dev-shm-usage', '--no-first-run', '--user-data-dir=' + path.join(temp, 'profile'),
    '--host-resolver-rules=MAP * ~NOTFOUND', '--dump-dom', pathToFileURL(file).href
  ], { encoding: 'utf8', timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
  assert.equal(result.status, 0, result.error || result.stderr);
  assert.ok(result.stdout.includes('data-browser-smoke="' + marker + '_PASS"'),
    result.stdout.match(/data-browser-error="[^"]*"/)?.[0] || 'headless browser did not execute probe');
  console.log('Chrome offline theme smoke PASS');
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
