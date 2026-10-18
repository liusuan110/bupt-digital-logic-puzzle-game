"""Create compact, exact port projections for Quartus Waveform Editor.

Only original ports are selected; split output bits are combined into buses.
Values and absolute times are retained. This is not a new simulation or a
rendered wave drawing. A read-back comparison covers every source event.
"""
from pathlib import Path
import hashlib
import json
import re
import sys

from render_current_waveforms import Vcd, RESULTS, ROOT

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
OUTPUT = ROOT / "figures" / "raw_views"

CASES = {
    "game": ("game_ctrl.vcd", 460, [
        ("clk_i",1),("reset_n_i",1),("key_valid_i",1),("key_code_i",4),
        ("ce_1s_i",1),("level_complete_i",1),("level_failed_i",1),
        ("state_o",3),("level_o",2),("time_tens_o",4),("time_ones_o",4)]),
    "score": ("score_ctrl.vcd",160,[
        ("clk_i",1),("reset_n_i",1),("state_i",3),("move_accepted_i",1),
        ("ce_1s_i",1),("level_complete_i",1),("restart_i",1),
        ("steps_tens_o",4),("steps_ones_o",4),("score_tens_o",4),("score_ones_o",4)]),
    "keypad": ("keypad_ctrl.vcd",4380,[
        ("clk_i",1),("reset_n_i",1),("ce_scan_i",1),("kb_row_i",4),
        ("kb_col_o",4),("key_valid_o",1),("key_code_o",4)]),
    "piece": ("piece_core.vcd",10500,[
        ("state_i",3),("level_i",2),("key_valid_i",1),("key_code_i",4),
        ("selected_digit_o",4),("move_accepted_o",1),("lock_accepted_o",1),
        ("wrong_confirm_o",1),("level_complete_o",1),("scan_row_i",3),
        ("red_row_o",8),("green_row_o",8)]),
    "layout": ("layout_loader.vcd",490,[
        ("clk_i",1),("reset_n_i",1),("state_i",3),("level_i",2),
        ("layout_digit_o",4),("pattern_digit_o",4),("pattern_o",1),
        ("orientation_o",8),("layout_o",24)]),
    "multisolution": ("multisolution_level1.vcd",4285,[
        ("clk_i",1),("reset_n_i",1),("state_i",3),("key_valid_i",1),
        ("key_code_i",4),("selected_digit_o",4),("lock_accepted_o",1),
        ("wrong_confirm_o",1),("level_complete_o",1),("scan_row_i",3),
        ("red_row_o",8),("green_row_o",8)]),
    "tick": ("tick_gen.vcd",17000,[
        ("clk_i",1),("reset_n_i",1),("ce500_4000_o",1),("ce1ms_4000_o",1),
        ("ce1s_4000_o",1),("blink_4000_o",1),("ce500_4001_o",1),
        ("ce1ms_4001_o",1),("ce1s_4001_o",1),("blink_4001_o",1)]),
    "buzzer": ("buzzer_ctrl.vcd",31000,[
        ("clk_i",1),("reset_n_i",1),("ce_1ms_i",1),("restart_i",1),
        ("state_i",3),("level_i",2),("move_accepted_i",1),
        ("lock_accepted_i",1),("buzzer_o",1)]),
}


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest().upper()


def encode(value, ident, width):
    return value + ident if width == 1 else "b" + value + " " + ident


def source_event_times(source, ports, end):
    times={0.0}
    for name,width in ports:
        for ident in source.ids(name,width):
            times.update(t for t in source.times[ident] if 0 <= t <= end)
    return sorted(times)


def export_case(name,filename,end,ports):
    assert len(ports)<=12
    source_path=RESULTS/filename
    source_hash=sha256(source_path)
    source=Vcd(filename)
    assert end<=source.end
    times=source_event_times(source,ports,end)
    source_date=re.search(r"\$date\s+(.+?)\s+\$end",source_path.read_text(encoding="utf-8"),re.S)[1].strip()
    lines=[
        "$comment",
        "Exact selected-port view for Quartus Waveform Editor.",
        f"Source: simulation/results/{filename}",
        f"Source SHA-256: {source_hash}",
        "Port filtering and split-bit bus merging only; no waveform redraw.",
        "Original signal values and absolute event times are retained.",
        f"Displayed continuous window: 0 .. {end} ns; source is not modified.",
        "The endpoint timestamp marks the requested crop boundary, not a new event.",
        "$end",
        "$date",source_date,"$end",
        "$version", "Exact port projection of QUARTUS_VCD_EXPORT 1.0", "$end",
        "$timescale 1 ps $end",
        f"$scope module {'multi' if name == 'multisolution' else name} $end",
    ]
    identifiers={port:chr(ord("a")+i) for i,(port,width) in enumerate(ports)}
    for port,width in ports:
        suffix=f" [{width-1}:0]" if width>1 else ""
        lines.append(f"$var reg {width} {identifiers[port]} {port}{suffix} $end")
    lines.extend(["$upscope $end","$enddefinitions $end","#0","$dumpvars"])
    previous={}
    for port,width in ports:
        value=source.value(port,width,0)
        previous[port]=value
        lines.append(encode(value,identifiers[port],width))
    lines.append("$end")
    emitted_times={0.0}
    for time in times:
        if time==0:continue
        changes=[]
        for port,width in ports:
            value=source.value(port,width,time)
            if value!=previous[port]:
                changes.append(encode(value,identifiers[port],width))
                previous[port]=value
        if changes:
            lines.append(f"#{round(time*1000)}")
            lines.extend(changes)
            emitted_times.add(time)
    if max(emitted_times)<end:
        lines.append(f"#{round(end*1000)}")
    destination=OUTPUT/f"{name}_current_view.vcd"
    destination.write_text("\n".join(lines)+"\n",encoding="utf-8")
    view=Vcd(str(destination))
    checked=0
    for port,width in ports:
        # Check the entire canonical transition sequence, not isolated samples.
        original=source.timeline(port,width,0,end+.0001)
        readback=view.timeline(port,width,0,end+.0001)
        assert original==readback,(name,port,"transition/time mismatch",original,readback)
        # Also compare values at every selected source event and interval midpoint.
        for i,time in enumerate(times):
            assert source.value(port,width,time)==view.value(port,width,time)
            checked+=1
            if i+1<len(times):
                midpoint=(time+times[i+1])/2
                assert source.value(port,width,midpoint)==view.value(port,width,midpoint)
                checked+=1
        assert source.value(port,width,end)==view.value(port,width,end)
        checked+=1
    assert sha256(source_path)==source_hash,"Source changed while exporting"
    return {"view":str(destination),"source":filename,"sourceSha256":source_hash,
            "ports":len(ports),"windowNs":[0,end],"sourceSelectedEventTimes":len(times),
            "exactValueChecks":checked,"transitionSequences":"PASS","sourceUnchanged":"PASS"}


def main():
    OUTPUT.mkdir(parents=True,exist_ok=True)
    result={name:export_case(name,*case) for name,case in CASES.items()}
    print(json.dumps(result,ensure_ascii=False,indent=2))
    print("PASS exact transitions and absolute timestamps; total value checks",sum(r["exactValueChecks"] for r in result.values()))


if __name__=="__main__":
    main()
