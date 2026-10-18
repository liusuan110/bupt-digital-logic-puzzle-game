'use strict';

// Independent pixel exact-cover oracle. It does not read the solution ROM or
// call its generator, so an incorrectly generated RTL table cannot validate
// itself. Run before run_multisolution.ps1; its manifest is the VCD oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const manifestOnly = process.argv.includes('--manifest-only');

const shapes1 = [
  [[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [1, 0], [2, 0]],
];
const shapesL = [
  [[0, 0], [1, 0], [0, 1]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [1, 1]],
  [[1, 0], [0, 1], [1, 1]],
];
const specs = [
  { id: 'level1', level: 1, pattern: 0, frame: '00001C1C1C1C0000', shapes: shapes1, count: 24 },
  { id: 'level2', level: 2, pattern: 0, frame: '00003C24243C0000', shapes: shapesL, count: 24 },
  { id: 'level3_rectangle', level: 3, pattern: 0, frame: '0000007E7E000000', shapes: shapesL, count: 96 },
  { id: 'level3_cross', level: 3, pattern: 1, frame: '0000183C3C180000', shapes: shapesL, count: 72 },
];
const packageText = fs.readFileSync(path.join(__dirname, '..', 'puzzle_game_pkg.vhd'), 'utf8');
for (const spec of specs) assert(packageText.toUpperCase().includes(`X"${spec.frame}"`), `${spec.id}: target differs from package`);
// Actions retain geometric meaning when the physical keypad mapping changes.
// This is only stimulus encoding; the pixel exact-cover oracle stays independent.
function actionCode(name) {
  const match = packageText.match(new RegExp(`constant\\s+C_KEY_${name}\\s*:[^;]*?:=\\s*x"([0-9a-f])"`, 'i'));
  assert(match, `Missing action code C_KEY_${name}`);
  return Number.parseInt(match[1], 16);
}
const actionCodes = Object.fromEntries(['UP', 'DOWN', 'LEFT', 'RIGHT'].map(name => [name, actionCode(name)]));

function rotate(shape) {
  const height = 1 + Math.max(...shape.map(([, y]) => y));
  return shape.map(([x, y]) => [height - 1 - y, x]);
}
function oriented(spec, piece, orientation) {
  let shape = spec.shapes[piece];
  for (let i = 0; i < orientation; i++) shape = rotate(shape);
  return shape;
}
function cells(spec, piece, placement) {
  return oriented(spec, piece, placement.orientation).map(([x, y]) => [x + placement.x, y + placement.y]);
}
function maskOf(cellList) {
  return cellList.reduce((mask, [x, y]) => mask | (1n << BigInt(y * 8 + x)), 0n);
}
function placementMask(spec, piece, placement) { return maskOf(cells(spec, piece, placement)); }
function fitsBoard(cellList) { return cellList.every(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8); }
function same(a, b) { return a.x === b.x && a.y === b.y && a.orientation === b.orientation; }
function boardValid(spec, state) {
  let occupied = 0n;
  for (let piece = 0; piece < state.length; piece++) {
    const pixels = cells(spec, piece, state[piece]);
    if (!fitsBoard(pixels)) return false;
    const mask = maskOf(pixels);
    if ((mask & occupied) !== 0n) return false;
    occupied |= mask;
  }
  return true;
}
function allPlacements(spec, piece, containedOnly = true) {
  const target = BigInt(`0x${spec.frame}`);
  const result = [];
  for (let orientation = 0; orientation < 4; orientation++) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const placement = { x, y, orientation };
      const pixels = cells(spec, piece, placement);
      if (!fitsBoard(pixels)) continue;
      const mask = maskOf(pixels);
      if (!containedOnly || (mask & target) === mask) result.push(placement);
    }
  }
  return result;
}
function exactCovers(spec) {
  const placements = spec.shapes.map((_, piece) => allPlacements(spec, piece));
  const target = BigInt(`0x${spec.frame}`);
  const solutions = [];
  function search(piece, occupied, chosen) {
    if (piece === spec.shapes.length) {
      if (occupied === target) solutions.push(chosen.map(p => ({ ...p })));
      return;
    }
    for (const placement of placements[piece]) {
      const mask = placementMask(spec, piece, placement);
      if ((mask & occupied) === 0n) search(piece + 1, occupied | mask, [...chosen, placement]);
    }
  }
  search(0, 0n, []);
  assert.equal(solutions.length, spec.count, `${spec.id}: exhaustive labeled cover count`);
  for (const solution of solutions) {
    assert(boardValid(spec, solution), `${spec.id}: invalid exact cover`);
    assert.equal(solution.reduce((mask, p, i) => mask | placementMask(spec, i, p), 0n), target);
  }
  return solutions;
}
function permutations(values) {
  if (values.length === 0) return [[]];
  return values.flatMap((v, i) => permutations(values.filter((_, j) => i !== j)).map(rest => [v, ...rest]));
}
const offlineOrderChecks = [];
for (const spec of specs) {
  spec.solutions = exactCovers(spec);
  const orders = permutations(spec.shapes.map((_, i) => i));
  let checks = 0;
  for (const solution of spec.solutions) for (const order of orders) {
    let viable = spec.solutions;
    for (const piece of order) {
      viable = viable.filter(answer => same(answer[piece], solution[piece]));
      assert(viable.length > 0, `${spec.id}: order-dependent compatible-answer intersection`);
      checks++;
    }
  }
  offlineOrderChecks.push({ id: spec.id, labeledSolutions: spec.solutions.length, lockOrders: orders.length, prefixChecks: checks });
}

