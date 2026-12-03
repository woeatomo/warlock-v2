'use strict';
// Live OFF -> dry run back ON.
// Live ON writes paper/STOP (the dry run archives itself and pm2 stops sol-lp-paper). Live OFF (Mini App DRY RUN / Live OFF button) only wrote the
// live STOP, so after the live bot closed its positions and exited, NOTHING turned the dry run back on: both processes stayed stopped.
// Now the button leaves a marker; whoever sees live flat and stopped first resumes the dry run (paper/STOP removed + pm2 start sol-lp-paper):
//   - the Mini App, right away, when the live process is not running;
//   - the live bot itself, when it exits flat because of STOP (it never resumes while live positions are open).
// The marker is only written by the Live OFF button: a manual STOP over SSH does not start the dry run.
const fs = require('fs'), path = require('path');
const MARK = 'RESUME_DRY_RUN_ON_LIVE_EXIT';

const markPath = (paperDir) => path.join(paperDir, MARK);
function request(paperDir, meta = {}) {
  fs.mkdirSync(paperDir, { recursive: true });
  fs.writeFileSync(markPath(paperDir), JSON.stringify({ at: new Date().toISOString(), by: meta.by || null }) + '\n', { mode: 0o600 });
}
function pending(paperDir) { return fs.existsSync(markPath(paperDir)); }
function clear(paperDir) { try { fs.unlinkSync(markPath(paperDir)); } catch { /* already gone */ } }

// settings = paper-settings module; restartFn starts sol-lp-paper. The marker is cleared only when pm2 accepted the start,
// so a failed start is retried by the next caller.
function resume(paperDir, { settings, restartFn, who = 'live-off', log = () => {} } = {}) {
  const r = settings.resumeDryRun(paperDir, { updatedBy: who }, { restartFn });
  const ok = !!(r && r.ok !== false && r.restarted);
  if (ok) clear(paperDir);
  log(ok ? 'dry run dinyalakan lagi setelah Live OFF (paper/STOP dihapus, sol-lp-paper start)' : 'dry run gagal dinyalakan lagi: ' + ((r && r.restartError) || 'pm2 start gagal') + ' (dicoba lagi berikutnya)');
  return { ok, result: r };
}

module.exports = { MARK, markPath, request, pending, clear, resume };
