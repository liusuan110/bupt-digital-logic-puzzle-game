library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

entity matrix_driver is
    port (
        clk_i         : in  std_logic;
        reset_n_i     : in  std_logic;
        ce_scan_i     : in  std_logic;
        use_row_data_i : in std_logic;
        red_frame_i   : in  std_logic_vector(63 downto 0);
        green_frame_i : in  std_logic_vector(63 downto 0);
        row_red_i     : in  std_logic_vector(7 downto 0);
        row_green_i   : in  std_logic_vector(7 downto 0);
        scan_row_o    : out std_logic_vector(2 downto 0);
        row_o         : out std_logic_vector(7 downto 0);
        col_r_o       : out std_logic_vector(7 downto 0);
        col_g_o       : out std_logic_vector(7 downto 0)
    );
end entity;

architecture rtl of matrix_driver is
    signal row_index : integer range 0 to 7;
begin
    process (clk_i, reset_n_i)
    begin
        if reset_n_i = '0' then
            row_index <= 0;
        elsif rising_edge(clk_i) then
            if ce_scan_i = '1' then
                if row_index = 7 then
                    row_index <= 0;
                else
                    row_index <= row_index + 1;
                end if;
            end if;
        end if;
    end process;

    process (row_index, use_row_data_i, red_frame_i, green_frame_i,
             row_red_i, row_green_i)
        variable row_select : std_logic_vector(7 downto 0);
        variable red_cols   : std_logic_vector(7 downto 0);
        variable green_cols : std_logic_vector(7 downto 0);
    begin
        row_select := (others => '1');
        row_select(row_index) := '0';

        if use_row_data_i = '1' then
            red_cols   := row_red_i;
            green_cols := row_green_i;
        else
            for column_index in 0 to 7 loop
                red_cols(column_index) :=
                    red_frame_i(row_index * 8 + column_index);
                green_cols(column_index) :=
                    green_frame_i(row_index * 8 + column_index);
            end loop;
        end if;

        row_o   <= row_select;
        col_r_o <= red_cols;
        col_g_o <= green_cols;
    end process;

    scan_row_o <= std_logic_vector(to_unsigned(row_index, 3));
end architecture;
