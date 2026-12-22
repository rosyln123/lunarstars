begin;
create schema lunar;
revoke all on schema lunar from public;
create table public.moonval_state(id text primary key,data jsonb not null,updated_at timestamptz default now());
revoke all on public.moonval_state from public;
create table lunar.accounts(id uuid primary key default gen_random_uuid(),email text unique not null,hash text not null,email_confirmed_at timestamptz);
create table if not exists lunar.legacy_access(perfil text primary key, verifier text not null);
revoke all on lunar.legacy_access from public;
create table lunar.sessions(digest text primary key,uid uuid references lunar.accounts,expires timestamptz default now()+interval '12 hours');
create table lunar.limits(k text primary key,hits int,until_at timestamptz);
create table lunar.devices(endpoint text primary key,player text not null,sub jsonb not null);
create table lunar.sent(endpoint text references lunar.devices on delete cascade,wave text,created timestamptz default now(),primary key(endpoint,wave));

create schema ponto;
revoke all on schema ponto from public;
create table ponto.membros(uid uuid primary key references lunar.accounts, perfil text unique not null, nome text not null, admin boolean not null default false, ativo boolean not null default true);
create table ponto.treinos(id text primary key, titulo text not null, inicio timestamptz not null, fim timestamptz not null, codigo text not null);
create table ponto.lista(treino text references ponto.treinos, pessoa uuid references ponto.membros, entrada timestamptz, motivo text, erros int default 0, primary key(treino,pessoa));
create table ponto.log(hora timestamptz default clock_timestamp(), pessoa uuid, treino text, resultado text);
revoke all on all tables in schema ponto from public;

create function public.ponto_v1(perfil_id text, acao text default 'listar', evento text default '', valor text default '')
returns jsonb language plpgsql security invoker set search_path = pg_catalog,ponto as $$
declare
 u uuid := nullif(current_setting('lunar.uid',true),'')::uuid;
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
revoke all on function public.ponto_v1(text,text,text,text) from public;



create table ponto.pedidos(uid uuid primary key references lunar.accounts on delete cascade, perfil text not null, criado timestamptz default now());
create table ponto.entregas(perfil text, decisao text, tentativa timestamptz default now(), enviado boolean default false, primary key(perfil,decisao));
alter table ponto.pedidos enable row level security;
alter table ponto.entregas enable row level security;
revoke all on ponto.pedidos,ponto.entregas from public;

create function public.lunar_conta(acao text, alvo text default '') returns jsonb
language plpgsql security invoker set search_path=pg_catalog,ponto as $$
declare
 u uuid:=nullif(current_setting('lunar.uid',true),'')::uuid;
 m membros;
 p jsonb;
 pedido pedidos;
