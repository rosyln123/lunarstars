-- Execute depois de criar os dois segredos no Vault e ativar Cron e pg_net.
begin;
create schema if not exists lunar_push;
revoke all on schema lunar_push from public, anon, authenticated;
create table if not exists lunar_push.devices(
 endpoint text primary key, player text not null, sub jsonb not null,
 teste timestamptz, last_test timestamptz
);
create table if not exists lunar_push.sent(
 endpoint text references lunar_push.devices on delete cascade,
 wave text, sent_at timestamptz default now(), primary key(endpoint,wave)
);
revoke all on all tables in schema lunar_push from public,anon,authenticated;

-- Só a função da Vercel conhece o segredo. Nenhuma chave de administrador é necessária.
create or replace function public.lunar_alertas(segredo text, operacao text, dados jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,lunar_push as $$
declare
 chave text;
 ep text := dados->'sub'->>'endpoint';
 agenda jsonb;
begin
 select decrypted_secret into chave from vault.decrypted_secrets where name='lunar_token';
 if chave is null or length(chave)<32 or segredo is distinct from chave then
   raise exception 'Acesso negado';
 end if;
 if operacao='ativar' then
   insert into devices(endpoint,player,sub) values(ep,dados->>'player',dados->'sub')
   on conflict(endpoint) do update set player=excluded.player,sub=excluded.sub;
 elsif operacao='sair' then
   delete from devices where endpoint=ep and sub=dados->'sub';
 elsif operacao='teste' then
   update devices set teste=now(),last_test=now() where endpoint=ep and sub=dados->'sub'
     and (last_test is null or last_test<now()-interval '60 seconds');
   if not found then return 'false'; end if;
 elsif operacao='fila' then
   delete from sent where sent_at<now()-interval '2 days';
   select data::text::jsonb into agenda from public.moonval_state where id='main';
   return jsonb_build_object('events',coalesce(agenda->'events',agenda->'matches','[]'),
     'devices',(select coalesce(jsonb_agg(jsonb_build_object('sub',d.sub,'player',d.player,'teste',d.teste,
     'sent',(select jsonb_agg(wave) from sent where endpoint=d.endpoint))),'[]') from devices d));
 elsif operacao='ok' then
   insert into sent(endpoint,wave) values(ep,dados->>'wave') on conflict do nothing;
   update devices set teste=null where endpoint=ep and teste=(dados->>'teste')::timestamptz;
 else raise exception 'Operação inválida';
 end if;
 return 'true';
end $$;
revoke all on function public.lunar_alertas(text,text,jsonb) from public,authenticated;
grant execute on function public.lunar_alertas(text,text,jsonb) to anon;

create or replace function lunar_push.tick() returns void language plpgsql security definer
set search_path=pg_catalog,lunar_push as $$
declare
 destino text;
 chave text;
begin
 select decrypted_secret into destino from vault.decrypted_secrets where name='lunar_url';
 select decrypted_secret into chave from vault.decrypted_secrets where name='lunar_token';
 if destino is null or destino !~ '^https://[a-zA-Z0-9.-]+$' or chave is null or length(chave)<32 then
   raise exception 'Confira lunar_url e lunar_token no Vault';
 end if;
 if exists(select from devices) and (exists(select from devices where teste>now()-interval '5 minutes') or exists(select from public.moonval_state where id='main' and jsonb_array_length(data->'events')>0)) then
   perform net.http_post(url:=destino||'/api/alertas',headers:=jsonb_build_object(
    'Content-Type','application/json','Authorization','Bearer '||chave),body:='{}'::jsonb,timeout_milliseconds:=25000);
 end if;
end $$;
revoke all on function lunar_push.tick() from public,anon,authenticated;
select lunar_push.tick();
select cron.schedule('lunar-alertas','* * * * *','select lunar_push.tick()');
commit;
