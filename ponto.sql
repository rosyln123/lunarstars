begin;
create schema ponto;
revoke all on schema ponto from public, anon, authenticated;
create table ponto.membros(uid uuid primary key references auth.users, perfil text unique not null, nome text not null, admin boolean not null default false, ativo boolean not null default true);
create table ponto.treinos(id text primary key, titulo text not null, inicio timestamptz not null, fim timestamptz not null, codigo text not null);
create table ponto.lista(treino text references ponto.treinos, pessoa uuid references ponto.membros, entrada timestamptz, motivo text, erros int default 0, primary key(treino,pessoa));
create table ponto.log(hora timestamptz default clock_timestamp(), pessoa uuid, treino text, resultado text);
revoke all on all tables in schema ponto from public, anon, authenticated;

create function public.ponto_v1(perfil_id text, acao text default 'listar', evento text default '', valor text default '')
returns jsonb language plpgsql security definer set search_path = pg_catalog,ponto as $$
declare
 u uuid := auth.uid();
 chefe boolean;
 ev jsonb;
 ini timestamptz;
 t treinos;
 l lista;
 msg text;
begin
 select admin into chefe from membros where uid=u and perfil=perfil_id and ativo;
 if not found then
   insert into log(pessoa,resultado) values(u,'Perfil sem vínculo ou divergente');
   return jsonb_build_object('erro','Confira a conta e o vínculo com a liderança.');
 end if;
 if acao='abrir' and chefe then
   select x into ev from public.moonval_state s cross join lateral jsonb_array_elements(s.data::jsonb->'events') x
   where s.id='main' and x->>'id'=evento and x->>'type' ilike any(array['%scrim%','%treino%']) limit 1;
   if ev is not null then
     ini := ((ev->>'date')::date + (ev->>'time')::time) at time zone 'America/Sao_Paulo';
   end if;
   if ini is null or now()<ini or now()>=ini+interval '15 minutes' then
     msg := 'Abra nos primeiros 15 minutos do treino da Agenda.';
   else
     insert into treinos values(evento,left(concat_ws(' • ',ev->>'type',nullif(ev->>'opponent','')),100),ini,now()+interval '15 minutes',left(replace(gen_random_uuid()::text,'-',''),6))
     on conflict do nothing;
     if found then
       insert into lista(treino,pessoa) select evento,uid from membros where ativo;
       msg := 'Chamada aberta';
     else msg := 'Chamada já aberta'; end if;
   end if;
 elsif acao in ('entrar','justificar') then
   select * into t from treinos where id=evento;
   select * into l from lista where treino=evento and pessoa=u for update;
   if not found then msg := 'Fora da lista';
   elsif l.entrada is not null then msg := 'Presença já registrada';
   elsif acao='entrar' then
     if clock_timestamp()>=t.fim then msg := 'Prazo encerrado';
     elsif l.erros>=5 then msg := 'Limite de tentativas atingido';
     elsif lower(trim(valor))=t.codigo then
       update lista set entrada=clock_timestamp() where treino=evento and pessoa=u;
       msg := 'Presença registrada';
     else
       update lista set erros=erros+1 where treino=evento and pessoa=u;
       msg := 'Código incorreto';
     end if;
   elsif now()<t.fim or l.motivo is not null or coalesce(length(trim(valor)),0) not between 3 and 500 or valor !~ '[^[:space:]]' then
     msg := 'Justificativa inválida, já enviada ou fora de hora';
   else
     update lista set motivo=trim(valor) where treino=evento and pessoa=u;
     msg := 'Justificativa enviada';
   end if;
 elsif acao is distinct from 'listar' then msg := 'Ação sem permissão';
 end if;
 if msg is not null then
   insert into log(pessoa,treino,resultado) values(u,left(evento,100),msg);
 end if;
 return jsonb_build_object('admin',chefe,'msg',msg,'treinos',(
   select jsonb_agg(jsonb_build_object('id',a.id,'titulo',a.titulo,'inicio',a.inicio,'fim',a.fim,'aberto',now()<a.fim,
   'codigo',case when chefe and now()<a.fim then a.codigo end,
   'lista',(select jsonb_agg(jsonb_build_object('eu',b.pessoa=u,'nome',m.nome,'entrada',b.entrada,'motivo',b.motivo) order by b.pessoa=u desc,m.nome)
   from lista b join membros m on m.uid=b.pessoa where b.treino=a.id and (chefe or b.pessoa=u))) order by a.inicio desc)
   from treinos a where chefe or exists(select from lista b where b.treino=a.id and b.pessoa=u)),
   'log',case when chefe then (select jsonb_agg(r) from (select hora,coalesce(m.nome,g.pessoa::text) nome,treino,resultado from log g left join membros m on m.uid=g.pessoa order by hora desc limit 100) r) end);
end $$;
revoke all on function public.ponto_v1(text,text,text,text) from public,anon;
grant execute on function public.ponto_v1(text,text,text,text) to authenticated;
commit;
