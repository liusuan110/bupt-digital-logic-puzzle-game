const fs = require('fs');
const path = require('path');

function bitChanges(symbol, values) {
  return values.map(([time, value]) => [time, `${value}${symbol}`]);
}

function busChanges(symbol, values) {
  return values.map(([time, value]) => [time, `b${value} ${symbol}`]);
}

function writeVcd(file, scope, declarations, changes, endTime, clockSymbol = '!') {
  const events = new Map();
  function add(time, line) {
    if (!events.has(time)) events.set(time, []);
    events.get(time).push(line);
  }

  for (let t = 10; t <= endTime; t += 10) {
    add(t, `${(t / 10) % 2}${clockSymbol}`);
  }
  for (const [time, line] of changes) add(time, line);

  const initial = declarations.map(d => d.initial).filter(Boolean).join('\n');
  const body = [...events.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([time, lines]) => `#${time}\n${lines.join('\n')}`)
    .join('\n');

  const text = `$date\n  2026-09-22\n$end\n` +
    `$version\n  Puzzle Game report simulation stimulus\n$end\n` +
    `$timescale 1 ns $end\n$scope module ${scope} $end\n` +
    declarations.map(d => d.decl).join('\n') +
    `\n$upscope $end\n$enddefinitions $end\n$dumpvars\n${initial}\n$end\n${body}\n`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

const root = __dirname;

const scoreDecls = [
  { decl: '$var wire 1 ! clk_i $end', initial: '0!' },
  { decl: '$var wire 1 " reset_n_i $end', initial: '0"' },
  { decl: '$var wire 1 # restart_i $end', initial: '0#' },
  { decl: '$var wire 3 $ state_i [2:0] $end', initial: 'b000 $' },
  { decl: '$var wire 1 % ce_1s_i $end', initial: '0%' },
  { decl: '$var wire 1 & level_complete_i $end', initial: '0&' },
  { decl: "$var wire 1 ' move_accepted_i $end", initial: "0'" },
];
const scoreChanges = [
  ...bitChanges('"', [[20, 1]]),
  ...busChanges('$', [[25, '011']]),
  ...bitChanges("'", [[45, 1], [55, 0], [85, 1], [95, 0]]),
  ...bitChanges('%', [[65, 1], [75, 0], [85, 1], [95, 0], [105, 1], [115, 0]]),
  ...bitChanges('&', [[105, 1], [115, 0]]),
  ...bitChanges('#', [[125, 1], [135, 0]]),
];
writeVcd(path.join(root, 'score_ctrl', 'score_ctrl_input.vcd'), 'score_ctrl', scoreDecls, scoreChanges, 160);

const pieceDecls = [
  { decl: '$var wire 1 ! clk_i $end', initial: '0!' },
  { decl: '$var wire 1 " reset_n_i $end', initial: '0"' },
  { decl: '$var wire 3 # state_i [2:0] $end', initial: 'b001 #' },
  { decl: '$var wire 2 $ level_i [1:0] $end', initial: 'b01 $' },
  { decl: '$var wire 1 % key_valid_i $end', initial: '0%' },
  { decl: '$var wire 4 & key_code_i [3:0] $end', initial: 'b1111 &' },
  { decl: "$var wire 24 ' layout_i [23:0] $end", initial: "b000000100000000101000000 '" },
  { decl: '$var wire 8 ( orientation_i [7:0] $end', initial: 'b00000000 (' },
  { decl: '$var wire 1 ) pattern_i $end', initial: '0)' },
  { decl: '$var wire 3 * scan_row_i [2:0] $end', initial: 'b000 *' },
];
const pieceChanges = [
  ...bitChanges('"', [[20, 1]]),
  ...busChanges('#', [[25, '011'], [6100, '010'], [6140, '011']]),
  // Rotation at the upper-left corner: legal and accepted after the collision scan.
  // Cycle the active piece 1 -> 2 -> 3 -> 1 after the accepted rotation.
  // These short key-code-5 pulses make manual selection visible in the VWF.
  ...bitChanges('%', [[45, 1], [55, 0], [1605, 1], [1615, 0], [1645, 1], [1655, 0], [1685, 1], [1695, 0], [2045, 1], [2055, 0], [2245, 1], [2255, 0], [4145, 1], [4155, 0], [6245, 1], [6255, 0]]),
  ...busChanges('&', [[45, '0000'], [55, '1111'], [1605, '0101'], [1615, '1111'], [1645, '0101'], [1655, '1111'], [1685, '0101'], [1695, '1111'], [2045, '0100'], [2055, '1111'], [2245, '0110'], [2255, '1111'], [4145, '0110'], [4155, '1111'], [6245, '1001'], [6255, '1111']]),
  // Reload piece 0 directly at its level-1 target to exercise lock acceptance.
  ...busChanges("'", [[6120, '010010000000101101000000']]),
  // Scan target row 2 near the lock event so a locked piece is visibly yellow:
  // before lock only green is set; after lock the same pixels are red + green.
  ...busChanges('*', [[2000, '000'], [3900, '001'], [6000, '010']]),
];
writeVcd(path.join(root, 'piece_core', 'piece_core_input.vcd'), 'piece_core', pieceDecls, pieceChanges, 6600);

const layoutDecls = [
  { decl: '$var wire 1 ! clk_i $end', initial: '0!' },
  { decl: '$var wire 1 " reset_n_i $end', initial: '0"' },
  { decl: '$var wire 3 # state_i [2:0] $end', initial: 'b001 #' },
  { decl: '$var wire 2 $ level_i [1:0] $end', initial: 'b01 $' },
];
const layoutChanges = [
  ...bitChanges('"', [[20, 1]]),
  ...busChanges('#', [
    [65, '010'], [85, '001'],
    [145, '010'], [165, '001'],
    [225, '010'], [245, '001'],
    [305, '010'], [325, '001'],
    [405, '010'], [425, '001'],
    [445, '010'], [465, '001'],
  ]),
  ...busChanges('$', [[205, '10'], [285, '11']]),
];
writeVcd(path.join(root, 'layout_loader', 'layout_loader_input.vcd'), 'layout_loader', layoutDecls, layoutChanges, 500);

console.log('Generated score_ctrl, piece_core and layout_loader VCD stimuli.');
