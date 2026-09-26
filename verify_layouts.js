// Run with: node verify_layouts.js
// Reproduce all ROM layouts from legal reverse walks, then replay their
// solutions. This checks the VHDL constants as well as the placement rules.
const assert = require('node:assert/strict');
const fs = require('node:fs');

const levels = [
  {
    goals: [[2, 2], [3, 2], [2, 5]],
    shapes: [
      [[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]],
      [[0, 0], [1, 0], [1, 1]],
      [[0, 0], [1, 0], [2, 0]],
    ],
  },
  {
    goals: [[2, 2], [4, 2], [2, 4], [4, 4]],
    shapes: [
      [[0, 0], [1, 0], [0, 1]],
      [[0, 0], [1, 0], [1, 1]],
      [[0, 0], [0, 1], [1, 1]],
      [[1, 0], [0, 1], [1, 1]],
    ],
  },
];

function valid(level, positions) {
  const occupied = new Set();
  for (let piece = 0; piece < positions.length; piece++) {
    for (const [offsetX, offsetY] of level.shapes[piece]) {
      const x = positions[piece][0] + offsetX;
      const y = positions[piece][1] + offsetY;
      const cell = y * 8 + x;
      if (x < 0 || x >= 8 || y < 0 || y >= 8 || occupied.has(cell)) {
        return false;
      }
      occupied.add(cell);
    }
  }
  return true;
}

function clone(positions) {
  return positions.map(([x, y]) => [x, y]);
}

let seed = 0x68261;
function random(max) {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) % max;
}

function generate(level) {
  const layouts = [];
  const seen = new Set();
  for (let attempt = 0; attempt < 50000 && layouts.length < 8; attempt++) {
    let positions = clone(level.goals);
    const path = [];
    let previous = null;
    for (let step = 0; step < 24; step++) {
      const choices = [];
      for (let piece = 0; piece < positions.length; piece++) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (previous && previous.piece === piece &&
              previous.dx === -dx && previous.dy === -dy) continue;
          const next = clone(positions);
          next[piece][0] += dx;
          next[piece][1] += dy;
          if (valid(level, next)) choices.push({ piece, dx, dy, next });
        }
      }
      assert(choices.length > 0);
      const choice = choices[random(choices.length)];
      positions = choice.next;
      path.push([choice.piece, choice.dx, choice.dy]);
      previous = choice;
    }
    const distance = positions.reduce((total, [x, y], piece) =>
      total + Math.abs(x - level.goals[piece][0]) +
      Math.abs(y - level.goals[piece][1]), 0);
    const key = JSON.stringify(positions);
    if (distance >= 8 && positions.every(([x, y], piece) =>
        x !== level.goals[piece][0] || y !== level.goals[piece][1]) &&
        !seen.has(key)) {
      seen.add(key);
      layouts.push({ positions, path });
    }
  }
  assert.equal(layouts.length, 8);
  return layouts;
}

function unpack(hex) {
  let packed = Number.parseInt(hex, 16);
  const fields = [];
  for (let index = 0; index < 8; index++) {
    fields.unshift(packed & 7);
    packed >>= 3;
  }
  return [[fields[0], fields[1]], [fields[2], fields[3]],
          [fields[4], fields[5]], [fields[6], fields[7]]];
}

const source = fs.readFileSync(`${__dirname}/layout_loader.vhd`, 'utf8');
const rom = source.match(
  /if level_i = "01" then([\s\S]*?)elsif level_i = "10" then([\s\S]*?)else/);
assert(rom, 'Layout ROM not found in VHDL');
let verified = 0;

for (let levelIndex = 0; levelIndex < levels.length; levelIndex++) {
  const level = levels[levelIndex];
  const expected = generate(level);
  const entries = [...rom[levelIndex + 1].matchAll(
    /when (?:"[01]{3}"|others) => layout_o <= x"([0-9A-F]{6})";/g)];
  assert.equal(entries.length, 8);

  for (let index = 0; index < 8; index++) {
    const decoded = unpack(entries[index][1]);
    assert.deepEqual(decoded.slice(0, level.goals.length),
      expected[index].positions, `Level ${levelIndex + 1}, layout ${index + 1}`);
    assert(valid(level, decoded.slice(0, level.goals.length)));

    const solution = clone(expected[index].positions);
    for (const [piece, dx, dy] of expected[index].path.slice().reverse()) {
      solution[piece][0] -= dx;
      solution[piece][1] -= dy;
      assert(valid(level, solution));
    }
    assert.deepEqual(solution, level.goals);
    verified++;
  }
}

let lfsr = 0xA5;
const states = new Set();
const selections = new Set();
while (!states.has(lfsr)) {
  states.add(lfsr);
  selections.add(((lfsr & 7) ^ ((lfsr >> 3) & 7)) & 7);
  const feedback = ((lfsr >> 7) ^ (lfsr >> 5) ^
                    (lfsr >> 4) ^ (lfsr >> 3)) & 1;
  lfsr = ((lfsr << 1) & 255) | feedback;
}
assert.equal(lfsr, 0xA5);
assert.equal(states.size, 255);
assert.equal(selections.size, 8);
console.log(`${verified} solvable layouts; LFSR period ${states.size}; all 8 choices reached.`);
