# Hardware programming evidence - 2026-09-28

This record covers the Quartus Programmer operation only. It does not claim
that the board-level display, keypad, matrix, buzzer, or gameplay checks have
passed.

## Target and artifact

| Item | Observed value |
| --- | --- |
| Programmer | Quartus II 64-Bit Programmer 9.1 Build 222 |
| Cable | `USB-Blaster [USB-0]` |
| JTAG device | `EPM1270` |
| JTAG ID | `0x020A30DD` |
| Silicon ID | `ALTERA04-1` |
| Programming file | `puzzle_game.pof` |
| SHA-256 | `A94316B6C000D646B3A726AAEABCBB7036059CFF2F17266F707B70B371B757D8` |

## Operations

1. At 2026-09-28 12:55 CST, Quartus performed erase, program, and verify
   (`PV`) through JTAG. Result: successful, 0 errors, 0 warnings.
2. At 2026-09-28 12:56 CST, a separate verify-only (`V`) operation was run
   against the same POF. Result: successful, 0 errors, 0 warnings.

The configuration image was therefore written successfully and independently
verified against the canonical POF. Physical A01--A20 acceptance remains to be
observed on the board.