const declarations = [
  ['$var wire 1 ! clk_i $end', '0!'],
  ['$var wire 1 " reset_n_i $end', '0"'],
  ['$var wire 3 # state_i [2:0] $end', 'b010 #'],
  ['$var wire 2 $ level_i [1:0] $end', 'b01 $'],
  ['$var wire 1 % key_valid_i $end', '0%'],
  ['$var wire 4 & key_code_i [3:0] $end', 'b1111 &'],
  ["$var wire 24 ' layout_i [23:0] $end", "b000000000000000000000000 '"],
  ['$var wire 8 ( orientation_i [7:0] $end', 'b00000000 ('],
  ['$var wire 1 ) pattern_i $end', '0)'],
  ['$var wire 3 * scan_row_i [2:0] $end', 'b000 *'],
];
const changes = [];
const tests = [];
const confirmWaitNs = 900; // Measured pipeline upper bound is 700 ns at 50 MHz.
let now = 25;
function bit(symbol, time, value) { changes.push([time, `${value}${symbol}`]); }
function bus(symbol, time, value, width) { changes.push([time, `b${Number(value).toString(2).padStart(width, '0')} ${symbol}`]); }
function packedPositions(state) {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    const p = state[i] || { x: 0, y: 0 };
    value = (value * 64) + p.x * 8 + p.y;
  }
  return value;
}
function packedOrientations(state) {
  let value = 0;
  for (let i = 0; i < 4; i++) value = value * 4 + (state[i]?.orientation || 0);
  return value;
}
function checkpoint(test, signal, width, expected, label, at = now + 15) {
  test.checks.push({ ns: at, signal, width, expected, label });
}
function beginCase(spec, state, label, kind = 'legal') {
  assert(boardValid(spec, state), `${label}: initial pieces overlap or leave board`);
  const test = { label, kind, spec: spec.id, startNs: now, checks: [], pulses: [] };
  bit('"', now, 0); bus('#', now, 2, 3); bit('%', now, 0); bus('&', now, 15, 4);
  bus('$', now, spec.level, 2); bit(')', now, spec.pattern);
  bus("'", now, packedPositions(state), 24); bus('(', now, packedOrientations(state), 8);
  now += 40; bit('"', now, 1); now += 40;
  bus('#', now, 3, 3); now += 40;
  checkpoint(test, 'selected_digit_o', 4, 15, 'starts without selected piece', now - 5);
  checkpoint(test, 'level_complete_o', 1, 0, 'starts incomplete', now - 5);
  tests.push(test);
  return test;
}
function key(code) {
  const start = now;
  bit('%', start, 1); bus('&', start, code, 4);
  bit('%', start + 10, 0); bus('&', start + 10, 15, 4);
  now += 20;
  return start;
}
function pulseWindow(test, signal, startNs, endNs, count, label) {
  test.pulses.push({ signal, startNs, endNs, count, label });
}
function selectPiece(test, piece, unlocked, selected = null) {
  let current = selected;
  for (let presses = 0; presses < 4; presses++) {
    key(5);
    if (current === null) current = unlocked[0];
    else {
      const index = unlocked.indexOf(current);
      current = unlocked[(index + 1) % unlocked.length];
    }
    checkpoint(test, 'selected_digit_o', 4, current + 1, 'SELECT skips locked pieces', now - 5);
    if (current === piece) return;
  }
  throw new Error(`Could not select piece ${piece}`);
}
function renderedRows(spec, state, locked, selected = null) {
  const red = Array(8).fill(0); const green = Array(8).fill(0);
  for (let piece = 0; piece < state.length; piece++) {
    for (const [x, y] of cells(spec, piece, state[piece])) {
      if (locked.has(piece) || selected !== piece) red[y] |= 1 << x;
      if (locked.has(piece) || selected === piece) green[y] |= 1 << x;
    }
  }
  return { red, green };
}
function scanRows(test, spec, state, locked, selected = null) {
  const rows = renderedRows(spec, state, locked, selected);
  for (let row = 0; row < 8; row++) {
    bus('*', now, row, 3);
    checkpoint(test, 'red_row_o', 8, rows.red[row], `red row ${row}`);
    checkpoint(test, 'green_row_o', 8, rows.green[row], `green row ${row}`);
    now += 20;
  }
}
function confirm(test, accepted, complete = false) {
  const start = key(9);
  now = start + confirmWaitNs;
  pulseWindow(test, 'lock_accepted_o', start, now, accepted ? 1 : 0, 'confirmation lock pulse');
  pulseWindow(test, 'wrong_confirm_o', start, now, accepted ? 0 : 1, 'confirmation wrong pulse');
  checkpoint(test, 'level_complete_o', 1, complete ? 1 : 0, 'completion only after every piece locks');
}
function endCase(test) {
  pulseWindow(test, 'move_accepted_o', test.startNs, now + 20, test.expectedMoves || 0, 'total accepted movements');
  test.endNs = now + 20;
  now += 80;
}

