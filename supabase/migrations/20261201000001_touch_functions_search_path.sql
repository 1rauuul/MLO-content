-- Fija el search_path de las funciones de trigger (lint function_search_path_mutable).
-- Como queda vacío, todas las referencias del cuerpo van calificadas.
create or replace function public.touch_class_content_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_course uuid;
  v_topic uuid;
begin
  if tg_op = 'DELETE' then
    v_course := old.course_id;
    v_topic := old.topic_id;
  else
    v_course := new.course_id;
    v_topic := new.topic_id;
  end if;

  if v_topic is null then
    return null;
  end if;

  insert into public.class_content_changes (class_id, topic_id, changed_at)
  select c.id, v_topic, pg_catalog.now()
    from public.classes c
   where c.content_course_id = v_course
      or c.course_id = v_course
  on conflict (class_id, topic_id)
  do update set changed_at = excluded.changed_at;

  return null;
end;
$$;

create or replace function public.touch_class_structure_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_course uuid;
  v_unit uuid;
  v_topic uuid;
begin
  if tg_table_name = 'units' then
    if tg_op = 'DELETE' then
      return null;
    end if;
    v_course := new.course_id;
    v_unit := new.id;

    insert into public.class_content_changes (class_id, topic_id, changed_at)
    select c.id, t.id, pg_catalog.now()
      from public.classes c
      join public.topics t on t.unit_id = v_unit and t.archived_at is null
     where c.content_course_id = v_course
        or c.course_id = v_course
    on conflict (class_id, topic_id)
    do update set changed_at = excluded.changed_at;

    return null;
  end if;

  if tg_table_name = 'topics' then
    if tg_op = 'DELETE' then
      return null;
    end if;
    v_course := new.course_id;
    v_topic := new.id;

    insert into public.class_content_changes (class_id, topic_id, changed_at)
    select c.id, v_topic, pg_catalog.now()
      from public.classes c
     where c.content_course_id = v_course
        or c.course_id = v_course
    on conflict (class_id, topic_id)
    do update set changed_at = excluded.changed_at;

    return null;
  end if;

  return null;
end;
$$;
