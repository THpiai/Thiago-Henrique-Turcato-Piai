-- Aplicação aérea na operação e classes de insumo nos nomes do MAPA.
-- modo_aplicacao: Terrestre, Avião ou Drone (vazio = terrestre, registros antigos).
-- aplicacao_aerea: parâmetros de voo, todos opcionais, com a unidade no nome da chave:
--   {empresa, aeronave, piloto, altura_m, faixa_m, velocidade_kmh, ponta, gota, termino "HH:MM"}.
alter table public.operacoes
  add column if not exists modo_aplicacao  text,
  add column if not exists aplicacao_aerea jsonb;

alter table public.operacoes
  add constraint operacoes_modo check (modo_aplicacao is null or modo_aplicacao in ('Terrestre','Avião','Drone')),
  add constraint operacoes_aereo check (aplicacao_aerea is null or (
        jsonb_typeof(aplicacao_aerea) = 'object'
    and length(aplicacao_aerea::text) <= 1500
    and aplicacao_aerea - array['empresa','aeronave','piloto','altura_m','faixa_m','velocidade_kmh','ponta','gota','termino'] = '{}'::jsonb
    and (not aplicacao_aerea ? 'altura_m'       or (jsonb_typeof(aplicacao_aerea->'altura_m') = 'number'       and (aplicacao_aerea->>'altura_m')::numeric       between 0.5 and 60))
    and (not aplicacao_aerea ? 'faixa_m'        or (jsonb_typeof(aplicacao_aerea->'faixa_m') = 'number'        and (aplicacao_aerea->>'faixa_m')::numeric        between 1 and 60))
    and (not aplicacao_aerea ? 'velocidade_kmh' or (jsonb_typeof(aplicacao_aerea->'velocidade_kmh') = 'number' and (aplicacao_aerea->>'velocidade_kmh')::numeric between 1 and 400))
    and (not aplicacao_aerea ? 'gota' or aplicacao_aerea->>'gota' in ('Muito fina','Fina','Média','Grossa','Muito grossa','Extremamente grossa'))
    and (not aplicacao_aerea ? 'termino' or aplicacao_aerea->>'termino' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    and coalesce(length(aplicacao_aerea->>'empresa'), 0) <= 120
    and coalesce(length(aplicacao_aerea->>'aeronave'), 0) <= 120
    and coalesce(length(aplicacao_aerea->>'piloto'), 0) <= 120
    and coalesce(length(aplicacao_aerea->>'ponta'), 0) <= 120)),
  add constraint operacoes_foto check (foto_path is null or foto_path ~ '^operacoes/[0-9a-f-]{36}\.jpg$');

-- Classes antigas nos nomes novos.
update public.insumos set classe = 'Fertilizante foliar'
  where nome in ('agPlus','ArqPlant','Boro','Magnésio Stoller','Re-leaf','Amino Zinco','StarterMn');
update public.insumos set classe = 'Bioestimulante' where nome = 'Stimulate 10x';
update public.insumos set classe = 'Fertilizante de solo' where trim(classe) in ('Adubo','Fertilizante') and nome <> 'Seed Plus';
