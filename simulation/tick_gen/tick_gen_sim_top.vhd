library ieee;
use ieee.std_logic_1164.all;

entity tick_gen_sim_top is
    port (
        clk_i : in std_logic;
        reset_n_i : in std_logic;
        ce500_2000_o, ce1ms_2000_o, ce1s_2000_o, blink_2000_o : out std_logic;
        ce500_4000_o, ce1ms_4000_o, ce1s_4000_o, blink_4000_o : out std_logic;
        ce500_6000_o, ce1ms_6000_o, ce1s_6000_o, blink_6000_o : out std_logic;
        ce500_4001_o, ce1ms_4001_o, ce1s_4001_o, blink_4001_o : out std_logic
    );
end entity;

architecture test of tick_gen_sim_top is
begin
    u_minimum : entity work.tick_gen
        generic map (G_CLK_HZ => 2000)
        port map (clk_i, reset_n_i,
                  ce500_2000_o, ce1ms_2000_o, ce1s_2000_o, blink_2000_o);
    u_shared : entity work.tick_gen
        generic map (G_CLK_HZ => 4000)
        port map (clk_i, reset_n_i,
                  ce500_4000_o, ce1ms_4000_o, ce1s_4000_o, blink_4000_o);
    u_shared_odd_divisor : entity work.tick_gen
        generic map (G_CLK_HZ => 6000)
        port map (clk_i, reset_n_i,
                  ce500_6000_o, ce1ms_6000_o, ce1s_6000_o, blink_6000_o);
    u_independently_rounded : entity work.tick_gen
        generic map (G_CLK_HZ => 4001)
        port map (clk_i, reset_n_i,
                  ce500_4001_o, ce1ms_4001_o, ce1s_4001_o, blink_4001_o);
end architecture;
