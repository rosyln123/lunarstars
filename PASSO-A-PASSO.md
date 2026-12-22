# Operação na Vercel e no Neon

O banco de produção já foi criado. Não execute neon.sql novamente nele. A migração inicial excluiu PINs, fotos, senhas e e-mails. A versão 2.3 recebeu verificadores bcrypt para 14 perfis antigos em lunar.legacy_access. Cada ativação consome o verificador e grava a senha escolhida com scrypt. Há um limite de cinco tentativas por perfil a cada 15 minutos. A senha anterior confirma o perfil. A posse da caixa de e-mail não é verificada automaticamente. Cada pessoa cadastra seus dados no site e pode enviar uma foto nova. O banco antigo permanece separado.

## Primeiro acesso de liderança

No projeto lunarstars-db, branch main, abra o SQL Editor. A pessoa precisa ter concluído o cadastro no site. Confirme a identidade e o endereço por um canal privado antes de liberar os dados da equipe. Use um comando por vez para cada liderança, substituindo o e-mail. Para esses perfis, faça a liberação diretamente por SQL antes de aprovar como membro comum.

```sql
select ponto.confirmar_lider('clara','ENDERECO_CONFIRMADO_DA_CLARA');
select ponto.confirmar_lider('Mica','ENDERECO_CONFIRMADO_DA_MICA');
```

Ao desligar um membro, marque ativo como false em ponto.membros. Preserve os registros anteriores conforme a política de privacidade do time.

## Configuração técnica

- DATABASE_URL vem da integração Neon na Vercel, apenas em Production. A aplicação usa sessões e senhas protegidas por scrypt na API do servidor. O cadastro não depende do SMTP para abrir uma solicitação. Para contas sem senha anterior, a liderança confirma o e-mail antes de aprovar o vínculo. Não há recuperação automática por e-mail.
- VAPID_EMAIL identifica o contato do push. O Gmail usa GMAIL_USER ou o remetente salvo em lunar.mail_settings, com a senha de aplicativo dessa mesma conta. Mantenha VAPID_PUBLIC e VAPID_PRIVATE já configuradas. Só gere novas chaves com node gerar-chaves.cjs se estiver configurando outro projeto. LUNAR_TOKEN era usado apenas na versão anterior.
- Em Conta Google da equipe, habilite verificação em duas etapas e gere uma senha de app se disponível. Em Vercel → lunarstars → Settings → Environment Variables, salve a senha de app como GMAIL_APP_PASSWORD do tipo Secret em Production. Não use a senha normal nem envie a chave no chat. Depois faça um Redeploy. Não é necessário configurar SMTP no Supabase.
- Os avisos são programados por evento em Vercel Queues. O plano gratuito tem limites de uso. Acompanhe as métricas nas duas plataformas. A ausência de horário exato garantido também se aplica ao push.
- Para uma instalação nova, use uma base PostgreSQL dedicada, execute neon.sql uma vez e inicialize a linha main em public.moonval_state com os dados da equipe em JSONB. Não publique esses dados ou arquivos .env. O código no GitHub não contém uma cópia da equipe.
