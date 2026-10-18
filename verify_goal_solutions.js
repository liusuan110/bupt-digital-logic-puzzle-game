// Independent exact-cover enumeration of every target partition. The generated
// VHDL ROM stores geometry, never a particular numbering of identical L pieces.
// Run: node verify_goal_solutions.js [--print | --json | --vhdl]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const canonicalL = [[0, 0], [1, 0], [0, 1]];
const level1Shapes = [
  [[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [1, 0], [2, 0]],
];
const orientationOffsets = [0, 1, 3, 2];
const cases = [
  { level: 1, pattern: 0, name: 'level1', expectedCount: 12, identical: false,
    shapes: level1Shapes,
    target: Array.from({ length: 12 }, (_, i) => [2 + i % 3, 2 + Math.floor(i / 3)]) },
  { level: 2, pattern: 0, name: 'level2', expectedCount: 1, identical: true,
    shapes: [canonicalL, canonicalL, canonicalL, canonicalL],
    target: Array.from({ length: 16 }, (_, i) => [2 + i % 4, 2 + Math.floor(i / 4)])
      .filter(([x, y]) => x === 2 || x === 5 || y === 2 || y === 5) },
  { level: 3, pattern: 0, name: 'level3_rectangle', expectedCount: 4, identical: true,
    shapes: [canonicalL, canonicalL, canonicalL, canonicalL],
    target: Array.from({ length: 12 }, (_, i) => [1 + i % 6, 3 + Math.floor(i / 6)]) },
  { level: 3, pattern: 1, name: 'level3_cross', expectedCount: 3, identical: true,
    shapes: [canonicalL, canonicalL, canonicalL, canonicalL],
    target: [[3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [5, 3],
      [2, 4], [3, 4], [4, 4], [5, 4], [3, 5], [4, 5]] },
];

function rotateShape(shape) {
  const height = 1 + Math.max(...shape.map(([, y]) => y));
  return shape.map(([x, y]) => [height - 1 - y, x]);
}
function orientedShape(shape, orientation) {
  let result = shape;
  for (let i = 0; i < orientation; i++) result = rotateShape(result);
  return result;
}
function cellsForPose(shape, pose) {
  return orientedShape(shape, pose.orientation).map(([x, y]) => [x + pose.x, y + pose.y]);
}
function cellKey([x, y]) { return `${x},${y}`; }
function cellIndex([x, y]) { return y * 8 + x; }
function cellMask(cells) { return cells.reduce((mask, cell) => mask | (1n << BigInt(cellIndex(cell))), 0n); }
function packPose(pose) { return (pose.x << 5) | (pose.y << 2) | pose.orientation; }
function poseOrder(a, b) { return a.y - b.y || a.x - b.x || a.orientation - b.orientation; }

function placements(target, shape) {
  const allowed = new Set(target.map(cellKey));
  const result = [];
  const seen = new Set();
  for (let orientation = 0; orientation < 4; orientation++) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const pose = { x, y, orientation };
      const cells = cellsForPose(shape, pose);
      if (!cells.every(cell => allowed.has(cellKey(cell)))) continue;
      const mask = cellMask(cells);
      const key = mask.toString();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ ...pose, cells, mask });
    }
  }
  return result.sort(poseOrder);
}

function enumerateSolutions(spec) {
  const targetMask = cellMask(spec.target);
  const available = spec.shapes.map(shape => placements(spec.target, shape));
  const results = [];
  const seen = new Set();
  function add(poses) {
    const ordered = spec.identical ? poses.slice().sort(poseOrder) : poses.slice();
    const key = ordered.map(pose => packPose(pose)).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    results.push(ordered.map(({ x, y, orientation }) => ({ x, y, orientation })));
  }
  if (spec.identical) {
    // Algorithm X: always cover the first uncovered target cell. All four
    // pieces share one shape, so each exact geometric cover is visited once.
    function search(used, poses) {
      if (used === targetMask) { if (poses.length === 4) add(poses); return; }
      if (poses.length === 4) return;
      const first = spec.target.slice().sort((a, b) => cellIndex(a) - cellIndex(b))
        .find(cell => (used & cellMask([cell])) === 0n);
      const firstBit = cellMask([first]);
      for (const pose of available[0]) {
        if ((pose.mask & firstBit) !== 0n && (pose.mask & used) === 0n)
          search(used | pose.mask, [...poses, pose]);
      }
    }
    search(0n, []);
  } else {
    function search(piece, used, poses) {
      if (piece === spec.shapes.length) { if (used === targetMask) add(poses); return; }
      for (const pose of available[piece])
        if ((pose.mask & used) === 0n) search(piece + 1, used | pose.mask, [...poses, pose]);
    }
    search(0, 0n, []);
  }
  return results.sort((a, b) => {
    for (let i = 0; i < a.length; i++) {
      const difference = packPose(a[i]) - packPose(b[i]);
      if (difference) return difference;
    }
    return 0;
  });
}

