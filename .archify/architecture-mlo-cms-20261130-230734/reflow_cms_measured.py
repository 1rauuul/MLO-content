from pathlib import Path
import json
out=Path(__file__).resolve().parent
p=out/'db-cms.json'
o=json.loads((out/'db-cms.before-reflow.json').read_text(encoding='utf-8'))
columns=[['Identidad docente','Operación'],['Catálogo editorial'],['Actividades'],['Bibliografía'],['Grupos y acceso'],['Alumnado','Publicación e historial']]
for col,domains in enumerate(columns):
    row=0
    for domain in domains:
        for e in o['entities']:
            if e['tag']==domain:e['col']=col;e['row']=row;row+=1
p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
