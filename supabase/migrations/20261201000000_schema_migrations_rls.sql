-- Tabla interna del runner de migraciones: no debe ser accesible vía PostgREST.
-- Sin políticas, RLS deja fuera a anon/authenticated; el rol que ejecuta
-- scripts/migrate.ts es el owner y sigue accediendo.
alter table public.schema_migrations enable row level security;

-- Refuerzo para Supabase. En Postgres sin esos roles (p. ej. Cloud SQL) no aplica.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.schema_migrations from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table public.schema_migrations from authenticated;
  end if;
end
$$;
