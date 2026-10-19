"""Package the byte-verified Quartus project for the separate source submission."""
from pathlib import Path
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / 'evidence/preview_display_fix_build_2026-10-12.json'

def digest(data):
    return hashlib.sha256(data).hexdigest().upper()

def main():
    final = json.loads(BUILD.read_text(encoding='utf-8'))
    inputs = dict(final['sourceSha256'])
    inputs[final['pof']['path']] = final['pof']['sha256']
    referenced = re.findall(r'-name VHDL_FILE\s+(\S+)', (ROOT/'puzzle_game.qsf').read_text())
    assert set(referenced) <= set(inputs), 'Missing QSF source dependency'
    for name, expected in final['reportSha256'].items():
        inputs['evidence/final_build_2026-10-12/' + name + '.txt'] = expected
    for operation in ('programAndVerify','independentVerify'):
        name = final['hardwareProgramming'][operation]['log']
        inputs[name] = digest((ROOT/name).read_bytes())
    for name in ['evidence/preview_display_fix_build_2026-10-12.json',
                 'evidence/final_compile_summary.md']:
        inputs[name] = digest((ROOT/name).read_bytes())
    contents = {}
    for name, expected in inputs.items():
        data = (ROOT/name).read_bytes()
        assert digest(data) == expected, f'Source or evidence hash mismatch: {name}'
        contents[name] = data
    manifest = {
        'hardwareBuild': '2026-10-12T14:25:18+08:00',
        'topLevel': 'puzzle_game_top', 'project': 'puzzle_game.qpf',
        'device': 'EPM1270T144C5', 'clockHz': 50000000,
        'filesSha256': inputs,
        'scope': 'Complete Quartus source project, canonical POF and final build/programming evidence; generated databases excluded.',
        'freshHardwareCompilationPerformed': False,
    }
    contents['SOURCE_MANIFEST.json'] = (json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode('utf-8')
    contents['README.txt'] = '''题目4：简易拼图游戏完整工程
作者：刘稣安，2024210879，2024211204。
在 Quartus II 9.1 中打开 puzzle_game.qpf；顶层 puzzle_game_top；器件 EPM1270T144C5。
采用实验板 50 MHz 时钟，保留 puzzle_game.qsf 中的源文件、器件、引脚及时序约束。
压缩包包含全部 12 个 VHDL 源文件、QPF、QSF、最终 POF 及编译/下载证据。
完整工程输入与 2026-10-12 14:25:18 已实测版本逐字节相同，未因打包重新编译或烧录。
规范 POF：puzzle_game.pof。SHA-256 见 SOURCE_MANIFEST.json。
最终适配 1252/1270 LE，Fmax 51.95 MHz。已完成下载、独立校验及三关手工检查。
课程报告、正式设计方案、答辩材料和完整仿真证据另附；平台提交状态另行记录。
'''.encode('utf-8')
    target = ROOT/'output/engineering/题目4完整工程.zip'
    target.parent.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
        for name,data in sorted(contents.items()):
            info=zipfile.ZipInfo('puzzle_game/'+name,date_time=(2026,10,12,14,25,18))
            info.compress_type=zipfile.ZIP_DEFLATED
            archive.writestr(info,data)
    with zipfile.ZipFile(target) as archive:
        assert archive.testzip() is None
        for name,expected in inputs.items():
            assert digest(archive.read('puzzle_game/'+name)) == expected,name
        assert len(archive.namelist()) == len(contents)
    print(json.dumps({'path':str(target),'files':len(contents),'bytes':target.stat().st_size,'sha256':digest(target.read_bytes())},ensure_ascii=False))

if __name__ == '__main__':
    main()
