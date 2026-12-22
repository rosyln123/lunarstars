begin;
create table ponto.pedidos(uid uuid primary key references auth.users on delete cascade, perfil text not null, criado timestamptz default now());
create table ponto.entregas(perfil text, decisao text, tentativa timestamptz default now(), enviado boolean default false, primary key(perfil,decisao));
alter table ponto.pedidos enable row level security;
alter table ponto.entregas enable row level security;
revoke all on ponto.pedidos,ponto.entregas from public,anon,authenticated;

create function public.lunar_conta(acao text, alvo text default '') returns jsonb
language plpgsql security definer set search_path=pg_catalog,ponto as $$
declare
 u uuid:=auth.uid();
 m membros;
 p jsonb;
 pedido pedidos;
begin
 if acao='status' then return jsonb_build_object('vinculado',exists(select from membros where perfil=alvo)); end if;
 if not exists(select from auth.users where id=u and email_confirmed_at is not null and email is not null) then raise exception 'Confirme seu e-mail'; end if;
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
   return coalesce((select jsonb_agg(jsonb_build_object('uid',r.uid,'nome',x->>'name','email',a.email)) from pedidos r join auth.users a on a.id=r.uid, public.moonval_state s, lateral jsonb_array_elements(s.data->'roster') x where s.id='main' and x->>'id'=r.perfil),'[]');
 end if;
 select * into pedido from pedidos where uid=alvo::uuid for update;
 if not found then raise exception 'Solicitação não encontrada'; end if;
 if acao='aprovar' then
   select x into p from public.moonval_state s, lateral jsonb_array_elements(s.data->'roster') x where s.id='main' and x->>'id'=pedido.perfil;
   if p is null then raise exception 'Perfil ausente'; end if;
   insert into membros(uid,perfil,nome) values(pedido.uid,pedido.perfil,p->>'name');
   delete from pedidos where perfil=pedido.perfil;
 elsif acao='recusar' then delete from pedidos where uid=pedido.uid;
 else raise exception 'Ação inválida'; end if;
 insert into log(pessoa,resultado) values(u,acao||' vínculo '||pedido.perfil);
 return '{"ok":true}';
end $$;
revoke all on function public.lunar_conta(text,text) from public;
grant execute on function public.lunar_conta(text,text) to anon,authenticated;

-- Aprovação manual da primeira liderança, somente pelo proprietário do banco.
create function ponto.confirmar_lider(apelido text, endereco text) returns void
language plpgsql set search_path=pg_catalog,ponto as $$
declare r pedidos;
begin
 if lower(apelido) not in ('clara','mica') then raise exception 'Perfil não autorizado'; end if;
 select d.* into strict r from pedidos d join auth.users a on a.id=d.uid, public.moonval_state s,lateral jsonb_array_elements(s.data->'roster') x
 where s.id='main' and x->>'id'=d.perfil and lower(x->>'name')=lower(apelido) and lower(a.email)=lower(endereco) and a.email_confirmed_at is not null;
 insert into membros(uid,perfil,nome,admin) values(r.uid,r.perfil,apelido,true);
 delete from pedidos where perfil=r.perfil;
 insert into log(pessoa,resultado) values(r.uid,'Liderança confirmada pelo proprietário');
end $$;
revoke all on function ponto.confirmar_lider(text,text) from public,anon,authenticated;

create function public.lunar_resultado(segredo text, alvo text, decisao text, concluir boolean default false)
returns text language plpgsql security definer set search_path=pg_catalog,ponto as $$
declare destino text;
begin
 if segredo is null or segredo is distinct from (select decrypted_secret from vault.decrypted_secrets where name='lunar_token')
 or not exists(select from membros where uid=auth.uid() and admin and ativo) then raise exception 'Sem permissão'; end if;
 if decisao not in ('approved','disapproved') or not exists(select from public.moonval_state s,lateral jsonb_array_elements(s.data->'roster') x where s.id='main' and x->>'id'=alvo and x->>'trialDecision'=decisao) then raise exception 'Resultado ausente'; end if;
 if concluir then update entregas set enviado=true where perfil=alvo and entregas.decisao=$3;return 'ok';end if;
 select a.email into destino from membros m join auth.users a on a.id=m.uid where m.perfil=alvo and m.ativo and a.email_confirmed_at is not null;
 if destino is null then return null; end if;
 insert into entregas(perfil,decisao) values(alvo,$3) on conflict on constraint entregas_pkey do update set tentativa=now() where not entregas.enviado and entregas.tentativa<now()-interval '5 minutes';
 if not found then return null; end if;
 return destino;
end $$;
revoke all on function public.lunar_resultado(text,text,text,boolean) from public,anon;
grant execute on function public.lunar_resultado(text,text,text,boolean) to authenticated;
commit;
