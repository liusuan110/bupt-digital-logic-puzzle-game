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

const gameDecls = [
  { decl: '$var wire 1 ! clk_i $end', initial: '0!' },
  { decl: '$var wire 1 " reset_n_i $end', initial: '0"' },
  { decl: '$var wire 1 # ce_1s_i $end', initial: '0#' },
  { decl: '$var wire 1 $ key_valid_i $end', initial: '0$' },
  { decl: '$var wire 4 % key_code_i [3:0] $end', initial: 'b1111 %' },
  { decl: '$var wire 1 & level_complete_i $end', initial: '0&' },
  { decl: "$var wire 1 ' level_failed_i $end", initial: "0'" },
];
const gameCeStarts = [
  25, 45,
  85, 105, 125, 145, 165,
  205, 225, 245, 265, 285,
  325, 345, 365, 385, 405,
  485, 505, 525, 545, 565,
  585,
  625, 645, 665, 685, 705,
  ...Array.from({ length: 30 }, (_, index) => 725 + index * 20),
];
const gameKeyStarts = [65, 465, 605, 1325];
const gameChanges = [
  ...bitChanges('"', [[20, 1]]),
  ...gameCeStarts.flatMap(time => bitChanges('#', [[time, 1], [time + 10, 0]])),
  ...gameKeyStarts.flatMap(time => bitChanges('$', [[time, 1], [time + 10, 0]])),
  ...gameKeyStarts.flatMap(time => busChanges('%', [[time, '0111'], [time + 10, '1111']])),
  ...[185, 305, 425].flatMap(time => bitChanges('&', [[time, 1], [time + 10, 0]])),
  ...bitChanges("'", [[585, 1], [595, 0]]),
];
writeVcd(path.join(root, 'game_ctrl', 'stimulus_game_ctrl.vcd'),
  'game_ctrl_sim_top', gameDecls, gameChanges, 1350);

const scoreDecls = [
  { decl: '$var wire 1 ! clk_i $end', initial: '0!' },
  { decl: '$var wire 1 " reset_n_i $end', initial: '0"' },
  { decl: '$var wire 1 # restart_i $end', initial: '0#' },
  { decl: '$var wire 3 $ state_i [2:0] $end', initial: 'b000 $' },
  { decl: '$var wire 1 % ce_1s_i $end', initial: '0%' },
  { decl: '$var wire 1 & level_complete_i $end', initial: '0&' },
  { decl: "$var wire 1 ' move_accepted_i $end", initial: "0'" },
];
const scoreBoundaryMoves = Array.from({ length: 100 }, (_, index) => {
  const time = 145 + index * 20;
  return [[time, 1], [time + 10, 0]];
}).flat();
const scoreChanges = [
  ...bitChanges('"', [[20, 1]]),
  ...busChanges('$', [[25, '011']]),
  ...bitChanges("'", [[45, 1], [55, 0], [85, 1], [95, 0], ...scoreBoundaryMoves]),
  ...bitChanges('%', [[65, 1], [75, 0], [85, 1], [95, 0], [105, 1], [115, 0],
                      [2145, 1], [2155, 0]]),
  ...bitChanges('&', [[105, 1], [115, 0]]),
  ...bitChanges('#', [[125, 1], [135, 0]]),
];
writeVcd(path.join(root, 'score_ctrl', 'stimulus_score_ctrl.vcd'), 'score_ctrl', scoreDecls, scoreChanges, 2180);

