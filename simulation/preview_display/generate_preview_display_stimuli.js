'use strict';

// Outputs are checked against an independent cycle-count model. The display
// wrapper is extracted verbatim from the real top, not a hand-written copy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..', '..');
const hash = value => crypto.createHash('sha256').update(value).digest('hex').toUpperCase();
const sourceNames = ['puzzle_game_pkg.vhd', 'puzzle_game_top.vhd', 'game_ctrl.vhd', 'score_ctrl.vhd', 'seg_driver.vhd'];
const sources = Object.fromEntries(sourceNames.map(name => [name, fs.readFileSync(path.join(root, name), 'utf8')]));
const G = 100;
const groups = [];

function fixture(id, entity, declarations) {
  const events = new Map(); const checks = []; const cases = []; let endNs = 0;
  function change(ns, symbol, value, width = 1) {
    if (!events.has(ns)) events.set(ns, []);
    events.get(ns).push(width === 1 ? `${value}${symbol}` : `b${BigInt(value).toString(2).padStart(width, '0')} ${symbol}`);
    endNs = Math.max(endNs, ns);
  }
  function finish(finalNs, extra = {}) {
    endNs = Math.ceil(Math.max(endNs, finalNs) / 10) * 10;
    for (let ns = 10; ns <= endNs; ns += 10) change(ns, '!', (ns / 10) % 2);
    const directory = path.join(__dirname, id); fs.mkdirSync(directory, { recursive: true });
    const project = `sim_preview_display_${id}`;
    const vcd = '$date\n  2026-10-12\n$end\n$version\n  Exact preview phase and blank-display regression\n$end\n' +
      `$timescale 1 ns $end\n$scope module ${entity} $end\n` + declarations.map(([d]) => d).join('\n') +
      '\n$upscope $end\n$enddefinitions $end\n$dumpvars\n' + declarations.map(([, initial]) => initial).join('\n') +
      '\n$end\n' + [...events].sort(([a], [b]) => a - b).map(([ns, lines]) => `#${ns}\n${lines.join('\n')}`).join('\n') + '\n';
    fs.writeFileSync(path.join(directory, 'stimulus_preview_display.vcd'), vcd);
    fs.writeFileSync(path.join(directory, `${project}.qpf`), `QUARTUS_VERSION = "9.1"\nPROJECT_REVISION = "${project}"\n`);
    const rtlFiles = id === 'timer' ? ['puzzle_game_pkg.vhd', 'game_ctrl.vhd', 'score_ctrl.vhd'] : ['puzzle_game_pkg.vhd', 'seg_driver.vhd'];
    const qsf = ['set_global_assignment -name FAMILY "MAX II"', 'set_global_assignment -name DEVICE EPM1270T144C5',
      `set_global_assignment -name TOP_LEVEL_ENTITY ${entity}`, 'set_global_assignment -name ORIGINAL_QUARTUS_VERSION 9.1',
      ...rtlFiles.map(name => `set_global_assignment -name VHDL_FILE ../../../${name}`),
      `set_global_assignment -name VHDL_FILE ${entity}.vhd`, 'set_global_assignment -name SIMULATION_MODE FUNCTIONAL',
      'set_global_assignment -name VECTOR_OUTPUT_FORMAT VCD', 'set_global_assignment -name SIM_OVERWRITE_WAVEFORM_INPUTS ON',
      'set_global_assignment -name INCREMENTAL_VECTOR_INPUT_SOURCE stimulus_preview_display.vcd'].join('\n') + '\n';
    fs.writeFileSync(path.join(directory, `${project}.qsf`), qsf);
    groups.push({ id, entity, project, cases, checks, expectedEndNs: endNs, resultFile: `preview_display_${id}.vcd`, ...extra });
  }
  return { change, checks, cases, finish };
}

