# Final Quartus compilation evidence

This summary records the final local compilation artifacts. Every value below is transcribed from the cited Quartus report or calculated from the named POF file.

## Compilation result

| Item | Recorded value | Evidence source |
| --- | --- | --- |
| Flow status | Successful - Sat Sep 26 14:56:26 2026 | `puzzle_game.flow.rpt`, Flow Summary |
| Quartus version | Quartus II 64-Bit 9.1 Build 222 (10/21/2009), SJ Full Version | `puzzle_game.flow.rpt`, Flow Summary |
| Revision / top-level entity | `puzzle_game` / `puzzle_game_top` | `puzzle_game.flow.rpt`, Flow Summary |
| Family / device | MAX II / EPM1270T144C5 | `puzzle_game.flow.rpt`, Flow Summary |
| Timing models | Final | `puzzle_game.flow.rpt`, Flow Summary |
| Timing requirements met | Yes | `puzzle_game.flow.rpt`, Flow Summary |
| Logic elements | 1,231 / 1,270 (97%) | `puzzle_game.fit.summary` |
| Pins | 51 / 116 (44%) | `puzzle_game.fit.summary` |
| UFM blocks | 0 / 1 (0%) | `puzzle_game.fit.summary` |
| `clk_i` setup requirement | 50.00 MHz (20.000 ns) | `puzzle_game.tan.summary`, Clock Setup |
| `clk_i` achieved setup frequency | 54.39 MHz (18.387 ns), slack 1.613 ns | `puzzle_game.tan.summary`, Clock Setup |
| `clk_i` hold slack | 1.426 ns | `puzzle_game.tan.summary`, Clock Hold |
| Total failed timing paths | 0 | `puzzle_game.tan.summary` |
| Assembler status | Successful - Sat Sep 26 14:56:25 2026; 0 errors, 0 warnings | `puzzle_game.asm.rpt` |
| Assembler POF checksum | `0x00562AF2` | `puzzle_game.asm.rpt`, Assembler Device Options |

The Analysis & Synthesis summary reports 1,271 logic elements before fitting; the 1,231 / 1,270 figure above is the final fitted utilization reported by both `puzzle_game.fit.summary` and `puzzle_game.flow.rpt`.

## Programming files

SHA-256 values were calculated directly with PowerShell `Get-FileHash -Algorithm SHA256`:

| File | Size | SHA-256 |
| --- | ---: | --- |
| `puzzle_game.pof` | 27,319 bytes | `A94316B6C000D646B3A726AAEABCBB7036059CFF2F17266F707B70B371B757D8` |

`puzzle_game.asm.rpt` identifies `puzzle_game.pof` as the generated programming file. This generated file is the sole canonical programming artifact; an older duplicate alias named `puzzle_game_core.pof` is intentionally excluded from version control to prevent stale-file ambiguity.

## Hardware programming status

On 2026-09-28, the canonical POF was programmed through `USB-Blaster [USB-0]`
to the detected `EPM1270` (JTAG ID `0x020A30DD`). Quartus completed erase,
program, and verify with 0 errors and 0 warnings; a separate verify-only pass
also succeeded. See `hardware_programming_2026-09-28.md` for the recorded
details. These operations prove successful programming, not completion of the
physical A01--A20 functional checks.
