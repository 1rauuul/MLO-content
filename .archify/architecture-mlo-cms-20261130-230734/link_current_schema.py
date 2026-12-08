from pathlib import Path
import json
out=Path(__file__).resolve().parent
for slug in ['arquitectura','mlo-mvvm']:
    p=out/(slug+'.json');o=json.loads(p.read_text(encoding='utf-8'))
    for n in o['components']:
        if slug=='mlo-mvvm' and n['id']=='sqlite':
            n.pop('href',None)
            n['drilldowns']=[{'href':'db-mlo-actual.html','label':'SQLite v26 · código local actual'},{'href':'db-mlo.html','label':'SQLite v25 · revisión HEAD'}]
        elif slug=='arquitectura' and n['id']=='mobile':
            n.pop('href',None)
            n['drilldowns']=[{'href':'mlo-mvvm.html','label':'Arquitectura MVVM de MLO'},{'href':'db-mlo-actual.html','label':'Base de datos MLO · v26 local'}]
    o['cards'].append({'dot':'slate','title':'Revisiones de las fuentes','items':['Las vistas de comportamiento fijan los commits del CMS y MLO indicados en Fuentes. El ERD SQLite v26 enlazado incluye el cambio local practice_results mediante una copia de evidencia aislada.','Los archivos modificados que ya existían al comenzar se registran en source-state.json. Ninguno de los diagramas acredita migraciones aplicadas en una base de producción.']})
    p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
