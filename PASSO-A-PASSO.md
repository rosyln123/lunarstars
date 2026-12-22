# Lunar Stars na Vercel

O pacote usa o projeto Supabase já indicado no site (obsrdactvnuzgdbnatdm). O cadastro e a Agenda continuam em moonval_state, linha main. Confira se um treino salvo aparece em outro aparelho. Se só aparece no seu, confira a sincronização antes de testar o push. Faça backup do projeto atual e da tabela antes de publicar.

## 1. Prepare as chaves no computador

1. Extraia o ZIP. Abra a pasta onde estão index.html e package.json.
2. Instale o Node.js LTS de nodejs.org se ainda não tiver. No Windows, abra a pasta no Explorador, clique na barra de endereço, escreva cmd e pressione Enter. No Mac, abra o Terminal nessa pasta.
3. Execute o comando abaixo uma só vez. Ele usa o Node local e não precisa de npm install.

```
node gerar-chaves.cjs
```

Guarde os três valores em um gerenciador de senhas. Copie só a parte depois do primeiro sinal de igual para cada campo correspondente. Não publique a saída no GitHub, em prints, no HTML ou em mensagens. O arquivo gerar-chaves.cjs pode ser enviado ao GitHub, pois não contém as chaves geradas.

## 2. Configure o projeto existente na Vercel

Abra o projeto em vercel.com → Settings → Environment Variables. Adicione as quatro variáveis em Production e salve.

| Nome | Valor |
| --- | --- |
| VAPID_PUBLIC | Primeiro valor gerado |
| VAPID_PRIVATE | Segundo valor gerado, privado |
| LUNAR_TOKEN | Terceiro valor gerado, privado |
| VAPID_EMAIL | Seu e-mail de contato, sem mailto: |

Em Settings → Build and Deployment, use Framework Preset “Other”, Root Directory na raiz do repositório, sem comando de build personalizado e sem forçar uma pasta dist ou public. Mantenha a instalação automática. Não precisa de Vercel Cron. Se a Vercel estiver conectada ao GitHub, confira a branch de produção em Settings → Git.

## 3. Atualize o GitHub

1. Abra o repositório lunarstars na branch que a Vercel publica. Use Add file → Upload files. Arraste o conteúdo extraído, incluindo as pastas api, lib e tests. O index.html e sw.js precisam ficar na raiz. Não envie o ZIP, node_modules, .env nem uma pasta extra envolvendo tudo.
2. Confirme em Commit changes. Na Vercel, espere o deploy aparecer como Ready em Deployments. Se configurou as variáveis depois de publicar, use Redeploy.
3. Copie o endereço fixo de produção, como https://seu-projeto.vercel.app, sem barra final. Evite o link temporário do deploy. Use esse mesmo domínio em todos os celulares.
4. Abra o endereço acrescentando /sw.js e depois /api/alertas. O primeiro deve mostrar código JavaScript. O segundo deve mostrar um JSON com key pública. Se aparecer HTML ou 404, confira a raiz, a pasta api e regras de redirecionamento. Um erro 503 indica que é preciso conferir as variáveis e republicar.

## 4. Ative o envio automático no Supabase

1. Abra o mesmo projeto Supabase usado pela Agenda. Em Integrations ou Database → Extensions, habilite Cron (pg_cron) e pg_net. Abra Vault e crie dois segredos em Add new secret.

| Nome no Vault | Valor |
| --- | --- |
| lunar_url | Endereço HTTPS fixo de produção sem barra no fim, sem /api/alertas |
| lunar_token | Exatamente o valor de LUNAR_TOKEN da Vercel |

2. No SQL Editor → New query, cole todo o conteúdo de alertas.sql e clique em Run. Isso cria o armazenamento das inscrições e o agendamento lunar-alertas. Se já houver outra automação antiga de envio para este site, confira se precisa desativá-la para evitar duplicatas.
3. Em Cron → Jobs, confira lunar-alertas ativo a cada minuto. Com aparelhos inscritos ele chama a Vercel a cada minuto enquanto houver eventos na Agenda ou testes recentes pendentes. Isso consome requisições e pode chegar a cerca de 44.640 chamadas em um mês de 31 dias. Acompanhe Usage nas duas plataformas. Para pausar, desative o job.
4. A aba Ponto é independente. Se ainda não configurou, siga INSTALAR.md e use ponto.sql e depois contas.sql uma única vez. Se ela já funciona, mantenha os vínculos e pule esse arquivo.

## 5. Teste em cada aparelho

- Android ou computador — abra o domínio de produção no Chrome ou Edge atualizado. No iPhone com iOS 16.4 ou superior, abra no Safari, toque em Compartilhar → Adicionar à Tela de Início e entre pelo novo ícone.
- Entre no perfil. Em Início, toque em Testar. Confira o volume de mídia e silencie o teste. Depois toque em Ativar alertas neste aparelho → Permitir. O texto Push inscrito confirma o cadastro do aparelho.
- Toque em Enviar push de teste para mim. Feche a aba sem sair da conta e aguarde até dois minutos. Sair da conta remove a inscrição. Cada pessoa precisa ativar no próprio aparelho. Repita se trocar de domínio, de chaves ou limpar os dados do navegador.
- Em Alertar, crie um treino para daqui a cinco minutos, horário de Brasília. Escolha Apenas na hora exata. Confira se foi salvo na nuvem. Um aparelho pode ficar com a aba aberta e outro com a aba fechada. O aviso de criação é separado do aviso de início. Um treino já dentro do prazo de antecedência pode receber diretamente o aviso antecipado.
- O site envia alertas da Agenda aos aparelhos inscritos, inclusive reservas. Confirmar na Agenda interrompe os lembretes de atraso, mantendo o aviso inicial. Silenciar afeta o alarme local. A presença oficial continua na aba Ponto.
- O toque escolhido depende de interação e da aba ativa. Com a aba fechada, o sistema escolhe o som do push. O envio por minuto, a internet e a economia de bateria podem atrasar a entrega. Para algo crítico, confirme também um despertador no Relógio. Se receber um arquivo .ics, abra e salve no calendário e verifique os lembretes.

## Se o push não chegar

Confira a permissão do site, som das notificações, modo Foco/Não Perturbe, restrições de bateria e se o navegador foi encerrado à força. Verifique se o projeto Supabase está ativo. Rode no SQL Editor após solicitar o teste.

```sql
select count(*) as aparelhos, count(teste) as testes_pendentes from lunar_push.devices;
select id,status_code,error_msg,created from net._http_response order by id desc limit 10;
```

Zero aparelhos indica que falta ativar as notificações. Sem respostas recentes, confira Cron e Vault. HTTP 401, 400 ou 403 pede revisão de lunar_token, LUNAR_TOKEN e da proteção de acesso da Vercel. HTTP 404 indica endereço ou caminho incorreto. Para 503, confira os logs da função /api/alertas, as variáveis, o projeto Supabase e a instalação do SQL. HTTP 200 confirma que a função respondeu. Um envio aceito pelo serviço de push ainda depende da entrega pelo celular.

## Privacidade

O login usa Supabase Auth. A Agenda continua compartilhada como no site original. A inscrição no push usa o perfil informado pelo navegador, sem autenticação forte. Quem tiver acesso ao site pode tentar se inscrever. Evite dados confidenciais nos títulos e adversários, que podem aparecer na tela bloqueada. A função de envio usa um segredo separado e não precisa da chave service_role. Os registros de ponto usam Supabase Auth.
