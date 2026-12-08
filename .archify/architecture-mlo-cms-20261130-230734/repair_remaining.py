from pathlib import Path
import json
out=Path(__file__).resolve().parent
for slug in ['db-cms','contenido-estados']:
    p=out/(slug+'.json');o=json.loads(p.read_text(encoding='utf-8'))
    if slug=='db-cms':
        for r in o['relationships']:
            if r['id']=='releases_course_id_courses':r['toSide']='top'
    else:
        for n in o['states']:
            if n['id']=='staged':n['label']='Disponible';n['sublabel']='Cambio en caché'
            if n['id']=='blocked':n['label']='Diferida';n['sublabel']='Actividad en curso'
            if n['id']=='current':n['label']='Vigente';n['sublabel']='applied_hash actualizado'
    p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
