"""Synchronize editable Word documents from the current, authoritative LaTeX.

Pandoc preserves editable OMML math and document structures. python-docx
applies the established A4 report typography and appends actual top-level RTL.
The source TeX, RTL, image files and verification data are never modified.
"""
from pathlib import Path
import argparse
import copy
import hashlib
import json
import re
import shutil
import subprocess
import sys
import unicodedata
import zipfile
from lxml import etree
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_TAB_ALIGNMENT
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.section import WD_SECTION_START
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[2]
DELIVERABLES = ROOT / "deliverables"
WORK = ROOT.parents[0] / "tmp" / "docx_current"
PANDOC = Path("C:/Users/lenovo/AppData/Local/Pandoc/pandoc.exe")
RESOURCE_PATH = ";".join(str(p) for p in (ROOT/"figures", DELIVERABLES/"assets", DELIVERABLES/"latex"))
NS = {"w":"http://schemas.openxmlformats.org/wordprocessingml/2006/main", "m":"http://schemas.openxmlformats.org/officeDocument/2006/math", "a":"http://schemas.openxmlformats.org/drawingml/2006/main"}
sys.stdout.reconfigure(encoding="utf-8",errors="replace")


def command_arg_replace(source, command, replacement):
    pattern = re.compile(r"\\" + re.escape(command) + r"\s*\{")
    result, cursor = [], 0
    while match := pattern.search(source, cursor):
        depth, i = 1, match.end()
        while depth and i < len(source):
            if source[i] == "{" and (i == 0 or source[i-1] != "\\"):
                depth += 1
            elif source[i] == "}" and (i == 0 or source[i-1] != "\\"):
                depth -= 1
            i += 1
        if depth:
            raise ValueError("Unclosed macro argument")
        result.append(source[cursor:match.start()])
        result.append(replacement(source[match.end():i-1]))
        cursor = i
    result.append(source[cursor:])
    return "".join(result)


def prepare(source):
    preamble = source.split(r"\begin{document}",1)[0]
    body = source.split(r"\end{titlepage}",1)[1]
    body = re.sub(r"\\begingroup[\s\S]*?\\tableofcontents[\s\S]*?\\endgroup", "", body)
    body = re.sub(r"\\tableofcontents", "", body)
    body = re.sub(r"\\lstinputlisting(?:\[[^\]]*\])?\{[^}]*\}", "", body)
    body = command_arg_replace(body,"sectionnote",lambda x:"\\par\\noindent " + x + "\\par")
    body = command_arg_replace(body,"keytag",lambda x:r"\textsf{"+x+"}")
    # Pandoc silently drops tabularx with project-specific L/C/Y column types.
    # Normalize only the layout declaration, retaining every caption/cell/math.
    def table_spec(match):
        original=match.group(2)
        spec=re.sub(r"[LC]\{[^{}]*\}",lambda m:"c" if m[0][0]=="C" else "l",original)
        spec=spec.replace("Y","l").replace("X","l")
        if re.search(r"[^lcr|\s]",spec):raise ValueError("Unsupported table specification: "+original)
        return r"\begin{tabular}{"+spec+"}"
    body=re.sub(r"\\begin\{(tabularx)\}\{\\textwidth\}\{([^\n]*)\}",table_spec,body)
    body=body.replace(r"\end{tabularx}",r"\end{tabular}")
    # Pandoc does not interpret listing styles, CJK font presets or page furniture.
    # These are deliberately reproduced in Word styles below, not kept as raw TeX.
    return preamble + "\n\\begin{document}\n" + body


def pandoc(data, target, extra=()):
    command = [str(PANDOC), "--from=latex", f"--to={target}", f"--resource-path={RESOURCE_PATH}", *extra]
    completed = subprocess.run(command,input=data.encode("utf-8"),cwd=DELIVERABLES/"latex",capture_output=True,check=True)
    return completed.stdout, completed.stderr.decode("utf-8",errors="replace")


