library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.puzzle_game_pkg.all;

entity piece_core is
    port (
        clk_i             : in  std_logic;
        reset_n_i         : in  std_logic;
        state_i           : in  t_state_code;
        level_i           : in  std_logic_vector(1 downto 0);
        key_valid_i       : in  std_logic;
        key_code_i        : in  std_logic_vector(3 downto 0);
        scan_row_i        : in  std_logic_vector(2 downto 0);
        red_row_o         : out std_logic_vector(7 downto 0);
        green_row_o       : out std_logic_vector(7 downto 0);
        selected_digit_o  : out std_logic_vector(3 downto 0);
        level_complete_o  : out std_logic
    );
end entity;

architecture rtl of piece_core is
    signal previous_state : t_state_code;
    signal selected_reg   : integer range 0 to 3;
    signal locked_reg     : std_logic_vector(3 downto 0);
    signal complete_reg   : std_logic;

    signal p0_x : integer range 0 to 7;
    signal p0_y : integer range 0 to 7;
    signal p1_x : integer range 0 to 7;
    signal p1_y : integer range 0 to 7;
    signal p2_x : integer range 0 to 7;
    signal p2_y : integer range 0 to 7;
    signal p3_x : integer range 0 to 7;
    signal p3_y : integer range 0 to 7;

    -- Movement is split into three very short clocked stages.  Key events are
    -- milliseconds apart, so the two extra 50 MHz cycles are invisible to the
    -- player while avoiding one long select/move/collision/register path.
    signal move_pending_reg   : std_logic;
    signal move_piece_reg     : integer range 0 to 3;
    signal move_x_reg         : integer range 0 to 7;
    signal move_y_reg         : integer range 0 to 7;
    signal commit_pending_reg : std_logic;
    signal commit_allowed_reg : std_logic;
    signal commit_piece_reg   : integer range 0 to 3;
    signal commit_x_reg       : integer range 0 to 7;
    signal commit_y_reg       : integer range 0 to 7;

    function piece_width(
        level_code : std_logic_vector(1 downto 0);
        piece_index : integer
    ) return integer is
    begin
        if level_code = "01" then
            if piece_index = 1 then
                return 2;
            else
                return 3;
            end if;
        else
            return 2;
        end if;
    end function;

    function piece_height(
        level_code : std_logic_vector(1 downto 0);
        piece_index : integer
    ) return integer is
    begin
        if level_code = "01" then
            if piece_index = 0 then
                return 3;
            elsif piece_index = 1 then
                return 2;
            else
                return 1;
            end if;
        else
            return 2;
        end if;
    end function;

    function next_unlocked(
        current_index : integer;
        lock_vector   : std_logic_vector(3 downto 0);
        level_code    : std_logic_vector(1 downto 0)
    ) return integer is
    begin
        case current_index is
            when 0 =>
                if lock_vector(1) = '0' then return 1;
                elsif lock_vector(2) = '0' then return 2;
                elsif level_code /= "01" and lock_vector(3) = '0' then return 3;
                else return 0;
                end if;
            when 1 =>
                if lock_vector(2) = '0' then return 2;
                elsif level_code /= "01" and lock_vector(3) = '0' then return 3;
                elsif lock_vector(0) = '0' then return 0;
                else return 1;
                end if;
            when 2 =>
                if level_code /= "01" and lock_vector(3) = '0' then return 3;
                elsif lock_vector(0) = '0' then return 0;
                elsif lock_vector(1) = '0' then return 1;
                else return 2;
                end if;
            when others =>
                if lock_vector(0) = '0' then return 0;
                elsif lock_vector(1) = '0' then return 1;
                elsif lock_vector(2) = '0' then return 2;
                else return 3;
                end if;
        end case;
    end function;

    -- Each overlap function receives A.x-B.x and A.y-B.y.  The compact
    -- ranges below are the exact occupied-cell intersections of two shapes.
    function overlap_l1_01(dx, dy : integer) return boolean is
    begin
        return (dy = -2 and dx >= -2 and dx <= 1) or
               (dy = -1 and dx >= -1 and dx <= 1) or
               (dy =  0 and dx >=  0 and dx <= 1) or
               (dy =  1 and dx = 1);
    end function;

    function overlap_l1_02(dx, dy : integer) return boolean is
    begin
        return (dy = -2 and dx >= -2 and dx <= 2) or
               (dy = -1 and dx >= -1 and dx <= 2) or
               (dy =  0 and dx >=  0 and dx <= 2);
    end function;

    function overlap_l1_12(dx, dy : integer) return boolean is
    begin
        return (dy = -1 and dx >= -1 and dx <= 1) or
               (dy =  0 and dx >= -1 and dx <= 2);
    end function;

    function overlap_l2_01(dx, dy : integer) return boolean is
    begin
        return (dy = -1 and dx >= 0 and dx <= 1) or
               (dy =  0 and dx >= -1 and dx <= 1) or
               (dy =  1 and dx >= 0 and dx <= 1);
    end function;

    function overlap_l2_02(dx, dy : integer) return boolean is
    begin
        return (dy = -1 and dx = 0) or
               (dy =  0 and dx >= -1 and dx <= 1) or
               (dy =  1 and dx >= -1 and dx <= 1);
    end function;

    function overlap_l2_03(dx, dy : integer) return boolean is
    begin
        return (dy = -1 and dx = 1) or
               (dy =  0 and dx >= 0 and dx <= 1) or
               (dy =  1 and dx >= -1 and dx <= 1);
    end function;

    function overlap_l2_12(dx, dy : integer) return boolean is
    begin
        return (dy = -1 and dx = -1) or
               (dy =  0 and dx >= -1 and dx <= 0) or
               (dy =  1 and dx >= -1 and dx <= 1);
    end function;

    function overlap_l2_13(dx, dy : integer) return boolean is
    begin
        return (dy = -1 and dx = 0) or
               (dy =  0 and dx >= -1 and dx <= 1) or
               (dy =  1 and dx >= -1 and dx <= 1);
    end function;

    function overlap_l2_23(dx, dy : integer) return boolean is
    begin
        return (dy = -1 and dx >= 0 and dx <= 1) or
               (dy =  0 and dx >= -1 and dx <= 1) or
               (dy =  1 and dx >= 0 and dx <= 1);
    end function;

    function at_goal(
        level_code : std_logic_vector(1 downto 0);
        piece_index : integer;
        base_x      : integer;
        base_y      : integer
    ) return boolean is
    begin
        if level_code = "01" then
            case piece_index is
                when 0 => return base_x = 2 and base_y = 2;
                when 1 => return base_x = 3 and base_y = 2;
                when 2 => return base_x = 2 and base_y = 5;
                when others => return false;
            end case;
        else
            case piece_index is
                when 0 => return base_x = 2 and base_y = 2;
                when 1 => return base_x = 4 and base_y = 2;
                when 2 => return base_x = 2 and base_y = 4;
                when others => return base_x = 4 and base_y = 4;
            end case;
        end if;
    end function;

    function render_row(
        level_code : std_logic_vector(1 downto 0);
        piece_index : integer;
        base_x      : integer;
        base_y      : integer;
        scan_y      : integer
    ) return std_logic_vector is
        variable pattern : unsigned(7 downto 0) := (others => '0');
    begin
        if level_code = "01" then
            case piece_index is
                when 0 =>
                    if scan_y = base_y then pattern := x"01";
                    elsif scan_y = base_y + 1 then pattern := x"03";
                    elsif scan_y = base_y + 2 then pattern := x"07";
                    end if;
                when 1 =>
                    if scan_y = base_y then pattern := x"03";
                    elsif scan_y = base_y + 1 then pattern := x"02";
                    end if;
                when 2 =>
                    if scan_y = base_y then pattern := x"07";
                    end if;
                when others =>
                    null;
            end case;
        else
            case piece_index is
                when 0 =>
                    if scan_y = base_y then pattern := x"03";
                    elsif scan_y = base_y + 1 then pattern := x"01";
                    end if;
                when 1 =>
                    if scan_y = base_y then pattern := x"03";
                    elsif scan_y = base_y + 1 then pattern := x"02";
                    end if;
                when 2 =>
                    if scan_y = base_y then pattern := x"01";
                    elsif scan_y = base_y + 1 then pattern := x"03";
                    end if;
                when others =>
                    if scan_y = base_y then pattern := x"02";
                    elsif scan_y = base_y + 1 then pattern := x"03";
                    end if;
            end case;
        end if;
        return std_logic_vector(shift_left(pattern, base_x));
    end function;
