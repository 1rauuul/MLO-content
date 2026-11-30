from pathlib import Path
from zipfile import ZipFile
from lxml import etree
from pypdf import PdfReader
import json
import sys
import subprocess
from concurrent.futures import ThreadPoolExecutor

BASE = Path(__file__).resolve().parents[1]
PDF = BASE / 'Guia_de_usuario_CMS_MLO_v1_1.pdf'
DOCX = BASE / 'Guia_de_usuario_CMS_MLO_v1_1.docx'

if len(sys.argv) > 1 and sys.argv[1] == '--page':
    import pypdfium2 as pdfium
    page_number = int(sys.argv[2])
    pdf = pdfium.PdfDocument(str(PDF))
    page = pdf[page_number-1]
    bitmap = page.render(scale=2)
    bitmap.to_pil().save(BASE / 'revision' / f'final-page-{page_number}.png')
    bitmap.close()
    page.close()
    pdf.close()
    raise SystemExit(0)

r = PdfReader(str(PDF))
z = ZipFile(DOCX)
ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      'wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'}
d = etree.fromstring(z.read('word/document.xml'))
settings = etree.fromstring(z.read('word/settings.xml'))
styles = etree.fromstring(z.read('word/styles.xml'))
titles = [''.join(p.itertext()) for p in []]
heading_styles = styles.xpath('//w:style[w:name[@w:val="heading 1" or @w:val="Heading 1"]]/@w:styleId', namespaces=ns)
headings = [p for p in d.xpath('//w:p[w:pPr/w:pStyle]', namespaces=ns)
            if p.xpath('./w:pPr/w:pStyle/@w:val', namespaces=ns)[0] in heading_styles]
heading_texts = [''.join(p.xpath('.//w:t/text()', namespaces=ns)) for p in headings]
checks = {
    'paginas_pdf': len(r.pages),
    'figuras_con_descripcion': len(d.xpath('//wp:docPr[@descr]', namespaces=ns)),
    'capitulos': len(heading_texts)-1,
    'marcadores_indice': len(d.xpath('//w:hyperlink[@w:anchor]', namespaces=ns)),
    'paginas_vacias': [i+1 for i, page in enumerate(r.pages) if len(page.extract_text().strip()) < 80],
    'bordes_de_parrafo_en_estilos': len(styles.xpath('//w:pBdr', namespaces=ns)),
    'proteccion_del_documento': len(settings.xpath('//w:documentProtection|//w:writeProtection', namespaces=ns)),
    'indice': heading_texts,
    'texto_pagina_10': r.pages[9].extract_text()[:250],
    'texto_pagina_17': r.pages[16].extract_text()[:250],
}
print(json.dumps(checks, ensure_ascii=False, indent=2))
assert checks['paginas_pdf'] == 26
assert checks['figuras_con_descripcion'] == 20
assert checks['capitulos'] == 24
assert checks['marcadores_indice'] == 24
assert not checks['paginas_vacias']
assert checks['bordes_de_parrafo_en_estilos'] == 0
assert checks['proteccion_del_documento'] == 0
(BASE / 'revision/comprobaciones.json').write_text(json.dumps(checks, ensure_ascii=False, indent=2), encoding='utf-8')

if '--render' in sys.argv:
    def one(number):
        result = subprocess.run([sys.executable, str(Path(__file__).resolve()), '--page', str(number)], capture_output=True, text=True)
        if result.returncode:
            raise RuntimeError(result.stderr)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(one, range(1, len(r.pages)+1)))
    print(f'{len(r.pages)} páginas renderizadas por separado con PDFium.')
