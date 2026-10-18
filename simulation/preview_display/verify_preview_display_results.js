'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const hash = value => crypto.createHash('sha256').update(value).digest('hex').toUpperCase();
const root = path.resolve(__dirname, '..', '..');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'expected_preview_display.json'), 'utf8'));
function parseVcd(file) {
  const text = fs.readFileSync(file, 'utf8'); assert(text.includes('QUARTUS_VCD_EXPORT'), 'must use actual Quartus exported VCD');
  const scale = text.match(/\$timescale\s+(\d+)\s*(ps|ns|us)\s+\$end/); assert(scale);
  const factor = Number(scale[1]) * { ps: 0.001, ns: 1, us: 1000 }[scale[2]];
  const names = new Map(); const changes = new Map(); let definitions = true; let ns = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (definitions && line.startsWith('$var ')) {
      const match = line.match(/^\$var\s+\w+\s+(\d+)\s+(\S+)\s+(.+?)\s+\$end$/);
      if (match) { names.set(match[3].replace(/^\\\|[^|]+\|/, '').trim(), { width: Number(match[1]), id: match[2] }); changes.set(match[2], []); }
    } else if (line === '$enddefinitions $end') definitions = false;
    else if (line.startsWith('#')) ns = Number(line.slice(1)) * factor;
    else {
      const bus = line.match(/^b([01xXzZ]+)\s+(\S+)$/); const scalar = line.match(/^([01xXzZ])(\S+)$/);
      if (bus && changes.has(bus[2])) changes.get(bus[2]).push([ns, bus[1].toLowerCase()]);
      else if (scalar && changes.has(scalar[2])) changes.get(scalar[2]).push([ns, scalar[1].toLowerCase()]);
    }
  }
  function at(id, time) {
    const events = changes.get(id); let low = 0; let high = events.length;
    while (low < high) { const mid = (low + high) >>> 1; if (events[mid][0] <= time) low = mid + 1; else high = mid; }
    return low ? events[low - 1][1] : 'x';
  }
  function busAt(name, width, time) {
    const direct = names.get(`${name} [${width - 1}:0]`) || names.get(name);
    if (direct && direct.width === width) return at(direct.id, time).padStart(width, '0');
    let bits = '';
    for (let bit = width - 1; bit >= 0; bit--) { const signal = names.get(`${name}[${bit}]`); assert(signal, `missing ${name}[${bit}]`); bits += at(signal.id, time); }
    return bits;
  }
  function rises(name) {
    const signal = names.get(name); assert(signal, `missing ${name}`); let old = 'x'; const result = [];
    for (const [time, value] of changes.get(signal.id)) { if (value === '1' && old !== '1') result.push(time); old = value; }
    return result;
  }
  return { busAt, rises, endNs: ns, sha256: hash(text) };
}
let checks = 0; const groups = [];
function valueAt(result, signal, width, ns) {
  const bits = result.busAt(signal, width, ns); assert(/^[01]+$/.test(bits), `${signal} at ${ns}: unknown ${bits}`);
  return Number.parseInt(bits, 2);
}
function expected(result, signal, width, ns, value, label) {
  assert.equal(valueAt(result, signal, width, ns), value, `${label}: ${signal} at ${ns} ns`); checks++;
}
for (const group of manifest.groups) {
  const result = parseVcd(path.join(__dirname, '..', 'results', group.resultFile));
  const clocks = result.rises('clk_i'); assert(clocks.length > 1);
  for (let index = 1; index < clocks.length; index++) assert.equal(clocks[index] - clocks[index - 1], 20, '50 MHz input clock');
  assert(result.endNs >= group.expectedEndNs, `${group.id}: waveform truncated`);
  assert.equal(hash(fs.readFileSync(path.join(__dirname, group.id, `${group.entity}.vhd`), 'utf8')), group.generatedWrapperSha256, 'generated wrapper changed since stimulus generation');
  for (const check of group.checks) expected(result, check.signal, check.width, check.ns, check.expected, check.label);
  for (const check of group.cycleChecks || []) {
    expected(result, 'state_o', 3, check.ns, check.state, 'cycle-count state');
    expected(result, 'level_o', 2, check.ns, check.level, 'cycle-count level');
    expected(result, 'time_tens_o', 4, check.ns, Math.floor(check.time / 10), 'cycle-count timer tens');
    expected(result, 'time_ones_o', 4, check.ns, check.time % 10, 'cycle-count timer ones');
    expected(result, 'ce_game_1s_o', 1, check.ns, check.ce, 'local timer clock enable');
    expected(result, 'score_tens_o', 4, check.ns, Math.floor(check.score / 10), 'score tens');
    expected(result, 'score_ones_o', 4, check.ns, check.score % 10, 'score ones');
    const steps = valueAt(result, 'steps_tens_o', 4, check.ns) * 10 + valueAt(result, 'steps_ones_o', 4, check.ns);
    assert.equal(steps, check.steps, `internal step BCD at ${check.ns} ns`); checks++;
  }
  // Actual VCD must retain PREVIEW/PLAY until the penultimate clock edge,
  // then transition on the exact duration edge counted by the model.
  for (const interval of group.exactIntervals || []) {
    const beforeNs = 20 * interval.endCycle - 15; const endNs = 20 * interval.endCycle - 5;
    assert.equal(valueAt(result, 'state_o', 3, beforeNs), interval.kind === 'preview' ? 2 : 3);
    assert.equal(valueAt(result, 'state_o', 3, endNs), interval.kind === 'preview' ? 3 : 5);
    assert.equal(interval.endCycle - interval.entryCycle, interval.logicalSeconds * group.genericClockHz);
  }
  groups.push({ id: group.id, cases: group.cases.length, checkedValues: group.checks.length + (group.cycleChecks || []).length * 8,
    waveform: group.resultFile, waveformSha256: result.sha256, simulatedNs: result.endNs,
    exactPreviewIntervals: (group.exactIntervals || []).filter(interval => interval.kind === 'preview').length,
    exactTimeoutIntervals: (group.exactIntervals || []).filter(interval => interval.kind === 'play-timeout'),
    generatedWrapperSha256: group.generatedWrapperSha256, extractedCodeSha256: group.extractedCodeSha256 });
}
assert.equal(checks, manifest.expectedChecks);
for (const [name, sha] of Object.entries(manifest.sourceContracts)) assert.equal(hash(fs.readFileSync(path.join(root, name), 'utf8')), sha, `${name} changed since fixture generation`);
const summary = { simulator: 'Quartus II functional simulator', result: 'PASS', clockHz: manifest.clockHz,
  cases: manifest.expectedCases, checkedOutputValues: checks, scope: manifest.scope, acceleration: manifest.acceleration,
  sourceContracts: manifest.sourceContracts, groups };
fs.writeFileSync(path.join(__dirname, '..', 'results', 'preview_display_verification.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