begin
    process (clk_i, reset_n_i)
        variable current_x    : integer range 0 to 7;
        variable current_y    : integer range 0 to 7;
        variable candidate_x  : integer range 0 to 7;
        variable candidate_y  : integer range 0 to 7;
        variable width_value  : integer range 1 to 3;
        variable height_value : integer range 1 to 3;
        variable move_allowed : boolean;
        variable collision    : boolean;
        variable next_locks   : std_logic_vector(3 downto 0);
    begin
        if reset_n_i = '0' then
            previous_state <= C_STATE_SELF_TEST;
            selected_reg   <= 0;
            locked_reg     <= (others => '1');
            complete_reg   <= '0';
            p0_x <= 0; p0_y <= 0;
            p1_x <= 0; p1_y <= 0;
            p2_x <= 0; p2_y <= 0;
            p3_x <= 0; p3_y <= 0;
            move_pending_reg   <= '0';
            move_piece_reg     <= 0;
            move_x_reg         <= 0;
            move_y_reg         <= 0;
            commit_pending_reg <= '0';
            commit_allowed_reg <= '0';
            commit_piece_reg   <= 0;
            commit_x_reg       <= 0;
            commit_y_reg       <= 0;
        elsif rising_edge(clk_i) then
            previous_state <= state_i;

            if state_i /= C_STATE_PLAY then
                complete_reg       <= '0';
                move_pending_reg   <= '0';
                commit_pending_reg <= '0';
            elsif previous_state /= C_STATE_PLAY then
                selected_reg <= 0;
                complete_reg <= '0';
                move_pending_reg   <= '0';
                commit_pending_reg <= '0';
                if level_i = "01" then
                    locked_reg <= "1000";
                    p0_x <= 0; p0_y <= 0;
                    p1_x <= 6; p1_y <= 0;
                    p2_x <= 5; p2_y <= 7;
                    p3_x <= 0; p3_y <= 0;
                else
                    locked_reg <= "0000";
                    p0_x <= 0; p0_y <= 0;
                    p1_x <= 6; p1_y <= 0;
                    p2_x <= 0; p2_y <= 6;
                    p3_x <= 6; p3_y <= 6;
                end if;
            else
                -- Stage 3: commit a collision-free candidate position.
                commit_pending_reg <= '0';
                if commit_pending_reg = '1' and commit_allowed_reg = '1' then
                    case commit_piece_reg is
                        when 0 => p0_x <= commit_x_reg; p0_y <= commit_y_reg;
                        when 1 => p1_x <= commit_x_reg; p1_y <= commit_y_reg;
                        when 2 => p2_x <= commit_x_reg; p2_y <= commit_y_reg;
                        when others => p3_x <= commit_x_reg; p3_y <= commit_y_reg;
                    end case;
                end if;

                -- Stage 2: compare the candidate against all other shapes.
                move_pending_reg <= '0';
                if move_pending_reg = '1' then
                    collision := false;
                    case move_piece_reg is
                            when 0 =>
                                if level_i = "01" then
                                collision := overlap_l1_01(move_x_reg-p1_x, move_y_reg-p1_y) or
                                             overlap_l1_02(move_x_reg-p2_x, move_y_reg-p2_y);
                                else
                                collision := overlap_l2_01(move_x_reg-p1_x, move_y_reg-p1_y) or
                                             overlap_l2_02(move_x_reg-p2_x, move_y_reg-p2_y) or
                                             overlap_l2_03(move_x_reg-p3_x, move_y_reg-p3_y);
                                end if;
                            when 1 =>
                                if level_i = "01" then
                                collision := overlap_l1_01(p0_x-move_x_reg, p0_y-move_y_reg) or
                                             overlap_l1_12(move_x_reg-p2_x, move_y_reg-p2_y);
                                else
                                collision := overlap_l2_01(p0_x-move_x_reg, p0_y-move_y_reg) or
                                             overlap_l2_12(move_x_reg-p2_x, move_y_reg-p2_y) or
                                             overlap_l2_13(move_x_reg-p3_x, move_y_reg-p3_y);
                                end if;
                            when 2 =>
                                if level_i = "01" then
                                collision := overlap_l1_02(p0_x-move_x_reg, p0_y-move_y_reg) or
                                             overlap_l1_12(p1_x-move_x_reg, p1_y-move_y_reg);
                                else
                                collision := overlap_l2_02(p0_x-move_x_reg, p0_y-move_y_reg) or
                                             overlap_l2_12(p1_x-move_x_reg, p1_y-move_y_reg) or
                                             overlap_l2_23(move_x_reg-p3_x, move_y_reg-p3_y);
                                end if;
                            when others =>
                            collision := overlap_l2_03(p0_x-move_x_reg, p0_y-move_y_reg) or
                                         overlap_l2_13(p1_x-move_x_reg, p1_y-move_y_reg) or
                                         overlap_l2_23(p2_x-move_x_reg, p2_y-move_y_reg);
                    end case;
                    commit_piece_reg   <= move_piece_reg;
                    commit_x_reg       <= move_x_reg;
                    commit_y_reg       <= move_y_reg;
                    commit_pending_reg <= '1';
                    if collision then
                        commit_allowed_reg <= '0';
                    else
                        commit_allowed_reg <= '1';
                    end if;
                end if;

                -- Stage 1: decode one key event and register a bounded move.
                if key_valid_i = '1' and complete_reg = '0' and
                   move_pending_reg = '0' and commit_pending_reg = '0' then
                    case selected_reg is
                        when 0 => current_x := p0_x; current_y := p0_y;
                        when 1 => current_x := p1_x; current_y := p1_y;
                        when 2 => current_x := p2_x; current_y := p2_y;
                        when others => current_x := p3_x; current_y := p3_y;
                    end case;

                    if key_code_i = C_KEY_SELECT then
                        selected_reg <= next_unlocked(
                            selected_reg, locked_reg, level_i);
                    elsif key_code_i = C_KEY_CONFIRM and
                          locked_reg(selected_reg) = '0' then
                        if at_goal(level_i, selected_reg, current_x, current_y) then
                            next_locks := locked_reg;
                            next_locks(selected_reg) := '1';
                            locked_reg <= next_locks;
                            if next_locks = "1111" then
                                complete_reg <= '1';
                            else
                                selected_reg <= next_unlocked(
                                    selected_reg, next_locks, level_i);
                            end if;
                        end if;
                    elsif locked_reg(selected_reg) = '0' then
                        candidate_x  := current_x;
                        candidate_y  := current_y;
                        width_value  := piece_width(level_i, selected_reg);
                        height_value := piece_height(level_i, selected_reg);
                        move_allowed := true;

                        if key_code_i = C_KEY_LEFT then
                            if current_x > 0 then candidate_x := current_x - 1;
                            else move_allowed := false;
                            end if;
                        elsif key_code_i = C_KEY_RIGHT then
                            if current_x + width_value < 8 then candidate_x := current_x + 1;
                            else move_allowed := false;
                            end if;
                        elsif key_code_i = C_KEY_UP then
                            if current_y > 0 then candidate_y := current_y - 1;
                            else move_allowed := false;
                            end if;
                        elsif key_code_i = C_KEY_DOWN then
                            if current_y + height_value < 8 then candidate_y := current_y + 1;
                            else move_allowed := false;
                            end if;
                        else
                            move_allowed := false;
                        end if;

                        if move_allowed then
                            move_piece_reg   <= selected_reg;
                            move_x_reg       <= candidate_x;
                            move_y_reg       <= candidate_y;
                            move_pending_reg <= '1';
                        end if;
                    end if;
                end if;
            end if;
        end if;
    end process;

    process (level_i, selected_reg, locked_reg, scan_row_i,
             p0_x, p0_y, p1_x, p1_y, p2_x, p2_y, p3_x, p3_y)
        variable scan_y      : integer range 0 to 7;
        variable row0        : std_logic_vector(7 downto 0);
        variable row1        : std_logic_vector(7 downto 0);
        variable row2        : std_logic_vector(7 downto 0);
        variable row3        : std_logic_vector(7 downto 0);
        variable red_value   : std_logic_vector(7 downto 0);
        variable green_value : std_logic_vector(7 downto 0);
    begin
        scan_y := to_integer(unsigned(scan_row_i));
        row0 := render_row(level_i, 0, p0_x, p0_y, scan_y);
        row1 := render_row(level_i, 1, p1_x, p1_y, scan_y);
        row2 := render_row(level_i, 2, p2_x, p2_y, scan_y);
        row3 := render_row(level_i, 3, p3_x, p3_y, scan_y);
        red_value   := (others => '0');
        green_value := (others => '0');

        if locked_reg(0) = '1' then green_value := green_value or row0;
        elsif selected_reg = 0 then red_value := red_value or row0; green_value := green_value or row0;
        else red_value := red_value or row0;
        end if;

        if locked_reg(1) = '1' then green_value := green_value or row1;
        elsif selected_reg = 1 then red_value := red_value or row1; green_value := green_value or row1;
        else red_value := red_value or row1;
        end if;

        if locked_reg(2) = '1' then green_value := green_value or row2;
        elsif selected_reg = 2 then red_value := red_value or row2; green_value := green_value or row2;
        else red_value := red_value or row2;
        end if;

        if level_i /= "01" then
            if locked_reg(3) = '1' then green_value := green_value or row3;
            elsif selected_reg = 3 then red_value := red_value or row3; green_value := green_value or row3;
            else red_value := red_value or row3;
            end if;
        end if;

        red_row_o   <= red_value;
        green_row_o <= green_value;
    end process;

    selected_digit_o <= std_logic_vector(to_unsigned(selected_reg + 1, 4));
    level_complete_o <= complete_reg;
end architecture;
