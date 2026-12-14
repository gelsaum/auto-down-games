# LootRadar

Radar privado de jogos grátis para até 25 contas, incluindo o administrador. O servidor consulta [GamerPower](https://www.gamerpower.com/api-read) a cada 30 minutos para todo o grupo. Steam, Epic Games Store, GOG e itch.io são filtradas pelo campo de plataforma. O PC pode ficar desligado.

**O resgate é assistido.** Abra a oferta, confira a região, a duração da licença e o preço zero na loja. Depois de concluir, toque em **Já resgatei**. A biblioteca representa suas confirmações. O sistema não acessa contas das lojas, não compra nem baixa jogos. Os preços são referências em USD, sem verificação regional. As datas sem fuso são interpretadas como UTC e podem divergir da loja. Promoções temporárias e chaves esgotadas podem passar pelo filtro.

## Publicar no Coolify

1. Escolha um domínio com DNS apontado para a VPS, por exemplo games.example.com. No Coolify adicione o repositório GitHub, branch main, tipo Docker Compose e arquivo /compose.yaml. Configure o domínio HTTPS do serviço radar na porta interna 3000.
2. No [Google Cloud](https://console.cloud.google.com/auth/clients), configure a tela de consentimento e crie um cliente OAuth de aplicativo da Web. Cadastre como redirecionamento autorizado https://games.example.com/auth/callback com o seu domínio. Em modo de teste, adicione também os e-mails de teste no Google.
3. Preencha as variáveis de execução no Coolify conforme .env.example. BASE_URL deve ser a origem HTTPS sem barra final. ADMIN_EMAIL deve ser o endereço principal da conta Google do administrador. Copie GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET do cliente criado. Guarde as credenciais fora do Git e não as exponha no build.
4. Opcionalmente crie um bot exclusivo via /newbot no [BotFather](https://t.me/BotFather). Configure TELEGRAM_NAME sem @ e TELEGRAM_TOKEN. Deixe os dois vazios para rodar sem bot. O processo consulta atualizações por long polling, sem webhook.
5. Faça o deploy com uma réplica. Confira /health e a data da última consulta na página inicial após entrar. O teste de saúde verifica o servidor e SQLite, não as APIs externas.
6. Em **Admin**, autorize o e-mail de cada amigo e compartilhe o endereço do painel manualmente. A autorização não envia e-mail. Remover uma conta apaga seu histórico e suas sessões. Pausar interrompe novas consultas e notificações. Ao retomar, a próxima consulta pode levar 30 minutos.
7. Cada amigo escolhe lojas em **Perfil**, toca em **Vincular Telegram** e inicia o bot em até cinco minutos. O link é pessoal. Reabra o perfil para conferir. O primeiro ciclo envia as ofertas ativas elegíveis e os próximos enviam novidades e um lembrete nas últimas 24 horas quando há prazo conhecido. Use /gratis, /biblioteca ou /parar no privado.

## Operação

Node.js 24, JavaScript sem dependências externas e SQLite em /data/loot.sqlite. O volume radar-data precisa persistir entre deploys. Para backup, pare o serviço e copie todo o volume, ou use a API de backup do SQLite. Proteja cópias e logs, que podem conter dados pessoais ou códigos OAuth. O volume contém e-mail, identificador Google, chat vinculado, preferências, histórico e hashes de sessões. Não exponha o volume publicamente.

O Compose limita o serviço a 512 MiB e 0,5 CPU. São limites iniciais, sem benchmark de produção. Confira os limites efetivos e o consumo no host. Não execute réplicas concorrentes. Para testar localmente rode `node --test`. Para iniciar use `node --env-file=.env server.mjs` atrás de proxy HTTPS na porta interna 3000. O manifesto permite atalhos em navegadores compatíveis. Requer conexão.

Antes de convidar o grupo, teste com duas contas diferentes, confirme a entrega pelo bot e verifique a persistência após reiniciar. Se a consulta externa falhar, a última lista fica disponível com sua data original.