for (const spec of specs) for (const [solutionIndex, state] of spec.solutions.entries()) {
  const ascending = state.map((_, i) => i);
  for (const order of [ascending, [...ascending].reverse()]) {
    const test = beginCase(spec, state, `${spec.id} solution ${solutionIndex + 1} lock order ${order.join('-')}`);
    const locked = new Set();
    scanRows(test, spec, state, locked);
    for (const piece of order) {
      selectPiece(test, piece, ascending.filter(i => !locked.has(i)));
      scanRows(test, spec, state, locked, piece);
      locked.add(piece);
      confirm(test, true, locked.size === state.length);
      // Existing completed-game behavior leaves the final selection displayed;
      // earlier locks clear it and require an explicit SELECT for the next one.
      if (locked.size < state.length) checkpoint(test, 'selected_digit_o', 4, 15, 'successful lock clears selection');
      scanRows(test, spec, state, locked, locked.size === state.length ? piece : null);
    }
    key(5); key(6); key(0); key(9);
    checkpoint(test, 'level_complete_o', 1, 1, 'completed game ignores further keys');
    scanRows(test, spec, state, locked);
    endCase(test);
  }
}

function fillerState(spec, fixed) {
  const state = Array(spec.shapes.length).fill(null);
  for (const [piece, placement] of fixed) state[piece] = { ...placement };
  let occupied = fixed.reduce((mask, [piece, placement]) => mask | placementMask(spec, piece, placement), 0n);
  const target = BigInt(`0x${spec.frame}`);
  function fill(piece) {
    if (piece === state.length) return true;
    if (state[piece]) return fill(piece + 1);
    for (const placement of allPlacements(spec, piece, false)) {
      const mask = placementMask(spec, piece, placement);
      if ((mask & (occupied | target)) !== 0n) continue;
      const previous = occupied;
      state[piece] = placement; occupied |= mask;
      if (fill(piece + 1)) return true;
      occupied = previous; state[piece] = null;
    }
    return false;
  }
  assert(fill(0), `${spec.id}: cannot park unused pieces outside target`);
  return state;
}
for (const spec of specs) {
  let orientationFixture = null;
  for (let piece = 0; piece < spec.shapes.length && !orientationFixture; piece++) {
    for (const solution of spec.solutions) {
      const placement = { ...solution[piece], orientation: (solution[piece].orientation + 1) & 3 };
      if (!spec.solutions.some(answer => same(answer[piece], placement))) {
        orientationFixture = ['wrong orientation', piece, placement]; break;
      }
    }
  }
  assert(orientationFixture, `${spec.id}: missing invalid orientation fixture`);
  for (const [label, piece, placement] of [orientationFixture, ['outside target', 0, { x: 0, y: 0, orientation: 0 }]]) {
    const state = fillerState(spec, [[piece, placement]]);
    const test = beginCase(spec, state, `${spec.id} ${label}`, 'invalid');
    selectPiece(test, piece, state.map((_, i) => i));
    confirm(test, false);
    scanRows(test, spec, state, new Set(), piece);
    endCase(test);
  }
  const dead = allPlacements(spec, 0).find(placement => !spec.solutions.some(solution => same(solution[0], placement)));
  if (dead) {
    const state = fillerState(spec, [[0, dead]]);
    const test = beginCase(spec, state, `${spec.id} contained but not extendable placement`, 'invalid');
    selectPiece(test, 0, state.map((_, i) => i));
    confirm(test, false);
    scanRows(test, spec, state, new Set(), 0);
    endCase(test);
  }
}
for (const spec of [specs[0], specs[3]]) {
  let incompatible = null;
  const first = allPlacements(spec, 0).filter(a => spec.solutions.some(s => same(s[0], a)));
  const second = allPlacements(spec, 1).filter(a => spec.solutions.some(s => same(s[1], a)));
  for (const a of first) {
    for (const b of second) {
      if ((placementMask(spec, 0, a) & placementMask(spec, 1, b)) !== 0n) continue;
      if (!spec.solutions.some(s => same(s[0], a) && same(s[1], b))) { incompatible = [a, b]; break; }
    }
    if (incompatible) break;
  }
  assert(incompatible, `${spec.id}: missing disjoint incompatible prefix fixture`);
  const state = fillerState(spec, [[0, incompatible[0]], [1, incompatible[1]]]);
  const test = beginCase(spec, state, `${spec.id} mutually incompatible partial locks`, 'incompatible');
  selectPiece(test, 0, state.map((_, i) => i)); confirm(test, true);
  scanRows(test, spec, state, new Set([0]));
  selectPiece(test, 1, state.map((_, i) => i).filter(i => i !== 0)); confirm(test, false);
  scanRows(test, spec, state, new Set([0]), 1);
  endCase(test);
}

