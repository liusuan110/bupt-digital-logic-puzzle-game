# Hardware programming evidence - 2026-10-12

The verified multi-solution image was programmed to the connected EPM1270.
This record proves programming and verification, not physical gameplay acceptance.
All timestamps below are Asia/Shanghai (UTC+08:00), confirmed against the host timezone.

## Target and artifact

| Item | Observed value |
| --- | --- |
| Programmer | Quartus II 64-Bit Programmer 9.1 Build 222 |
| Cable | `USB-Blaster [USB-0]` |
| JTAG device / chain position | `EPM1270` / 1 (only detected device) |
| JTAG ID | `0x020A30DD` |
| Silicon ID | `ALTERA04-1` |
| Programming file | `puzzle_game.pof` |
| SHA-256 | `03025938030B9BBF7162E5BA840D8203FFBAC7D4C87C947DD3F3DB7E7CF563C7` |
| Build | 1243/1270 LE, Fmax 54.15 MHz, named 50 MHz constraint met |

## Completed operations

1. 13:08:22-13:08:25: cable enumeration returned one `USB-Blaster [USB-0]`.
2. 13:09:08-13:09:09: read-only chain detection returned one EPM1270, ID `020A30DD`.
3. 13:09:45-13:10:04: `PV` erased the MAX II configuration, programmed the new image and verified it. Exit code 0, 0 errors, 0 warnings.
4. 13:10:34-13:10:46: a separate `V` verified the programmed device against the same POF. Exit code 0, 0 errors, 0 warnings.

The POF hash was checked against `multisolution_build_2026-10-12.json` immediately
before programming. The commands explicitly selected JTAG chain position 1.
Raw console logs are retained as `hardware_programming_2026-10-12_PV.log` and
`hardware_programming_2026-10-12_V.log` in this directory.

```powershell
quartus_pgm -c "USB-Blaster [USB-0]" -m JTAG -o "PV;puzzle_game.pof@1"
quartus_pgm -c "USB-Blaster [USB-0]" -m JTAG -o "V;puzzle_game.pof@1"
```

The previous 2026-09-28 programming record remains historical; its different
POF hash is retained in `hardware_programming_2026-09-28.md`.

## Physical follow-up

Set the board clock to 50 MHz, toggle SW7 OFF then ON, wait for self-test, and
press 7 to start. Check alternative complete tilings in levels 1 and 3, correct
yellow locking, collision/rotation rejection, three-level progression and sounds.
These physical observations have not yet been supplied by the user.

