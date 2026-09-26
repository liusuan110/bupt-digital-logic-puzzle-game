// Recreate the two level-3 target tilings and their deterministic reverse
// walks. Each printed layout is proven solvable by replaying the inverse path.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const printOnly = process.argv.includes('--print');
const loaderSource = fs.readFileSync(`${__dirname}/layout_loader.vhd`, 'utf8');
const packageSource = fs.readFileSync(`${__dirname}/puzzle_game_pkg.vhd`, 'utf8');

const baseShapes = [
  [[0, 0], [1, 0], [0, 1]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [1, 1]],
  [[1, 0], [0, 1], [1, 1]],
];

function rotate(shape) {
  const height = Math.max(...shape.map(([, y]) => y)) + 1;
  return shape.map(([x, y]) => [height - 1 - y, x]);
}

function oriented(piece, orientation) {
  let shape = baseShapes[piece];
  for (let i = 0; i < orientation; i++) shape = rotate(shape);
  return shape;
}

function solve(target) {
  const targetSet = new Set(target.map(([x, y]) => `${x},${y}`));
  const used = new Set();
  const result = [];
  function place(piece) {
    if (piece === 4) return used.size === targetSet.size;
    for (let orientation = 0; orientation < 4; orientation++) {
      const shape = oriented(piece, orientation);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const cells = shape.map(([dx, dy]) => [x + dx, y + dy]);
        if (cells.every(([cx, cy]) => targetSet.has(`${cx},${cy}`) &&
            !used.has(`${cx},${cy}`))) {
          for (const [cx, cy] of cells) used.add(`${cx},${cy}`);
          result.push({ x, y, orientation });
          if (place(piece + 1)) return true;
          result.pop();
          for (const [cx, cy] of cells) used.delete(`${cx},${cy}`);
        }
      }
    }
    return false;
  }
  return place(0) ? result : null;
}

const targets = [
  Array.from({ length: 12 }, (_, i) => [1 + (i % 6), 3 + Math.floor(i / 6)]),
  [[3, 2], [4, 2],
   [2, 3], [3, 3], [4, 3], [5, 3],
   [2, 4], [3, 4], [4, 4], [5, 4],
   [3, 5], [4, 5]],
];

for (const [index, target] of targets.entries()) {
  const solution = solve(target);
  console.log(`pattern ${index + 1}:`, JSON.stringify(solution));
  let frame = 0n;
  for (const [x, y] of target) frame |= 1n << BigInt(y * 8 + x);
  console.log(`frame: ${frame.toString(16).padStart(16, '0').toUpperCase()}`);
  const frameHex = frame.toString(16).padStart(16, '0').toUpperCase();
  if (!printOnly) {
    assert(packageSource.includes(`x"${frameHex}"`), 'target frame differs from VHDL');
  }

  function stateCells(state, piece) {
    return oriented(piece, state[piece].orientation).map(([dx, dy]) =>
      [state[piece].x + dx, state[piece].y + dy]);
  }
  function valid(state) {
    const occupied = new Set();
    for (let piece = 0; piece < 4; piece++) {
      for (const [x, y] of stateCells(state, piece)) {
        const key = `${x},${y}`;
        if (x < 0 || x >= 8 || y < 0 || y >= 8 || occupied.has(key)) return false;
        occupied.add(key);
      }
    }
    return true;
  }
  let seed = 0x4C31 + index * 0x1111;
  function random(max) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) % max;
  }
  function clone(state) { return state.map(piece => ({ ...piece })); }
  const layouts = [];
  const seen = new Set();
  for (let attempt = 0; attempt < 10000 && layouts.length < 4; attempt++) {
    let state = clone(solution);
    const path = [];
    for (let step = 0; step < 36; step++) {
      const choices = [];
      for (let piece = 0; piece < 4; piece++) {
        for (const [dx, dy, rotateStep] of
             [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 3]]) {
          const next = clone(state);
          next[piece].x += dx; next[piece].y += dy;
          next[piece].orientation = (next[piece].orientation + rotateStep) & 3;
          if (valid(next)) choices.push({ next, piece, dx, dy, rotateStep });
        }
      }
      const choice = choices[random(choices.length)];
      state = choice.next;
      path.push(choice);
    }
    const key = JSON.stringify(state);
    const displacement = state.reduce((sum, piece, p) => sum +
      Math.abs(piece.x - solution[p].x) + Math.abs(piece.y - solution[p].y) +
      (piece.orientation === solution[p].orientation ? 0 : 2), 0);
    if (!seen.has(key) && displacement >= 10 &&
        state.some(piece => piece.orientation !== 0)) {
      seen.add(key);
      layouts.push({ state, path });
    }
  }
  if (layouts.length !== 4) throw new Error('layout generation failed');
  for (const [layoutIndex, layout] of layouts.entries()) {
    let positions = 0n;
    let orientations = 0;
    for (const piece of layout.state) {
      positions = (positions << 3n) | BigInt(piece.x);
      positions = (positions << 3n) | BigInt(piece.y);
      orientations = (orientations << 2) | piece.orientation;
    }
    let replay = clone(layout.state);
    for (const action of layout.path.slice().reverse()) {
      replay[action.piece].x -= action.dx;
      replay[action.piece].y -= action.dy;
      // Random generation rotates counter-clockwise (step 3); replay uses
      // the real controller's single clockwise rotation (step 1).
      replay[action.piece].orientation =
        (replay[action.piece].orientation + (action.rotateStep ? 1 : 0)) & 3;
      if (!valid(replay)) throw new Error('invalid replay');
    }
    if (JSON.stringify(replay) !== JSON.stringify(solution)) throw new Error('bad solution');
    const positionHex = positions.toString(16).padStart(6, '0').toUpperCase();
    const orientationHex = orientations.toString(16).padStart(2, '0').toUpperCase();
    console.log(`layout ${layoutIndex + 1}: pos=${positionHex} ori=${orientationHex}`);
    if (!printOnly) {
      assert(loaderSource.includes(`x"${positionHex}"`), 'layout differs from VHDL');
      assert(loaderSource.includes(`x"${orientationHex}"`), 'orientation differs from VHDL');
    }
  }
}

console.log('8 level-3 layouts and both target frames verified.');