const spec = specs[0];
const state = spec.solutions[0];
{
  const test = beginCase(spec, state, 'confirm with no selection is ignored', 'control');
  const start = key(9); now = start + confirmWaitNs;
  pulseWindow(test, 'lock_accepted_o', start, now, 0, 'unselected confirmation does not lock');
  pulseWindow(test, 'wrong_confirm_o', start, now, 0, 'unselected confirmation does not fail');
  checkpoint(test, 'selected_digit_o', 4, 15, 'unselected confirmation keeps blank selection');
  endCase(test);
}
{
  const test = beginCase(spec, state, 'busy confirmation ignores SELECT MOVE and ROTATE', 'control');
  selectPiece(test, 0, [0, 1, 2]);
  const start = key(9); key(5); key(6); key(0);
  now = start + confirmWaitNs;
  pulseWindow(test, 'lock_accepted_o', start, now, 1, 'busy keys preserve the requested lock');
  pulseWindow(test, 'wrong_confirm_o', start, now, 0, 'busy keys do not corrupt compatibility check');
  checkpoint(test, 'selected_digit_o', 4, 15, 'busy SELECT was ignored');
  scanRows(test, spec, state, new Set([0]));
  endCase(test);
}
for (const mode of ['reset', 'state exit']) {
  const test = beginCase(spec, state, `${mode} aborts an in-flight confirmation`, 'control');
  selectPiece(test, 0, [0, 1, 2]);
  const start = key(9); now = start + 100;
  if (mode === 'reset') bit('"', now, 0);
  else bus('#', now, 2, 3);
  now = start + confirmWaitNs;
  pulseWindow(test, 'lock_accepted_o', start, now, 0, 'aborted check cannot emit a lock');
  pulseWindow(test, 'wrong_confirm_o', start, now, 0, 'aborted check cannot emit failure');
  checkpoint(test, 'level_complete_o', 1, 0, 'aborted check leaves no completion');
  bus('#', now, 2, 3); bit('"', now, 1); now += 40;
  bus('#', now, 3, 3); now += 40;
  selectPiece(test, 0, [0, 1, 2]); confirm(test, true);
  scanRows(test, spec, state, new Set([0]));
  endCase(test);
}
{
  let fixture = null;
  for (const solution of spec.solutions) {
    for (const [dx, dy, code] of [[-1, 0, actionCodes.RIGHT], [1, 0, actionCodes.LEFT],
      [0, -1, actionCodes.DOWN], [0, 1, actionCodes.UP]]) {
      const initial = solution.map(p => ({ ...p }));
      initial[0].x += dx; initial[0].y += dy;
      if (boardValid(spec, initial)) { fixture = { initial, solution, code }; break; }
    }
    if (fixture) break;
  }
  assert(fixture, 'missing legal move then confirm fixture');
  const test = beginCase(spec, fixture.initial, 'legal move followed by lock, locked movement ignored', 'control');
  selectPiece(test, 0, [0, 1, 2]);
  const start = key(fixture.code); now = start + 3000;
  test.expectedMoves = 1;
  pulseWindow(test, 'move_accepted_o', start, now, 1, 'legal move still accepted');
  scanRows(test, spec, fixture.solution, new Set(), 0);
  confirm(test, true);
  key(6); key(0); now += 3000;
  scanRows(test, spec, fixture.solution, new Set([0]));
  selectPiece(test, 1, [1, 2]); confirm(test, true);
  selectPiece(test, 2, [2]); confirm(test, true, true);
  scanRows(test, spec, fixture.solution, new Set([0, 1, 2]));
  endCase(test);
}

