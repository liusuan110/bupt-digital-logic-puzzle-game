library ieee;
use ieee.std_logic_1164.all;

entity seg_driver is
    port (
        clk_i       : in  std_logic;
        reset_n_i   : in  std_logic;
        ce_scan_i   : in  std_logic;
        digits_i    : in  std_logic_vector(31 downto 0);
        segments_o  : out std_logic_vector(7 downto 0);
        cathodes_o  : out std_logic_vector(7 downto 0)
    );
end entity;

architecture rtl of seg_driver is
    signal digit_index : integer range 0 to 7;
    signal digit_code  : std_logic_vector(3 downto 0);

    function encode_digit(code : std_logic_vector(3 downto 0))
        return std_logic_vector is
        variable result : std_logic_vector(7 downto 0);
    begin
        -- result(0..6) = a..g, result(7) = decimal point.
        case code is
            when x"0" => result := x"3F";
            when x"1" => result := x"06";
            when x"2" => result := x"5B";
            when x"3" => result := x"4F";
            when x"4" => result := x"66";
            when x"5" => result := x"6D";
            when x"6" => result := x"7D";
            when x"7" => result := x"07";
            when x"8" => result := x"7F";
            when x"9" => result := x"6F";
            when x"A" => result := x"40"; -- dash
            when others => result := x"00"; -- blank
        end case;
        return result;
    end function;
begin
    process (clk_i, reset_n_i)
    begin
        if reset_n_i = '0' then
            digit_index <= 0;
        elsif rising_edge(clk_i) then
            if ce_scan_i = '1' then
                if digit_index = 7 then
                    digit_index <= 0;
                else
                    digit_index <= digit_index + 1;
                end if;
            end if;
        end if;
    end process;

    process (digit_index, digits_i)
        variable cats : std_logic_vector(7 downto 0);
    begin
        case digit_index is
            when 0 => digit_code <= digits_i(3 downto 0);
            when 1 => digit_code <= digits_i(7 downto 4);
            when 2 => digit_code <= digits_i(11 downto 8);
            when 3 => digit_code <= digits_i(15 downto 12);
            when 4 => digit_code <= digits_i(19 downto 16);
            when 5 => digit_code <= digits_i(23 downto 20);
            when 6 => digit_code <= digits_i(27 downto 24);
            when others => digit_code <= digits_i(31 downto 28);
        end case;

        cats := (others => '1');
        cats(digit_index) := '0';
        cathodes_o <= cats;
    end process;

    segments_o <= encode_digit(digit_code);
end architecture;

