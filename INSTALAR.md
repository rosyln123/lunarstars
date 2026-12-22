# Ponto de treino • Lunar Stars

1. No projeto Supabase usado pelo site, abra SQL Editor e execute ponto.sql uma vez. Mantenha o esquema ponto privado. A função pública exige uma sessão autenticada.
2. Em Authentication → Users, crie uma conta de e-mail e senha para cada pessoa, inclusive a liderança. Confirme a identidade e o e-mail de cada uma antes de vincular. Use senhas individuais diferentes dos PINs. Copie o UID de cada conta.
3. Consulte os IDs dos perfis pelo SQL Editor.

```sql
select p->>'id' as perfil, p->>'name' as nome, p->>'nick' as nick
from public.moonval_state s cross join lateral
jsonb_array_elements(s.data::jsonb->'roster') p where s.id='main';
```

4. Substitua os três valores abaixo e execute uma vez por pessoa. Use true no último campo apenas para quem pode abrir chamadas e ler todas as justificativas e logs.

```sql
insert into ponto.membros(uid,perfil,nome,admin)
values ('UID_DO_AUTH','ID_DO_PERFIL','APELIDO',false);
```

5. Substitua index.html no repositório e publique como de costume. Nunca envie credenciais ou a chave service_role ao GitHub. Teste primeiro com duas contas em ambiente de teste.

## Uso

Agende um Scrim na Agenda e aguarde a sincronização. Na aba Ponto, entre com e-mail e senha. A liderança escolhe o treino e abre a chamada nos primeiros 15 minutos do horário de Brasília. O código fica visível para a liderança durante 15 minutos a partir da abertura. Anuncie na call. Quem já estava na aba deve tocar em Atualizar. Cada pessoa, inclusive quem abriu, informa o código. Cinco erros bloqueiam novas entradas naquele treino.

A lista inclui todos os vínculos ativos na abertura, independentemente da escalação. Sem abertura não há faltas. Alterar ou apagar um evento na Agenda não muda uma chamada aberta. Para desativar um vínculo, execute no SQL Editor, substituindo o ID.

```sql
update ponto.membros set ativo=false where perfil='ID_DO_PERFIL';
```

O servidor calcula a falta pelo prazo mesmo com o site fechado. Abra Ponto ou toque em Atualizar para ver o pedido de justificativa. O envio é único e mantém a falta no histórico. Evite dados sensíveis. A liderança vê as últimas 100 ações na aba. A tabela ponto.log guarda o histórico completo. Defina com a equipe um prazo de retenção e faça a limpeza pelo SQL Editor.

O código pode ser compartilhado. O log registra ações autenticadas tratadas pela função, incluindo erros que podem ser acidentais. Não identifica participação real em voz. A Agenda e o login original por PIN continuam dependendo do estado compartilhado do site. Confira o evento antes de abrir a chamada. Sair do ponto descarta o token da memória da página.
