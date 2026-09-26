library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.puzzle_game_pkg.all;

entity buzzer_ctrl is
    generic (
        -- The hardware top level keeps the 50 MHz default.  A smaller value
        -- lets the functional simulation verify tone frequencies and gaps
        -- without generating millions of clock transitions.
        G_CLK_HZ : positive := 50000000
    );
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

architecture rtl of buzzer_ctrl is
    type t_effect is (E_NONE, E_MOVE, E_LOCK, E_LEVEL, E_WIN, E_LOSE);
    constant C_MOVE_HALF : positive := G_CLK_HZ / 2000; -- 1.0 kHz
    constant C_LOCK_HALF : positive := G_CLK_HZ / 3000; -- 1.5 kHz
    constant C_WIN_HALF  : positive := G_CLK_HZ / 4000; -- 2.0 kHz
    constant C_LOSE_HALF : positive := G_CLK_HZ / 1000; -- 0.5 kHz
    signal effect_reg     : t_effect;
    signal previous_state : t_state_code;
    signal elapsed_ms     : integer range 0 to 599;
    signal half_count     : integer range 0 to C_LOSE_HALF - 1;
    signal half_limit     : integer range 1 to C_LOSE_HALF;
    signal tone_enabled   : std_logic;
    signal tone_reg       : std_logic;
begin
    assert G_CLK_HZ >= 4000
        report "G_CLK_HZ is too low for the buzzer tone divider"
        severity failure;

    -- Output frequency = G_CLK_HZ / (2 * half_limit).
    -- Silence gaps make the five events distinguishable without storing music.
    process (effect_reg, elapsed_ms)
    begin
        tone_enabled <= '0';
        half_limit <= C_MOVE_HALF;
        case effect_reg is
            when E_MOVE =>
                tone_enabled <= '1';
            when E_LOCK =>
                half_limit <= C_LOCK_HALF;
                if elapsed_ms < 80 or elapsed_ms >= 120 then
                    tone_enabled <= '1';
                end if;
            when E_LEVEL =>
                half_limit <= C_LOCK_HALF;
                if elapsed_ms < 120 or elapsed_ms >= 170 then
                    tone_enabled <= '1';
                end if;
            when E_WIN =>
                half_limit <= C_WIN_HALF;
                if elapsed_ms < 100 or
                   (elapsed_ms >= 150 and elapsed_ms < 250) or
                   elapsed_ms >= 300 then
                    tone_enabled <= '1';
                end if;
            when E_LOSE =>
                half_limit <= C_LOSE_HALF;
                if elapsed_ms < 250 or elapsed_ms >= 350 then
                    tone_enabled <= '1';
                end if;
            when others =>
                null;
        end case;
    end process;

    process (clk_i, reset_n_i)
    begin
        if reset_n_i = '0' then
            effect_reg <= E_NONE;
            previous_state <= C_STATE_SELF_TEST;
            elapsed_ms <= 0;
            half_count <= 0;
            tone_reg <= '0';
        elsif rising_edge(clk_i) then
            previous_state <= state_i;

            if restart_i = '1' then
                effect_reg <= E_NONE;
                elapsed_ms <= 0;
            elsif state_i = C_STATE_WIN and previous_state /= C_STATE_WIN then
                effect_reg <= E_WIN;
                elapsed_ms <= 0;
            elsif state_i = C_STATE_LOSE and previous_state /= C_STATE_LOSE then
                effect_reg <= E_LOSE;
                elapsed_ms <= 0;
            elsif state_i = C_STATE_PREVIEW and
                  previous_state = C_STATE_PLAY and level_i /= "01" then
                effect_reg <= E_LEVEL;
                elapsed_ms <= 0;
            elsif lock_accepted_i = '1' and state_i = C_STATE_PLAY then
                effect_reg <= E_LOCK;
                elapsed_ms <= 0;
            elsif move_accepted_i = '1' and state_i = C_STATE_PLAY and
                  (effect_reg = E_NONE or effect_reg = E_MOVE) then
                effect_reg <= E_MOVE;
                elapsed_ms <= 0;
            elsif ce_1ms_i = '1' then
                case effect_reg is
                    when E_MOVE =>
                        if elapsed_ms = 39 then effect_reg <= E_NONE;
                        else elapsed_ms <= elapsed_ms + 1;
                        end if;
                    when E_LOCK =>
                        if elapsed_ms = 199 then effect_reg <= E_NONE;
                        else elapsed_ms <= elapsed_ms + 1;
                        end if;
                    when E_LEVEL =>
                        if elapsed_ms = 289 then effect_reg <= E_NONE;
                        else elapsed_ms <= elapsed_ms + 1;
                        end if;
                    when E_WIN =>
                        if elapsed_ms = 499 then effect_reg <= E_NONE;
                        else elapsed_ms <= elapsed_ms + 1;
                        end if;
                    when E_LOSE =>
                        if elapsed_ms = 599 then effect_reg <= E_NONE;
                        else elapsed_ms <= elapsed_ms + 1;
                        end if;
                    when others =>
                        null;
                end case;
            end if;

            if tone_enabled = '0' then
                half_count <= 0;
                tone_reg <= '0';
            elsif half_count >= half_limit - 1 then
                half_count <= 0;
                tone_reg <= not tone_reg;
            else
                half_count <= half_count + 1;
            end if;
        end if;
    end process;

    buzzer_o <= tone_reg when tone_enabled = '1' else '0';
end architecture;
