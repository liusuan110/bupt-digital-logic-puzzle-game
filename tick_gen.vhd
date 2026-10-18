library ieee;
use ieee.std_logic_1164.all;

entity tick_gen is
    generic (
        G_CLK_HZ : positive := 50000000
    );
    port (
        clk_i       : in  std_logic;
        reset_n_i   : in  std_logic;
        ce_500us_o  : out std_logic;
        ce_1ms_o    : out std_logic;
        ce_1s_o     : out std_logic;
        blink_2hz_o : out std_logic
    );
end entity;

architecture rtl of tick_gen is
    constant C_500US_COUNT : positive := G_CLK_HZ / 2000;
    constant C_1MS_COUNT   : positive := G_CLK_HZ / 1000;
    constant C_250MS_COUNT : positive := G_CLK_HZ / 4;
    constant C_1S_COUNT    : positive := G_CLK_HZ;
begin
    -- For the 50 MHz board clock all periods are integral multiples of
    -- 500 us. Share the clock divider instead of using four wide counters.
    -- The higher counters advance on the divider terminal count itself,
    -- so all outputs retain their original first-pulse clock cycle.
    g_shared_divider : if G_CLK_HZ mod 2000 = 0 generate
        signal count_500us : integer range 0 to C_500US_COUNT - 1;
        signal count_250ms : integer range 0 to 499;
        signal count_quarter : integer range 0 to 3;
        signal blink_reg : std_logic;
    begin
        process (clk_i, reset_n_i)
        begin
            if reset_n_i = '0' then
                count_500us <= 0;
                count_250ms <= 0;
                count_quarter <= 0;
                ce_500us_o <= '0';
                ce_1ms_o <= '0';
                ce_1s_o <= '0';
                blink_reg <= '0';
            elsif rising_edge(clk_i) then
                ce_500us_o <= '0';
                ce_1ms_o <= '0';
                ce_1s_o <= '0';

                if count_500us = C_500US_COUNT - 1 then
                    count_500us <= 0;
                    ce_500us_o <= '1';
                    if count_250ms mod 2 = 1 then
                        ce_1ms_o <= '1';
                    end if;

                    if count_250ms = 499 then
                        count_250ms <= 0;
                        blink_reg <= not blink_reg;
                        if count_quarter = 3 then
                            count_quarter <= 0;
                            ce_1s_o <= '1';
                        else
                            count_quarter <= count_quarter + 1;
                        end if;
                    else
                        count_250ms <= count_250ms + 1;
                    end if;
                else
                    count_500us <= count_500us + 1;
                end if;
            end if;
        end process;
        blink_2hz_o <= blink_reg;
    end generate;

    -- Retain the independently rounded periods for other generic clock
    -- frequencies; cascading truncated 500 us periods would change them.
    g_independent_dividers : if G_CLK_HZ mod 2000 /= 0 generate
        signal count_500us : integer range 0 to C_500US_COUNT - 1;
        signal count_1ms : integer range 0 to C_1MS_COUNT - 1;
        signal count_250ms : integer range 0 to C_250MS_COUNT - 1;
        signal count_1s : integer range 0 to C_1S_COUNT - 1;
        signal blink_reg : std_logic;
    begin
        process (clk_i, reset_n_i)
        begin
            if reset_n_i = '0' then
                count_500us <= 0;
                count_1ms <= 0;
                count_250ms <= 0;
                count_1s <= 0;
                ce_500us_o <= '0';
                ce_1ms_o <= '0';
                ce_1s_o <= '0';
                blink_reg <= '0';
            elsif rising_edge(clk_i) then
                ce_500us_o <= '0';
                ce_1ms_o <= '0';
                ce_1s_o <= '0';

                if count_500us = C_500US_COUNT - 1 then
                    count_500us <= 0;
                    ce_500us_o <= '1';
                else
                    count_500us <= count_500us + 1;
                end if;
                if count_1ms = C_1MS_COUNT - 1 then
                    count_1ms <= 0;
                    ce_1ms_o <= '1';
                else
                    count_1ms <= count_1ms + 1;
                end if;
                if count_250ms = C_250MS_COUNT - 1 then
                    count_250ms <= 0;
                    blink_reg <= not blink_reg;
                else
                    count_250ms <= count_250ms + 1;
                end if;
                if count_1s = C_1S_COUNT - 1 then
                    count_1s <= 0;
                    ce_1s_o <= '1';
                else
                    count_1s <= count_1s + 1;
                end if;
            end if;
        end process;
        blink_2hz_o <= blink_reg;
    end generate;
end architecture;