const keypadDecls = [
  { decl: '$var wire 1 ! clk_i $end', initial: '0!' },
  { decl: '$var wire 1 " reset_n_i $end', initial: '0"' },
  { decl: '$var wire 1 # ce_scan_i $end', initial: '0#' },
  { decl: '$var wire 4 $ kb_row_i [3:0] $end', initial: 'b1111 $' },
];
const keypadChanges = [
  ...bitChanges('"', [[20, 1]]),
];
const pressedFrames = new Set([0, 1, 2, 3, 4, 5, 6, 13, 14, 15, 16, 17]);
for (let frame = 0; frame < 18; frame++) {
  const firstColumn = 65 + frame * 240;
  if (pressedFrames.has(frame)) {
    keypadChanges.push(...busChanges('$', [
      [firstColumn - 40, '0111'],
      [firstColumn - 20, '1111'],
    ]));
  }
  for (let column = 0; column < 4; column++) {
    const time = firstColumn + column * 60;
    keypadChanges.push(...bitChanges('#', [[time, 1], [time + 10, 0]]));
  }
}
writeVcd(path.join(root, 'keypad_ctrl', 'stimulus_keypad_ctrl.vcd'),
  'keypad_ctrl', keypadDecls, keypadChanges, 4380);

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
  ...busChanges('#', [[25, '011'], [6100, '010'], [6140, '011'],
                      [6320, '010'], [6360, '011'],
                      [6480, '010'], [6520, '011']]),
  ...busChanges('$', [[6340, '10']]),
  // First SELECT activates piece 1; rotation at the upper-left corner is
  // legal and accepted after the collision scan.
  // Cycle the active piece 1 -> 2 -> 3 -> 1 after the accepted rotation.
  // These short key-code-5 pulses make manual selection visible in the VWF.
  ...bitChanges('%', [[45, 1], [55, 0], [85, 1], [95, 0],
                      [1605, 1], [1615, 0], [1645, 1], [1655, 0],
                      [1685, 1], [1695, 0], [1745, 1], [1755, 0],
                      [2045, 1], [2055, 0], [2245, 1], [2255, 0],
                      [4145, 1], [4155, 0],
                      [6185, 1], [6195, 0], [6245, 1], [6255, 0],
                      [6405, 1], [6415, 0], [6445, 1], [6455, 0],
                      [6565, 1], [6575, 0], [6605, 1], [6615, 0]]),
  ...busChanges('&', [[45, '0101'], [55, '1111'], [85, '0000'], [95, '1111'],
                      [1605, '0101'], [1615, '1111'], [1645, '0101'], [1655, '1111'],
                      [1685, '0101'], [1695, '1111'], [1745, '1001'], [1755, '1111'],
                      [2045, '0100'], [2055, '1111'], [2245, '0110'], [2255, '1111'],
                      [4145, '0110'], [4155, '1111'],
                      [6185, '0101'], [6195, '1111'], [6245, '1001'], [6255, '1111'],
                      [6405, '0101'], [6415, '1111'], [6445, '1001'], [6455, '1111'],
                      [6565, '0101'], [6575, '1111'], [6605, '1001'], [6615, '1111']]),
  // Reload piece 0 directly at its level-1 target to exercise lock acceptance.
  ...busChanges("'", [[6120, '010010000000101101000000'],
                      [6340, '100010000000110000110110'],
                      [6500, '010010000000110000110110']]),
  // Level 2: piece 0 may occupy the top-right target corner with orientation
  // 1 (an identity-swapped but visually exact solution). The following case
  // uses the top-left coordinate with that orientation and must be rejected.
  ...busChanges('(', [[6340, '01000000'], [6500, '01000000']]),
  // Scan target row 2 near the lock event so a locked piece is visibly yellow:
  // before lock only green is set; after lock the same pixels are red + green.
  ...busChanges('*', [[2000, '000'], [3900, '001'], [6000, '010']]),
];
// CONFIRM now reuses the collision pipeline to scan compatible exact covers.
// Keep the established movement/collision vectors, but leave 3 us after each
// confirmation before another action or PLAY-entry reload can occur.
function pieceRegressionTime(ns) {
  if (ns >= 6480) return ns + 9000;
  if (ns >= 6320) return ns + 6000;
  if (ns >= 2000) return ns + 3000;
  return ns;
}
writeVcd(path.join(root, 'piece_core', 'stimulus_piece_core.vcd'), 'piece_core', pieceDecls,
  pieceChanges.map(([time, value]) => [pieceRegressionTime(time), value]), 18660);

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
writeVcd(path.join(root, 'layout_loader', 'stimulus_layout_loader.vcd'), 'layout_loader', layoutDecls, layoutChanges, 500);

const buzzerDecls = [
  { decl: '$var wire 1 ! clk_i $end', initial: '0!' },
  { decl: '$var wire 1 " reset_n_i $end', initial: '0"' },
  { decl: '$var wire 1 # ce_1ms_i $end', initial: '0#' },
  { decl: '$var wire 1 $ restart_i $end', initial: '0$' },
  { decl: '$var wire 3 % state_i [2:0] $end', initial: 'b011 %' },
  { decl: '$var wire 2 & level_i [1:0] $end', initial: 'b01 &' },
  { decl: "$var wire 1 ' move_accepted_i $end", initial: "0'" },
  { decl: '$var wire 1 ( lock_accepted_i $end', initial: '0(' },
];

function millisecondPulses(firstTime, count) {
  return Array.from({ length: count }, (_, index) => {
    const time = firstTime + index * 240; // 12 clocks at G_CLK_HZ = 12 kHz.
    return [[time, 1], [time + 20, 0]];
  }).flat();
}

const buzzerChanges = [
  ...bitChanges('"', [[20, 1]]),
  // Movement: 1 kHz for 40 ms.
  ...bitChanges("'", [[45, 1], [55, 0]]),
  ...bitChanges('#', millisecondPulses(65, 40)),
  ...bitChanges('$', [[9705, 1], [9715, 0]]),
  // Lock: 1.5 kHz, 80 ms tone, 40 ms gap, then 80 ms tone.
  ...bitChanges('(', [[10045, 1], [10055, 0]]),
  ...bitChanges('#', millisecondPulses(10065, 200)),
  ...bitChanges('$', [[58005, 1], [58015, 0]]),
  // Level transition: 1.5 kHz, 120 ms tone, 50 ms gap, 120 ms tone.
  ...busChanges('&', [[59045, '10']]),
  ...busChanges('%', [[59045, '010'], [128705, '011'],
                      [129045, '100'], [249005, '011'],
                      [249445, '101']]),
  ...bitChanges('#', millisecondPulses(59065, 290)),
  // Win: 2 kHz with two 50 ms gaps.
  ...bitChanges('#', millisecondPulses(129065, 500)),
  // Lose: 500 Hz with a 100 ms gap.
  ...bitChanges('#', millisecondPulses(249465, 600)),
];
writeVcd(path.join(root, 'buzzer_ctrl', 'stimulus_buzzer_ctrl.vcd'),
  'buzzer_ctrl_sim_top', buzzerDecls, buzzerChanges, 394000);

console.log('Generated six functional-simulation VCD stimuli.');
