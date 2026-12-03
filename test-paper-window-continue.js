'use strict';
// "Lanjutkan" (continue a stopped dry run) must really extend the window: paper-runs.continueRun writes the new end to config.json,
// and the paper bot's paperMeta must take it even when state.json still holds the old (expired) end. Bug: the bot ended again at once,
// wrote ENDED and pm2 stopped sol-lp-paper. Runs the real paperMeta from bot.js with temp files; offline.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const R = require('./paper-runs');
const src = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8');
const body = src.slice(src.indexOf('function loadPreservedMeta()'), src.indexOf('async function ensureUsdcCapital('));
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const make = (dir) => new Function('fs', 'path', 'PAPER_DIR', 'F', 'CFG', 'VARIANTS', 'wib', body + '; return paperMeta;')(
  fs, path, dir, (x) => path.join(dir, x), { PAPER_DAYS: 7, MIN_LIQ_USD: 1 }, [{ id: 'N5', n: 5 }], (d) => new Date(d).toISOString());
const OLD = '2026-11-17T04:33:32.562Z';
const setup = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'window-')); fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ startedAt: '2026-11-10T04:33:32.562Z', endsAt: OLD, endsWib: 'old' })); return d; };

t('continueRun + paperMeta: the extended window wins over the old end in state.json', () => {
  const d = setup(); fs.writeFileSync(path.join(d, 'ENDED'), 'x'); fs.writeFileSync(path.join(d, 'STOP'), 'x');
  const c = R.continueRun(d); assert.ok(c.ok && c.extendedWindow && c.clearedEnded);
  const state = { meta: { startedAt: '2026-11-10T04:33:32.562Z', endsAt: OLD, endsWib: 'old', capital: { mode: 'usdc500' } } };
  const meta = make(d)(state);
  assert.ok(Date.parse(meta.endsAt) > Date.now(), 'window is open again: ' + meta.endsAt);
  assert.strictEqual(meta.startedAt, '2026-11-10T04:33:32.562Z'); assert.deepStrictEqual(meta.capital, { mode: 'usdc500' }, 'other state.meta fields kept');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(d, 'config.json'), 'utf8')).endsAt, meta.endsAt, 'config.json and state agree');
});
t('config.json never shortens a longer window in state.json', () => {
  const d = setup(); const far = '2027-06-01T00:00:00.000Z';
  const meta = make(d)({ meta: { endsAt: far, endsWib: 'far' } });
  assert.strictEqual(meta.endsAt, far);
});
t('no state.meta: config.json is used (unchanged behaviour)', () => {
  const d = setup(); const meta = make(d)({}); assert.strictEqual(meta.endsAt, OLD);
});
console.log(`${n} tests passed`);
