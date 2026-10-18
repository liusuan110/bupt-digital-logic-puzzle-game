library ieee;
use ieee.std_logic_1164.all;
use work.puzzle_game_pkg.all;

-- One clock period per logical second keeps the historical short baseline
-- useful.  The phase/restart regression separately uses G_CLK_HZ = 100.
entity game_ctrl_sim_top is
    port (
        clk_i            : in std_logic;
        reset_n_i        : in std_logic;
        ce_1s_i          : in std_logic;
        key_valid_i      : in std_logic;
        key_code_i       : in std_logic_vector(3 downto 0);
        level_complete_i : in std_logic;
        level_failed_i   : in std_logic;
        state_o          : out t_state_code;
        level_o          : out std_logic_vector(1 downto 0);
        time_tens_o      : out std_logic_vector(3 downto 0);
        time_ones_o      : out std_logic_vector(3 downto 0);
        ce_game_1s_o     : out std_logic
    );
end entity;

architecture rtl of game_ctrl_sim_top is
begin
    u_dut : entity work.game_ctrl
        generic map (G_CLK_HZ => 1)
        port map (
            clk_i => clk_i, reset_n_i => reset_n_i, ce_1s_i => ce_1s_i,
            key_valid_i => key_valid_i, key_code_i => key_code_i,
            level_complete_i => level_complete_i,
            level_failed_i => level_failed_i,
            state_o => state_o, level_o => level_o,
            time_tens_o => time_tens_o, time_ones_o => time_ones_o,
            ce_game_1s_o => ce_game_1s_o
        );
end architecture;