const timer = fixture('timer', 'preview_timer_sim_top', [
  ['$var wire 1 ! clk_i $end', '0!'], ['$var wire 1 " reset_n_i $end', '0"'],
  ['$var wire 1 # ce_1s_i $end', '0#'], ['$var wire 1 $ key_valid_i $end', '0$'],
  ['$var wire 4 % key_code_i [3:0] $end', 'b1111 %'], ['$var wire 1 & level_complete_i $end', '0&'],
  ["$var wire 1 ' level_failed_i $end", "0'"], ['$var wire 1 ( move_accepted_i $end', '0('],
]);
const timerWrapper = `library ieee;
use ieee.std_logic_1164.all;
use work.puzzle_game_pkg.all;
entity preview_timer_sim_top is
    port (
        clk_i, reset_n_i, ce_1s_i, key_valid_i : in std_logic;
        key_code_i : in std_logic_vector(3 downto 0);
        level_complete_i, level_failed_i, move_accepted_i : in std_logic;
        state_o : out t_state_code;
        level_o : out std_logic_vector(1 downto 0);
        time_tens_o, time_ones_o : out std_logic_vector(3 downto 0);
        ce_game_1s_o : out std_logic;
        score_tens_o, score_ones_o, steps_tens_o, steps_ones_o : out std_logic_vector(3 downto 0)
    );
end entity;
architecture rtl of preview_timer_sim_top is
    signal state : t_state_code;
    signal game_ce, restart : std_logic;
begin
    restart <= '1' when key_valid_i = '1' and key_code_i = C_KEY_START and state /= C_STATE_SELF_TEST else '0';
    u_game : entity work.game_ctrl generic map (G_CLK_HZ => ${G})
        port map (clk_i => clk_i, reset_n_i => reset_n_i, ce_1s_i => ce_1s_i,
            key_valid_i => key_valid_i, key_code_i => key_code_i,
            level_complete_i => level_complete_i, level_failed_i => level_failed_i,
            state_o => state, level_o => level_o, time_tens_o => time_tens_o,
            time_ones_o => time_ones_o, ce_game_1s_o => game_ce);
    u_score : entity work.score_ctrl
        port map (clk_i => clk_i, reset_n_i => reset_n_i, restart_i => restart,
            state_i => state, ce_1s_i => game_ce, level_complete_i => level_complete_i,
            move_accepted_i => move_accepted_i, score_tens_o => score_tens_o,
            score_ones_o => score_ones_o, steps_tens_o => steps_tens_o, steps_ones_o => steps_ones_o);
    state_o <= state;
    ce_game_1s_o <= game_ce;
end architecture;
`;
fs.mkdirSync(path.join(__dirname, 'timer'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'timer', 'preview_timer_sim_top.vhd'), timerWrapper);

