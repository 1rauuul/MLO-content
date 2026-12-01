"""Añade solo un índice al DOCX del usuario, conservando las partes originales."""
from pathlib import Path
from zipfile import ZipFile
from lxml import etree
from datetime import datetime
import json
import shutil
import sys

BASE = Path(__file__).resolve().parents[1]
TARGET = BASE / 'guiaCMS.docx'
QA = BASE / 'revision/indice-guiaCMS'
QA.mkdir(parents=True, exist_ok=True)
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
W = '{' + NS['w'] + '}'
TAG = 'cms_indice_usuario_20261130'

def node(name, attrs=None, text=None):
    x = etree.Element(W+name)
    for k,v in (attrs or {}).items(): x.set(W+k, str(v))
    if text is not None: x.text = text
    return x

def run(text, bold=False, size=22):
    r = node('r'); pr = node('rPr')
    pr.append(node('rFonts', {'ascii':'Arial', 'hAnsi':'Arial'}))
    pr.append(node('sz', {'val':size}))
    pr.append(node('color', {'val':'000000'}))
    if bold: pr.append(node('b'))
    r.append(pr); t=node('t',text=text); t.set('{http://www.w3.org/XML/1998/namespace}space','preserve'); r.append(t)
    return r

with ZipFile(TARGET) as z:
    infos = z.infolist()
    original_parts = {i.filename:z.read(i.filename) for i in infos}
root = etree.fromstring(original_parts['word/document.xml'])
body = root.find('w:body', NS)
original_nodes = [etree.tostring(x, method='c14n') for x in body]
existing = body.xpath('./w:sdt[w:sdtPr/w:tag[@w:val=$tag]]',namespaces=NS,tag=TAG)

if '--pages' in sys.argv:
    pages = json.loads((QA/'paginas.json').read_text(encoding='utf-8-sig'))
    assert len(existing)==1
    for f in existing[0].xpath('.//w:fldSimple',namespaces=NS):
        bookmark=f.get(W+'instr').split()[1]
        texts=f.xpath('.//w:t',namespaces=NS)
        texts[0].text=str(pages[bookmark])
else:
    if existing: raise RuntimeError('El índice ya existe; no se inserta otro.')
    styles=etree.fromstring(original_parts['word/styles.xml'])
    hids=styles.xpath('//w:style[w:name[@w:val="heading 1" or @w:val="Heading 1"]]/@w:styleId',namespaces=NS)
    headings=[]
    for x in body:
        ids=x.xpath('./w:pPr/w:pStyle/@w:val',namespaces=NS)
        if x.tag==W+'p' and ids and ids[0] in hids:
            title=''.join(x.xpath('.//w:t/text()',namespaces=NS)).strip()
            anchors=x.xpath('./w:bookmarkStart/@w:name',namespaces=NS)
            anchor=next((a for a in anchors if a.startswith('cap_')),None)
            if title and anchor: headings.append((x,title,anchor))
    assert headings, 'No hay títulos con marcadores para construir el índice.'
    backup=BASE/'versiones'/('guiaCMS_antes_del_indice_'+datetime.now().strftime('%Y%m%d_%H%M%S')+'.docx')
    backup.parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(TARGET,backup)
    (QA/'original.json').write_text(json.dumps({'backup':str(backup),'capitulos':[{'titulo':t,'marcador':a} for _,t,a in headings]},ensure_ascii=False,indent=2),encoding='utf-8')
    block=node('sdt'); props=node('sdtPr'); props.append(node('alias',{'val':'Índice'})); props.append(node('tag',{'val':TAG})); block.append(props)
    content=node('sdtContent'); block.append(content)
    title=node('p'); ppr=node('pPr'); ppr.append(node('pStyle',{'val':hids[0]})); title.append(ppr); title.append(run('Índice',bold=True,size=38)); content.append(title)
    for n,(_,text,anchor) in enumerate(headings,1):
        p=node('p'); pr=node('pPr'); pr.append(node('spacing',{'after':'130','line':'240','lineRule':'auto'}))
        tabs=node('tabs'); tabs.append(node('tab',{'val':'right','leader':'dot','pos':'9864'})); pr.append(tabs); p.append(pr)
        link=node('hyperlink',{'anchor':anchor}); link.append(run(text)); p.append(link)
        tr=node('r'); tr.append(node('tab')); p.append(tr)
        field=node('fldSimple',{'instr':f'PAGEREF {anchor} \\h'}); field.append(run(str(n+2))); p.append(field)
        content.append(p)
    pb=node('p'); rr=node('r'); rr.append(node('br',{'type':'page'})); pb.append(rr); content.append(pb)
    body.insert(body.index(headings[0][0]),block)

parts=dict(original_parts)
parts['word/document.xml']=etree.tostring(root,encoding='UTF-8',xml_declaration=True,standalone=True)
temp=TARGET.with_suffix('.indice.tmp.docx')
with ZipFile(temp,'w') as z:
    for info in infos: z.writestr(info,parts[info.filename])
shutil.copyfile(temp,TARGET)
temp.unlink()

# Todos los elementos originales del cuerpo y todas las demás partes del ZIP
# deben permanecer intactos; se excluye únicamente el índice añadido.
meta=json.loads((QA/'original.json').read_text(encoding='utf-8'))
with ZipFile(meta['backup']) as a, ZipFile(TARGET) as b:
    changed=[n for n in a.namelist() if a.read(n)!=b.read(n)]
    assert changed==['word/document.xml'],changed
    before=etree.fromstring(a.read('word/document.xml')).find('w:body',NS)
    after=etree.fromstring(b.read('word/document.xml')).find('w:body',NS)
    inserted=after.xpath('./w:sdt[w:sdtPr/w:tag[@w:val=$tag]]',namespaces=NS,tag=TAG)
    assert len(inserted)==1
    after.remove(inserted[0])
    assert len(before)==len(after)
    assert all(etree.tostring(x,method='c14n')==etree.tostring(y,method='c14n') for x,y in zip(before,after))
report={'archivo':str(TARGET),'entradas':len(meta['capitulos']),'partes_modificadas':changed,'contenido_original_intacto':True}
(QA/'verificacion.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False))
