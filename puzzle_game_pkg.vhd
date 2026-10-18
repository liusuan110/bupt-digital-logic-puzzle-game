library ieee;
use ieee.std_logic_1164.all;

package puzzle_game_pkg is
    subtype t_state_code is std_logic_vector(2 downto 0);

    constant C_STATE_SELF_TEST : t_state_code := "000";
    constant C_STATE_STANDBY   : t_state_code := "001";
    constant C_STATE_PREVIEW   : t_state_code := "010";
    constant C_STATE_PLAY      : t_state_code := "011";
    constant C_STATE_WIN       : t_state_code := "100";
    constant C_STATE_LOSE      : t_state_code := "101";

    constant C_KEY_NONE    : std_logic_vector(3 downto 0) := x"F";
    constant C_KEY_START   : std_logic_vector(3 downto 0) := x"7";
    constant C_KEY_SELECT  : std_logic_vector(3 downto 0) := x"5";
    -- Reverse the two vertical controls to match the tested board key labels.
    constant C_KEY_UP      : std_logic_vector(3 downto 0) := x"2";
    constant C_KEY_DOWN    : std_logic_vector(3 downto 0) := x"8";
    constant C_KEY_LEFT    : std_logic_vector(3 downto 0) := x"4";
    constant C_KEY_RIGHT   : std_logic_vector(3 downto 0) := x"6";
    constant C_KEY_CONFIRM : std_logic_vector(3 downto 0) := x"9";
    constant C_KEY_ROTATE  : std_logic_vector(3 downto 0) := x"0";

    -- Bit n represents pixel (row = n / 8, column = n mod 8).
    constant C_TARGET_LEVEL1 : std_logic_vector(63 downto 0) :=
        x"00001C1C1C1C0000"; -- 3 x 4 filled rectangle
    constant C_TARGET_LEVEL2 : std_logic_vector(63 downto 0) :=
        x"00003C24243C0000"; -- 4 x 4 hollow square
    constant C_TARGET_LEVEL3_A : std_logic_vector(63 downto 0) :=
        x"0000007E7E000000"; -- 6 x 2 filled rectangle
    constant C_TARGET_LEVEL3_B : std_logic_vector(63 downto 0) :=
        x"0000183C3C180000"; -- compact cross
end package;
