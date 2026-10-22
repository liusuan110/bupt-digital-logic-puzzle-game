"""Build the current LaTeX report on Windows or macOS, preserving hardware.

Run with the bundled Python.  --no-publish leaves the reviewed output untouched.
Existing verified diagrams and replay data are used; no Quartus tool is called.
"""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[2]

def run(command, cwd, log):
    result=subprocess.run(command,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
                          env={**os.environ,'MKTEXTFM':'0','PYTHONUTF8':'1'})
    log.write_bytes(result.stdout)
    if result.returncode:
        sys.stderr.write(result.stdout.decode('utf-8',errors='replace')[-6000:])
        raise SystemExit(result.returncode)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--no-publish',action='store_true')
    parser.add_argument('--render',action='store_true')
    parser.add_argument('--build-dir',type=Path,default=ROOT/'tmp/report_local_2026-10-22')
    args=parser.parse_args()
    build=args.build_dir.resolve();build.mkdir(parents=True,exist_ok=True)
    frozen=json.loads((ROOT/'evidence/preview_display_fix_build_2026-10-12.json').read_text(encoding='utf-8'))
    for name,expected in {**frozen['sourceSha256'],frozen['pof']['path']:frozen['pof']['sha256']}.items():
        actual=hashlib.sha256((ROOT/name).read_bytes()).hexdigest().upper()
        if actual!=expected:
            raise SystemExit('Frozen hardware differs: '+name)
    xelatex=os.environ.get('COURSE_XELATEX') or shutil.which('xelatex')
    if not xelatex:
        raise SystemExit('XeLaTeX not found; configure COURSE_XELATEX or PATH.')
    # Regenerate only source-preserving TeX crops.  This validates every input
    # screenshot/VCD/projection hash and is independent of desktop locale.
    run([sys.executable,str(ROOT/'mac_work/tools/generate_annotated_waves.py')],ROOT,build/'wave-source-check.txt')
    source=ROOT/'mac_work/latex'
    for number in range(1,4):
        run([xelatex,'-interaction=nonstopmode','-halt-on-error',
             '-output-directory='+str(build),'final_lab_report.tex'],source,build/f'build-pass-{number}.txt')
    log=(build/'final_lab_report.log').read_text(encoding='utf-8',errors='replace')
    severe=[line for line in log.splitlines() if any(token in line for token in
        ('Overfull','Missing character:','Undefined control sequence','LaTeX Warning:','Package fontspec Warning:'))]
    if severe:
        raise SystemExit('Review required:\n'+'\n'.join(severe))
    pdf=build/'final_lab_report.pdf'
    match=re.search(r'Output written on .*?\((\d+) pages?',log,re.S)
    print('Compiled report: '+str(pdf))
    print('Pages: '+(match.group(1) if match else 'see PDF'))
    if args.render:
        renderer=shutil.which('pdftoppm')
        if not renderer:
            raise SystemExit('pdftoppm required for --render')
        run([renderer,'-r','110','-png',str(pdf),str(build/'page')],ROOT,build/'render.txt')
    if not args.no_publish:
        target=ROOT/'mac_work/output/题目4课程实验报告_Mac修订.pdf'
        shutil.copyfile(pdf,target)
        print('Published report: '+str(target))

if __name__=='__main__':
    main()
