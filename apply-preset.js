#!/usr/bin/env node
'use strict';
// Apply a settings preset (presets/*.json) to the shared settings, exactly like saving in the Mini App:
// paper/settings.json + matching .env lines + paper/settings-audit.log, and a rescan request when a screening filter changed.
// Paper and live read the same settings on their next loop, so no restart is needed.
//   node apply-preset.js presets/<name>.json           preview only (shows current -> new, writes nothing)
//   node apply-preset.js presets/<name>.json --apply   write it
// Preset values use the Mini App units (15 = 15%), validated with the same rules as the Mini App; one invalid value = nothing written.
require('./env-config').load(__dirname);   // before paper-settings: it reads LP_PAPER_DIR at load time
const fs = require('fs'), path = require('path');
const settings = require('./paper-settings'), screenRefresh = require('./paper-screen-refresh');

function loadPreset(file) {
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!p || typeof p.values !== 'object' || Array.isArray(p.values)) throw new Error('preset harus punya objek "values"');
  return { name: String(p.name || path.basename(file, '.json')).replace(/[^\w.-]/g, '_').slice(0, 60), description: p.description || '', values: p.values };
}

function plan(paperDir, preset) {
  const before = settings.currentValues(paperDir);
  const checked = settings.validatePatch(settings.fromDisplayPatch({ ...preset.values, _display: true }), before);
  if (!checked.ok) return { ok: false, rejected: checked.rejected || [], error: checked.error };
  const next = { ...before, ...checked.sanitized };
  const changes = settings.diffValues(before, next);
  return { ok: true, before, next, changes, lines: settings.formatChanges(changes) };
}

function main(argv = process.argv.slice(2), out = console.log) {
  const file = argv.find((a) => !a.startsWith('--'));
  const apply = argv.includes('--apply');
  if (!file) { out('Pakai: node apply-preset.js presets/<nama>.json [--apply]'); return 2; }
  const paperDir = process.env.LP_PAPER_DIR || path.join(__dirname, 'paper');
  const preset = loadPreset(file);
  const pl = plan(paperDir, preset);
  out(`Preset: ${preset.name}${preset.description ? ' - ' + preset.description : ''}`);
  out(`Folder setting: ${paperDir}`);
  if (!pl.ok) { out('DITOLAK, tidak ada yang ditulis:'); for (const r of pl.rejected) out(`  ${r.key}: ${r.reason}`); if (!pl.rejected.length) out('  ' + pl.error); return 1; }
  if (!pl.lines.length) { out('Semua nilai sudah sama, tidak ada perubahan.'); return 0; }
  out(`${pl.lines.length} perubahan:`); for (const l of pl.lines) out('  ' + l);
  if (!apply) { out('\nPREVIEW saja, belum ditulis. Jalankan lagi dengan --apply untuk menyimpan.'); return 0; }
  const oldPolicy = screenRefresh.signature(pl.before);
  const res = settings.applySettings(paperDir, { ...preset.values, _display: true }, { updatedBy: 'preset:' + preset.name });
  if (!res.ok) { out('GAGAL: ' + (res.error || '') + ' ' + JSON.stringify(res.rejected || [])); return 1; }
  if (oldPolicy !== screenRefresh.signature(res.values)) { screenRefresh.request(paperDir, { reason: 'preset ' + preset.name }); out('Scan ulang diminta (filter screening berubah).'); }
  out(`\nTERSIMPAN ${res.updatedWib}. Bot paper dan live membaca setting ini di loop berikutnya (tanpa restart).`);
  return 0;
}

if (require.main === module) { try { process.exitCode = main(); } catch (e) { console.error('Error: ' + e.message); process.exitCode = 1; } }
module.exports = { loadPreset, plan, main };
