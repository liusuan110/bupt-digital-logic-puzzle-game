const fs = require('fs');
const path = require('path');

function parseVcd(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const names = new Map();
  const changes = new Map();
  let time = 0;
  let inDefinitions = true;
  for (const line0 of lines) {
    const line = line0.trim();
    if (inDefinitions && line.startsWith('$var ')) {
      const m = line.match(/^\$var\s+\w+\s+(\d+)\s+(\S+)\s+(.+?)\s+\$end$/);
      if (m) {
        const [, width, id, rawName] = m;
        names.set(id, { width: Number(width), name: rawName.replace(/^\\\|[^|]+\|/, '') });
        changes.set(id, []);
      }
      continue;
    }
    if (line === '$enddefinitions $end') { inDefinitions = false; continue; }
    if (line.startsWith('#')) { time = Number(line.slice(1)); continue; }
    if (line.startsWith('b')) {
      const m = line.match(/^b([01xXzZ]+)\s+(\S+)$/);
      if (m && changes.has(m[2])) changes.get(m[2]).push([time, m[1].toLowerCase()]);
    } else {
      const m = line.match(/^([01xXzZ])(\S+)$/);
      if (m && changes.has(m[2])) changes.get(m[2]).push([time, m[1].toLowerCase()]);
    }
  }
  function idsNamed(name) {
    return [...names.entries()].filter(([, info]) => info.name === name).map(([id]) => id);
  }
  function scalarAt(name, timePs) {
    const ids = idsNamed(name);
    if (ids.length !== 1) throw new Error(`Expected one signal named ${name}, got ${ids.length}`);
    let value = 'x';
    for (const [t, v] of changes.get(ids[0])) {
      if (t > timePs) break;
      value = v;
    }
    return value;
  }
  function busAt(baseName, width, timePs) {
    const direct = [...names.entries()].find(([, info]) => info.name === `${baseName} [${width - 1}:0]` || info.name === baseName);
    if (direct && direct[1].width === width) {
      let value = 'x'.repeat(width);
      for (const [t, v] of changes.get(direct[0])) {
        if (t > timePs) break;
        value = v.padStart(width, '0');
      }
      return value;
    }
    let value = '';
    for (let bit = width - 1; bit >= 0; bit--) value += scalarAt(`${baseName}[${bit}]`, timePs);
    return value;
  }
  function risingTimes(name) {
    const ids = idsNamed(name);
    if (ids.length !== 1) throw new Error(`Expected one signal named ${name}, got ${ids.length}`);
    let last = 'x';
    const rises = [];
    for (const [t, v] of changes.get(ids[0])) {
      if (v === '1' && last !== '1') rises.push(t);
      last = v;
    }
    return rises;
  }
  return { names, changes, scalarAt, busAt, risingTimes };
}

function decimalBcd(v) {
  return Number.parseInt(v.slice(0, 4), 2) * 10 + Number.parseInt(v.slice(4), 2);
}

function expect(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
  console.log(`PASS ${label}: ${actual}`);
}

function expectRisingPeriod(vcd, signal, startNs, endNs, expectedNs, label) {
  const rises = vcd.risingTimes(signal)
    .map(time => time / 1000)
    .filter(time => time >= startNs && time <= endNs);
  if (rises.length < 3) {
    throw new Error(`${label}: expected at least three rising edges, got ${rises.length}`);
  }
  const periods = rises.slice(1).map((time, index) => time - rises[index]);
  if (!periods.every(period => period === expectedNs)) {
    throw new Error(`${label}: expected ${expectedNs} ns, got ${JSON.stringify(periods)}`);
  }
  console.log(`PASS ${label}: ${expectedNs} ns (${rises.length} rising edges)`);
}

const game = parseVcd(path.join(__dirname, 'results', 'game_ctrl.vcd'));
for (const [ns, state, level, time] of [
  [55, '001', '01', 0], [75, '010', '01', 5], [175, '011', '01', 30],
  [195, '010', '10', 5], [295, '011', '10', 40], [315, '010', '11', 5],
  [415, '011', '11', 50], [435, '100', '11', 50],
  [475, '010', '01', 5], [575, '011', '01', 30],
  [595, '101', '01', 30], [615, '010', '01', 5],
  [715, '011', '01', 30], [1315, '101', '01', 0],
  [1335, '010', '01', 5],
]) {
  expect(game.busAt('state_o', 3, ns * 1000), state, `game state at ${ns} ns`);
  expect(game.busAt('level_o', 2, ns * 1000), level, `game level at ${ns} ns`);
  const bcd = game.busAt('time_tens_o', 4, ns * 1000) + game.busAt('time_ones_o', 4, ns * 1000);
  expect(decimalBcd(bcd), time, `game timer at ${ns} ns`);
}

const score = parseVcd(path.join(__dirname, 'results', 'score_ctrl.vcd'));
for (const [ns, steps, points] of [
  [60, 1, 98], [80, 1, 97], [100, 2, 95], [120, 2, 95], [140, 0, 99],
  [2120, 99, 0], [2140, 99, 0], [2160, 99, 0],
]) {
  const stepBcd = score.busAt('steps_tens_o', 4, ns * 1000) + score.busAt('steps_ones_o', 4, ns * 1000);
  const scoreBcd = score.busAt('score_tens_o', 4, ns * 1000) + score.busAt('score_ones_o', 4, ns * 1000);
  expect(decimalBcd(stepBcd), steps, `steps at ${ns} ns`);
  expect(decimalBcd(scoreBcd), points, `score at ${ns} ns`);
}

