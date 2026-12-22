# Contas, ponto e resultados de tryout

## No site

1. Se já tem perfil, selecione o apelido. No primeiro acesso, informe seu e-mail e uma senha nova de pelo menos oito caracteres. Toque em Cadastrar meu e-mail e senha. Evite reutilizar o PIN anterior porque a versão antiga guardava os PINs no cadastro compartilhado.
2. Quem ainda não tem perfil usa Primeiro acesso e informa e-mail e senha ao criar o perfil. Para Tryout, complete também os dados da segunda etapa.
3. Confirme a mensagem recebida, volte ao site, selecione o perfil e use Entrar. Isso registra a solicitação de vínculo. Aguarde a liderança. Depois da aprovação, use Entrar normalmente. O e-mail permanece salvo no Supabase Auth. O navegador pede login novamente quando a página recarrega.
4. A liderança confere a identidade fora do site e aprova o vínculo em Ponto. Para perfis novos também é preciso liberar o cadastro na fila de aprovação da equipe. Essa aprovação é diferente do resultado do tryout.
5. Ao aprovar ou reprovar um tryout, o site tenta enviar o resultado ao endereço confirmado após salvar na nuvem. A mensagem de status informa se o envio foi confirmado. Não há reenvio automático de falhas nem envio retroativo.

## Ativação da liderança pelo proprietário do Supabase

A primeira aprovação precisa ser feita pelo proprietário no SQL Editor. Quando Clara e Mica já tiverem confirmado o e-mail e clicado em Entrar, confira os pedidos com a consulta abaixo. Verifique a identidade com cada pessoa antes de liberar o acesso a justificativas e e-mails. Não aprove esses dois perfis como membros comuns antes da ativação administrativa.

```sql
select x->>'name' as perfil, a.email
from ponto.pedidos d join auth.users a on a.id=d.uid,
public.moonval_state s, lateral jsonb_array_elements(s.data->'roster') x
where s.id='main' and x->>'id'=d.perfil and lower(x->>'name') in ('clara','mica');
```

Execute uma linha por vez, substituindo o texto entre aspas pelo endereço verificado da respectiva pessoa.

```sql
select ponto.confirmar_lider('clara','EMAIL_CONFIRMADO_DA_CLARA');
select ponto.confirmar_lider('Mica','EMAIL_CONFIRMADO_DA_MICA');
```

## Gmail

No Google da equipe, habilite a verificação em duas etapas e gere senhas de app exclusivas para os dois serviços, se disponíveis. Não use a senha normal. Não envie esses valores em conversa, no GitHub ou em scripts.

- Na Vercel, em lunarstars → Settings → Environment Variables, adicione GMAIL_APP_PASSWORD como Secret de Production com a senha de app do Gmail da equipe. Faça Redeploy. Essa variável permite enviar os resultados de tryout.
- Em Supabase → Authentication → Emails → SMTP Settings, ative SMTP customizado para permitir cadastros externos. Configure remetente e usuário com o Gmail da equipe, nome Lunar Stars, servidor smtp.gmail.com, porta 465 e a segunda senha de app. Salve e confira os limites de envio em Authentication → Rate Limits. Sem SMTP próprio, o serviço padrão do Supabase restringe os destinatários e a frequência.
- Confira o endereço do site em Authentication → URL Configuration. Teste primeiro com uma conta autorizada pela equipe. Não faça aprovações de tryout fictícias em perfis reais.

## Ponto

Agende um Scrim e confira a sincronização. A liderança abre a chamada nos primeiros 15 minutos do horário de Brasília. Anuncie o código na call. Todos os vínculos ativos, inclusive liderança, têm 15 minutos a partir da abertura para registrar a presença. Cinco erros bloqueiam a entrada naquele treino. Sem abertura não há faltas. Um código pode ser repassado e não comprova participação em voz.

A falta é calculada pelo horário do servidor mesmo com o site fechado. Abra Ponto ou toque em Atualizar para enviar a justificativa única. A liderança vê as últimas 100 ações. Evite dados sensíveis nas justificativas. Para desativar o acesso de alguém que saiu, atualize ativo para false na tabela ponto.membros pelo painel privado. O cadastro antigo da Agenda continua sendo compartilhado entre clientes. Não use esse cadastro para armazenar senhas ou informações privadas.

## Instalação em banco novo

Com a tabela moonval_state existente, execute ponto.sql uma vez, depois contas.sql uma vez. Ative RLS nas tabelas quando o editor solicitar. Siga PASSO-A-PASSO.md para configurar alertas.sql. Não repita a criação de tabelas no projeto que já as possui.
