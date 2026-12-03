'use strict';
// Live OFF -> dry run back ON (bug: after Live OFF from the Mini App both sol-lp-live and sol-lp-paper stayed stopped).
// Offline, temp dirs only: the real paper-settings.resumeDryRun with a fake pm2 restart, plus the wiring in server / bot / app.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const R = require('./dry-run-resume'), settings = require('./paper-settings');
const srv = fs.readFileSync(path.join(__dirname, 'miniapp/server.js'), 'utf8'), bot = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8'), app = fs.readFileSync(path.join(__dirname, 'miniapp/public/app.js'), 'utf8');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const paused = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dryresume-')); fs.writeFileSync(path.join(d, 'STOP'), 'paused via mini app\n'); return d; };

t('marker: request / pending / clear', () => {
  const d = paused(); assert.ok(!R.pending(d)); R.request(d, { by: 42 }); assert.ok(R.pending(d));
  assert.strictEqual(JSON.parse(fs.readFileSync(R.markPath(d), 'utf8')).by, 42); R.clear(d); assert.ok(!R.pending(d)); R.clear(d);
});
t('resume: paper/STOP removed, pm2 start called, marker cleared', () => {
  const d = paused(); R.request(d); let calls = 0;
  const r = R.resume(d, { settings, restartFn: () => { calls++; return { ok: true }; } });
  assert.ok(r.ok); assert.strictEqual(calls, 1); assert.ok(!fs.existsSync(path.join(d, 'STOP'))); assert.ok(!R.pending(d));
  assert.match(fs.readFileSync(path.join(d, 'settings-audit.log'), 'utf8'), /action=resume paper\/STOP removed, lp-paper restart=true/);
});
t('failed pm2 start keeps the marker so the next caller retries', () => {
  const d = paused(); R.request(d); const logs = [];
  const r = R.resume(d, { settings, restartFn: () => ({ ok: false, error: 'pm2 jlist failed' }), log: (x) => logs.push(x) });
  assert.ok(!r.ok); assert.ok(R.pending(d)); assert.match(logs[0], /gagal dinyalakan lagi: pm2 jlist failed/);
});
t('server Live OFF: marker always written; dry run resumed now only when the live process is not running', () => {
  const a = srv.slice(srv.indexOf("if (pathname === '/api/live/stop')"), srv.indexOf('} catch (e) {', srv.indexOf("if (pathname === '/api/live/stop')")));
  const iNoNew = a.indexOf("if (mode === 'noNew')"), iStop = a.indexOf('liveControl.writeStop(stopPath)'), iMark = a.indexOf('dryRunResume.request(paperDir'), iRes = a.indexOf('if (!running) { try { dryRunResumed = dryRunResume.resume(');
  assert.ok(iNoNew >= 0 && iStop > iNoNew && iMark > iStop && iRes > iMark, 'noNew returns first; STOP, then marker, then resume only when not running');
  assert.ok(!a.slice(iNoNew, iStop).includes('dryRunResume'), 'no-new mode never starts the dry run');
  assert.match(a, /dryRunResumed, dryRunResumeOnExit: running/);
});
t('server /api/resume refuses while live is ON (live STOP missing) and clears a stale marker', () => {
  const i = srv.indexOf("if (pathname === '/api/resume')"), a = srv.slice(i, srv.indexOf("if (pathname === '/api/wallet')", i));
  assert.ok(a.indexOf('if (!liveControl.isStopPresent(stopPath)) return send(res, 409') < a.indexOf('settings.resumeDryRun'));
  assert.ok(a.includes('dryRunResume.clear(paperDir)'));
});
t('live bot: resumes the dry run only on the flat STOP exit, never while positions are open', () => {
  const a = bot.slice(bot.indexOf("if (stop) { if (state.positions.length) return false;"), bot.indexOf('if (noNew) {', bot.indexOf("if (stop) { if (state.positions.length) return false;")));
  assert.ok(a.indexOf('return false') < a.indexOf('dryRunResume.pending(PAPER_DIR)'), 'open positions return before any resume');
  assert.match(a, /dryRunResume\.resume\(PAPER_DIR, \{ settings: paperSettings, restartFn: paperSettings\.defaultRestartFn/);
  assert.match(a, /return true; \}$/m);
});
t('Mini App DRY RUN button: live on -> Live OFF; live off + dry run paused -> /api/resume; otherwise "already dry run"', () => {
  const a = app.slice(app.indexOf("$('mode-dry')"), app.indexOf("$('btn-stop-close').onclick"));
  assert.ok(a.indexOf("if (state.liveRunning) { $('btn-stop-close').click(); return; }") < a.indexOf("if (!state.paused) { showBanner('Mode sekarang sudah DRY RUN.'); return; }"));
  assert.ok(a.indexOf("if (!state.paused)") < a.indexOf("api('POST', '/api/resume'"));
});
console.log(`${n} tests passed`);
