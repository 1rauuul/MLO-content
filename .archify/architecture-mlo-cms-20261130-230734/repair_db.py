from pathlib import Path
import json
p=Path(__file__).resolve().parent/'db-cms.json'
o=json.loads(p.read_text(encoding='utf-8'))
affected={'course_access_granted_by_teachers','class_invitations_created_by_teachers','releases_v3_published_by_teachers','class_releases_v3_published_by_teachers','releases_published_by_teachers','class_releases_published_by_teachers','lesson_extras_teacher_id_teachers'}
for r in o['relationships']:
    if r['id'] in affected:r['toSide']='top'
p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
