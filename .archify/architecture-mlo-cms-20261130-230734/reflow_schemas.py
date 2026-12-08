from pathlib import Path
import json,shutil
out=Path(__file__).resolve().parent
placements={
 'db-cms':[['Identidad docente','Alumnado'],['Catálogo editorial','Publicación e historial'],['Actividades','Operación'],['Bibliografía','Grupos y acceso']],
 'db-mlo':[['Cuenta y sesión','Caché y control'],['Contenido local','Actividades'],['Cursos y clases','Progreso personal']],
}
for slug,columns in placements.items():
    p=out/(slug+'.json');o=json.loads(p.read_text(encoding='utf-8'))
    backup=out/(slug+'.before-reflow.json')
    if not backup.exists():shutil.copyfile(p,backup)
    for col,domains in enumerate(columns):
        row=0
        for domain in domains:
            for e in o['entities']:
                if e['tag']==domain:e['col']=col;e['row']=row;row+=1
    p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
