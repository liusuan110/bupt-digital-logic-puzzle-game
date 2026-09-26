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
        layout_i          : in  std_logic_vector(23 downto 0);
        orientation_i     : in  std_logic_vector(7 downto 0);
        pattern_i         : in  std_logic;
        scan_row_i        : in  std_logic_vector(2 downto 0);
        red_row_o         : out std_logic_vector(7 downto 0);
        green_row_o       : out std_logic_vector(7 downto 0);
        selected_digit_o  : out std_logic_vector(3 downto 0);
        level_complete_o  : out std_logic;
        move_accepted_o   : out std_logic;
        lock_accepted_o   : out std_logic;
        wrong_confirm_o   : out std_logic
    );
end entity;

architecture rtl of piece_core is
    signal previous_state    : t_state_code;
    signal selected_reg      : integer range 0 to 3;
    signal selected_valid_reg : std_logic;
    signal locked_reg        : std_logic_vector(3 downto 0);
    signal complete_reg      : std_logic;
    signal move_accepted_reg : std_logic;
    signal lock_accepted_reg : std_logic;
    signal wrong_confirm_reg : std_logic;

    signal p0_x : integer range 0 to 7;
    signal p0_y : integer range 0 to 7;
    signal p0_o : integer range 0 to 3;
    signal p1_x : integer range 0 to 7;
    signal p1_y : integer range 0 to 7;
    signal p1_o : integer range 0 to 3;
    signal p2_x : integer range 0 to 7;
    signal p2_y : integer range 0 to 7;
    signal p2_o : integer range 0 to 3;
    signal p3_x : integer range 0 to 7;
    signal p3_y : integer range 0 to 7;
    signal p3_o : integer range 0 to 3;

    -- A move or rotation is registered, checked over the candidate's 3 x 3
    -- bounding area in nine clocks, then committed. This reuses one small
    -- collision circuit instead of expanding every orientation in parallel.
    signal move_pending_reg   : std_logic;
    signal move_piece_reg     : integer range 0 to 3;
    signal move_x_reg         : integer range 0 to 7;
    signal move_y_reg         : integer range 0 to 7;
    signal move_o_reg         : integer range 0 to 3;
    signal check_active_reg   : std_logic;
    signal check_x_reg        : integer range 0 to 2;
    signal check_y_reg        : integer range 0 to 2;
    signal check_other_reg    : integer range 0 to 3;
    signal compare_pending_reg : std_logic;
    signal compare_board_x_reg : integer range 0 to 9;
    signal compare_board_y_reg : integer range 0 to 9;
    signal compare_other_reg   : integer range 0 to 3;
    signal compare_other_x_reg : integer range 0 to 7;
    signal compare_other_y_reg : integer range 0 to 7;
    signal compare_other_o_reg : integer range 0 to 3;
    signal compare_valid_reg   : std_logic;
    signal compare_shape_reg   : std_logic;
    signal collision_reg      : std_logic;
    signal commit_pending_reg : std_logic;
    signal commit_allowed_reg : std_logic;
    signal commit_piece_reg   : integer range 0 to 3;
    signal commit_x_reg       : integer range 0 to 7;
    signal commit_y_reg       : integer range 0 to 7;
    signal commit_o_reg       : integer range 0 to 3;

    function base_width(level_code : std_logic_vector(1 downto 0);
                        piece_index : integer) return integer is
    begin
        if level_code = "01" then
            if piece_index = 1 then return 2;
            else return 3;
            end if;
        else
            return 2;
        end if;
    end function;

    function base_height(level_code : std_logic_vector(1 downto 0);
                         piece_index : integer) return integer is
    begin
        if level_code = "01" then
            if piece_index = 0 then return 3;
            elsif piece_index = 1 then return 2;
            else return 1;
            end if;
        else
            return 2;
        end if;
    end function;

    function piece_width(level_code  : std_logic_vector(1 downto 0);
                         piece_index : integer;
                         orientation : integer) return integer is
    begin
        if orientation = 1 or orientation = 3 then
            return base_height(level_code, piece_index);
        else
            return base_width(level_code, piece_index);
        end if;
    end function;

    function piece_height(level_code  : std_logic_vector(1 downto 0);
                          piece_index : integer;
                          orientation : integer) return integer is
    begin
        if orientation = 1 or orientation = 3 then
            return base_width(level_code, piece_index);
        else
            return base_height(level_code, piece_index);
        end if;
    end function;

    function base_cell(level_code  : std_logic_vector(1 downto 0);
                       piece_index : integer;
                       cell_x      : integer;
                       cell_y      : integer) return boolean is
    begin
        if level_code = "01" then
            case piece_index is
                when 0 =>
                    return (cell_y = 0 and cell_x = 0) or
                           (cell_y = 1 and cell_x >= 0 and cell_x <= 1) or
                           (cell_y = 2 and cell_x >= 0 and cell_x <= 2);
                when 1 =>
                    return (cell_y = 0 and cell_x >= 0 and cell_x <= 1) or
                           (cell_y = 1 and cell_x = 1);
                when 2 =>
                    return cell_y = 0 and cell_x >= 0 and cell_x <= 2;
                when others => return false;
            end case;
        else
            case piece_index is
                when 0 =>
                    return (cell_y = 0 and cell_x >= 0 and cell_x <= 1) or
                           (cell_y = 1 and cell_x = 0);
                when 1 =>
                    return (cell_y = 0 and cell_x >= 0 and cell_x <= 1) or
                           (cell_y = 1 and cell_x = 1);
                when 2 =>
                    return (cell_y = 0 and cell_x = 0) or
                           (cell_y = 1 and cell_x >= 0 and cell_x <= 1);
                when others =>
                    return (cell_y = 0 and cell_x = 1) or
                           (cell_y = 1 and cell_x >= 0 and cell_x <= 1);
            end case;
        end if;
    end function;

    function shape_cell(level_code  : std_logic_vector(1 downto 0);
                        piece_index : integer;
                        orientation : integer;
                        local_x     : integer;
                        local_y     : integer) return boolean is
        variable source_x : integer;
        variable source_y : integer;
        variable width_v  : integer;
        variable height_v : integer;
    begin
        width_v  := base_width(level_code, piece_index);
        height_v := base_height(level_code, piece_index);
        if orientation = 0 then
            source_x := local_x;
            source_y := local_y;
        elsif orientation = 1 then
            source_x := local_y;
            source_y := height_v - 1 - local_x;
        elsif orientation = 2 then
            source_x := width_v - 1 - local_x;
            source_y := height_v - 1 - local_y;
        else
            source_x := width_v - 1 - local_y;
            source_y := local_x;
        end if;

        if source_x < 0 or source_x >= width_v or
           source_y < 0 or source_y >= height_v then
            return false;
        end if;
        return base_cell(level_code, piece_index, source_x, source_y);
    end function;

    function occupied(level_code  : std_logic_vector(1 downto 0);
                      piece_index : integer;
                      base_x      : integer;
                      base_y      : integer;
                      orientation : integer;
                      board_x     : integer;
                      board_y     : integer) return boolean is
    begin
        return shape_cell(level_code, piece_index, orientation,
                          board_x - base_x, board_y - base_y);
    end function;

    function next_unlocked(current_index : integer;
                           lock_vector   : std_logic_vector(3 downto 0);
                           level_code    : std_logic_vector(1 downto 0))
        return integer is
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

    function normalized_orientation(piece_index : integer;
                                    orientation : integer) return integer is
        variable base_offset : integer range 0 to 3;
    begin
        case piece_index is
            when 0 => base_offset := 0;
            when 1 => base_offset := 1;
            when 2 => base_offset := 3;
            when others => base_offset := 2;
        end case;
        return (orientation + base_offset) mod 4;
    end function;

    -- Each target is partitioned into a proven set of non-overlapping slots.
    -- Level 1 keeps its three shape-specific slots. In levels 2 and 3 all four
    -- pieces are rotations of the same L triomino, so any piece identity may
    -- occupy a slot when its effective orientation matches. This accepts
    -- identity-swapped visual solutions without allowing a locally valid but
    -- globally unsolvable lock.
    function at_goal(level_code   : std_logic_vector(1 downto 0);
                     piece_index  : integer;
                     base_x       : integer;
                     base_y       : integer;
                     orientation  : integer;
                     pattern_code : std_logic) return boolean is
        variable effective_o : integer range 0 to 3;
    begin
        effective_o := normalized_orientation(piece_index, orientation);

        if level_code = "01" then
            case piece_index is
                when 0 =>
                    return orientation = 0 and base_x = 2 and base_y = 2;
                when 1 =>
                    return orientation = 0 and base_x = 3 and base_y = 2;
                when 2 =>
                    -- A 180-degree rotation renders the straight triomino
                    -- identically, so both equivalent orientations are valid.
                    return (orientation = 0 or orientation = 2) and
                           base_x = 2 and base_y = 5;
                when others => return false;
            end case;
        elsif level_code = "10" then
            -- Four oriented L triominoes form the hollow 4 x 4 square.
            case effective_o is
                when 0 => return base_x = 2 and base_y = 2;
                when 1 => return base_x = 4 and base_y = 2;
                when 2 => return base_x = 4 and base_y = 4;
                when others => return base_x = 2 and base_y = 4;
            end case;
        elsif pattern_code = '0' then
            case effective_o is
                when 0 => return base_x = 1 and base_y = 3;
                when 1 => return base_x = 5 and base_y = 3;
                when 2 => return base_x = 2 and base_y = 3;
                when others => return base_x = 4 and base_y = 3;
            end case;
        else
            case effective_o is
                when 0 => return base_x = 3 and base_y = 2;
                when 1 => return base_x = 4 and base_y = 3;
                when 2 => return base_x = 3 and base_y = 4;
                when others => return base_x = 2 and base_y = 3;
            end case;
        end if;
    end function;

    function render_row(level_code  : std_logic_vector(1 downto 0);
                        piece_index : integer;
                        base_x      : integer;
                        base_y      : integer;
                        orientation : integer;
                        scan_y      : integer) return std_logic_vector is
        variable pattern : std_logic_vector(7 downto 0) := (others => '0');
        variable pixel_x : integer;
    begin
        for local_x in 0 to 2 loop
            pixel_x := base_x + local_x;
            if pixel_x <= 7 and shape_cell(level_code, piece_index,
               orientation, local_x, scan_y - base_y) then
                pattern(pixel_x) := '1';
            end if;
        end loop;
        return pattern;
    end function;
