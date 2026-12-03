'use strict';
// apply-preset.js: preview writes nothing, --apply writes settings.json + .env like the Mini App, invalid values write nothing,
// and presets/operator-2026-12.json yields the operator's numbers. Runs in a temp copy-free dir (own paper dir, own .env).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preset-test-')), paper = path.join(dir, 'paper');
fs.mkdirSync(paper);
process.env.LP_PAPER_DIR = paper;
const ap = require('./apply-preset'), S = require('./paper-settings');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const preset = path.join(__dirname, 'presets', 'operator-2026-12.json');
const quiet = []; const out = (l) => quiet.push(l);

t('preview writes nothing', () => {
  assert.strictEqual(ap.main([preset], out), 0);
  assert.ok(!fs.existsSync(path.join(paper, 'settings.json')));
  assert.ok(quiet.some((l) => /PREVIEW/.test(l)));
});
t('--apply gives the operator values (display units converted)', () => {
  assert.strictEqual(ap.main([preset, '--apply'], out), 0);
  const v = S.currentValues(paper);
  const want = { MAX_POSITIONS: 2, TP_USD_PCT: 8, TP: 0.08, EMERGENCY_DROP: 0.15, EMERGENCY_SLPLUS_ENABLED: true, EMERGENCY_SLPLUS_ARM_PCT: 7, EMERGENCY_SLPLUS_LOCK_PCT: 5,
    EMERGENCY_SLPLUS_FLOOR_PCT: 0, STALE_CLOSE_ENABLED: true, MAX_HOURS: 12, RANGE_DOWN_PCT: 50, LOWER_BINS: 0, RANGE_UP_PCT: 0, OPEN_SHAPE: 'MIXED', OPEN_SPOT_PCT: 50,
    RESHAPE_ENABLED: true, RESHAPE_N: 5, COMPOUND_ENABLED: true, FT_WINDOW: '30m', MIN_FT: 1, MIN_LIQ_USD: 10000, MAX_LIQ_USD: 40000, MIN_AGE_H: 0.5,
    FILTERS_ENABLED: true, PUMP1H_FILTER_ENABLED: true, MAX_PUMP1H: 0.135, PUMP24H_FILTER_ENABLED: true, MAX_PUMP24H_PCT: 200, MIN_VOL24H_TVL_X: 2.5,
    RUGCHECK_ENABLED: true, TOP_HOLDERS_ENABLED: true, MAX_TOP10_HOLD: 0.3, MAX_DEV_HOLD: 0.1, CHECK_INSIDERS: true, MAX_INSIDER_PCT: 25, MAX_POSITION_TVL_PCT: 5, REOPEN_COOLDOWN_MIN: 30 };
  for (const [k, x] of Object.entries(want)) {
    if (typeof x === 'number') assert.ok(Math.abs(v[k] - x) < 1e-9, `${k}=${v[k]} want ${x}`); else assert.strictEqual(v[k], x, k);
  }
  assert.match(fs.readFileSync(path.join(paper, 'settings-audit.log'), 'utf8'), /uid=preset:operator-2026-12/);
  assert.ok(fs.existsSync(path.join(paper, 'scan-request.json')), 'screening filters changed -> rescan requested');
});
t('second apply: no change', () => { quiet.length = 0; assert.strictEqual(ap.main([preset, '--apply'], out), 0); assert.ok(quiet.some((l) => /tidak ada perubahan/.test(l))); });
t('an invalid value rejects the whole preset', () => {
  const bad = path.join(dir, 'bad.json');
  fs.writeFileSync(bad, JSON.stringify({ name: 'bad', values: { MAX_POSITIONS: 3, EMERGENCY_DROP: 99 } }));
  assert.strictEqual(ap.main([bad, '--apply'], out), 1);
  assert.strictEqual(S.currentValues(paper).MAX_POSITIONS, 2, 'nothing written');
});
fs.rmSync(dir, { recursive: true, force: true });
console.log(`${n} tests passed`);
