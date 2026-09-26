library ieee;
use ieee.std_logic_1164.all;
use work.puzzle_game_pkg.all;

entity buzzer_ctrl_sim_top is
    port (
        clk_i           : in  std_logic;
        reset_n_i       : in  std_logic;
        ce_1ms_i        : in  std_logic;
        restart_i       : in  std_logic;
        state_i         : in  t_state_code;
        level_i         : in  std_logic_vector(1 downto 0);
        move_accepted_i : in  std_logic;
        lock_accepted_i : in  std_logic;
        buzzer_o        : out std_logic
    );
end entity;

architecture rtl of buzzer_ctrl_sim_top is
begin
    u_dut : entity work.buzzer_ctrl
        generic map (
            G_CLK_HZ => 12000
        )
        port map (
            clk_i           => clk_i,
            reset_n_i       => reset_n_i,
            ce_1ms_i        => ce_1ms_i,
            restart_i       => restart_i,
            state_i         => state_i,
            level_i         => level_i,
            move_accepted_i => move_accepted_i,
            lock_accepted_i => lock_accepted_i,
            buzzer_o        => buzzer_o
        );
end architecture;
