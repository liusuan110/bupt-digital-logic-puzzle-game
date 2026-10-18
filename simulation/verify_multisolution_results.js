'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const childProcess = require('node:child_process');
const manifestFile = path.join(__dirname, 'multisolution', 'expected_multisolution.json');
if (!fs.existsSync(manifestFile)) {
  childProcess.execFileSync(process.execPath,
    [path.join(__dirname, 'generate_multisolution_stimuli.js'), '--manifest-only'], { stdio: 'inherit' });
}
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
function parseResult(resultFile) {
const source = fs.readFileSync(resultFile, 'utf8');
assert(source.includes('QUARTUS_VCD_EXPORT'), 'Expected actual Quartus-exported simulation result');
const scale = source.match(/\$timescale\s+(\d+)\s*(ps|ns|us)\s+\$end/);
assert(scale, 'VCD time scale not found');
const unitNs = Number(scale[1]) * { ps: 0.001, ns: 1, us: 1000 }[scale[2]];
const byName = new Map();
const changes = new Map();
let definitions = true; let timeNs = 0;
for (const rawLine of source.split(/\r?\n/)) {
  const line = rawLine.trim();
  if (definitions && line.startsWith('$var ')) {
    const match = line.match(/^\$var\s+\w+\s+(\d+)\s+(\S+)\s+(.+?)\s+\$end$/);
    if (match) {
      const name = match[3].replace(/^\\\|[^|]+\|/, '').trim();
      byName.set(name, { width: Number(match[1]), id: match[2] });
      changes.set(match[2], []);
    }
  } else if (line === '$enddefinitions $end') definitions = false;
  else if (line.startsWith('#')) timeNs = Number(line.slice(1)) * unitNs;
  else {
    const bus = line.match(/^b([01xXzZ]+)\s+(\S+)$/);
    const bit = line.match(/^([01xXzZ])(\S+)$/);
    if (bus && changes.has(bus[2])) changes.get(bus[2]).push([timeNs, bus[1].toLowerCase()]);
    else if (bit && changes.has(bit[2])) changes.get(bit[2]).push([timeNs, bit[1].toLowerCase()]);
  }
}
function valueAt(id, ns) {
  const events = changes.get(id);
  let low = 0; let high = events.length;
  while (low < high) { const mid = (low + high) >>> 1; if (events[mid][0] <= ns) low = mid + 1; else high = mid; }
  return low ? events[low - 1][1] : 'x';
}
function busAt(name, width, ns) {
  const direct = byName.get(`${name} [${width - 1}:0]`) || byName.get(name);
  if (direct && direct.width === width) return valueAt(direct.id, ns).padStart(width, '0');
  let value = '';
  for (let bit = width - 1; bit >= 0; bit--) {
    const signal = byName.get(`${name}[${bit}]`);
    assert(signal, `Missing ${name}[${bit}] in Quartus result`);
    value += valueAt(signal.id, ns);
  }
  return value;
}
const riseCache = new Map();
function risingTimes(name) {
  if (riseCache.has(name)) return riseCache.get(name);
  const signal = byName.get(name); assert(signal, `Missing output ${name}`);
  const events = changes.get(signal.id); const rises = [];
  let previous = 'x';
  for (const [time, value] of events) { if (value === '1' && previous !== '1') rises.push(time); previous = value; }
  riseCache.set(name, rises); return rises;
}
function pulseWidths(name) {
  const signal = byName.get(name); assert(signal, `Missing output ${name}`);
  const widths = []; let start = null;
  for (const [time, value] of changes.get(signal.id)) {
    if (value === '1' && start === null) start = time;
    else if (value === '0' && start !== null) { widths.push(time - start); start = null; }
  }
  assert.equal(start, null, `${name}: unfinished pulse at end of waveform`);
  return widths;
}
return { busAt, risingTimes, pulseWidths, timeNs, source };
}
const results = new Map(manifest.groups.map(group => [group.id,
  parseResult(path.join(__dirname, 'results', group.vcdFile))]));