const endTime = now + 40;
const events = new Map();
function add(time, line) { if (!events.has(time)) events.set(time, []); events.get(time).push(line); }
for (let t = 10; t <= endTime; t += 10) add(t, `${(t / 10) % 2}!`);
for (const [time, line] of changes) add(time, line);
const vcd = '$date\n  2026-10-12\n$end\n$version\n  Independent exhaustive multi-solution input\n$end\n' +
  '$timescale 1 ns $end\n$scope module piece_core $end\n' + declarations.map(([decl]) => decl).join('\n') +
  '\n$upscope $end\n$enddefinitions $end\n$dumpvars\n' + declarations.map(([, initial]) => initial).join('\n') +
  '\n$end\n' + [...events].sort(([a], [b]) => a - b).map(([t, lines]) => `#${t}\n${lines.join('\n')}`).join('\n') + '\n';
const directory = path.join(__dirname, 'multisolution');
fs.mkdirSync(directory, { recursive: true });
if (!manifestOnly) fs.writeFileSync(path.join(directory, 'stimulus_multisolution.vcd'), vcd);
const manifest = {
  schemaVersion: 1, clockHz: 50000000, confirmWaitNs,
  oracle: 'Independent exhaustive labeled pixel exact covers; no ROM data imported',
  offlineOrderChecks, endNs: Math.floor(endTime / 10) * 10,
  expectedTotals: { legalCases: tests.filter(t => t.kind === 'legal').length,
    cases: tests.length, checks: tests.reduce((n, t) => n + t.checks.length, 0),
    pulseWindows: tests.reduce((n, t) => n + t.pulses.length, 0) }, tests,
};
// Independent projects use the same absolute test times but omit the clock
// events of other targets. Each retained case has a continuously running
// 50 MHz clock from reset through its final check. Empty gaps have no events.
// This preserves every test and shortens four parallel simulator workloads.
const groups = specs.map(spec => {
  const groupTests = tests.filter(test => test.spec === spec.id);
  const groupEvents = new Map();
  function groupAdd(time, line) {
    if (!groupEvents.has(time)) groupEvents.set(time, []);
    groupEvents.get(time).push(line);
  }
  for (const test of groupTests) {
    for (let time = Math.ceil(test.startNs / 10) * 10; time <= test.endNs; time += 10) {
      groupAdd(time, `${(time / 10) % 2}!`);
    }
    for (const [time, line] of changes) {
      if (time >= test.startNs && time <= test.endNs) groupAdd(time, line);
    }
  }
  const prefix = vcd.slice(0, vcd.indexOf('#10\n'));
  const groupVcd = prefix + [...groupEvents].sort(([a], [b]) => a - b)
    .map(([time, lines]) => `#${time}\n${lines.join('\n')}`).join('\n') + '\n';
  const groupDirectory = path.join(directory, spec.id);
  if (!manifestOnly) {
    fs.mkdirSync(groupDirectory, { recursive: true });
    fs.writeFileSync(path.join(groupDirectory, 'stimulus_multisolution.vcd'), groupVcd);
  }
  return { id: spec.id, cases: groupTests.length, expectedEndNs: Math.floor(groupTests.at(-1).endNs / 10) * 10,
    vcdFile: `multisolution_${spec.id}.vcd` };
});
manifest.groups = groups;
fs.writeFileSync(path.join(directory, 'expected_multisolution.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ ...manifest.expectedTotals, labeledSolutions: specs.map(s => ({ id: s.id, count: s.solutions.length })), endNs: manifest.endNs }, null, 2));
