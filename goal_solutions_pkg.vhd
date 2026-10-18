-- Generated geometry and factorization verified by verify_goal_solutions.js.
-- There are 12 / 1 / 4 / 3 exact geometric partitions of the four targets.
library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

package goal_solutions_pkg is
    function solution_count(level_code : std_logic_vector(1 downto 0);
                            pattern_code : std_logic) return integer;
    -- Pose encoding: x[7:5], y[4:2], effective clockwise orientation[1:0].
    -- Level 1 slots identify pieces 0..2; its straight piece uses parity 0/1.
    -- Other levels use four geometrical slots of canonical L [(0,0),(1,0),(0,1)].
    function solution_pose(level_code : std_logic_vector(1 downto 0);
                           pattern_code : std_logic;
                           solution_index : integer;
                           slot_index : integer) return std_logic_vector;
end package;

package body goal_solutions_pkg is
    function solution_count(level_code : std_logic_vector(1 downto 0);
                            pattern_code : std_logic) return integer is
    begin
        if level_code = "01" then return 12;
        elsif level_code = "10" then return 1;
        elsif pattern_code = '0' then return 4;
        else return 3;
        end if;
    end function;

    function solution_pose(level_code : std_logic_vector(1 downto 0);
                           pattern_code : std_logic;
                           solution_index : integer;
                           slot_index : integer) return std_logic_vector is
        variable result_v : std_logic_vector(7 downto 0) := (others => '0');
        variable slot_v : std_logic_vector(1 downto 0);
        variable solution_v : std_logic_vector(3 downto 0);
        variable choice_v : std_logic;
        variable orientation_v : unsigned(1 downto 0);
    begin
        if slot_index < 0 or slot_index > 3 or
           solution_index < 0 or solution_index > 11 then
            return result_v;
        end if;
        slot_v := std_logic_vector(to_unsigned(slot_index, 2));
        solution_v := std_logic_vector(to_unsigned(solution_index, 4));
        if level_code = "01" then
            if slot_index = 0 then
                result_v(7 downto 5) := "010";
                if solution_index < 6 then result_v(4 downto 2) := "010";
                else result_v(4 downto 2) := "011";
                end if;
            elsif slot_index = 1 then
                case solution_index is
                    when 0 | 2 | 4 | 7 | 8 | 11 => result_v(7 downto 5) := "011";
                    when others => result_v(7 downto 5) := "010";
                end case;
                case solution_index is
                    when 0 | 5 | 6 | 11 => result_v(4 downto 2) := "010";
                    when 2 | 3 | 7 | 10 => result_v(4 downto 2) := "011";
                    when others => result_v(4 downto 2) := "100";
                end case;
            elsif slot_index = 2 then
                case solution_index is
                    when 0 | 2 | 3 | 5 => result_v := x"54";
                    when 7 | 8 | 9 | 10 => result_v := x"48";
                    when 1 => result_v := x"8D";
                    when 4 => result_v := x"4D";
                    when 6 => result_v := x"89";
                    when others => result_v := x"49";
                end case;
            end if;
            -- The staircase and small L have equal orientation in every cover.
            if slot_index < 2 then
                case solution_index is
                    when 0 | 6 | 7 => result_v(1 downto 0) := "00";
                    when 1 | 2 | 8 => result_v(1 downto 0) := "01";
                    when 3 | 4 | 9 => result_v(1 downto 0) := "10";
                    when others => result_v(1 downto 0) := "11";
                end case;
            end if;
        elsif level_code = "10" or
              (pattern_code = '1' and solution_index = 0) then
            -- Hollow square and the corner partition of the cross share poses.
            if slot_v(0) = '0' then result_v(7 downto 5) := "010";
            else result_v(7 downto 5) := "100";
            end if;
            if slot_v(1) = '0' then result_v(4 downto 2) := "010";
            else result_v(4 downto 2) := "100";
            end if;
            result_v(1) := slot_v(1);
            if level_code /= "10" then result_v(1) := not slot_v(1); end if;
            result_v(0) := slot_v(0) xor slot_v(1);
        elsif pattern_code = '0' then
            -- Each half of the 6 x 2 rectangle independently chooses one of
            -- two L pairings, reducing a sixteen-pose ROM to two choice bits.
            case slot_index is
                when 0 => result_v(7 downto 5) := "001";
                when 1 => result_v(7 downto 5) := "010";
                when 2 => result_v(7 downto 5) := "100";
                when others => result_v(7 downto 5) := "101";
            end case;
            result_v(4 downto 2) := "011";
            if slot_v(1) = '0' then choice_v := solution_v(1);
            else choice_v := solution_v(0);
            end if;
            if slot_v(0) = '0' then result_v(1) := choice_v;
            else result_v(1) := not choice_v;
            end if;
            result_v(0) := choice_v;
        else
            -- Remaining cross partitions share positions and differ by 90 deg.
            case slot_index is
                when 0 => result_v(7 downto 2) := "011010"; orientation_v := "00";
                when 1 => result_v(7 downto 2) := "010011"; orientation_v := "11";
                when 2 => result_v(7 downto 2) := "100011"; orientation_v := "01";
                when others => result_v(7 downto 2) := "011100"; orientation_v := "10";
            end case;
            if solution_index = 2 then orientation_v := orientation_v + 1; end if;
            result_v(1 downto 0) := std_logic_vector(orientation_v);
        end if;
        return result_v;
    end function;
end package body;
