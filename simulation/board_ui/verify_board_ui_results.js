'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'expected_board_ui.json'), 'utf8'));
const hash = source => crypto.createHash('sha256').update(source).digest('hex').toUpperCase();
function parseResult(file) {
  const source = fs.readFileSync(file, 'utf8');
  assert(source.includes('QUARTUS_VCD_EXPORT'), 'require actual Quartus simulation result');
  const scale = source.match(/\$timescale\s+(\d+)\s*(ps|ns|us)\s+\$end/);
  assert(scale); const factor = Number(scale[1]) * { ps: 0.001, ns: 1, us: 1000 }[scale[2]];
  const names = new Map(); const changes = new Map(); let definitions = true; let ns = 0;
  for (const raw of source.split(/\r?\n/)) {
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
    const signal = names.get(name); assert(signal, `missing ${name}`); let previous = 'x'; const result = [];
    for (const [time, value] of changes.get(signal.id)) { if (value === '1' && previous !== '1') result.push(time); previous = value; }
    return result;
  }
  return { busAt, rises, endNs: ns, sha256: hash(source) };
}
let checks = 0; let windows = 0; const groups = [];
for (const group of manifest.groups) {
  const result = parseResult(path.join(__dirname, '..', 'results', group.resultFile));
  const clocks = result.rises('clk_i'); assert(clocks.length > 1);
  for (let index = 1; index < clocks.length; index++) assert.equal(clocks[index] - clocks[index - 1], 20, '50 MHz clock');
  assert(result.endNs >= group.expectedEndNs, `${group.id}: waveform is truncated`);
  for (const check of group.checks) {
    const bits = result.busAt(check.signal, check.width, check.ns);
    assert(/^[01]+$/.test(bits), `${group.id}: ${check.label}: unknown ${bits}`);
    assert.equal(Number.parseInt(bits, 2), check.expected, `${group.id}: ${check.label}: ${check.signal} at ${check.ns} ns`); checks++;
  }
  for (const window of group.pulseWindows) {
    const rising = result.rises(window.signal).filter(ns => ns >= window.startNs && ns <= window.endNs);
    assert.equal(rising.length, window.count, `${group.id}: ${window.label}: ${window.signal}`); windows++;
  }
  groups.push({ id: group.id, cases: group.cases, checkedValues: group.checks.length, checkedPulseWindows: group.pulseWindows.length,
    simulatedNs: result.endNs, waveform: group.resultFile, sha256: result.sha256 });
}
assert.equal(checks, manifest.expectedChecks); assert.equal(windows, manifest.expectedPulseWindows);
const root = path.resolve(__dirname, '..', '..');
assert.equal(hash(fs.readFileSync(path.join(root, 'puzzle_game_pkg.vhd'), 'utf8')), manifest.sourceContracts.packageSha256, 'package changed after stimulus generation');
assert.equal(hash(fs.readFileSync(path.join(root, 'puzzle_game_top.vhd'), 'utf8')), manifest.sourceContracts.topSha256, 'top changed after stimulus generation');
assert.equal(hash(fs.readFileSync(path.join(root, 'piece_core.vhd'), 'utf8')), manifest.sourceContracts.coreSha256, 'core changed after stimulus generation');
assert.equal(hash(fs.readFileSync(path.join(root, 'matrix_driver.vhd'), 'utf8')), manifest.sourceContracts.matrixDriverSha256, 'matrix driver changed after stimulus generation');
const summary = { simulator: 'Quartus II functional simulator', result: 'PASS', clockHz: manifest.clockHz,
  cases: groups.reduce((n, g) => n + g.cases.length, 0), checkedOutputValues: checks, checkedPulseWindows: windows,
  sourceContracts: manifest.sourceContracts, groups };
fs.writeFileSync(path.join(__dirname, '..', 'results', 'board_ui_verification.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