let checked = 0; let pulseWindows = 0;
const confirmationLatencies = { lock_accepted_o: [], wrong_confirm_o: [] };
for (const test of manifest.tests) {
  const { busAt, risingTimes } = results.get(test.spec);
  const clocks = risingTimes('clk_i').filter(time => time >= test.startNs && time <= test.endNs);
  assert(clocks.length > 1, `${test.label}: missing test clock`);
  for (let index = 1; index < clocks.length; index++) {
    assert.equal(clocks[index] - clocks[index - 1], 20, `${test.label}: clock is not 50 MHz`);
  }
  for (const check of test.checks) {
    const bits = busAt(check.signal, check.width, check.ns);
    assert(/^[01]+$/.test(bits), `${test.label}, ${check.label} at ${check.ns} ns: unknown ${bits}`);
    assert.equal(Number.parseInt(bits, 2), check.expected,
      `${test.label}, ${check.label}, ${check.signal} at ${check.ns} ns`);
    checked++;
  }
  for (const window of test.pulses) {
    const rises = risingTimes(window.signal).filter(t => t >= window.startNs && t <= window.endNs);
    assert.equal(rises.length, window.count,
      `${test.label}, ${window.label}, ${window.signal} in ${window.startNs}..${window.endNs} ns (rises ${rises.join(',')})`);
    if (window.count === 1 && confirmationLatencies[window.signal]) {
      // Inputs assert at n*20+5 ns; the next clock samples them 5 ns later.
      confirmationLatencies[window.signal].push(rises[0] - window.startNs - 5);
    }
    pulseWindows++;
  }
}
for (const group of manifest.groups) {
  const end = results.get(group.id).timeNs;
  assert(end >= group.expectedEndNs, `${group.id}: truncated simulation ${end} ns, expected ${group.expectedEndNs} ns`);
  for (const signal of ['lock_accepted_o', 'wrong_confirm_o', 'move_accepted_o']) {
    for (const width of results.get(group.id).pulseWidths(signal)) {
      assert.equal(width, 20, `${group.id}: ${signal} is not a one-clock pulse`);
    }
  }
}
assert.equal(checked, manifest.expectedTotals.checks);
assert.equal(pulseWindows, manifest.expectedTotals.pulseWindows);
const summary = {
  simulator: 'Quartus II functional simulator', result: 'PASS', clockHz: manifest.clockHz,
  cases: manifest.tests.length, fullSolutionCases: manifest.expectedTotals.legalCases,
  labeledSolutionCounts: manifest.offlineOrderChecks.map(({ id, labeledSolutions }) => ({ id, labeledSolutions })),
  lockOrdersInHardware: 'ascending and descending for every labeled exact cover',
  offlineOrderChecks: manifest.offlineOrderChecks,
  checkedOutputValues: checked, checkedPulseWindows: pulseWindows,
  simulatedNs: Math.max(...[...results.values()].map(result => result.timeNs)),
  confirmationLatencyNsFromSampledKey: Object.fromEntries(Object.entries(confirmationLatencies)
    .map(([signal, values]) => [signal, { minimum: Math.min(...values), maximum: Math.max(...values) }])),
  eventPulseWidthNs: 20,
  resultWaveforms: manifest.groups.map(group => ({ file: group.vcdFile,
    sha256: crypto.createHash('sha256').update(results.get(group.id).source).digest('hex').toUpperCase() })),
  assertions: ['all exact covers accepted', 'locked pixels yellow on all eight rows',
    'SELECT skips locked pieces', 'incompatible prefixes rejected',
    'invalid/outside/unextendable submissions rejected', 'no-selection confirmation ignored',
    'busy confirmation ignores keys', 'reset and state exit cancel pending checks',
    'legal movement and completion preserved'],
};
fs.writeFileSync(path.join(__dirname, 'results', 'multisolution_verification.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