// A second exhaustive implementation uses sets and piece-identity recursion,
// not Algorithm X or bit masks. It verifies completeness independently and
// checks all 24 numbering permutations of homogeneous four-piece solutions.
function enumerateByIdentity(spec) {
  const target = new Set(spec.target.map(cellKey));
  const all = spec.shapes.map(shape => placements(spec.target, shape));
  const geometric = new Set();
  let identityCount = 0;
  function visit(piece, occupied, poses) {
    if (piece === spec.shapes.length) {
      if (occupied.size !== target.size) return;
      identityCount++;
      const ordered = spec.identical ? poses.slice().sort(poseOrder) : poses;
      geometric.add(ordered.map(packPose).join(','));
      return;
    }
    for (const pose of all[piece]) {
      const keys = pose.cells.map(cellKey);
      if (keys.some(key => occupied.has(key))) continue;
      visit(piece + 1, new Set([...occupied, ...keys]), [...poses, pose]);
    }
  }
  visit(0, new Set(), []);
  return { geometric, identityCount };
}

const solutions = cases.map(enumerateSolutions);
function getCase(level, pattern = 0) {
  return cases.find(spec => spec.level === level && (level !== 3 || spec.pattern === pattern));
}
function getSolutions(level, pattern = 0) {
  return solutions[cases.indexOf(getCase(level, pattern))];
}

function generateReferenceVhdl() {
  // The reference is deliberately an uncompressed truth table. The installed
  // package factorizes these entries to fit MAX II; both return identical poses.
  let offset = 0;
  const table = cases.flatMap((spec, caseIndex) => {
    const rows = solutions[caseIndex].flatMap(poses => poses.map(pose =>
      `            when ${offset++} => return x"${packPose(pose).toString(16).padStart(2, '0').toUpperCase()}";`));
    return rows;
  }).join('\n');
  return `-- Independent exact-cover reference, generated by verify_goal_solutions.js.
library ieee;
use ieee.std_logic_1164.all;
package goal_solutions_reference_pkg is
    function reference_pose(level_code : std_logic_vector(1 downto 0);
                            pattern_code : std_logic; solution_index : integer;
                            slot_index : integer) return std_logic_vector;
end package;
package body goal_solutions_reference_pkg is
    function reference_pose(level_code : std_logic_vector(1 downto 0);
                            pattern_code : std_logic; solution_index : integer;
                            slot_index : integer) return std_logic_vector is
        variable address_v : integer;
    begin
        if level_code = "01" then address_v := solution_index * 3 + slot_index;
        elsif level_code = "10" then address_v := 36 + slot_index;
        elsif pattern_code = '0' then address_v := 40 + solution_index * 4 + slot_index;
        else address_v := 56 + solution_index * 4 + slot_index;
        end if;
        case address_v is
${table}
            when others => return x"00";
        end case;
    end function;
end package body;
`;
}

