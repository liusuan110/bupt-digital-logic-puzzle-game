#!/usr/bin/env node
// Render the editable local diagrams with macOS fonts, keeping caches local.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const modules = process.env.CODEX_DIAGRAM_NODE_MODULES ||
  path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const temporary = path.join(root, 'tmp/diagram_render');
fs.mkdirSync(temporary, { recursive: true });
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const config = path.join(temporary, 'fonts.conf');
fs.writeFileSync(config, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig><dir>/System/Library/Fonts</dir><dir>/Library/Fonts</dir>
<cachedir>${escape(path.join(temporary, 'font_cache'))}</cachedir>
<alias><family>sans-serif</family><prefer><family>Hiragino Sans GB</family></prefer></alias>
<alias><family>serif</family><prefer><family>Times New Roman</family></prefer></alias></fontconfig>`);
process.env.FONTCONFIG_FILE = config;
const sharp = require(path.join(modules, 'sharp'));
const names = ['system_architecture_current', 'state_machine_current',
  'puzzle_game_program_flowchart', 'piece_operation_flowchart'];
(async () => {
  for (const name of names) {
    const svg = path.join(root, 'mac_work/figures', name + '.svg');
    const png = path.join(root, 'mac_work/figures', name + '.png');
    const result = await sharp(svg, { density: 144 }).png().toFile(png);
    console.log(`${name}: ${result.width} x ${result.height}`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