def walk(node):
    if isinstance(node,dict):
        yield node
        for value in node.values():
            yield from walk(value)
    elif isinstance(node,list):
        for value in node:
            yield from walk(value)


def plain_nodes(nodes):
    parts=[]
    for node in walk(nodes):
        if node.get("t") in ("Str","Code"):
            value=node["c"]
            parts.append(value if isinstance(value,str) else value[-1])
        elif node.get("t") in ("Space","SoftBreak","LineBreak"):
            parts.append(" ")
    return "".join(parts)


def ast_audit(ast):
    nodes=list(walk(ast))
    raw=[n for n in nodes if n.get("t") in ("RawBlock","RawInline")]
    substantive=[]
    for node in raw:
        value=node.get("c",["",""])[-1]
        if not re.fullmatch(r"\s*(?:\\(?:clearpage|newpage|pagebreak|pagenumbering|setcounter|hypersetup|addcontentsline|appendix|noindent|small|normalsize|centering|renewcommand)[\s\S]*)?",value):
            substantive.append(value)
    return {"headers":sum(n.get("t")=="Header" for n in nodes),"tables":sum(n.get("t")=="Table" for n in nodes),"images":sum(n.get("t")=="Image" for n in nodes),"math":sum(n.get("t")=="Math" for n in nodes),"raw_tex":raw,"potential_substantive_raw_tex":substantive}


def font_of_style(style, east="SimSun", latin="Times New Roman", size=11, bold=False):
    style.font.name=latin
    style.font.size=Pt(size)
    style.font.bold=bold
    style.font.color.rgb=RGBColor(0,0,0)
    style.font.underline=False
    rpr=style.element.get_or_add_rPr()
    fonts=rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts=OxmlElement("w:rFonts");rpr.insert(0,fonts)
    for key,value in {"eastAsia":east,"ascii":latin,"hAnsi":latin,"cs":latin}.items():
        fonts.set(qn("w:"+key),value)
    for key in ("asciiTheme","hAnsiTheme","eastAsiaTheme","cstheme"):
        fonts.attrib.pop(qn("w:"+key),None)
    for border in style.element.findall(".//"+qn("w:pBdr")):
        border.getparent().remove(border)


def set_run(run,east="SimSun",latin="Times New Roman",size=None,bold=None):
    run.font.name=latin
    run.font.color.rgb=RGBColor(0,0,0)
    run.font.underline=False
    if size is not None:run.font.size=Pt(size)
    if bold is not None:run.bold=bold
    rpr=run._element.get_or_add_rPr()
    fonts=rpr.find(qn("w:rFonts"))
    if fonts is None:fonts=OxmlElement("w:rFonts");rpr.insert(0,fonts)
    for key,value in {"eastAsia":east,"ascii":latin,"hAnsi":latin,"cs":latin}.items():fonts.set(qn("w:"+key),value)
    for key in ("asciiTheme","hAnsiTheme","eastAsiaTheme","cstheme"):fonts.attrib.pop(qn("w:"+key),None)
    for color in rpr.findall(qn("w:color")):
        color.attrib.pop(qn("w:themeColor"),None)
        color.attrib.pop(qn("w:themeTint"),None)
        color.attrib.pop(qn("w:themeShade"),None)
        color.set(qn("w:val"),"000000")


def set_field(paragraph,instruction,cache="1"):
    run=paragraph.add_run();begin=OxmlElement("w:fldChar");begin.set(qn("w:fldCharType"),"begin");run._r.append(begin)
    text=OxmlElement("w:instrText");text.set(qn("xml:space"),"preserve");text.text=instruction;run._r.append(text)
    sep=OxmlElement("w:fldChar");sep.set(qn("w:fldCharType"),"separate");run._r.append(sep)
    cache_run=paragraph.add_run(cache);set_run(cache_run,size=9)
    end=OxmlElement("w:fldChar");end.set(qn("w:fldCharType"),"end");paragraph.add_run()._r.append(end)