// Restricted, non-executing interpreter of the actual small ROM function. It
// supports only the expressions/statements used by this package, and rejects
// all unknown syntax. Thus every compact RTL pose is compared with exact cover
// without trusting a separately hand-transcribed JavaScript ROM.
function parseRomFunction(source) {
  const body = source.match(/function solution_pose[\s\S]*?return std_logic_vector is[\s\S]*?\bbegin\b([\s\S]*?)end function;/i);
  assert(body, 'actual solution_pose function not found');
  const raw = body[1].replace(/--[^\r\n]*/g, '').toLowerCase();
  const tokens = raw.match(/x"[0-9a-f]+"|"[01]+"|'[01]'|[a-z_]\w*|\d+|:=|\/=|<=|>=|=>|[();,+\-<>=|]/g);
  assert.equal(raw.replace(/\s+/g, ''), tokens.join(''), 'unsupported ROM token');
  let cursor = 0;
  function take(expected) {
    const token = tokens[cursor++];
    if (expected !== undefined) assert.equal(token, expected, `ROM parse expected ${expected}`);
    return token;
  }
  function peek() { return tokens[cursor]; }
  const precedence = { or: 1, xor: 1, and: 2, '=': 3, '/=': 3, '<': 3, '>': 3,
    '<=': 3, '>=': 3, '+': 4, '-': 4 };
  function atom() {
    const token = take();
    if (token === 'not') return { unary: 'not', value: atom() };
    if (token === '(') { const value = expression(); take(')'); return value; }
    if (/^\d+$/.test(token)) return { literal: Number(token) };
    if (/^x"/.test(token)) return { literal: parseInt(token.slice(2, -1), 16) };
    if (/^"/.test(token)) return { literal: parseInt(token.slice(1, -1), 2) };
    if (/^'/.test(token)) return { literal: Number(token[1]) };
    assert(/^[a-z_]\w*$/.test(token), `unknown expression ${token}`);
    if (peek() !== '(') return { name: token };
    take('(');
    const first = expression();
    if (peek() === 'downto') {
      take('downto'); const last = expression(); take(')');
      return { slice: token, first, last };
    }
    const args = [first];
    while (peek() === ',') { take(','); args.push(expression()); }
    take(')');
    return { call: token, args };
  }
  function expression(minimum = 0) {
    let left = atom();
    while (precedence[peek()] !== undefined && precedence[peek()] >= minimum) {
      const operation = take();
      left = { operation, left, right: expression(precedence[operation] + 1) };
    }
    return left;
  }
  function statements(stops) {
    const list = [];
    while (peek() !== undefined && !stops.includes(peek())) {
      const token = take();
      if (token === 'if') {
        const branches = [];
        let condition = expression(); take('then');
        branches.push({ condition, body: statements(['elsif', 'else', 'end']) });
        while (peek() === 'elsif') {
          take('elsif'); condition = expression(); take('then');
          branches.push({ condition, body: statements(['elsif', 'else', 'end']) });
        }
        if (peek() === 'else') { take('else'); branches.push({ body: statements(['end']) }); }
        take('end'); take('if'); take(';'); list.push({ branches });
      } else if (token === 'case') {
        const selector = expression(); take('is'); const branches = [];
        while (peek() === 'when') {
          take('when'); const choices = [take()];
          while (peek() === '|') { take('|'); choices.push(take()); }
          take('=>'); branches.push({ choices, body: statements(['when', 'end']) });
        }
        take('end'); take('case'); take(';'); list.push({ selector, cases: branches });
      } else if (token === 'return') {
        const value = expression(); take(';'); list.push({ returnValue: value });
      } else {
        let first; let last;
        if (peek() === '(') {
          take('('); first = Number(take()); last = first;
          if (peek() === 'downto') { take('downto'); last = Number(take()); }
          take(')');
        }
        take(':='); const value = expression(); take(';');
        list.push({ assign: token, first, last, value });
      }
    }
    return list;
  }
  const ast = statements([]);
  assert.equal(cursor, tokens.length, 'unconsumed ROM syntax');
  const widths = { result_v: 8, slot_v: 2, solution_v: 4, choice_v: 1, orientation_v: 2 };
  return function evaluate(level, pattern, solution, slot) {
    const values = { level_code: level, pattern_code: pattern, solution_index: solution,
      slot_index: slot, result_v: 0, slot_v: 0, solution_v: 0, choice_v: 0, orientation_v: 0 };
    function value(node) {
      if (node.literal !== undefined) return node.literal;
      if (node.name) { assert(node.name in values, `unknown ROM variable ${node.name}`); return values[node.name]; }
      if (node.unary) return value(node.value) ^ 1;
      if (node.slice) {
        const high = value(node.first); const low = value(node.last);
        return (values[node.slice] >>> low) & ((1 << (high - low + 1)) - 1);
      }
      if (node.call) {
        const args = node.args.map(value);
        if (node.call === 'std_logic_vector') return args[0];
        if (node.call === 'to_unsigned') return args[0] & ((1 << args[1]) - 1);
        assert(node.call in values && args.length === 1, `unknown ROM call ${node.call}`);
        return (values[node.call] >>> args[0]) & 1;
      }
      const left = value(node.left); const right = value(node.right);
      switch (node.operation) {
        case 'or': return left | right;
        case 'and': return left & right;
        case 'xor': return left ^ right;
        case '=': return Number(left === right);
        case '/=': return Number(left !== right);
        case '<': return Number(left < right);
        case '>': return Number(left > right);
        case '<=': return Number(left <= right);
        case '>=': return Number(left >= right);
        case '+': return left + right;
        case '-': return left - right;
        default: assert.fail(`unknown ROM operator ${node.operation}`);
      }
    }
    function run(list) {
      for (const node of list) {
        if (node.returnValue) return { returned: true, result: value(node.returnValue) };
        if (node.branches) {
          const branch = node.branches.find(branch => !branch.condition || value(branch.condition));
          if (branch) { const result = run(branch.body); if (result) return result; }
        } else if (node.cases) {
          const selected = value(node.selector);
          const branch = node.cases.find(branch => branch.choices.some(choice => Number(choice) === selected))
            || node.cases.find(branch => branch.choices.includes('others'));
          assert(branch, 'uncovered ROM case');
          const result = run(branch.body); if (result) return result;
        } else if (node.assign) {
          const assigned = value(node.value);
          if (node.first !== undefined) {
            const mask = ((1 << (node.first - node.last + 1)) - 1) << node.last;
            values[node.assign] = (values[node.assign] & ~mask) | ((assigned << node.last) & mask);
          } else values[node.assign] = assigned & ((1 << widths[node.assign]) - 1);
        }
      }
      return undefined;
    }
    const result = run(ast);
    assert(result && result.returned, 'ROM function did not return');
    return result.result;
  };
}

function verifyRom() {
  const source = fs.readFileSync(path.join(__dirname, 'goal_solutions_pkg.vhd'), 'utf8');
  const evaluate = parseRomFunction(source);
  let posesChecked = 0;
  for (const [caseIndex, spec] of cases.entries()) {
    for (const [solution, poses] of solutions[caseIndex].entries()) {
      for (const [slot, pose] of poses.entries()) {
        assert.equal(evaluate(spec.level, spec.pattern, solution, slot), packPose(pose),
          `${spec.name}: actual compact ROM solution ${solution}, slot ${slot} mismatch`);
        posesChecked++;
      }
    }
  }
  console.log(`Actual factorized VHDL ROM: all ${posesChecked} poses match independently enumerated exact covers.`);
  return posesChecked;
}

function verifyEnumeration() {
  const packageSource = fs.readFileSync(path.join(__dirname, 'puzzle_game_pkg.vhd'), 'utf8');
  for (const [caseIndex, spec] of cases.entries()) {
    const result = solutions[caseIndex];
    assert.equal(result.length, spec.expectedCount, `${spec.name}: exact-cover count`);
    const independent = enumerateByIdentity(spec);
    assert.deepEqual(new Set(result.map(poses => poses.map(packPose).join(','))), independent.geometric,
      `${spec.name}: independent exhaustive enumeration differs`);
    assert.equal(independent.identityCount, spec.expectedCount * (spec.identical ? 24 : 1));
    const targetMask = cellMask(spec.target);
    const targetHex = targetMask.toString(16).padStart(16, '0').toUpperCase();
    assert(packageSource.includes(`x"${targetHex}"`), `${spec.name}: target differs from actual RTL`);
    for (const poses of result) {
      let used = 0n;
      for (const [slot, pose] of poses.entries()) {
        const mask = cellMask(cellsForPose(spec.shapes[slot], pose));
        assert.equal(mask & used, 0n, `${spec.name}: overlapping ROM slots`);
        assert.equal(mask & ~targetMask, 0n, `${spec.name}: ROM slot outside target`);
        used |= mask;
        if (spec.level === 1 && slot === 2) assert(pose.orientation < 2, 'straight must use parity');
      }
      assert.equal(used, targetMask, `${spec.name}: incomplete ROM cover`);
    }
    console.log(`${spec.name}: ${result.length} geometric partitions, ${independent.identityCount} identity assignments verified.`);
  }
}

module.exports = { canonicalL, level1Shapes, orientationOffsets, cases, solutions, getCase, getSolutions,
  rotateShape, orientedShape, cellsForPose, cellMask, placements, packPose, enumerateSolutions,
  enumerateByIdentity, verifyEnumeration, generateReferenceVhdl, parseRomFunction, verifyRom };

if (require.main === module) {
  if (process.argv.includes('--json')) console.log(JSON.stringify(cases.map((spec, i) =>
    ({ level: spec.level, pattern: spec.pattern, name: spec.name, solutions: solutions[i] })), null, 2));
  else if (process.argv.includes('--vhdl')) console.log(generateReferenceVhdl());
  else if (process.argv.includes('--print')) {
    for (const [i, spec] of cases.entries()) console.log(spec.name, JSON.stringify(solutions[i]));
  } else { verifyEnumeration(); verifyRom(); }
}
