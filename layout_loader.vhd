library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.puzzle_game_pkg.all;

-- A free-running maximal-length LFSR chooses the target pattern and one of
-- its validated layouts when a preview begins. The choice is then held.
entity layout_loader is
    port (
        clk_i          : in  std_logic;
        reset_n_i      : in  std_logic;
        state_i        : in  t_state_code;
        level_i        : in  std_logic_vector(1 downto 0);
        layout_o       : out std_logic_vector(23 downto 0);
        orientation_o  : out std_logic_vector(7 downto 0);
        pattern_o      : out std_logic;
        layout_digit_o : out std_logic_vector(3 downto 0);
        pattern_digit_o : out std_logic_vector(3 downto 0)
    );
end entity;

architecture rtl of layout_loader is
    signal lfsr_reg         : std_logic_vector(7 downto 0);
    signal previous_state   : t_state_code;
    signal layout_index_reg : std_logic_vector(2 downto 0);
    signal pattern_reg      : std_logic;
begin
    process (clk_i, reset_n_i)
        variable feedback : std_logic;
    begin
        if reset_n_i = '0' then
            lfsr_reg         <= x"A5"; -- Nonzero seed; period is 255 clocks.
            previous_state   <= C_STATE_SELF_TEST;
            layout_index_reg <= "000";
            pattern_reg      <= '0';
        elsif rising_edge(clk_i) then
            feedback := lfsr_reg(7) xor lfsr_reg(5) xor
                        lfsr_reg(4) xor lfsr_reg(3);
            lfsr_reg <= lfsr_reg(6 downto 0) & feedback;
            previous_state <= state_i;

            if state_i = C_STATE_PREVIEW and
               previous_state /= C_STATE_PREVIEW then
                layout_index_reg <= lfsr_reg(2 downto 0) xor
                                    lfsr_reg(5 downto 3);
                pattern_reg <= lfsr_reg(7) xor lfsr_reg(2);
            end if;
        end if;
    end process;

    -- Coordinates are packed as p0_x, p0_y, p1_x, p1_y, p2_x, p2_y,
    -- p3_x, p3_y; every field is three bits.  Level 1 has no fourth piece.
    process (level_i, layout_index_reg, pattern_reg)
    begin
        orientation_o <= (others => '0');
        if level_i = "01" then
            case layout_index_reg is
                when "000" => layout_o <= x"2E8780";
                when "001" => layout_o <= x"268700";
                when "010" => layout_o <= x"2B4140";
                when "011" => layout_o <= x"AD9180";
                when "100" => layout_o <= x"4343C0";
                when "101" => layout_o <= x"671380";
                when "110" => layout_o <= x"688BC0";
                when others => layout_o <= x"0AC280";
            end case;
        elsif level_i = "10" then
            case layout_index_reg is
                when "000" => layout_o <= x"82B15C";
                when "001" => layout_o <= x"2E811A";
                when "010" => layout_o <= x"4690AC";
                when "011" => layout_o <= x"42A66C";
                when "100" => layout_o <= x"61A0F3";
                when "101" => layout_o <= x"0690F2";
                when "110" => layout_o <= x"072ADE";
                when others => layout_o <= x"263706";
            end case;
        else
            case pattern_reg & layout_index_reg(1 downto 0) is
                when "000" => layout_o <= x"1506DE"; orientation_o <= x"D2";
                when "001" => layout_o <= x"62AC5B"; orientation_o <= x"E8";
                when "010" => layout_o <= x"0F44CE"; orientation_o <= x"40";
                when "011" => layout_o <= x"0D29A3"; orientation_o <= x"88";
                when "100" => layout_o <= x"A642AD"; orientation_o <= x"DC";
                when "101" => layout_o <= x"029098"; orientation_o <= x"56";
                when "110" => layout_o <= x"CA3653"; orientation_o <= x"44";
                when others => layout_o <= x"81B24B"; orientation_o <= x"B6";
            end case;
        end if;
    end process;

    layout_digit_o <= std_logic_vector(to_unsigned(
        to_integer(unsigned(layout_index_reg(1 downto 0))) + 1, 4))
        when level_i = "11" else
        std_logic_vector(to_unsigned(
        to_integer(unsigned(layout_index_reg)) + 1, 4));
    pattern_digit_o <= x"2" when level_i = "11" and pattern_reg = '1'
                       else x"1";
    pattern_o <= pattern_reg when level_i = "11" else '0';
end architecture;
