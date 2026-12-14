# LootRadar

Radar privado de jogos grátis para até 25 contas, incluindo o administrador. O servidor consulta [GamerPower](https://www.gamerpower.com/api-read) a cada 30 minutos para todo o grupo. Steam, Epic Games Store, GOG e itch.io são filtradas pelo campo de plataforma. O PC pode ficar desligado.

**O resgate é assistido.** Abra a oferta, confira a região, a duração da licença e o preço zero na loja. Depois de concluir, toque em **Já resgatei**. A biblioteca representa suas confirmações. O sistema não acessa contas das lojas, não compra nem baixa jogos. Os preços são referências em USD, sem verificação regional. As datas sem fuso são interpretadas como UTC e podem divergir da loja. Promoções temporárias e chaves esgotadas podem passar pelo filtro.

## Atualizar da v0.1 para a v0.2

1. Faça um backup consistente do volume existente antes da atualização. Não remova o volume. Mantenha as variáveis, a porta, uma única réplica e o mesmo serviço no Coolify.
2. Faça o redeploy da main. O SQLite cria colunas adicionais na inicialização. Para voltar à versão anterior, restaure também o backup anterior, pois a v0.1 insere por posição.
3. Confira Admin, última sincronização, acessos e biblioteca. O último acesso conta leituras autenticadas do painel a partir desta versão. A CPU é uma amostra do processo a cada 5 segundos em relação a um núcleo. A memória é o RSS do processo. Os horários de falha são históricos.
4. Em Admin, a atualização manual respeita um intervalo mínimo de um minuto entre tentativas e não roda em paralelo. Pausar uma loja oculta suas ofertas e interrompe os alertas sem apagar resgates. A consulta compartilhada da GamerPower continua.
5. O filtro Ofertas e as notificações excluem acesso temporário e títulos identificados como sempre gratuitos. Todos os tipos exibe essas categorias. A classificação usa pistas textuais e não comprova o preço, a disponibilidade ou a duração da licença. Ofertas com mesma loja, tipo e título normalizado são agrupadas na visualização. O destaque considera o maior preço de referência entre ofertas diretas filtradas.

O backend consulta apenas o primeiro redirecionamento com HEAD em URLs /open/ da [GamerPower](https://www.gamerpower.com/), até 24 por ciclo, com cache de um dia. Quando a resposta aponta para uma página de produto HTTPS reconhecida, o botão Abrir loja usa o destino sem parâmetros. Para chaves, destinos desconhecidos ou erros, o botão Ver oferta permanece na fonte. A aba Integrações mostra o estado das fontes e o vínculo real do Telegram. Não há vinculação das contas de lojas nem resgate automático.

## Publicar no Coolify

1. Escolha um domínio com DNS apontado para a VPS, por exemplo games.example.com. No Coolify adicione o repositório GitHub, branch main, tipo Docker Compose e arquivo /compose.yaml. Configure o domínio HTTPS do serviço radar na porta interna 3000.
2. No [Google Cloud](https://console.cloud.google.com/auth/clients), configure a tela de consentimento e crie um cliente OAuth de aplicativo da Web. Cadastre como redirecionamento autorizado https://games.example.com/auth/callback com o seu domínio. Em modo de teste, adicione também os e-mails de teste no Google.
3. Preencha as variáveis de execução no Coolify conforme .env.example. BASE_URL deve ser a origem HTTPS sem barra final. ADMIN_EMAIL deve ser o endereço principal da conta Google do administrador. Copie GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET do cliente criado. Guarde as credenciais fora do Git e não as exponha no build.
4. Opcionalmente crie um bot exclusivo via /newbot no [BotFather](https://t.me/BotFather). Configure TELEGRAM_NAME sem @ e TELEGRAM_TOKEN. Deixe os dois vazios para rodar sem bot. O processo consulta atualizações por long polling, sem webhook.
5. Faça o deploy com uma réplica. Confira /health e a data da última consulta na página inicial após entrar. O teste de saúde verifica o servidor e SQLite, não as APIs externas.
6. Em **Admin**, autorize o e-mail de cada amigo e compartilhe o endereço do painel manualmente. A autorização não envia e-mail. Remover uma conta apaga seu histórico e suas sessões. Pausar interrompe novas consultas e notificações. Ao retomar, a próxima consulta pode levar 30 minutos.
7. Cada amigo escolhe lojas em **Integrações**, toca em **Vincular Telegram** e inicia o bot em até cinco minutos. O link é pessoal. Reabra a aba Integrações para conferir. O primeiro ciclo envia as ofertas ativas elegíveis e os próximos enviam novidades e um lembrete nas últimas 24 horas quando há prazo conhecido. Use /gratis, /biblioteca ou /parar no privado.

## Operação

Node.js 24, JavaScript sem dependências externas e SQLite em /data/loot.sqlite. O volume radar-data precisa persistir entre deploys. Para backup, pare o serviço e copie todo o volume, ou use a API de backup do SQLite. Proteja cópias e logs, que podem conter dados pessoais ou códigos OAuth. O volume contém e-mail, identificador Google, chat vinculado, preferências, histórico e hashes de sessões. Não exponha o volume publicamente.

O Compose limita o serviço a 512 MiB e 0,5 CPU. São limites iniciais, sem benchmark de produção. Confira os limites efetivos e o consumo no host. Não execute réplicas concorrentes. Para testar localmente rode `node --test`. Para iniciar use `node --env-file=.env server.mjs` atrás de proxy HTTPS na porta interna 3000. O manifesto permite atalhos em navegadores compatíveis. Requer conexão.

Antes de convidar o grupo, teste com duas contas diferentes, confirme a entrega pelo bot e verifique a persistência após reiniciar. Se a consulta externa falhar, a última lista fica disponível com sua data original.
