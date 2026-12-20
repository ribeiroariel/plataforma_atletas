-- =============================================================================
-- Detalhes do treino (20/12/2026)
--
-- Rodar UMA vez no SQL Editor do Supabase (produção). Pode rodar de novo sem
-- medo. O site funciona sem isto: até rodar, o que é novo fica guardado só no
-- aparelho do atleta (ou sem gravar, no caso do esforço por série).
-- =============================================================================

-- 1) Intervalo com centésimos de segundo (era inteiro). Os valores antigos não
--    mudam: 65 continua 65.
alter table public.exercise_logs
  alter column descanso_seg type numeric(7,2);

-- 2) Percepção de esforço de cada série (1 a 10, opcional).
alter table public.exercise_logs
  add column if not exists esforco smallint
  check (esforco is null or (esforco between 1 and 10));

-- 3) Onde e quando dói.
alter table public.session_feedback
  add column if not exists dor_local text check (dor_local is null or char_length(dor_local) <= 300),
  add column if not exists dor_momento text check (dor_momento is null or char_length(dor_momento) <= 300);

-- 4) Detalhes de cada exercício de uma sessão: observação, troca de exercício,
--    séries de aquecimento e o motivo de tirar ou colocar série.
create table if not exists public.exercise_details (
  id               uuid primary key default gen_random_uuid(),
  athlete_id       uuid not null references public.athletes (id) on delete cascade,
  training_plan_id uuid not null references public.training_plans (id) on delete cascade,
  session_key      text not null check (char_length(session_key) <= 60),
  item_index       integer not null check (item_index >= 0),
  nota             text check (nota is null or char_length(nota) <= 1000),
  substituto_nome  text check (substituto_nome is null or char_length(substituto_nome) <= 120),
  substituto_tipo  text check (substituto_tipo is null or char_length(substituto_tipo) <= 30),
  -- [{"kg": 40, "reps": 8}, ...]
  aquecimento      jsonb not null default '[]'::jsonb check (jsonb_typeof(aquecimento) = 'array'),
  -- Quantas séries o atleta decidiu fazer, se mudou o que estava na planilha.
  series           smallint check (series is null or (series between 1 and 20)),
  -- [{"acao": "tirar", "serie": 4, "motivo": "...", "em": "..."}]
  ajustes          jsonb not null default '[]'::jsonb check (jsonb_typeof(ajustes) = 'array'),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (training_plan_id, session_key, item_index)
);
create index if not exists exercise_details_athlete_idx on public.exercise_details (athlete_id);

alter table public.exercise_details enable row level security;
alter table public.exercise_details force row level security;

-- Mesmas regras dos registros: o atleta lê e muda o que é dele; o treinador
-- vinculado só lê.
drop policy if exists exercise_details_select_athlete_own on public.exercise_details;
create policy exercise_details_select_athlete_own on public.exercise_details for select to authenticated
  using (athlete_id in (select a.id from public.athletes a where a.user_id = auth.uid()));

drop policy if exists exercise_details_select_coach_linked on public.exercise_details;
create policy exercise_details_select_coach_linked on public.exercise_details for select to authenticated
  using (athlete_id in (select ca.athlete_id from public.coach_athletes ca where ca.coach_id = auth.uid()));

drop policy if exists exercise_details_insert_athlete_own on public.exercise_details;
create policy exercise_details_insert_athlete_own on public.exercise_details for insert to authenticated
  with check (
    athlete_id in (select a.id from public.athletes a where a.user_id = auth.uid())
    and training_plan_id in (
      select tp.id from public.training_plans tp
      join public.athletes a on a.id = tp.athlete_id
      where a.user_id = auth.uid()
    )
  );

drop policy if exists exercise_details_update_athlete_own on public.exercise_details;
create policy exercise_details_update_athlete_own on public.exercise_details for update to authenticated
  using (athlete_id in (select a.id from public.athletes a where a.user_id = auth.uid()))
  with check (
    athlete_id in (select a.id from public.athletes a where a.user_id = auth.uid())
    and training_plan_id in (
      select tp.id from public.training_plans tp
      join public.athletes a on a.id = tp.athlete_id
      where a.user_id = auth.uid()
    )
  );

drop policy if exists exercise_details_delete_athlete_own on public.exercise_details;
create policy exercise_details_delete_athlete_own on public.exercise_details for delete to authenticated
  using (athlete_id in (select a.id from public.athletes a where a.user_id = auth.uid()));

-- Faz a API do Supabase enxergar as colunas novas na hora.
notify pgrst, 'reload schema';