def furniture(doc,title):
    for s in doc.sections:
        s.page_width=Cm(21);s.page_height=Cm(29.7)
        s.top_margin=Cm(2.45);s.bottom_margin=Cm(2.35);s.left_margin=Cm(2.35);s.right_margin=Cm(2.35)
        s.header_distance=Cm(1.25);s.footer_distance=Cm(1.15)
        s.different_first_page_header_footer=True
        header=s.header.paragraphs[0];header.clear()
        header.paragraph_format.first_line_indent=None
        header.paragraph_format.tab_stops.add_tab_stop(Cm(16.3),WD_TAB_ALIGNMENT.RIGHT)
        set_run(header.add_run("北京邮电大学·数字逻辑课程设计\t题目4：简易拼图游戏"),size=9)
        footer=s.footer.paragraphs[0];footer.clear();footer.alignment=WD_ALIGN_PARAGRAPH.CENTER
        footer.paragraph_format.first_line_indent=None
        set_field(footer,"PAGE")
    settings=doc.settings.element
    update=settings.find(qn("w:updateFields"))
    if update is None:update=OxmlElement("w:updateFields");settings.append(update)
    update.set(qn("w:val"),"true")


def body_styles(doc):
    for style in doc.styles:
        if style.type==1:
            font_of_style(style)
    normal=doc.styles["Normal"]
    normal.paragraph_format.line_spacing=1.28
    normal.paragraph_format.space_after=Pt(3)
    normal.paragraph_format.first_line_indent=Pt(22)
    normal.paragraph_format.widow_control=True
    for name,size in (("Title",26),("Subtitle",18),("Heading 1",16),("Heading 2",13),("Heading 3",11.5)):
        style=doc.styles[name];font_of_style(style,"Microsoft YaHei","Arial",size,True)
        pf=style.paragraph_format;pf.first_line_indent=Pt(0);pf.space_before=Pt(13);pf.space_after=Pt(7);pf.keep_with_next=True
    for name in ("Caption","Image Caption","Table Caption"):
        if name in doc.styles:
            style=doc.styles[name];font_of_style(style,size=10)
            style.paragraph_format.first_line_indent=Pt(0)
            style.paragraph_format.space_before=Pt(4);style.paragraph_format.space_after=Pt(7)
    for name in ("Source Code","Verbatim Char"):
        if name in doc.styles:font_of_style(doc.styles[name],"SimSun","Consolas",8)
    for p in doc.paragraphs:
        is_heading=p.style.name.startswith("Heading")
        is_caption="Caption" in p.style.name
        has_image=bool(p._p.findall(".//"+qn("w:drawing")))
        p.paragraph_format.widow_control=True
        if is_heading:
            for r in p.runs:set_run(r,"Microsoft YaHei","Arial",bold=True)
        elif is_caption:
            p.alignment=WD_ALIGN_PARAGRAPH.CENTER;p.paragraph_format.first_line_indent=Pt(0)
            for r in p.runs:set_run(r,size=10)
        elif has_image:
            p.alignment=WD_ALIGN_PARAGRAPH.CENTER;p.paragraph_format.first_line_indent=Pt(0)
            p.paragraph_format.keep_with_next=True
            p.paragraph_format.space_before=Pt(6);p.paragraph_format.space_after=Pt(3)
        else:
            for r in p.runs:set_run(r)
            if p.style.name.startswith("List") or p.style.name in ("Compact",):p.paragraph_format.first_line_indent=Pt(0)
        for border in p._p.findall(".//"+qn("w:pBdr")):border.getparent().remove(border)
    for shape in doc.inline_shapes:
        limitw,limith=Cm(15.95),Cm(14.0)
        scale=min(limitw/shape.width,limith/shape.height,1)
        shape.width=int(shape.width*scale);shape.height=int(shape.height*scale)


