library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.puzzle_game_pkg.all;

entity game_ctrl is
    generic (
        G_CLK_HZ : positive := 50000000
    );
    port (
        clk_i            : in  std_logic;
        reset_n_i        : in  std_logic;
        ce_1s_i          : in  std_logic;
        key_valid_i      : in  std_logic;
        key_code_i       : in  std_logic_vector(3 downto 0);
        level_complete_i : in  std_logic;
        level_failed_i   : in  std_logic;
        state_o          : out t_state_code;
        level_o          : out std_logic_vector(1 downto 0);
        time_tens_o      : out std_logic_vector(3 downto 0);
        time_ones_o      : out std_logic_vector(3 downto 0);
        ce_game_1s_o     : out std_logic
    );
end entity;

architecture rtl of game_ctrl is
    signal state_reg        : t_state_code;
    signal level_reg        : std_logic_vector(1 downto 0);
    signal selftest_seconds : integer range 0 to 1;
    signal time_tens        : unsigned(3 downto 0);
    signal time_ones        : unsigned(3 downto 0);
    -- Reload on every preview entry, rather than sharing the free-running
    -- self-test tick.  A START at any clock phase therefore gets five full
    -- seconds, and the following PLAY interval has the same exact timebase.
    signal second_phase     : integer range 0 to G_CLK_HZ - 1;
    signal game_second_tick : std_logic;

    procedure decrement_bcd(
        signal tens : inout unsigned(3 downto 0);
        signal ones : inout unsigned(3 downto 0)
    ) is
    begin
        if ones = 0 then
            if tens /= 0 then
                tens <= tens - 1;
                ones <= to_unsigned(9, 4);
            end if;
        else
            ones <= ones - 1;
        end if;
    end procedure;
begin
    -- This is a clock enable, not a generated clock.  Both game_ctrl and
    -- score_ctrl sample it on the same rising edge, including the last
    -- second before timeout.  START/completion keep their existing priority.
    game_second_tick <= '1' when second_phase = 0 and
        (state_reg = C_STATE_PREVIEW or state_reg = C_STATE_PLAY) else '0';
    ce_game_1s_o <= game_second_tick;

    process (clk_i, reset_n_i)
    begin
        if reset_n_i = '0' then
            second_phase <= G_CLK_HZ - 1;
        elsif rising_edge(clk_i) then
            if (key_valid_i = '1' and key_code_i = C_KEY_START and
                state_reg /= C_STATE_SELF_TEST) or
               (state_reg = C_STATE_PLAY and
                (level_complete_i = '1' or level_failed_i = '1')) or
               (state_reg /= C_STATE_PREVIEW and state_reg /= C_STATE_PLAY) then
                second_phase <= G_CLK_HZ - 1;
            elsif second_phase = 0 then
                second_phase <= G_CLK_HZ - 1;
            else
                second_phase <= second_phase - 1;
            end if;
        end if;
    end process;

    process (clk_i, reset_n_i)
    begin
        if reset_n_i = '0' then
            state_reg        <= C_STATE_SELF_TEST;
            level_reg        <= "01";
            selftest_seconds <= 0;
            time_tens        <= (others => '0');
            time_ones        <= (others => '0');
        elsif rising_edge(clk_i) then
            -- The START key restarts a game from every state except self-test.
            if key_valid_i = '1' and key_code_i = C_KEY_START and
               state_reg /= C_STATE_SELF_TEST then
                state_reg <= C_STATE_PREVIEW;
                level_reg <= "01";
                time_tens <= to_unsigned(0, 4);
                time_ones <= to_unsigned(5, 4);
            else
                case state_reg is
                    when C_STATE_SELF_TEST =>
                        if ce_1s_i = '1' then
                            if selftest_seconds = 1 then
                                state_reg        <= C_STATE_STANDBY;
                                selftest_seconds <= 0;
                            else
                                selftest_seconds <= selftest_seconds + 1;
                            end if;
                        end if;

                    when C_STATE_STANDBY =>
                        null;

                    when C_STATE_PREVIEW =>
                        if game_second_tick = '1' then
                            if time_tens = 0 and time_ones = 1 then
                                state_reg <= C_STATE_PLAY;
                                if level_reg = "01" then
                                    time_tens <= to_unsigned(3, 4);
                                elsif level_reg = "10" then
                                    time_tens <= to_unsigned(4, 4);
                                else
                                    time_tens <= to_unsigned(5, 4);
                                end if;
                                time_ones <= to_unsigned(0, 4);
                            else
                                decrement_bcd(time_tens, time_ones);
                            end if;
                        end if;

                    when C_STATE_PLAY =>
                        if level_complete_i = '1' then
                            if level_reg = "01" then
                                level_reg <= "10";
                                state_reg <= C_STATE_PREVIEW;
                                time_tens <= to_unsigned(0, 4);
                                time_ones <= to_unsigned(5, 4);
                            elsif level_reg = "10" then
                                level_reg <= "11";
                                state_reg <= C_STATE_PREVIEW;
                                time_tens <= to_unsigned(0, 4);
                                time_ones <= to_unsigned(5, 4);
                            else
                                state_reg <= C_STATE_WIN;
                            end if;
                        elsif level_failed_i = '1' then
                            state_reg <= C_STATE_LOSE;
                        elsif game_second_tick = '1' then
                            if time_tens = 0 and time_ones = 1 then
                                time_ones <= to_unsigned(0, 4);
                                state_reg <= C_STATE_LOSE;
                            else
                                decrement_bcd(time_tens, time_ones);
                            end if;
                        end if;

                    when C_STATE_WIN =>
                        null;

                    when C_STATE_LOSE =>
                        null;

                    when others =>
                        state_reg <= C_STATE_STANDBY;
                end case;
            end if;
        end if;
    end process;

    state_o     <= state_reg;
    level_o     <= level_reg;
    time_tens_o <= std_logic_vector(time_tens);
    time_ones_o <= std_logic_vector(time_ones);
end architecture;