begin
    process (clk_i, reset_n_i)
        variable current_x     : integer range 0 to 7;
        variable current_y     : integer range 0 to 7;
        variable current_o     : integer range 0 to 3;
        variable candidate_x   : integer range 0 to 7;
        variable candidate_y   : integer range 0 to 7;
        variable candidate_o   : integer range 0 to 3;
        variable width_value   : integer range 1 to 3;
        variable height_value  : integer range 1 to 3;
        variable local_x       : integer range 0 to 2;
        variable local_y       : integer range 0 to 2;
        variable board_x       : integer range 0 to 9;
        variable board_y       : integer range 0 to 9;
        variable other_x       : integer range 0 to 7;
        variable other_y       : integer range 0 to 7;
        variable other_o       : integer range 0 to 3;
        variable other_valid   : boolean;
        variable move_allowed  : boolean;
        variable collision_now : boolean;
        variable next_locks    : std_logic_vector(3 downto 0);
    begin
        if reset_n_i = '0' then
            previous_state <= C_STATE_SELF_TEST;
            selected_reg <= 0;
            selected_valid_reg <= '0';
            locked_reg <= (others => '1');
            complete_reg <= '0';
            move_accepted_reg <= '0';
            lock_accepted_reg <= '0';
            wrong_confirm_reg <= '0';
            p0_x <= 0; p0_y <= 0; p0_o <= 0;
            p1_x <= 0; p1_y <= 0; p1_o <= 0;
            p2_x <= 0; p2_y <= 0; p2_o <= 0;
            p3_x <= 0; p3_y <= 0; p3_o <= 0;
            move_pending_reg <= '0'; move_piece_reg <= 0;
            move_x_reg <= 0; move_y_reg <= 0; move_o_reg <= 0;
            check_active_reg <= '0'; check_x_reg <= 0; check_y_reg <= 0;
            check_other_reg <= 0;
            compare_pending_reg <= '0';
            compare_board_x_reg <= 0; compare_board_y_reg <= 0;
            compare_other_reg <= 0;
            compare_other_x_reg <= 0; compare_other_y_reg <= 0;
            compare_other_o_reg <= 0;
            compare_valid_reg <= '0'; compare_shape_reg <= '0';
            collision_reg <= '0';
            commit_pending_reg <= '0'; commit_allowed_reg <= '0';
            commit_piece_reg <= 0; commit_x_reg <= 0;
            commit_y_reg <= 0; commit_o_reg <= 0;
        elsif rising_edge(clk_i) then
            previous_state <= state_i;
            move_accepted_reg <= '0';
            lock_accepted_reg <= '0';
            wrong_confirm_reg <= '0';

            if state_i /= C_STATE_PLAY then
                selected_valid_reg <= '0';
                complete_reg <= '0';
                move_pending_reg <= '0';
                check_active_reg <= '0';
                compare_pending_reg <= '0';
                commit_pending_reg <= '0';
            elsif previous_state /= C_STATE_PLAY then
                selected_reg <= 0;
                selected_valid_reg <= '0';
                complete_reg <= '0';
                move_pending_reg <= '0';
                check_active_reg <= '0';
                compare_pending_reg <= '0';
                commit_pending_reg <= '0';
                if level_i = "01" then locked_reg <= "1000";
                else locked_reg <= "0000";
                end if;
                p0_x <= to_integer(unsigned(layout_i(23 downto 21)));
                p0_y <= to_integer(unsigned(layout_i(20 downto 18)));
                p1_x <= to_integer(unsigned(layout_i(17 downto 15)));
                p1_y <= to_integer(unsigned(layout_i(14 downto 12)));
                p2_x <= to_integer(unsigned(layout_i(11 downto 9)));
                p2_y <= to_integer(unsigned(layout_i(8 downto 6)));
                p3_x <= to_integer(unsigned(layout_i(5 downto 3)));
                p3_y <= to_integer(unsigned(layout_i(2 downto 0)));
                p0_o <= to_integer(unsigned(orientation_i(7 downto 6)));
                p1_o <= to_integer(unsigned(orientation_i(5 downto 4)));
                p2_o <= to_integer(unsigned(orientation_i(3 downto 2)));
                p3_o <= to_integer(unsigned(orientation_i(1 downto 0)));
            else
                commit_pending_reg <= '0';
                if commit_pending_reg = '1' and commit_allowed_reg = '1' then
                    move_accepted_reg <= '1';
                    case commit_piece_reg is
                        when 0 => p0_x <= commit_x_reg; p0_y <= commit_y_reg; p0_o <= commit_o_reg;
                        when 1 => p1_x <= commit_x_reg; p1_y <= commit_y_reg; p1_o <= commit_o_reg;
                        when 2 => p2_x <= commit_x_reg; p2_y <= commit_y_reg; p2_o <= commit_o_reg;
                        when others => p3_x <= commit_x_reg; p3_y <= commit_y_reg; p3_o <= commit_o_reg;
                    end case;
                end if;

                move_pending_reg <= '0';
                if check_active_reg = '1' then
                    if compare_pending_reg = '0' then
                        local_x := check_x_reg;
                        local_y := check_y_reg;
                        board_x := move_x_reg + local_x;
                        board_y := move_y_reg + local_y;
                        case check_other_reg is
                            when 0 => other_x := p0_x; other_y := p0_y; other_o := p0_o;
                            when 1 => other_x := p1_x; other_y := p1_y; other_o := p1_o;
                            when 2 => other_x := p2_x; other_y := p2_y; other_o := p2_o;
                            when others => other_x := p3_x; other_y := p3_y; other_o := p3_o;
                        end case;
                        other_valid := check_other_reg /= move_piece_reg and
                                       (level_i /= "01" or check_other_reg < 3);
                        compare_board_x_reg <= board_x;
                        compare_board_y_reg <= board_y;
                        compare_other_reg <= check_other_reg;
                        compare_other_x_reg <= other_x;
                        compare_other_y_reg <= other_y;
                        compare_other_o_reg <= other_o;
                        if other_valid then compare_valid_reg <= '1';
                        else compare_valid_reg <= '0';
                        end if;
                        if shape_cell(level_i, move_piece_reg, move_o_reg,
                                      local_x, local_y) then
                            compare_shape_reg <= '1';
                        else
                            compare_shape_reg <= '0';
                        end if;
                        compare_pending_reg <= '1';
                    else
                        collision_now := compare_valid_reg = '1' and
                            compare_shape_reg = '1' and occupied(
                            level_i, compare_other_reg,
                            compare_other_x_reg, compare_other_y_reg,
                            compare_other_o_reg,
                            compare_board_x_reg, compare_board_y_reg);
                        compare_pending_reg <= '0';
                        if collision_now then collision_reg <= '1';
                        end if;
                        if check_other_reg = 3 then
                            check_other_reg <= 0;
                            if check_x_reg = 2 then
                                check_x_reg <= 0;
                                if check_y_reg = 2 then
                                    check_active_reg <= '0';
                                    commit_piece_reg <= move_piece_reg;
                                    commit_x_reg <= move_x_reg;
                                    commit_y_reg <= move_y_reg;
                                    commit_o_reg <= move_o_reg;
                                    commit_pending_reg <= '1';
                                    if collision_reg = '1' or collision_now then
                                        commit_allowed_reg <= '0';
                                    else
                                        commit_allowed_reg <= '1';
                                    end if;
                                else
                                    check_y_reg <= check_y_reg + 1;
                                end if;
                            else
                                check_x_reg <= check_x_reg + 1;
                            end if;
                        else
                            check_other_reg <= check_other_reg + 1;
                        end if;
                    end if;
                elsif move_pending_reg = '1' then
                    check_active_reg <= '1';
                    check_x_reg <= 0;
                    check_y_reg <= 0;
                    check_other_reg <= 0;
                    compare_pending_reg <= '0';
                    collision_reg <= '0';
                end if;

                if key_valid_i = '1' and complete_reg = '0' and
                   move_pending_reg = '0' and check_active_reg = '0' and
                   commit_pending_reg = '0' then
                    case selected_reg is
                        when 0 => current_x := p0_x; current_y := p0_y; current_o := p0_o;
                        when 1 => current_x := p1_x; current_y := p1_y; current_o := p1_o;
                        when 2 => current_x := p2_x; current_y := p2_y; current_o := p2_o;
                        when others => current_x := p3_x; current_y := p3_y; current_o := p3_o;
                    end case;

                    if key_code_i = C_KEY_SELECT then
                        if selected_valid_reg = '0' then
                            selected_reg <= next_unlocked(3, locked_reg, level_i);
                            selected_valid_reg <= '1';
                        else
                            selected_reg <= next_unlocked(selected_reg, locked_reg, level_i);
                        end if;
                    elsif selected_valid_reg = '1' and
                          key_code_i = C_KEY_CONFIRM and
                          locked_reg(selected_reg) = '0' then
                        if at_goal(level_i, selected_reg, current_x, current_y,
                                   current_o, pattern_i) then
                            lock_accepted_reg <= '1';
                            next_locks := locked_reg;
                            next_locks(selected_reg) := '1';
                            locked_reg <= next_locks;
                            if next_locks = "1111" then
                                complete_reg <= '1';
                            else
                                -- A new piece becomes active only after the
                                -- player presses SELECT again.
                                selected_valid_reg <= '0';
                            end if;
                        else
                            -- CONFIRM is a submission: an incorrect position
                            -- or orientation ends the current game.
                            wrong_confirm_reg <= '1';
                        end if;
                    elsif selected_valid_reg = '1' and
                          locked_reg(selected_reg) = '0' then
                        candidate_x := current_x;
                        candidate_y := current_y;
                        candidate_o := current_o;
                        move_allowed := true;
                        if key_code_i = C_KEY_LEFT then
                            if current_x > 0 then candidate_x := current_x - 1;
                            else move_allowed := false;
                            end if;
                        elsif key_code_i = C_KEY_RIGHT then
                            width_value := piece_width(level_i, selected_reg, current_o);
                            if current_x + width_value < 8 then candidate_x := current_x + 1;
                            else move_allowed := false;
                            end if;
                        elsif key_code_i = C_KEY_UP then
                            if current_y > 0 then candidate_y := current_y - 1;
                            else move_allowed := false;
                            end if;
                        elsif key_code_i = C_KEY_DOWN then
                            height_value := piece_height(level_i, selected_reg, current_o);
                            if current_y + height_value < 8 then candidate_y := current_y + 1;
                            else move_allowed := false;
                            end if;
                        elsif key_code_i = C_KEY_ROTATE then
                            if current_o = 3 then candidate_o := 0;
                            else candidate_o := current_o + 1;
                            end if;
                            width_value := piece_width(level_i, selected_reg, candidate_o);
                            height_value := piece_height(level_i, selected_reg, candidate_o);
                            if current_x + width_value > 8 or
                               current_y + height_value > 8 then
                                move_allowed := false;
                            end if;
                        else
                            move_allowed := false;
                        end if;

                        if move_allowed then
                            move_piece_reg <= selected_reg;
                            move_x_reg <= candidate_x;
                            move_y_reg <= candidate_y;
                            move_o_reg <= candidate_o;
                            move_pending_reg <= '1';
                        end if;
                    end if;
                end if;
            end if;
        end if;
    end process;

    process (level_i, selected_reg, selected_valid_reg, locked_reg, scan_row_i,
             p0_x, p0_y, p0_o, p1_x, p1_y, p1_o,
             p2_x, p2_y, p2_o, p3_x, p3_y, p3_o)
        variable scan_y      : integer range 0 to 7;
        variable row0        : std_logic_vector(7 downto 0);
        variable row1        : std_logic_vector(7 downto 0);
        variable row2        : std_logic_vector(7 downto 0);
        variable row3        : std_logic_vector(7 downto 0);
        variable red_value   : std_logic_vector(7 downto 0);
        variable green_value : std_logic_vector(7 downto 0);
    begin
        scan_y := to_integer(unsigned(scan_row_i));
        row0 := render_row(level_i, 0, p0_x, p0_y, p0_o, scan_y);
        row1 := render_row(level_i, 1, p1_x, p1_y, p1_o, scan_y);
        row2 := render_row(level_i, 2, p2_x, p2_y, p2_o, scan_y);
        row3 := render_row(level_i, 3, p3_x, p3_y, p3_o, scan_y);
        red_value := (others => '0');
        green_value := (others => '0');

        if locked_reg(0) = '1' then red_value := red_value or row0; green_value := green_value or row0;
        elsif selected_valid_reg = '1' and selected_reg = 0 then green_value := green_value or row0;
        else red_value := red_value or row0;
        end if;
        if locked_reg(1) = '1' then red_value := red_value or row1; green_value := green_value or row1;
        elsif selected_valid_reg = '1' and selected_reg = 1 then green_value := green_value or row1;
        else red_value := red_value or row1;
        end if;
        if locked_reg(2) = '1' then red_value := red_value or row2; green_value := green_value or row2;
        elsif selected_valid_reg = '1' and selected_reg = 2 then green_value := green_value or row2;
        else red_value := red_value or row2;
        end if;
        if level_i /= "01" then
            if locked_reg(3) = '1' then red_value := red_value or row3; green_value := green_value or row3;
            elsif selected_valid_reg = '1' and selected_reg = 3 then green_value := green_value or row3;
            else red_value := red_value or row3;
            end if;
        end if;

        red_row_o <= red_value;
        green_row_o <= green_value;
    end process;

    selected_digit_o <= std_logic_vector(to_unsigned(selected_reg + 1, 4))
                        when selected_valid_reg = '1' else x"F";
    level_complete_o <= complete_reg;
    move_accepted_o <= move_accepted_reg;
    lock_accepted_o <= lock_accepted_reg;
    wrong_confirm_o <= wrong_confirm_reg;
end architecture;