def tables(doc,specifications):
    if len(specifications)!=len(doc.tables):raise AssertionError("Source table count differs from converted tables")
    for table,source_spec in zip(doc.tables,specifications):
        table.alignment=WD_TABLE_ALIGNMENT.CENTER;table.autofit=False
        n=len(table.columns)
        # Preserve the source column proportions while normalizing to the page.
        tokens=re.findall(r"([LC])\{([\d.]+)cm\}|([XY])",source_spec)
        if len(tokens)!=n:raise AssertionError("Source column count differs")
        fixed=sum(float(number) for kind,number,flex in tokens if number)
        flex_count=sum(bool(flex) for kind,number,flex in tokens)
        flexible=(16.3-fixed)/flex_count if flex_count else 0
        widths=[float(number) if number else flexible for kind,number,flex in tokens]
        total=sum(widths);target=Cm(16.3)
        for column,width in zip(table.columns,widths):column.width=int(target*width/total)
        pr=table._tbl.tblPr
        for old in pr.findall(qn("w:tblBorders")):pr.remove(old)
        borders=OxmlElement("w:tblBorders")
        for name in ("top","left","bottom","right","insideH","insideV"):
            border=OxmlElement("w:"+name);border.set(qn("w:val"),"single");border.set(qn("w:sz"),"4");border.set(qn("w:color"),"D9D9D9");borders.append(border)
        pr.append(borders)
        margins=OxmlElement("w:tblCellMar")
        for name,amount in (("top",75),("bottom",75),("left",95),("right",95)):
            element=OxmlElement("w:"+name);element.set(qn("w:w"),str(amount));element.set(qn("w:type"),"dxa");margins.append(element)
        pr.append(margins)
        for row_index,row in enumerate(table.rows):
            row.height=None
            trpr=row._tr.get_or_add_trPr()
            if row_index==0:
                repeat=OxmlElement("w:tblHeader");repeat.set(qn("w:val"),"true");trpr.append(repeat)
            for col_index,cell in enumerate(row.cells):
                cell.width=table.columns[col_index].width
                cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
                tcpr=cell._tc.get_or_add_tcPr()
                if row_index==0:
                    shade=OxmlElement("w:shd");shade.set(qn("w:fill"),"F1F1F1");tcpr.append(shade)
                for p in cell.paragraphs:
                    p.paragraph_format.first_line_indent=Pt(0);p.paragraph_format.space_before=Pt(0);p.paragraph_format.space_after=Pt(1)
                    p.paragraph_format.line_spacing=1.15
                    p.paragraph_format.keep_with_next=False
                    source_center=tokens[col_index][0]=="C"
                    p.alignment=WD_ALIGN_PARAGRAPH.CENTER if row_index==0 or source_center else WD_ALIGN_PARAGRAPH.LEFT
                    for r in p.runs:set_run(r,size=10,bold=row_index==0)


def cover(doc,title,report):
    # Authoritative source uses the same university/course identity and metadata.
    body=doc._element.body
    existing=list(body)
    def paragraph(text,style="Normal",size=16,bold=False,before=0,after=0):
        p=doc.add_paragraph(style=style)
        p.alignment=WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent=Pt(0)
        p.paragraph_format.space_before=Pt(before);p.paragraph_format.space_after=Pt(after)
        p.paragraph_format.keep_with_next=True
        set_run(p.add_run(text),"Microsoft YaHei" if bold else "SimSun","Times New Roman",size,bold)
        return p._p
    components=[paragraph("北京邮电大学",size=25,bold=True,before=48,after=15),
                paragraph("数字电路与逻辑设计实验（下）" if report else "数字逻辑课程设计",size=17,after=70),
                paragraph(title,"Title",27,True,after=16),paragraph("简易拼图游戏",size=20,bold=True,after=20),
                paragraph("多解确认与共享时基版本",size=14,after=64)]
    for line in ("姓名：刘稣安","学号：2024210879","班级：2024211204","目标器件：Intel/Altera MAX II EPM1270T144C5","开发环境：Quartus II 9.1","工程版本：2026年10月12日"):
        components.append(paragraph(line,size=12,after=12))
    components.append(paragraph("2026年10月",size=16,before=36,after=12))
    # Explicit cover-page break; following text stays in original converted order.
    br=doc.add_paragraph();br.paragraph_format.first_line_indent=Pt(0);br.add_run().add_break(WD_BREAK.PAGE);components.append(br._p)
    for element in components:body.remove(element)
    for element in reversed(components):body.insert(0,element)
    for element in components:
        element_p=element.find(qn("w:pPr"))
        if element_p is not None:
            for item in element_p.findall(qn("w:pBdr")):element_p.remove(item)


