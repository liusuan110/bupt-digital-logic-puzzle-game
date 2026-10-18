# Board UI correction programming evidence - 2026-10-12

This revision reverses the two physical vertical-control actions and flips only
victory-frame rows. It retains the multi-solution core and all other controls.
The user confirmed the preceding multi-solution logic on the board and reported
these two presentation/control corrections. Physical behavior of this new revision
has not yet been reported; programming verification is a separate result.

| Item | Observed value |
| --- | --- |
| Programmer | Quartus II 64-Bit 9.1 Build 222 |
| Cable / JTAG position | USB-Blaster [USB-0] / 1 (only detected device) |
| Device / JTAG ID / silicon ID | EPM1270 / 0x020A30DD / ALTERA04-1 |
| Current POF | puzzle_game.pof |
| SHA-256 | 9FE68C7B9CA2BA4661875A04F1449EC69DF7584F2A30743AA921918D22D7A6A4 |
| Up | decoded 2, user-reported silk KEY2 |
| Down | decoded 8, user-reported silk KEY4 |
| Left / right | decoded 4 / 6, unchanged |
| WIN frame | 3C4281A599423C00, previous frame 003C4299A581423C with row bytes reversed |
| Final fit / setup | 1244/1270 LE, 54.60 MHz, +1.685 ns setup, +1.376 ns hold, zero failed paths |

All times are Asia/Shanghai (UTC+08:00).

- 13:43:11-13:43:12: read-only detection confirmed one EPM1270.
- 13:43:56-13:44:15: erased configuration, programmed the POF and performed
  verification (`PV`); exit 0, 0 errors, 0 warnings.
- 13:45:28-13:45:40: independent verify-only (`V`); exit 0, 0 errors, 0 warnings.

Before programming, all 14 build-input hashes and the POF hash were checked;
the 449-case multi-solution and 9-case board-UI result summaries were both PASS.
Raw programming logs are retained in this directory as
`hardware_programming_board_ui_fix_2026-10-12_PV.log` and
`hardware_programming_board_ui_fix_2026-10-12_V.log`.

The focused UI verification used actual core and matrix-driver simulations.
It checked 332 output values and 14 pulse windows, vertical round trips,
vertical boundaries/collisions, locking after both vertical moves, unchanged
left/right controls, two WIN frames and PLAY row passthrough. The WIN check
binds the actual top-level constant and WIN branch to real matrix-driver output;
it does not simulate the whole top-level transition through all levels to WIN.
The complete existing regression also passed against this revision.

`board_ui_fix_build_2026-10-12.json` binds this compilation, the 13 raw result
waveforms, result summaries and programming operation to the same POF.
The earlier 03025938...CF563C7 programming record remains in
`hardware_programming_2026-10-12.md`, and its tested source/POF snapshot is under
`build_history/2026-10-12-before-board-ui-fix/`.

For physical follow-up, keep 50 MHz selected, toggle SW7 OFF then ON, wait for
self-test and press 7. Confirm silk KEY2 moves up and KEY4 moves down, then
confirm the winning face is upright. No other key mapping or display scan
orientation was changed.

