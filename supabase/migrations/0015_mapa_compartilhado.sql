-- Link só de leitura do mapa dos talhões (15/12/2026, pedido do Thiago): emprestar a
-- visualização a um cooperado sem conta e sem nenhuma outra função do app.
--
-- Como protege:
-- * Quem abre o link não entra no app nem vê tabela nenhuma: só chama a função
--   mapa_compartilhado(token), que devolve apenas nome, área, contorno e cultura atual
--   dos talhões ativos e desenhados. Nada de operações, insumos, custos, estoque ou equipe.
-- * O token tem 256 bits aleatórios (impossível de adivinhar) e só o dono vê os tokens.
-- * O dono pode pôr validade e revogar a qualquer momento; o link para de funcionar na hora.

create table public.mapa_links (
  id           uuid primary key default gen_random_uuid(),
  token        text not null unique
               default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  para         text not null check (length(para) between 1 and 80),
  expira_em    timestamptz,
  revogado_em  timestamptz,
  acessos      integer not null default 0,
  ultimo_acesso timestamptz,
  criado_por   uuid references public.pessoas(id) default auth.uid(),
  created_at   timestamptz not null default now(),
  constraint mapa_links_token_forte check (token ~ '^[0-9a-f]{64}$'),
  constraint mapa_links_validade check (expira_em is null or expira_em > created_at)
);
alter table public.mapa_links enable row level security;
create policy dono_le     on public.mapa_links for select to authenticated using (privado.eh_dono());
create policy dono_cria   on public.mapa_links for insert to authenticated with check (privado.eh_dono());
create policy dono_altera on public.mapa_links for update to authenticated using (privado.eh_dono()) with check (privado.eh_dono());
revoke all on public.mapa_links from anon;

-- O que o cooperado recebe. Token inválido, vencido ou revogado → nulo.
create function public.mapa_compartilhado(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare l public.mapa_links;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into l from public.mapa_links
   where token = p_token and revogado_em is null and (expira_em is null or expira_em > now());
  if not found then return null; end if;
  update public.mapa_links set acessos = acessos + 1, ultimo_acesso = now() where id = l.id;
  return jsonb_build_object(
    'para', l.para,
    'expira_em', l.expira_em,
    'talhoes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'nome', t.nome, 'area_ha', t.area_ha, 'contorno', t.contorno,
               'cultura', (select c.cultura from public.ciclos c
                            where c.talhao_id = t.id and c.excluido_em is null
                            order by case c.status when 'Em andamento' then 0 when 'Planejado' then 1 else 2 end,
                                     c.data_plantio desc nulls last
                            limit 1))
             order by t.nome)
        from public.talhoes t
       where t.ativo and t.contorno is not null), '[]'::jsonb));
end $$;
revoke all on function public.mapa_compartilhado(text) from public;
grant execute on function public.mapa_compartilhado(text) to anon, authenticated;