def add_static_toc(doc):
    # An outline remains visible before Word has refreshed its pagination fields.
    headings=[p for p in doc.paragraphs if p.style.name in ("Heading 1","Heading 2")]
    if not headings:return
    target=headings[0]
    title=target.insert_paragraph_before("目录","Heading 1")
    title.paragraph_format.page_break_before=True
    for p in headings:
        if p.text=="摘要":continue
        item=target.insert_paragraph_before(p.text)
        item.paragraph_format.first_line_indent=Pt(0)
        item.paragraph_format.left_indent=Cm(.65 if p.style.name=="Heading 2" else 0)
        item.paragraph_format.space_after=Pt(3)
        item.paragraph_format.keep_with_next=False
        for r in item.runs:set_run(r,size=10.5)
    target.paragraph_format.page_break_before=True


def normalized_prose(text):
    # Pandoc restores typographic quote characters omitted by plain AST tokens.
    return "".join(c for c in text if not c.isspace() and unicodedata.category(c)[0] not in ("P","Z"))


def captions(doc,ast):
    figures,tables_count=0,0
    caption_nodes=[n for n in walk(ast) if n.get("t") in ("Figure","Table")]
    for node in caption_nodes:
        caption=plain_nodes(node["c"][1])
        matches=[p for p in doc.paragraphs if normalized_prose(p.text)==normalized_prose(caption)]
        if not matches:raise AssertionError("Converted caption missing: "+caption)
        p=matches[0]
        is_figure=node["t"]=="Figure"
        if is_figure:figures+=1;number=figures
        else:tables_count+=1;number=tables_count
        p.style=doc.styles["Caption"]
        p.alignment=WD_ALIGN_PARAGRAPH.CENTER;p.paragraph_format.first_line_indent=Pt(0)
        p.paragraph_format.space_before=Pt(4);p.paragraph_format.space_after=Pt(7)
        p.paragraph_format.keep_with_next=not is_figure
        prefix="图" if is_figure else "表"
        if p.runs:p.runs[0].text=f"{prefix} {number}  "+p.runs[0].text
        for run in p.runs:set_run(run,size=10)
    return {"figures":figures,"tables":tables_count}


def append_code(doc):
    lines=(ROOT/"puzzle_game_top.vhd").read_text(encoding="utf-8-sig").splitlines()
    headings=[p for p in doc.paragraphs if "带注释顶层VHDL代码" in p.text]
    if headings:
        headings[-1].paragraph_format.page_break_before=True
    for index,line in enumerate(lines,1):
        p=doc.add_paragraph()
        p.paragraph_format.first_line_indent=Pt(-23);p.paragraph_format.left_indent=Pt(23)
        p.paragraph_format.space_before=Pt(0);p.paragraph_format.space_after=Pt(0)
        p.paragraph_format.line_spacing=1.04;p.paragraph_format.keep_with_next=False
        set_run(p.add_run(f"{index:03d}  {line}"),"SimSun","Consolas",7.8)
    return lines


def text_tokens(doc):
    xml=doc._element
    return "".join(xml.xpath(".//w:t/text()"))


