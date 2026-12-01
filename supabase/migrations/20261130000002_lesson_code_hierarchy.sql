-- Código visible de lección con jerarquía unidad.subtema.lección.
-- No cambia content_id: la identidad de la lección y el progreso se conservan.
with numbered as (
  select l.id,
         u.number as unit_number,
         t.position + 1 as topic_number,
         row_number() over (
           partition by l.topic_id
           order by l.position, l.code, l.id
         ) as lesson_number
    from lessons l
    join units u on u.id = l.unit_id
    join topics t on t.id = l.topic_id
)
update lessons l
   set code = n.unit_number || '.' || n.topic_number || '.' || n.lesson_number
  from numbered n
 where n.id = l.id
   and l.code is distinct from
       n.unit_number || '.' || n.topic_number || '.' || n.lesson_number;