let cycle = 0;
let model = { state: 0, level: 1, time: 0, elapsed: 0, selfSeconds: 0, score: 99, steps: 0 };
const cycleChecks = []; const intervals = []; let previewEntry = null; let playEntry = null;
function step(overrides = {}) {
  cycle++;
  // Free-running ce is deliberately unrelated to local game seconds.
  const input = { reset: 1, globalCe: cycle % G === 0 ? 1 : 0,
    valid: 0, key: 15, complete: 0, failed: 0, move: 0, ...overrides };
  const preNs = 20 * cycle - 15; const ns = 20 * cycle - 5;
  for (const [symbol, value, width] of [['"', input.reset, 1], ['#', input.globalCe, 1],
    ['$', input.valid, 1], ['%', input.key, 4], ['&', input.complete, 1], ["'", input.failed, 1], ['(', input.move, 1]]) {
    timer.change(preNs, symbol, value, width);
  }
  const old = { ...model }; const active = old.state === 2 || old.state === 3;
  const tick = active && old.elapsed === G - 1;
  const start = input.valid && input.key === 7 && old.state !== 0;
  if (!input.reset) model = { state: 0, level: 1, time: 0, elapsed: 0, selfSeconds: 0, score: 99, steps: 0 };
  else {
    if (start) { model.state = 2; model.level = 1; model.time = 5; model.score = 99; model.steps = 0; }
    else {
      if (old.state === 0 && input.globalCe) {
        model.selfSeconds++;
        if (model.selfSeconds === 2) { model.state = 1; model.selfSeconds = 0; }
      } else if (old.state === 2 && tick) {
        model.time--;
        if (model.time === 0) { model.state = 3; model.time = old.level === 1 ? 30 : old.level === 2 ? 40 : 50; }
      } else if (old.state === 3) {
        if (input.complete) {
          if (old.level < 3) { model.state = 2; model.level++; model.time = 5; }
          else model.state = 4;
        } else if (input.failed) model.state = 5;
        else if (tick) { model.time--; if (model.time === 0) model.state = 5; }
        if (input.move) { model.steps = Math.min(99, model.steps + 1); model.score = Math.max(0, model.score - 1); }
        if (tick && !input.complete) model.score = Math.max(0, model.score - 1);
      }
    }
    if (start || old.state === 3 && (input.complete || input.failed) || !active) model.elapsed = 0;
    else model.elapsed = (old.elapsed + 1) % G;
  }
  if (old.state !== 2 && model.state === 2 || start) previewEntry = cycle;
  if (old.state === 2 && model.state === 3) {
    assert.equal(cycle - previewEntry, 5 * G, 'model preview duration');
    intervals.push({ kind: 'preview', level: model.level, entryCycle: previewEntry, endCycle: cycle, cycles: 5 * G, logicalSeconds: 5 });
    playEntry = cycle;
  }
  if (old.state === 3 && model.state === 5 && !input.failed && !start) {
    const seconds = old.level === 1 ? 30 : old.level === 2 ? 40 : 50;
    assert.equal(cycle - playEntry, seconds * G, 'model full timeout duration');
    intervals.push({ kind: 'play-timeout', level: old.level, entryCycle: playEntry, endCycle: cycle, cycles: seconds * G, logicalSeconds: seconds });
  }
  cycleChecks.push({ ns, state: model.state, level: model.level, time: model.time,
    ce: (model.state === 2 || model.state === 3) && model.elapsed === G - 1 ? 1 : 0,
    score: model.score, steps: model.steps });
}
function advance(count, overrides) { for (let index = 0; index < count; index++) step(typeof overrides === 'function' ? overrides(index) : overrides); }
function enterStandby() {
  step({ reset: 0 }); step({ reset: 0 }); step({ globalCe: 1 }); step({ globalCe: 1 });
  assert.equal(model.state, 1);
}
function startGame() { step({ valid: 1, key: 7 }); assert.equal(model.state, 2); }
function finishPreview() { advance(5 * G); assert.equal(model.state, 3); }
// Sweep all 100 free-running second phases, not just convenient clock edges.
for (let phase = 0; phase < G; phase++) {
  enterStandby(); while ((cycle + 1) % G !== phase) step();
  timer.cases.push(`START phase ${phase}/100 gives a complete five-second preview`);
  startGame(); finishPreview();
  advance(G, index => ({ move: index === 0 ? 1 : 0 }));
  assert.equal(model.score, 97); assert.equal(model.steps, 1);
}
for (let targetLevel = 1; targetLevel <= 3; targetLevel++) {
  enterStandby(); startGame(); finishPreview();
  for (let level = 1; level < targetLevel; level++) { advance(37); step({ complete: 1 }); finishPreview(); }
  timer.cases.push(`level ${targetLevel} full ${model.time}-second PLAY timeout including final score decrement`);
  advance(model.time * G); assert.equal(model.state, 5); assert.equal(model.time, 0);
  assert.equal(model.score, 99 - (targetLevel === 1 ? 30 : targetLevel === 2 ? 40 : 50));
}
enterStandby(); startGame(); advance(247);
timer.cases.push('START mid-preview reloads five full seconds and clears statistics'); startGame(); finishPreview();
advance(199, index => ({ move: index === 5 ? 1 : 0 }));
timer.cases.push('START coincident with local tick, completion and failure has priority');
step({ valid: 1, key: 7, complete: 1, failed: 1, move: 1 }); finishPreview();
advance(99);
timer.cases.push('completion on local tick suppresses score penalty and gives next preview full duration');
step({ complete: 1 }); finishPreview(); assert.equal(model.score, 99);
advance(99);
timer.cases.push('move and timer simultaneously deduct; failure wins over timer');
step({ failed: 1, move: 1 }); assert.equal(model.state, 5); assert.equal(model.score, 97); assert.equal(model.steps, 1);
timer.cases.push('START after LOSE restores level 1, full preview and score 99'); startGame(); finishPreview();
for (let level = 1; level <= 3; level++) { advance(17); step({ complete: 1 }); if (level < 3) finishPreview(); }
assert.equal(model.state, 4);
timer.cases.push('WIN freezes elapsed time and statistics'); advance(201);
timer.cases.push('START after WIN resets level and full preview'); startGame(); finishPreview();
timer.cases.push('START on last preview tick restarts rather than entering PLAY'); startGame(); advance(499); startGame(); finishPreview();
timer.cases.push('asynchronous reset cancels active preview and pending enable'); startGame(); advance(33);
step({ reset: 0 });
timer.checks.push({ ns: 20 * cycle - 14, signal: 'state_o', width: 3, expected: 0, label: 'nonclock reset assertion immediately clears state' });
timer.checks.push({ ns: 20 * cycle - 14, signal: 'ce_game_1s_o', width: 1, expected: 0, label: 'nonclock reset assertion immediately clears local enable' });
step({ reset: 0 }); step({ globalCe: 1, valid: 1, key: 7 }); assert.equal(model.state, 0);
step({ globalCe: 1 }); assert.equal(model.state, 1);
timer.finish(20 * cycle + 20, { genericClockHz: G, cycleChecks, exactIntervals: intervals, generatedWrapperSha256: hash(timerWrapper) });

