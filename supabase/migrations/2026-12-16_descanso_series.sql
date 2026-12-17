-- =============================================================================
-- Intervalo real entre séries + apagar o total do dia (16/12/2026)
--
-- Rodar UMA vez no SQL Editor do Supabase (produção). Pode rodar de novo sem
-- medo: usa "if not exists".
--
-- descanso_seg: tempo, em segundos, entre gravar a série anterior do mesmo
-- exercício (mesma sessão) e gravar esta. O site calcula na primeira vez que
-- a série é gravada; corrigir a carga depois não muda o valor. Fica vazio na
-- primeira série do exercício e quando passou de 30 min.
--
-- O site funciona sem isto: antes da migração ele grava a série sem o
-- intervalo e não mostra o intervalo no histórico.
-- =============================================================================

alter table public.exercise_logs
  add column if not exists descanso_seg integer
  check (descanso_seg is null or (descanso_seg between 1 and 1800));

-- -----------------------------------------------------------------------------
-- Total do dia que não sumia
--
-- training_data não tinha política de DELETE. Quando o atleta apagava a última
-- série de carga de um dia, o site tentava apagar o total do dia (volume_carga)
-- e o banco ignorava sem dar erro: o total ficava sobrando na Evolução e no
-- "kg somados na semana".
-- -----------------------------------------------------------------------------
drop policy if exists training_data_delete_athlete_own on public.training_data;
create policy training_data_delete_athlete_own
  on public.training_data for delete
  to authenticated
  using (
    athlete_id in (
      select a.id from public.athletes a where a.user_id = auth.uid()
    )
  );