begin
 if acao='status' then return jsonb_build_object('vinculado',exists(select from membros where perfil=alvo)); end if;
 if not exists(select from lunar.accounts where id=u and email is not null) then raise exception 'Confirme seu e-mail'; end if;
 select * into m from membros where uid=u;
 if m.uid is not null and not m.ativo then raise exception 'Conta inativa'; end if;
 if acao='entrar' then
   if m.uid is not null then
     if m.perfil<>alvo then raise exception 'Este e-mail pertence a outro perfil'; end if;
     return jsonb_build_object('ok',true,'admin',m.admin);
   end if;
   if exists(select from membros where perfil=alvo) then raise exception 'Perfil já vinculado'; end if;
   if not exists(select from public.moonval_state s, lateral jsonb_array_elements(s.data->'roster') x where s.id='main' and x->>'id'=alvo) then raise exception 'Perfil não encontrado'; end if;
   insert into pedidos(uid,perfil) values(u,alvo) on conflict(uid) do nothing;
   if not exists(select from pedidos where uid=u and perfil=alvo) then raise exception 'Há outro vínculo em análise'; end if;
   return jsonb_build_object('pendente',true);
 end if;
 if not coalesce(m.admin,false) then raise exception 'Sem permissão'; end if;
 if acao='pendentes' then
   return coalesce((select jsonb_agg(jsonb_build_object('uid',r.uid,'nome',x->>'name','email',a.email)) from pedidos r join lunar.accounts a on a.id=r.uid, public.moonval_state s, lateral jsonb_array_elements(s.data->'roster') x where s.id='main' and x->>'id'=r.perfil),'[]');
 end if;
 select * into pedido from pedidos where uid=alvo::uuid for update;
 if not found then raise exception 'Solicitação não encontrada'; end if;
 if acao='aprovar' then
   select x into p from public.moonval_state s, lateral jsonb_array_elements(s.data->'roster') x where s.id='main' and x->>'id'=pedido.perfil;
   if p is null then raise exception 'Perfil ausente'; end if;
   insert into membros(uid,perfil,nome) values(pedido.uid,pedido.perfil,p->>'name');
   update lunar.accounts set email_confirmed_at=now() where id=pedido.uid;
   delete from pedidos where perfil=pedido.perfil;
 elsif acao='recusar' then delete from pedidos where uid=pedido.uid;
 else raise exception 'Ação inválida'; end if;
 insert into log(pessoa,resultado) values(u,acao||' vínculo '||pedido.perfil);
 return '{"ok":true}';
end $$;
revoke all on function public.lunar_conta(text,text) from public;


-- Aprovação manual da primeira liderança, somente pelo proprietário do banco.
create function ponto.confirmar_lider(apelido text, endereco text) returns void
language plpgsql set search_path=pg_catalog,ponto as $$
declare r pedidos;
begin
 if lower(apelido) not in ('clara','mica') then raise exception 'Perfil não autorizado'; end if;
 select d.* into strict r from pedidos d join lunar.accounts a on a.id=d.uid, public.moonval_state s,lateral jsonb_array_elements(s.data->'roster') x
 where s.id='main' and x->>'id'=d.perfil and lower(x->>'name')=lower(apelido) and lower(a.email)=lower(endereco);
 update lunar.accounts set email_confirmed_at=now() where id=r.uid;
 insert into membros(uid,perfil,nome,admin) values(r.uid,r.perfil,apelido,true);
 delete from pedidos where perfil=r.perfil;
 insert into log(pessoa,resultado) values(r.uid,'Liderança confirmada pelo proprietário');
end $$;
revoke all on function ponto.confirmar_lider(text,text) from public;

create function public.lunar_resultado(alvo text, decisao text, concluir boolean default false)
returns text language plpgsql security invoker set search_path=pg_catalog,ponto as $$
declare destino text;
begin
 if not exists(select from membros where uid=nullif(current_setting('lunar.uid',true),'')::uuid and admin and ativo) then raise exception 'Sem permissão'; end if;
 if decisao not in ('approved','disapproved') or not exists(select from public.moonval_state s,lateral jsonb_array_elements(s.data->'roster') x where s.id='main' and x->>'id'=alvo and x->>'trialDecision'=decisao) then raise exception 'Resultado ausente'; end if;
 if concluir then update entregas set enviado=true where perfil=alvo and entregas.decisao=$2;return 'ok';end if;
 select a.email into destino from membros m join lunar.accounts a on a.id=m.uid where m.perfil=alvo and m.ativo and a.email_confirmed_at is not null;
 if destino is null then return null; end if;
 insert into entregas(perfil,decisao) values(alvo,$2) on conflict on constraint entregas_pkey do update set tentativa=now() where not entregas.enviado and entregas.tentativa<now()-interval '5 minutes';
 if not found then return null; end if;
 return destino;
end $$;
revoke all on function public.lunar_resultado(text,text,boolean) from public;



revoke all on all tables in schema lunar,ponto from public;
commit;

create table if not exists lunar.mail_settings(id int primary key, sender text not null, diagnostic text, checked_at timestamptz);
