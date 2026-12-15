# LootRadar

Radar privado de jogos grátis para até 25 contas, incluindo o administrador. O servidor consulta [GamerPower](https://www.gamerpower.com/api-read) a cada 30 minutos para todo o grupo. Steam, Epic Games Store, GOG e itch.io são filtradas pelo campo de plataforma. O PC pode ficar desligado.

**Por padrão, o resgate é assistido.** Abra a oferta, confira a região, a duração da licença e o preço zero na loja. Depois de concluir, toque em **Já resgatei**. A biblioteca representa suas confirmações. O servidor principal não envia pedidos nem baixa jogos. Os preços são referências em USD, sem verificação regional. As datas sem fuso são interpretadas como UTC e podem divergir da loja. Promoções temporárias e chaves esgotadas podem passar pelo filtro.

## v0.7 · Integrações

Em **Integrações → Resgate na loja**, escolha Paraguai (padrão) ou Brasil para as consultas pessoais e para os links e prazos da Epic nos alertas. **Consultar minhas ofertas** compara o catálogo com os jogos pendentes no painel, inclusive quando os alertas pessoais estão desligados. O Telegram respeita as lojas selecionadas. A preferência fica em epic_region e não muda a região da conta na loja. No Telegram, /epic meus usa a região salva. O diagnóstico administrativo /epic continua usando PY.

O administrador vê o endereço de retorno e as variáveis ausentes em **Perfil Epic Games**. A presença das variáveis não valida credenciais. O login é opcional e não dá acesso a pedidos. A opção experimental fica em **Avançado** e exige contato prévio do agente local. A VPS não finaliza compras.

## v0.6 · Epic no Telegram

Com o bot configurado, cada sincronização bem-sucedida consulta também a Epic PY se a loja estiver ativa. Nos alertas novos e lembretes, ofertas com título único e endereço compatível recebem link direto e prazo da Epic. Edições especiais pedem conferência manual. Sem correspondência ou com falha na Epic, continua o alerta comum. A consulta não altera prazos no painel nem adiciona jogos ausentes do GamerPower.

No privado, membros vinculados podem pedir até cinco ofertas pendentes com /epic (PY) ou /epic BR. A região do comando vale só para a consulta. O administrador mantém o diagnóstico completo e pode testar a visão pessoal com `/epic meus`. Nenhuma variável adicional é necessária.

## v0.5 · Diagnóstico da Epic na VPS

Atualize pelo Coolify sem alterar variáveis. No chat privado do administrador com o bot, envie `/epic` para o Paraguai ou `/epic BR` para o Brasil. Também disponível em **Admin → Diagnóstico da Epic**. O comando consulta a partir do servidor, sem agente local, login na Epic ou pedido. A resposta pode ficar em cache por um minuto por país. As novas mensagens de texto do bot usam links sem prévia automática.

A comparação considera o catálogo público de promoções da Epic, sujeito a mudanças e restrições regionais. Conta apenas jogos base com preço original positivo, preço promocional zero, oferta ativa por mais de dois minutos e endereço de produto reconhecido. A correspondência usa o último lote disponível, independentemente de filtros pessoais e de pausas dos alertas. Confira a data de sincronização em Admin. Uma consulta bem-sucedida não confirma propriedade, elegibilidade da conta ou capacidade de concluir o checkout. Esta etapa não transfere o agente para o servidor.

## v0.4 · Piloto opcional da Epic

[Instalação individual, limites e testes](agent/README.md). Faça backup do volume, mantenha as variáveis existentes e atualize a main no Coolify. As tabelas agents e attempts são criadas na inicialização. O piloto começa desligado. Somente um agente instalado separadamente, com chave individual, sessão própria e autorização explícita no painel pode tentar finalizar pedidos na Epic. A simulação é o padrão após parear. A chave não concede acesso às credenciais da loja. O serviço na VPS continua usando apenas o radar e o Telegram até a instalação do agente. Steam e GOG continuam com confirmação manual.

## v0.3 · Integrações e listas pessoais

Faça um backup do volume antes de atualizar. Mantenha o serviço, o volume e as variáveis existentes. O redeploy cria tabelas novas sem alterar os registros da v0.2. Nenhuma credencial nova é obrigatória.

Em **Integrações → Jogos que já tenho**, escolha a loja e cole um título por linha, ou abra um TXT ou JSON da sua biblioteca. O navegador lê o arquivo localmente. Confira os títulos antes de salvar. Use um arquivo separado para cada loja. Exemplos de JSON aceitos são `["Jogo A","Jogo B"]` e `{"products":[{"title":"Jogo A"}]}`. Não forneça arquivos de sessão, credenciais ou dados de conta. O limite é de 5 MB por arquivo, 5.000 títulos por lista, 240 caracteres por título e 600.000 caracteres por requisição.

A nova lista substitui a anterior. Os títulos são armazenados no SQLite da VPS e vinculados ao usuário. O radar e o bot ocultam correspondências na mesma loja, ignorando diferenças de caixa, espaços e símbolos de marca. Edições com nomes diferentes podem continuar visíveis. Remover a lista restaura a visibilidade das ofertas que ainda estiverem ativas, sujeita ao histórico de avisos. A importação não soma economia nem altera resgates. Ao voltar da loja para a aba Radar, confirme se concluiu o resgate. O sistema depende da sua resposta.

### Perfil Epic opcional

1. No [portal da Epic](https://dev.epicgames.com/portal/), configure um produto, um aplicativo Epic Account Services com permissão de perfil básico e um cliente OAuth para servidor associado ao aplicativo. Confira as exigências de acesso para convidados externos antes de distribuir ao grupo.
2. Cadastre o redirecionamento HTTPS exato `BASE_URL/auth/epic/callback`, por exemplo `https://lootradar.codeart.com.py/auth/epic/callback`. O callback do Google permanece separado.
3. No Coolify, configure em runtime `EPIC_CLIENT_ID`, `EPIC_CLIENT_SECRET` e `EPIC_DEPLOYMENT_ID` da mesma configuração da Epic. Não use os dados de login de jogadores. Faça redeploy e abra **Integrações → Perfil Epic Games → Conectar perfil Epic Games**. Se faltar qualquer variável, o botão ficará indisponível.
4. O [fluxo OAuth da Epic](https://dev.epicgames.com/docs/web-api-ref/authentication) identifica o perfil. Guardamos um hash do identificador e a data da vinculação. Os tokens não são persistidos. Desvincular apaga a associação local. Gerencie a autorização externa na própria Epic. A lista importada pode ser removida separadamente.

O vínculo não concede acesso à biblioteca completa ou ao checkout de outros jogos. A GOG usa apenas importação manual. O fluxo da Epic foi testado com respostas simuladas e precisa de validação com um cliente real. Os testes locais rodam com `node --test`.

## Atualizar da v0.1 para a v0.2

1. Faça um backup consistente do volume existente antes da atualização. Não remova o volume. Mantenha as variáveis, a porta, uma única réplica e o mesmo serviço no Coolify.
2. Faça o redeploy da main. O SQLite cria colunas adicionais na inicialização. Para voltar à versão anterior, restaure também o backup anterior, pois a v0.1 insere por posição.
3. Confira Admin, última sincronização, acessos e biblioteca. O último acesso conta leituras autenticadas do painel a partir desta versão. A CPU é uma amostra do processo a cada 5 segundos em relação a um núcleo. A memória é o RSS do processo. Os horários de falha são históricos.
4. Em Admin, a atualização manual respeita um intervalo mínimo de um minuto entre tentativas e não roda em paralelo. Pausar uma loja oculta suas ofertas e interrompe os alertas sem apagar resgates. A consulta compartilhada da GamerPower continua.
5. O filtro Ofertas e as notificações excluem acesso temporário e títulos identificados como sempre gratuitos. Todos os tipos exibe essas categorias. A classificação usa pistas textuais e não comprova o preço, a disponibilidade ou a duração da licença. Ofertas com mesma loja, tipo e título normalizado são agrupadas na visualização. O destaque considera o maior preço de referência entre ofertas diretas filtradas.

O backend consulta apenas o primeiro redirecionamento com HEAD em URLs /open/ da [GamerPower](https://www.gamerpower.com/), até 24 por ciclo, com cache de um dia. Quando a resposta aponta para uma página de produto HTTPS reconhecida, o botão Abrir loja usa o destino sem parâmetros. Para chaves, destinos desconhecidos ou erros, o botão Ver oferta permanece na fonte. A aba Integrações mostra o estado das fontes e o vínculo real do Telegram. O resgate padrão continua manual.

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