def audit_output(doc,ast,lines):
    counts=ast_audit(ast)
    xml=doc._element
    expected_plain=plain_nodes(ast)
    actual=text_tokens(doc)
    normalized=normalized_prose
    # Compare every prose Str/Code token before formatting and code append.
    missing=[]
    for node in walk(ast):
        if node.get("t") in ("Para","Plain","Header"):
            content=node["c"][-1] if node["t"]=="Header" else node["c"]
            text=plain_nodes(content)
            if len(normalized(text))>=15 and normalized(text) not in normalized(actual):missing.append(text)
    if lines:
        actual_lines=[p.text[5:] for p in doc.paragraphs if re.match(r"^\d{3}  ",p.text)]
        if actual_lines != lines:raise AssertionError("Top-level RTL appendix line mismatch")
    return {"ast":counts,"docx":{"paragraphs":len(doc.paragraphs),"tables":len(doc.tables),"inline_images":len(doc.inline_shapes),"omml_math":len(xml.xpath(".//m:oMath")),"rtl_lines":len(lines or [])},"prose_missing":missing}


def build_one(stem,target,reference,report=False):
    source=(DELIVERABLES/"latex"/(stem+".tex")).read_text(encoding="utf-8-sig")
    prepared=prepare(source)
    astbytes,warnings=pandoc(prepared,"json")
    ast=json.loads(astbytes)
    if warnings:print(stem,"AST WARNINGS",warnings)
    print(stem,"AST",json.dumps(ast_audit(ast),ensure_ascii=False))
    if args.audit_only:return
    raw=WORK/(stem+"_pandoc.docx")
    output,warnings=pandoc(prepared,"docx",["--standalone","--number-sections",f"--reference-doc={reference}",f"--output={raw}"])
    if warnings:print(stem,"DOCX WARNINGS",warnings)
    doc=Document(raw)
    source_specs=re.findall(r"\\begin\{tabularx\}\{\\textwidth\}\{([^\n]*)\}",source)
    body_styles(doc);tables(doc,source_specs)
    title="题目4课程实验报告" if report else "题目4实际设计方案"
    cover(doc,title,report);furniture(doc,title);caption_counts=captions(doc,ast)
    add_static_toc(doc)
    lines=append_code(doc) if report else []
    # Ensure the global setting also governs Native Word equations.
    audit=audit_output(doc,ast,lines)
    audit["captions"]=caption_counts
    if audit["prose_missing"]:raise AssertionError("Converted prose differs: "+json.dumps(audit["prose_missing"],ensure_ascii=False))
    if audit["prose_missing"]:print("CONTENT AUDIT",json.dumps(audit["prose_missing"],ensure_ascii=False,indent=2))
    if audit["docx"]["tables"]!=audit["ast"]["tables"]:raise AssertionError("Table count mismatch")
    if audit["docx"]["inline_images"]!=audit["ast"]["images"]:raise AssertionError("Image count mismatch")
    if audit["docx"]["omml_math"]<audit["ast"]["math"]:raise AssertionError("Native math lost")
    doc.core_properties.author="刘稣安";doc.core_properties.title=title;doc.core_properties.subject="简易拼图游戏 多解确认与共享时基 2026年10月12日"
    doc.save(target)
    (WORK/(stem+"_audit.json")).write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding="utf-8")
    print("SAVED",target,json.dumps(audit["docx"],ensure_ascii=False))
    return audit


parser=argparse.ArgumentParser()
parser.add_argument("--audit-only",action="store_true")
args=parser.parse_args()
WORK.mkdir(parents=True,exist_ok=True)
scheme=DELIVERABLES/"题目4实际设计方案.docx"
reportdraft=DELIVERABLES/"题目4实验报告工作稿.docx"
report=DELIVERABLES/"题目4课程实验报告.docx"
build_one("actual_design_scheme",scheme,scheme)
build_one("final_lab_report",report,reportdraft,True)
if not args.audit_only:
    shutil.copyfile(report,reportdraft)
    print("SYNCHRONIZED DRAFT",reportdraft)
