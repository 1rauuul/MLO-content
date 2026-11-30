-- Preguntas reutilizables, independientes de una evaluación o release.
create table question_bank (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references teachers (id) on delete cascade,
  topic_id uuid not null references topics (id) on delete cascade,
  type text not null check (type in ('mcq', 'order', 'fill', 'match', 'crossword')),
  prompt text not null check (length(trim(prompt)) > 0),
  options jsonb not null default '[]'::jsonb,
  answer integer not null default 0 check (answer >= 0),
  config jsonb not null default '{}'::jsonb,
  explanation text not null default '',
  created_at timestamptz not null default now()
);
create index question_bank_teacher_topic_idx on question_bank (teacher_id, topic_id, created_at);
alter table question_bank enable row level security;