const keypad = parseVcd(path.join(__dirname, 'results', 'keypad_ctrl.vcd'));
expect(JSON.stringify(keypad.risingTimes('key_valid_o').map(t => t / 1000)),
  JSON.stringify([1210, 4330]), 'debounced key event times (ns)');
for (const ns of [1220, 4340]) {
  expect(Number.parseInt(keypad.busAt('key_code_o', 4, ns * 1000), 2), 7,
    `decoded key at ${ns} ns`);
}
for (const [ns, columns] of [
  [60, '1110'], [80, '1101'], [140, '1011'], [200, '0111'], [260, '1110'],
]) {
  expect(keypad.busAt('kb_col_o', 4, ns * 1000), columns,
    `keypad column drive at ${ns} ns`);
}

const buzzer = parseVcd(path.join(__dirname, 'results', 'buzzer_ctrl.vcd'));
expectRisingPeriod(buzzer, 'buzzer_o', 500, 8500, 240,
  'movement tone period at scaled 12 kHz clock');
expectRisingPeriod(buzzer, 'buzzer_o', 11000, 28000, 160,
  'lock tone period at scaled 12 kHz clock');
expectRisingPeriod(buzzer, 'buzzer_o', 60000, 86000, 160,
  'level tone period at scaled 12 kHz clock');
expectRisingPeriod(buzzer, 'buzzer_o', 130000, 150000, 120,
  'win tone period at scaled 12 kHz clock');
expectRisingPeriod(buzzer, 'buzzer_o', 250000, 300000, 480,
  'lose tone period at scaled 12 kHz clock');
for (const ns of [40, 30000, 35000, 90000, 95000,
                  155000, 160000, 190000, 195000,
                  315000, 325000, 393500]) {
  expect(buzzer.scalarAt('buzzer_o', ns * 1000), '0',
    `buzzer silence at ${ns} ns`);
}

const piece = parseVcd(path.join(__dirname, 'results', 'piece_core.vcd'));
const moveRisesNs = piece.risingTimes('move_accepted_o').map(t => t / 1000);
const lockRisesNs = piece.risingTimes('lock_accepted_o').map(t => t / 1000);
const wrongRisesNs = piece.risingTimes('wrong_confirm_o').map(t => t / 1000);
expect(JSON.stringify(moveRisesNs), JSON.stringify([1570, 6730]), 'accepted move pulse times (ns)');
expect(lockRisesNs.length, 2, 'exactly two accepted lock pulses');
expect(wrongRisesNs.length, 2, 'exactly two wrong-confirm pulses');
for (const [start, end, label] of [[9245, 12245, 'level-1 target lock'],
                                 [12445, 15445, 'level-2 identity-swapped target lock']]) {
  expect(lockRisesNs.filter(ns => ns >= start && ns <= end).length, 1,
    `${label} completes within 3 us`);
}
for (const [start, end, label] of [[1745, 4745, 'off-target rotated piece'],
                                 [15605, 18605, 'incorrect level-2 orientation']]) {
  expect(wrongRisesNs.filter(ns => ns >= start && ns <= end).length, 1,
    `${label} rejected within 3 us`);
}
console.log('PASS invalid boundary and collision operations produced no acceptance pulse.');
expect(Number.parseInt(piece.busAt('selected_digit_o', 4, 40 * 1000), 2), 15,
  'no selected piece before SELECT');
expect(piece.busAt('green_row_o', 8, 40 * 1000), '00000000',
  'all pieces red before SELECT');
for (const [ns, selected] of [[60, 1], [1590, 1], [1620, 2], [1660, 3], [1700, 1]]) {
  expect(Number.parseInt(piece.busAt('selected_digit_o', 4, ns * 1000), 2), selected,
    `selected piece at ${ns} ns`);
}
expect(piece.busAt('red_row_o', 8, 9230 * 1000), '00000000',
  'selected target row red channel before lock');
expect(piece.busAt('green_row_o', 8, 9230 * 1000), '00000100',
  'selected target row green channel before lock');
expect(piece.busAt('red_row_o', 8, 10000 * 1000), '00000100',
  'locked target row red channel after lock');
expect(piece.busAt('green_row_o', 8, 10000 * 1000), '00000100',
  'locked target row green channel after lock');

const layout = parseVcd(path.join(__dirname, 'results', 'layout_loader.vcd'));
for (const [ns, layoutNo, patternNo, orientation] of [
  [75, 8, 1, '01101100'],
  [155, 2, 1, '01110000'],
  [235, 5, 1, '10000001'],
  [315, 1, 2, '00101011'],
  [415, 4, 2, '10011111'],
  [455, 2, 1, '00111010'],
]) {
  expect(Number.parseInt(layout.busAt('layout_digit_o', 4, ns * 1000), 2), layoutNo, `layout number at ${ns} ns`);
  expect(Number.parseInt(layout.busAt('pattern_digit_o', 4, ns * 1000), 2), patternNo, `pattern number at ${ns} ns`);
  expect(layout.busAt('orientation_o', 8, ns * 1000), orientation, `orientation vector at ${ns} ns`);
}
console.log('All functional simulation assertions passed.');
