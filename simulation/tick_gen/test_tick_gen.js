// node test_tick_gen.js generate
// node test_tick_gen.js verify [path/to/sim_tick_gen.sim.vcd]
// The oracle uses the original four independent integer division periods.
const fs = require('fs');
const path = require('path');

if (process.argv[2] === 'generate') {
  const events = new Map();
  function append(time, value) {
    if (!events.has(time)) events.set(time, []);
    events.get(time).push(value);
  }
  for (let time = 10; time <= 500000; time += 10) {
    append(time, `${(time / 10) % 2}!`);
  }
  append(20, '1"');
  // Assert reset between clock edges and release it before the next edge.
  append(15123, '0"');
  append(15128, '1"');
  const lines = [
    '$date generated $end',
    '$version tick_gen exact-cycle regression $end',
    '$timescale 1 ns $end',
    '$scope module tick_gen_sim_top $end',
    '$var wire 1 ! clk_i $end',
    '$var wire 1 " reset_n_i $end',
    '$upscope $end',
    '$enddefinitions $end',
    '$dumpvars', '0!', '0"', '$end',
  ];
  for (const [time, values] of [...events.entries()].sort((a, b) => a[0] - b[0])) {
    lines.push(`#${time}`, ...values);
  }
  fs.writeFileSync(path.join(__dirname, 'stimulus_tick_gen.vcd'), `${lines.join('\n')}\n`);
  console.log('Generated 500000 ns stimulus: 25000 cycles with asynchronous mid-phase reset.');
} else if (process.argv[2] === 'verify') {
  const file = process.argv[3] || path.join(__dirname, 'db', 'sim_tick_gen.sim.vcd');
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const ids = new Map();
  const values = new Map();
  let inDefinitions = true;
  let time = 0;
  let cycles = 0;
  let rising = false;
  let checks = 0;
  let resetChecks = 0;
  const frequencies = [2000, 4000, 6000, 4001];
  const seconds = new Map(frequencies.map(hz => [hz, 0]));

  function scalar(name) {
    if (!ids.has(name)) throw new Error(`Missing VCD signal ${name}`);
    return values.get(ids.get(name));
  }
  function check(name, expected) {
    const actual = scalar(name);
    if (actual !== String(expected)) {
      throw new Error(`${name} at ${time} ps, cycle ${cycles}: expected ${expected}, got ${actual}`);
    }
    checks++;
  }
  function sample() {
    if (inDefinitions || time === 0) return;
    const reset = scalar('reset_n_i');
    if (reset === '0') {
      cycles = 0;
      for (const hz of frequencies) {
        for (const prefix of ['ce500', 'ce1ms', 'ce1s', 'blink']) {
          check(`${prefix}_${hz}_o`, 0);
        }
      }
      if (time === 15123000) resetChecks++;
    } else if (rising) {
      cycles++;
      for (const hz of frequencies) {
        const second = Number(cycles % hz === 0);
        check(`ce500_${hz}_o`, Number(cycles % Math.floor(hz / 2000) === 0));
        check(`ce1ms_${hz}_o`, Number(cycles % Math.floor(hz / 1000) === 0));
        check(`ce1s_${hz}_o`, second);
        check(`blink_${hz}_o`, Math.floor(cycles / Math.floor(hz / 4)) % 2);
        if (second) seconds.set(hz, seconds.get(hz) + 1);
      }
    }
    rising = false;
  }

  for (const raw of lines) {
    const line = raw.trim();
    if (inDefinitions) {
      const m = line.match(/^\$var\s+\w+\s+1\s+(\S+)\s+(.+?)\s+\$end$/);
      if (m) ids.set(m[2].replace(/^\\\|[^|]+\|/, ''), m[1]);
      if (line === '$enddefinitions $end') inDefinitions = false;
    } else if (line.startsWith('#')) {
      sample();
      time = Number(line.slice(1));
    } else {
      const m = line.match(/^([01xXzZ])(\S+)$/);
      if (!m) continue;
      if (m[2] === ids.get('clk_i') && m[1] === '1' && values.get(m[2]) !== '1') rising = true;
      values.set(m[2], m[1].toLowerCase());
    }
  }
  sample();
  if (resetChecks !== 1) throw new Error('Asynchronous mid-phase reset timestamp was not verified.');
  for (const hz of frequencies) {
    if (seconds.get(hz) < 4) throw new Error(`Insufficient second-pulse coverage for ${hz} Hz.`);
    console.log(`PASS ${hz} Hz: every rising-edge output matches original periods; ${seconds.get(hz)} second pulses.`);
  }
  console.log(`PASS asynchronous reset and exact restart phase; ${checks} scalar assertions.`);
} else {
  throw new Error('Use generate or verify.');
}
