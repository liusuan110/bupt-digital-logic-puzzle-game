library ieee;
use ieee.std_logic_1164.all;
use work.puzzle_game_pkg.all;

entity puzzle_game_top is
    port (
        clk_i          : in  std_logic;
        sw7_i          : in  std_logic;
        kb_row_i       : in  std_logic_vector(3 downto 0);
        kb_col_o       : out std_logic_vector(3 downto 0);
        matrix_row_o   : out std_logic_vector(7 downto 0);
        matrix_col_r_o : out std_logic_vector(7 downto 0);
        matrix_col_g_o : out std_logic_vector(7 downto 0);
        seg_o          : out std_logic_vector(7 downto 0);
        cat_o          : out std_logic_vector(7 downto 0);
        buzzer_o       : out std_logic
    );
end entity;

architecture rtl of puzzle_game_top is
    constant C_WIN_GREEN : std_logic_vector(63 downto 0) :=
        x"003C4299A581423C";
    constant C_LOSE_RED : std_logic_vector(63 downto 0) :=
        x"8142241818244281";

    signal ce_500us       : std_logic;
    signal ce_1ms         : std_logic;
    signal ce_1s          : std_logic;
    signal blink_2hz      : std_logic;
    signal key_valid      : std_logic;
    signal key_code       : std_logic_vector(3 downto 0);
    signal state          : t_state_code;
    signal level          : std_logic_vector(1 downto 0);
    signal time_tens      : std_logic_vector(3 downto 0);
    signal time_ones      : std_logic_vector(3 downto 0);
    signal digits         : std_logic_vector(31 downto 0);
    signal red_frame      : std_logic_vector(63 downto 0);
    signal green_frame    : std_logic_vector(63 downto 0);
    signal kb_col_int     : std_logic_vector(3 downto 0);
    signal matrix_row_int : std_logic_vector(7 downto 0);
    signal matrix_red_int : std_logic_vector(7 downto 0);
    signal matrix_grn_int : std_logic_vector(7 downto 0);
    signal seg_int        : std_logic_vector(7 downto 0);
    signal cat_int        : std_logic_vector(7 downto 0);
    signal piece_red_row   : std_logic_vector(7 downto 0);
    signal piece_grn_row   : std_logic_vector(7 downto 0);
    signal matrix_scan_row : std_logic_vector(2 downto 0);
    signal selected_digit  : std_logic_vector(3 downto 0);
    signal level_complete  : std_logic;
    signal piece_mode      : std_logic;
begin
    u_tick_gen : entity work.tick_gen
        generic map (
            G_CLK_HZ => 50000000
        )
        port map (
            clk_i       => clk_i,
            reset_n_i   => sw7_i,
            ce_500us_o  => ce_500us,
            ce_1ms_o    => ce_1ms,
            ce_1s_o     => ce_1s,
            blink_2hz_o => blink_2hz
        );

    u_keypad : entity work.keypad_ctrl
        port map (
            clk_i       => clk_i,
            reset_n_i   => sw7_i,
            ce_scan_i   => ce_1ms,
            kb_row_i    => kb_row_i,
            kb_col_o    => kb_col_int,
            key_valid_o => key_valid,
            key_code_o  => key_code
        );

    u_game_ctrl : entity work.game_ctrl
        port map (
            clk_i            => clk_i,
            reset_n_i        => sw7_i,
            ce_1s_i          => ce_1s,
            key_valid_i      => key_valid,
            key_code_i       => key_code,
            level_complete_i => level_complete,
            level_failed_i   => '0',
            state_o          => state,
            level_o          => level,
            time_tens_o      => time_tens,
            time_ones_o      => time_ones
        );

    u_piece_core : entity work.piece_core
        port map (
            clk_i            => clk_i,
            reset_n_i        => sw7_i,
            state_i          => state,
            level_i          => level,
            key_valid_i      => key_valid,
            key_code_i       => key_code,
            scan_row_i       => matrix_scan_row,
            red_row_o        => piece_red_row,
            green_row_o      => piece_grn_row,
            selected_digit_o => selected_digit,
            level_complete_o => level_complete
        );

    u_matrix : entity work.matrix_driver
        port map (
            clk_i         => clk_i,
            reset_n_i     => sw7_i,
            ce_scan_i     => ce_500us,
            use_row_data_i => piece_mode,
            red_frame_i   => red_frame,
            green_frame_i => green_frame,
            row_red_i     => piece_red_row,
            row_green_i   => piece_grn_row,
            scan_row_o    => matrix_scan_row,
            row_o         => matrix_row_int,
            col_r_o       => matrix_red_int,
            col_g_o       => matrix_grn_int
        );

    u_segments : entity work.seg_driver
        port map (
            clk_i      => clk_i,
            reset_n_i  => sw7_i,
            ce_scan_i  => ce_500us,
            digits_i   => digits,
            segments_o => seg_int,
            cathodes_o => cat_int
        );

    piece_mode <= '1' when state = C_STATE_PLAY else '0';

    process (state, level, time_tens, time_ones, blink_2hz,
             selected_digit)
    begin
        digits     <= (others => '1'); -- x"F" means blank in every digit.
        red_frame  <= (others => '0');
        green_frame <= (others => '0');

        case state is
            when C_STATE_SELF_TEST =>
                if blink_2hz = '1' then
                    digits      <= x"88888888";
                    red_frame   <= (others => '1');
                    green_frame <= (others => '1');
                end if;

            when C_STATE_STANDBY =>
                digits(31 downto 28) <= x"5"; -- DISP7
                digits(3 downto 0)   <= x"1"; -- DISP0

            when C_STATE_PREVIEW =>
                digits(31 downto 28) <= time_ones;
                digits(3 downto 0)   <= "00" & level;
                if level = "01" then
                    red_frame <= C_TARGET_LEVEL1;
                else
                    red_frame <= C_TARGET_LEVEL2;
                end if;

            when C_STATE_PLAY =>
                digits(31 downto 28) <= selected_digit; -- Selected piece 1..4
                digits(19 downto 16) <= time_tens; -- DISP4
                digits(15 downto 12) <= time_ones; -- DISP3
                digits(3 downto 0)   <= "00" & level;

            when C_STATE_WIN =>
                green_frame <= C_WIN_GREEN;

            when C_STATE_LOSE =>
                red_frame <= C_LOSE_RED;

            when others =>
                null;
        end case;
    end process;

    -- Immediate output blanking when SW7 is off.
    kb_col_o       <= kb_col_int     when sw7_i = '1' else (others => '1');
    matrix_row_o   <= matrix_row_int when sw7_i = '1' else (others => '1');
    matrix_col_r_o <= matrix_red_int when sw7_i = '1' else (others => '0');
    matrix_col_g_o <= matrix_grn_int when sw7_i = '1' else (others => '0');
    seg_o          <= seg_int        when sw7_i = '1' else (others => '0');
    cat_o          <= cat_int        when sw7_i = '1' else (others => '1');
    buzzer_o       <= '0'; -- Reserved for the sound enhancement.
end architecture;