const top = sources['puzzle_game_top.vhd'];
const displayProcess = top.match(/    process \(state,[\s\S]*?    end process;/);
const segmentInstance = top.match(/    u_segments\s*:[\s\S]*?        \);/);
const win = top.match(/    constant C_WIN_GREEN[\s\S]*?;/);
const lose = top.match(/    constant C_LOSE_RED[\s\S]*?;/);
const segGate = top.match(/    seg_o\s*<=\s*seg_int[^;]*;/);
const catGate = top.match(/    cat_o\s*<=\s*cat_int[^;]*;/);
assert(displayProcess && segmentInstance && win && lose && segGate && catGate, 'all display code extracted from actual top');
const displayWrapper = `library ieee;
use ieee.std_logic_1164.all;
use work.puzzle_game_pkg.all;
entity preview_display_sim_top is
    port (
        clk_i, reset_n_i, ce_scan_i, sw7_i, blink_2hz, pattern_select : in std_logic;
        state : in t_state_code;
        level : in std_logic_vector(1 downto 0);
        time_tens, time_ones, selected_digit, layout_digit, pattern_digit,
        steps_tens, steps_ones, score_tens, score_ones : in std_logic_vector(3 downto 0);
        digits_o : out std_logic_vector(31 downto 0);
        seg_o, cat_o : out std_logic_vector(7 downto 0)
    );
end entity;
architecture rtl of preview_display_sim_top is
${win[0]}
${lose[0]}
    signal digits : std_logic_vector(31 downto 0);
    signal red_frame, green_frame : std_logic_vector(63 downto 0);
    signal reset_n_sync, ce_500us : std_logic;
    signal seg_int, cat_int : std_logic_vector(7 downto 0);
begin
    reset_n_sync <= reset_n_i;
    ce_500us <= ce_scan_i;
${displayProcess[0]}
${segmentInstance[0]}
${segGate[0]}
${catGate[0]}
    digits_o <= digits;
end architecture;
`;
fs.mkdirSync(path.join(__dirname, 'display'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'display', 'preview_display_sim_top.vhd'), displayWrapper);
const displayDecls = [
  ['$var wire 1 ! clk_i $end', '0!'], ['$var wire 1 " reset_n_i $end', '0"'],
  ['$var wire 1 # ce_scan_i $end', '0#'], ['$var wire 1 $ sw7_i $end', '1$'],
  ['$var wire 1 % blink_2hz $end', '0%'], ['$var wire 1 & pattern_select $end', '0&'],
  ["$var wire 3 ' state [2:0] $end", "b000 '"], ['$var wire 2 ( level [1:0] $end', 'b01 ('],
  ['$var wire 4 ) time_tens [3:0] $end', 'b0000 )'], ['$var wire 4 * time_ones [3:0] $end', 'b0101 *'],
  ['$var wire 4 + selected_digit [3:0] $end', 'b0100 +'], ['$var wire 4 , layout_digit [3:0] $end', 'b1000 ,'],
  ['$var wire 4 - pattern_digit [3:0] $end', 'b0010 -'], ['$var wire 4 . steps_tens [3:0] $end', 'b0111 .'],
  ['$var wire 4 / steps_ones [3:0] $end', 'b0011 /'], ['$var wire 4 0 score_tens [3:0] $end', 'b0100 0'],
  ['$var wire 4 1 score_ones [3:0] $end', 'b0010 1'],
];
const display = fixture('display', 'preview_display_sim_top', displayDecls);
let now = 25;
const segments = [0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F, 0x40, 0, 0, 0, 0, 0];
function displayCase(label, state, level, time, expectedHex, blink = 0, sw7 = 1) {
  display.cases.push(label);
  display.change(now, '"', 0); display.change(now, '#', 0);
  display.change(now, '$', sw7); display.change(now, '%', blink); display.change(now, '&', level % 2);
  display.change(now, "'", state, 3); display.change(now, '(', level, 2);
  display.change(now, ')', Math.floor(time / 10), 4); display.change(now, '*', time % 10, 4);
  // Hidden inputs stay nonblank to make accidental display leakage visible.
  display.change(now, '+', 4, 4); display.change(now, ',', 8, 4); display.change(now, '-', 2, 4);
  display.change(now, '.', 7, 4); display.change(now, '/', 3, 4); display.change(now, '0', 4, 4); display.change(now, '1', 2, 4);
  now += 40; display.change(now, '"', 1);
  const digits = BigInt(`0x${expectedHex}`);
  for (let index = 0; index < 16; index++) {
    const position = index % 8; now += 20; const ns = now - 5;
    display.checks.push({ ns, signal: 'digits_o', width: 32, expected: Number(digits), label: `${label}: exact digit word` });
    display.checks.push({ ns, signal: 'cat_o', width: 8, expected: sw7 ? 255 ^ (1 << position) : 255, label: `${label}: scan position ${position}` });
    const digit = Number(digits >> BigInt(4 * position) & 15n);
    display.checks.push({ ns, signal: 'seg_o', width: 8, expected: sw7 ? segments[digit] : 0, label: `${label}: DISP${position} ${digit === 15 ? 'blank' : digit}` });
    display.change(now, '#', 1); display.change(now + 10, '#', 0);
  }
  now += 40;
}
displayCase('SELF_TEST dark phase', 0, 1, 0, 'FFFFFFFF');
displayCase('SELF_TEST lit phase retains all eight digits', 0, 1, 0, '88888888', 1);
displayCase('STANDBY retains only DISP7=5 and DISP0=1', 1, 1, 0, '5FFFFFF1');
for (let level = 1; level <= 3; level++) {
  for (const time of [5, 1]) displayCase(`PREVIEW level ${level}, countdown ${time}, no layout/pattern digits`, 2, level, time, `${time}FFFFFF${level}`);
  for (const time of [level === 1 ? 30 : level === 2 ? 40 : 50, 29, 1]) {
    const tens = Math.floor(time / 10); const ones = time % 10;
    displayCase(`PLAY level ${level}, remaining ${time}, only DISP4/3 and DISP0`, 3, level, time, `FFF${tens}${ones}FF${level}`);
  }
}
displayCase('WIN reveals score 42, steps 73 and level 3', 4, 3, 50, '42FF73F3');
displayCase('LOSE reveals score 42, steps 73 and level 2', 5, 2, 12, '42FF73F2');
for (const [state, level, time, word] of [[0, 1, 0, '88888888'], [2, 1, 5, '5FFFFFF1'], [3, 1, 30, 'FFF30FF1'], [4, 3, 50, '42FF73F3']]) {
  displayCase(`SW7 off gates segments/cathodes in state ${state}`, state, level, time, word, 1, 0);
}
display.finish(now + 40, { generatedWrapperSha256: hash(displayWrapper),
  extractedCodeSha256: hash([displayProcess[0], segmentInstance[0], segGate[0], catGate[0]].join('\n')) });
const manifest = { schemaVersion: 1, clockHz: 50000000, groups,
  sourceContracts: Object.fromEntries(sourceNames.map(name => [name, hash(sources[name])])),
  scope: 'Actual game_ctrl plus actual score_ctrl with G_CLK_HZ=100; actual top display process, segment instance and SW7 gates extracted verbatim plus actual seg_driver. Not a whole-top keypad-to-WIN integration simulation.',
  acceleration: '50 MHz simulated input clock, 100 input clocks per logical second in timer DUT; production G_CLK_HZ remains 50000000. Duration assertions count clocks and do not claim a five-second real-time simulation.',
  expectedCases: groups.reduce((n, group) => n + group.cases.length, 0),
  expectedChecks: groups.reduce((n, group) => n + group.checks.length + (group.cycleChecks || []).length * 8, 0) };
fs.writeFileSync(path.join(__dirname, 'expected_preview_display.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ cases: manifest.expectedCases, checks: manifest.expectedChecks, groups: groups.map(group => ({ id: group.id, ns: group.expectedEndNs, cases: group.cases.length })) }, null, 2));
