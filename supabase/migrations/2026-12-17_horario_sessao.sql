-- Horário de início e fim do treino, informado pelo atleta ao concluir (ou
-- corrigido depois). Sem eles, o site segue calculando o horário pelos
-- registros (do primeiro ao último do dia). As regras de acesso da tabela
-- (o atleta lê, cria e corrige o próprio registro) já valem para as colunas.
alter table public.session_feedback
  add column if not exists hora_inicio time,
  add column if not exists hora_fim time;
