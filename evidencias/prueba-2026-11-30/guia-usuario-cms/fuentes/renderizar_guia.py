"""Usa el rasterizador del skill con el PDF exportado por Word en Windows.

No se utiliza LibreOffice del sistema. El documento se pagina con Word y se
rasteriza mediante pdf2image/Poppler del runtime de documentos de Codex.
"""
import importlib.util
import os
import sys
from pathlib import Path

RUNTIME = Path.home() / '.cache/codex-runtimes/codex-primary-runtime/dependencies'
SKILL = Path.home() / '.codex/plugins/cache/openai-primary-runtime/documents/26.1112.11217/skills/documents'
os.environ['PATH'] = str(RUNTIME / 'native/poppler/Library/bin') + os.pathsep + os.environ['PATH']
spec = importlib.util.spec_from_file_location('cms_docx_renderer', SKILL / 'render_docx.py')
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)

def word_pdf(doc_path, user_profile, out_dir, stem, verbose=False):
    pdf = Path(sys.argv[1]).resolve().with_suffix('.pdf')
    if not pdf.exists():
        raise FileNotFoundError(f'Exporta el documento con Word antes de renderizar: {pdf}')
    if pdf.stat().st_mtime < Path(sys.argv[1]).resolve().stat().st_mtime:
        raise RuntimeError('El PDF es anterior al DOCX; vuelve a exportar con Word.')
    return str(pdf), 'PDF exportado con Microsoft Word 16 en Windows.'

renderer.convert_to_pdf = word_pdf
# Poppler para Windows puede perder glifos reutilizados al rasterizar varias
# páginas en un proceso. Una invocación por página conserva todos los textos.
original_convert_from_path = renderer.convert_from_path

def per_page_convert(pdf_path, *args, **kwargs):
    from concurrent.futures import ThreadPoolExecutor
    page_count = renderer.pdfinfo_from_path(pdf_path)['Pages']
    kwargs.pop('thread_count', None)
    def one(number):
        local = dict(kwargs)
        local['output_file'] = f'page_single_{number:03d}'
        return original_convert_from_path(pdf_path, *args, first_page=number,
                                         last_page=number, thread_count=1, **local)
    with ThreadPoolExecutor(max_workers=4) as pool:
        groups = list(pool.map(one, range(1, page_count+1)))
    return [path for group in groups for path in group]

renderer.convert_from_path = per_page_convert
renderer.main()
