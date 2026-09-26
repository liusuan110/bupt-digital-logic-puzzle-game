library ieee;
use ieee.std_logic_1164.all;

entity keypad_ctrl is
    generic (
        G_DEBOUNCE_FRAMES : positive := 5
    );
    port (
        clk_i       : in  std_logic;
        reset_n_i   : in  std_logic;
        ce_scan_i   : in  std_logic;
        kb_row_i    : in  std_logic_vector(3 downto 0);
        kb_col_o    : out std_logic_vector(3 downto 0);
        key_valid_o : out std_logic;
        key_code_o  : out std_logic_vector(3 downto 0)
    );
end entity;

architecture rtl of keypad_ctrl is
    signal scan_col        : integer range 0 to 3;
    signal frame_pressed   : std_logic;
    signal frame_code      : std_logic_vector(3 downto 0);
    signal debounce_code   : std_logic_vector(3 downto 0);
    signal held            : std_logic;
    signal press_count     : integer range 0 to G_DEBOUNCE_FRAMES;
    signal release_count   : integer range 0 to G_DEBOUNCE_FRAMES;
    signal row_meta        : std_logic_vector(3 downto 0);
    signal row_sync        : std_logic_vector(3 downto 0);

    function decode_key(
        column_index : integer;
        rows         : std_logic_vector(3 downto 0)
    ) return std_logic_vector is
        variable result : std_logic_vector(3 downto 0) := x"F";
    begin
        -- Board rows run bottom-to-top as ROW0..ROW3.
        if rows(3) = '0' then
            case column_index is
                when 0 => result := x"7";
                when 1 => result := x"8";
                when 2 => result := x"9";
                when others => result := x"A";
            end case;
        elsif rows(2) = '0' then
            case column_index is
                when 0 => result := x"4";
                when 1 => result := x"5";
                when 2 => result := x"6";
                when others => result := x"B";
            end case;
        elsif rows(1) = '0' then
            case column_index is
                when 0 => result := x"1";
                when 1 => result := x"2";
                when 2 => result := x"3";
                when others => result := x"C";
            end case;
        elsif rows(0) = '0' then
            case column_index is
                when 1 => result := x"0";
                when 3 => result := x"D";
                when others => result := x"E";
            end case;
        end if;
        return result;
    end function;
begin
    process (scan_col)
    begin
        kb_col_o <= (others => '1');
        kb_col_o(scan_col) <= '0';
    end process;

    process (clk_i, reset_n_i)
    begin
        if reset_n_i = '0' then
            row_meta <= (others => '1');
            row_sync <= (others => '1');
        elsif rising_edge(clk_i) then
            row_meta <= kb_row_i;
            row_sync <= row_meta;
        end if;
    end process;

    process (clk_i, reset_n_i)
        variable v_pressed : std_logic;
        variable v_code    : std_logic_vector(3 downto 0);
    begin
        if reset_n_i = '0' then
            scan_col       <= 0;
            frame_pressed  <= '0';
            frame_code     <= x"F";
            debounce_code  <= x"F";
            held           <= '0';
            press_count    <= 0;
            release_count  <= 0;
            key_valid_o    <= '0';
            key_code_o     <= x"F";
        elsif rising_edge(clk_i) then
            key_valid_o <= '0';

            if ce_scan_i = '1' then
                v_pressed := frame_pressed;
                v_code    := frame_code;

                if row_sync /= "1111" then
                    v_pressed := '1';
                    v_code    := decode_key(scan_col, row_sync);
                end if;

                if scan_col = 3 then
                    scan_col      <= 0;
                    frame_pressed <= '0';
                    frame_code    <= x"F";

                    if v_pressed = '1' and v_code /= x"F" then
                        release_count <= 0;
                        if v_code = debounce_code then
                            if press_count < G_DEBOUNCE_FRAMES then
                                press_count <= press_count + 1;
                            end if;
                            if press_count = G_DEBOUNCE_FRAMES - 1 and held = '0' then
                                key_valid_o <= '1';
                                key_code_o  <= v_code;
                                held        <= '1';
                            end if;
                        else
                            debounce_code <= v_code;
                            press_count   <= 1;
                        end if;
                    else
                        press_count <= 0;
                        if release_count = G_DEBOUNCE_FRAMES - 1 then
                            release_count <= G_DEBOUNCE_FRAMES;
                            held          <= '0';
                        elsif release_count < G_DEBOUNCE_FRAMES then
                            release_count <= release_count + 1;
                        end if;
                    end if;
                else
                    scan_col       <= scan_col + 1;
                    frame_pressed  <= v_pressed;
                    frame_code     <= v_code;
                end if;
            end if;
        end if;
    end process;
end architecture;
