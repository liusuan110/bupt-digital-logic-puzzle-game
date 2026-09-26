library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.puzzle_game_pkg.all;

entity score_ctrl is
    port (
        clk_i             : in  std_logic;
        reset_n_i         : in  std_logic;
        restart_i         : in  std_logic;
        state_i           : in  t_state_code;
        ce_1s_i           : in  std_logic;
        level_complete_i  : in  std_logic;
        move_accepted_i   : in  std_logic;
        steps_tens_o      : out std_logic_vector(3 downto 0);
        steps_ones_o      : out std_logic_vector(3 downto 0);
        score_tens_o      : out std_logic_vector(3 downto 0);
        score_ones_o      : out std_logic_vector(3 downto 0)
    );
end entity;

architecture rtl of score_ctrl is
    signal steps_tens : unsigned(3 downto 0);
    signal steps_ones : unsigned(3 downto 0);
    signal score_tens : unsigned(3 downto 0);
    signal score_ones : unsigned(3 downto 0);

    procedure decrement_score(
        variable tens : inout unsigned(3 downto 0);
        variable ones : inout unsigned(3 downto 0)
    ) is
    begin
        if tens /= 0 or ones /= 0 then
            if ones = 0 then
                tens := tens - 1;
                ones := to_unsigned(9, 4);
            else
                ones := ones - 1;
            end if;
        end if;
    end procedure;
begin
    process (clk_i, reset_n_i)
        variable next_score_tens : unsigned(3 downto 0);
        variable next_score_ones : unsigned(3 downto 0);
    begin
        if reset_n_i = '0' then
            steps_tens <= to_unsigned(0, 4);
            steps_ones <= to_unsigned(0, 4);
            score_tens <= to_unsigned(9, 4);
            score_ones <= to_unsigned(9, 4);
        elsif rising_edge(clk_i) then
            -- START is allowed from preview, play, win and lose.  Reset here
            -- rather than on a state edge, since START may re-enter preview.
            if restart_i = '1' then
                steps_tens <= to_unsigned(0, 4);
                steps_ones <= to_unsigned(0, 4);
                score_tens <= to_unsigned(9, 4);
                score_ones <= to_unsigned(9, 4);
            elsif state_i = C_STATE_PLAY then
                next_score_tens := score_tens;
                next_score_ones := score_ones;

                if move_accepted_i = '1' then
                    -- Only a committed, collision-free move counts.
                    if steps_tens /= 9 or steps_ones /= 9 then
                        if steps_ones = 9 then
                            steps_tens <= steps_tens + 1;
                            steps_ones <= to_unsigned(0, 4);
                        else
                            steps_ones <= steps_ones + 1;
                        end if;
                    end if;
                    decrement_score(next_score_tens, next_score_ones);
                end if;

                -- Both penalties apply when a move lands on a second tick.
                -- Completion takes priority over the timer in game_ctrl.
                if ce_1s_i = '1' and level_complete_i = '0' then
                    decrement_score(next_score_tens, next_score_ones);
                end if;
                score_tens <= next_score_tens;
                score_ones <= next_score_ones;
            end if;
        end if;
    end process;

    steps_tens_o <= std_logic_vector(steps_tens);
    steps_ones_o <= std_logic_vector(steps_ones);
    score_tens_o <= std_logic_vector(score_tens);
    score_ones_o <= std_logic_vector(score_ones);
end architecture;
