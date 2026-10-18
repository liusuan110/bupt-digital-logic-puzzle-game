# Generated simulation traces

The `.vcd` files in this directory are actual Quartus II 9.1 Functional
Simulator exports, retained independently of the ignored `db/` directories.
The six established traces cover `game_ctrl`, `score_ctrl`, `keypad_ctrl`,
`buzzer_ctrl`, `piece_core`, and `layout_loader`; all were regenerated against
the current multi-solution sources on 2026-10-12 and passed their assertions.

The four `multisolution_*.vcd` files are the separate exhaustive core regression
at a real 50 MHz clock:

| File | Cases including exceptional/control tests |
| --- | ---: |
| `multisolution_level1.vcd` | 56 |
| `multisolution_level2.vcd` | 50 |
| `multisolution_level3_rectangle.vcd` | 195 |
| `multisolution_level3_cross.vcd` | 148 |

The actual Quartus results passed all 449 cases (432 complete-solution
cases and 17 exceptional/control cases), 75,112 output checks and 3,856 pulse
windows. Every one of the 216 labeled/oriented exact covers uses ascending and
descending lock order in hardware simulation. Offline checks separately cover
all 4,752 solution/order combinations and 18,864 prefixes; these are not an
exhaustive hardware simulation of every lock order.

Confirmation cases wait 900 ns before checking results. The groups use separate
project databases and run in parallel. `multisolution_verification.json`
records `PASS` and SHA-256 of each Quartus-exported VCD. Measured confirmation
latency from the sampled key to the result event is 200 to 680 ns, and the
lock/error event pulse width is one clock cycle (20 ns). Stimulus files and
expected-output manifests alone do not establish a simulation pass.

`tick_gen.vcd` records four scaled generic clock parameters (2000, 4000, 6000
and 4001 Hz), with 400,016 exact-cycle assertions passed, including asynchronous
reset, restart phase, and non-divisible-clock fallback. The hardware top-level
still uses 50 MHz.

From the parent `simulation` directory, recheck the retained results with:

```powershell
node .\verify_results.js
node .\verify_multisolution_results.js
node .\tick_gen\test_tick_gen.js verify .\results\tick_gen.vcd
node .\board_ui\verify_board_ui_results.js
node ..\verify_goal_solutions.js
```

`board_ui_core.vcd` and `board_ui_matrix.vcd` are focused actual-core and
actual-matrix-driver exports. Their nine cases passed 332 output checks and
14 pulse windows at 50 MHz. Decoded `2` moves world y -1 and decoded `8` moves
y +1; left/right remain unchanged, both vertical boundary/collision checks and
subsequent legal locks pass. The matrix test scans two full frames of the
victory bitmap extracted from the top source and verifies PLAY passthrough.
The top-level WIN constant and branch use are source-contract checks, not a
whole-top-level simulation of the full game into WIN. Summary and source/VCD
hashes are in `board_ui_verification.json`.

The multi-solution verifier refreshes its JSON summary. The updated formal
report PDFs and `quartus_raw_current_*` interface screenshots cover the earlier
multi-solution build; the subsequent up/down-key and WIN-row fixes are not yet
incorporated into those artifacts. The previous `03025938...CF563C7` POF was
programmed and independently verified on 2026-10-12; its historical record is
`evidence/hardware_programming_2026-10-12.md`. The user confirmed its
multi-solution gameplay and reported the two UI issues. The new
`9FE68C7B...22D7A6A4` image passed the complete regression and focused UI checks,
then completed `PV` at 13:43:56-13:44:15 and independent `V` at
13:45:28-13:45:40 on 2026-10-12 Asia/Shanghai. Both returned exit code 0,
0 errors and 0 warnings; see `evidence/hardware_programming_board_ui_fix_2026-10-12.md`.
Physical observation of the corrected keys/WIN face is still pending.
The successful 2026-09-28 programming record also remains historical
and belongs to the older POF hash.
Compilation and reproduction details are in the repository README,
`evidence/final_compile_summary.md`, and `simulation/README.md`.
`evidence/board_ui_fix_build_2026-10-12.json` captures the current 14 source/project,
four compilation-report, and new POF hashes, all checked against the files,
plus 13 raw waveforms, result summaries and the successful programming record.
`evidence/multisolution_build_2026-10-12.json` remains the earlier revision's
unchanged source/report/POF and programming record.
