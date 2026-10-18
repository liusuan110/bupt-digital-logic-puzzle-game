'use strict';

const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const failures = [];

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
}

function withoutVhdlComments(source) {
  return source.replace(/--.*$/gm, '');
}

function verify(condition, label, detail = '') {
  if (condition) {
    console.log(`PASS ${label}`);
    return;
  }
  const message = detail ? `${label}: ${detail}` : label;
  failures.push(message);
  console.error(`FAIL ${message}`);
}

function countIdentifier(source, identifier) {
  const matches = source.match(new RegExp(`\\b${identifier}\\b`, 'gi'));
  return matches ? matches.length : 0;
}

function romEntries(sourceBlock) {
  return [...sourceBlock.matchAll(
    /when\s+(?:"[01]{3,4}"|others)\s*=>\s*layout_o\s*<=\s*x"([0-9a-f]{6})"\s*;\s*orientation_o\s*<=\s*x"([0-9a-f]{2})"\s*;/gi,
  )].map((match) => ({ layout: match[1], orientation: match[2] }));
}

const top = withoutVhdlComments(readProjectFile('puzzle_game_top.vhd'));
const gameCtrl = withoutVhdlComments(readProjectFile('game_ctrl.vhd'));
const keypad = withoutVhdlComments(readProjectFile('keypad_ctrl.vhd'));
const layoutLoader = withoutVhdlComments(readProjectFile('layout_loader.vhd'));
const qsf = readProjectFile('puzzle_game.qsf');

verify(/\bsignal\s+wrong_confirm\s*:\s*std_logic\s*;/i.test(top),
  'top-level wrong_confirm net is declared');
verify(/\bwrong_confirm_o\s*=>\s*wrong_confirm\b/i.test(top),
  'piece_core drives wrong_confirm');
verify(/\blevel_failed_i\s*=>\s*wrong_confirm\b/i.test(top),
  'wrong_confirm is connected to game_ctrl.level_failed_i');
verify(/\belsif\s+level_failed_i\s*=\s*'1'\s+then/i.test(gameCtrl),
  'game_ctrl consumes level_failed_i in PLAY state');

verify(/\bce_game_1s_o\s*=>\s*ce_game_1s\b/i.test(top),
  'game_ctrl exports its phase-restarted second tick');
const scoreInstance = top.match(/u_score\s*:\s*entity\s+work\.score_ctrl\b([\s\S]*?)\);/i);
verify(Boolean(scoreInstance) && /\bce_1s_i\s*=>\s*ce_game_1s\b/i.test(scoreInstance[1]),
  'score_ctrl uses the same local tick as the game countdown');
const gameInstance = top.match(/u_game_ctrl\s*:\s*entity\s+work\.game_ctrl\b([\s\S]*?)port\s+map/i);
verify(Boolean(gameInstance) && /\bG_CLK_HZ\s*=>\s*50000000\b/i.test(gameInstance[1]),
  'hardware game timer is explicitly configured for 50 MHz');

function digitAssignments(block) {
  return [...block.matchAll(/\bdigits\s*\(\s*(\d+)\s+downto\s+(\d+)\s*\)\s*<=/gi)]
    .map((match) => `${match[1]}:${match[2]}`).sort();
}
const previewDisplay = top.match(/when\s+C_STATE_PREVIEW\s*=>\s*([\s\S]*?)when\s+C_STATE_PLAY\s*=>/i);
const playDisplay = top.match(/when\s+C_STATE_PLAY\s*=>\s*([\s\S]*?)when\s+C_STATE_WIN\s*=>/i);
verify(Boolean(previewDisplay) &&
  JSON.stringify(digitAssignments(previewDisplay[1])) === JSON.stringify(['31:28', '3:0'].sort()),
  'preview drives only DISP7 and DISP0; other digits stay blank');
verify(Boolean(playDisplay) &&
  JSON.stringify(digitAssignments(playDisplay[1])) === JSON.stringify(['19:16', '15:12', '3:0'].sort()) &&
  /\bdigits\s*<=\s*\(\s*others\s*=>\s*'1'\s*\)\s*;/i.test(top),
  'PLAY drives only DISP4, DISP3 and DISP0 with F as the blank default');

verify(/\bsignal\s+row_meta\s*:\s*std_logic_vector\s*\(\s*3\s+downto\s+0\s*\)\s*;/i.test(keypad) &&
       /\bsignal\s+row_sync\s*:\s*std_logic_vector\s*\(\s*3\s+downto\s+0\s*\)\s*;/i.test(keypad),
  'keypad declares the two row synchronizer stages');
verify(/\brow_meta\s*<=\s*kb_row_i\s*;/i.test(keypad) &&
       /\brow_sync\s*<=\s*row_meta\s*;/i.test(keypad),
  'kb_row_i passes through row_meta then row_sync');
verify(countIdentifier(keypad, 'kb_row_i') === 2,
  'keypad has no direct kb_row_i consumer after the synchronizer input',
  `found ${countIdentifier(keypad, 'kb_row_i')} non-comment references, expected port declaration plus row_meta assignment`);
verify(/\bif\s+row_sync\s*\/=?\s*"1111"\s+then/i.test(keypad) &&
       /\bdecode_key\s*\(\s*scan_col\s*,\s*row_sync\s*\)/i.test(keypad),
  'key detection consumes only the second-stage row_sync signal');

const resetMappings = [...top.matchAll(/\breset_n_i\s*=>\s*([a-z][a-z0-9_]*)/gi)]
  .map((match) => match[1].toLowerCase());
verify(resetMappings.length === 9,
  'all nine resettable submodule instances expose a reset mapping',
  `found ${resetMappings.length}`);
verify(resetMappings.length > 0 && resetMappings.every((signal) => signal === 'reset_n_sync'),
  'every submodule reset_n_i maps to reset_n_sync',
  `mappings: ${resetMappings.join(', ')}`);
verify(/\breset_meta\s*<=\s*'1'\s*;/i.test(top) &&
       /\breset_n_sync\s*<=\s*reset_meta\s*;/i.test(top),
  'top-level reset release uses two clocked stages');

verify(/set_global_assignment\s+-name\s+FMAX_REQUIREMENT\s+"50\s+MHz"\s+-section_id\s+"?clk_i_clock"?/i.test(qsf),
  'QSF defines the named 50 MHz clock requirement');
verify(/set_instance_assignment\s+-name\s+CLOCK_SETTINGS\s+"?clk_i_clock"?\s+-to\s+clk_i/i.test(qsf),
  'QSF attaches clk_i_clock to clk_i');

const rom = layoutLoader.match(
  /if\s+level_i\s*=\s*"01"\s+then([\s\S]*?)elsif\s+level_i\s*=\s*"10"\s+then([\s\S]*?)else([\s\S]*?)end\s+case\s*;\s*end\s+if\s*;/i,
);
verify(Boolean(rom), 'layout orientation ROM structure is present');
if (rom) {
  ['level 1', 'level 2', 'level 3'].forEach((levelName, index) => {
    const entries = romEntries(rom[index + 1]);
    verify(entries.length === 8,
      `${levelName} has eight explicit layout/orientation ROM entries`,
      `found ${entries.length}`);
    verify(entries.length === 8 && entries.every((entry) => entry.layout !== '000000'),
      `${levelName} layout ROM entries are nonzero`);
    verify(entries.length === 8 && entries.every((entry) => entry.orientation !== '00'),
      `${levelName} orientation ROM entries are explicit and nonzero`);
  });
}

if (failures.length > 0) {
  console.error(`Source contract verification failed with ${failures.length} error(s).`);
  process.exit(1);
}

console.log('All source contracts verified.');
