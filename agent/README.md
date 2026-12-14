# Piloto de resgate da Epic Games Store

Este componente é opcional, experimental e pessoal. O serviço do Coolify mantém o radar. O agente executa as tentativas em um navegador separado, na máquina em que você o instalar. Um perfil por usuário do sistema operacional. Não abra a sessão de outra pessoa nesse perfil. Quem administra a máquina pode ter acesso aos dados de navegação. Não compartilhe a pasta do perfil, a chave do agente nem a conta da loja.

## Primeiro teste no Windows

1. Atualize o LootRadar no Coolify. Faça login pelo Google e abra **Integrações → Gerar chave de teste**. A chave é individual, funciona até ser trocada ou revogada e permite consultar ofertas e registrar resultados na sua conta. O OAuth da Epic não é necessário.
2. Instale [Node.js 24 LTS](https://nodejs.org/). Baixe o [ZIP do projeto](https://github.com/gelsaum/auto-down-games/archive/refs/heads/main.zip), extraia e abra o terminal dentro da pasta **agent**.
3. Execute os comandos abaixo no PowerShell. O último abre somente a página da loja. Entre na conta correta da Epic nessa janela, conclua a autenticação e pressione Enter no terminal. Não copie cookies ou senhas para o LootRadar.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
Copy-Item .env.example .env
notepad.exe .env
npm.cmd run login
```

4. Ao editar o arquivo, coloque a chave em RADAR_KEY, confira o domínio HTTPS sem barra final em RADAR_URL e escolha o país da conta em EPIC_COUNTRY, por exemplo PY ou BR. Salve antes de continuar. O perfil fica em ~/.lootradar/epic. O país filtra o catálogo e não altera a região da conta.
5. Confirme que o painel mostra **Simulação**. Execute `npm.cmd run check` para processar uma rodada no modo atual. Reabra Integrações. Uma fila vazia indica ausência de candidatos, não comprova funcionamento. Em simulação, o agente pode abrir a tela de pedido e identificar jogos já possuídos, mas não clica em Place Order. A mensagem de simulação concluída indica que o total foi reconhecido naquela sessão.
6. Só depois de avaliar a simulação e as regras da loja, se desejar autorizar pedidos gratuitos futuros, selecione **Ativar pedidos grátis** no painel. Execute `npm.cmd run watch`. O processo consulta a fila ao iniciar e de 30 em 30 minutos. Tanto check quanto watch respeitam o modo do painel. Em automático, ambos podem enviar pedidos reais. No Windows, mantenha a sessão e o processo ativos. Ctrl+C encerra. Revogar a chave impede novas reservas, mas um pedido em andamento pode terminar.

## Máquina Linux sempre ligada

Use uma conta Linux individual sem privilégios com uma sessão gráfica privada para o primeiro login e para renovações. Uma VPS somente com terminal não oferece essa etapa pronta. Não exponha portas de controle remoto ou de depuração do navegador na internet. O Chromium usa sandbox. Se faltar suporte, mantenha a instalação em um computador compatível.

Copie o conteúdo de agent para ~/lootradar-agent. Com Node 24, rode `npm ci`, `npx playwright install chromium`, crie .env a partir de .env.example e use `chmod 600 .env`. Na sessão gráfica, execute `npm run login` e faça o teste com `npm run check`. Para manter o agente ativo, confira o caminho do Node no arquivo de serviço com `command -v node`. Depois execute como o mesmo usuário:

```sh
mkdir -p ~/.config/systemd/user
cp lootradar.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now lootradar.service
systemctl --user status lootradar.service
```

Para persistir após logout, o administrador deve habilitar a permanência do serviço de usuário (linger) conforme a política do servidor. Para parar use `systemctl --user disable --now lootradar.service`. Pare antes de renovar o login. O limite no exemplo é individual. Não instale 20 instâncias na VPS compartilhada sem medir consumo e isolar as contas. Nenhum navegador é instalado no container principal.

## Limites e recuperação

- Apenas ofertas pendentes da Epic com prazo conhecido, vindas da GamerPower e presentes no catálogo público de promoções da Epic. Filtra jogo base, título correspondente, período ativo, preço original positivo e preço promocional zero. Chaves, outras lojas, edições ambíguas e títulos ausentes podem exigir ação manual.
- O navegador separado usa inglês. Confere título e total no checkout duas vezes e interrompe diante de elementos inesperados. Mudanças da página, crédito aplicado, indisponibilidade regional, login, CAPTCHA e confirmações adicionais podem interromper a execução. Nenhum filtro de interface garante risco financeiro zero. Não use em conta com pagamento salvo ou saldo se não aceitar esse risco. Confirme as condições vigentes da loja antes de ativar.
- A chave é independente do perfil Epic vinculado pelo OAuth. O agente usa a conta aberta na janela de login. Ao trocar de usuário, revogue a chave, encerre o processo e use um perfil do sistema separado.
- Já possuídos são colocados em Ignorados. O agente só sinaliza resgate após observar In Library após o envio. O painel registra o que o agente reportou, sem verificação independente da loja. Reservas e resultados incertos impedem um segundo envio para o mesmo ID. Confira a biblioteca na Epic e use Já resgatei se necessário.
- Rever testes e pendências libera uma nova tentativa para simulações, erros de catálogo e intervenções manuais. Não libera reservas ou pedidos incertos. Se o Telegram estiver vinculado e Epic estiver selecionada, resultados geram avisos além dos alertas regulares. Se a máquina estiver desligada, o radar central continua, sem executar o agente.
- Validação local com `node --test guards.test.mjs` e `node browser-check.mjs`. O segundo usa páginas simuladas com tráfego interceptado, sem login real, e exige Chromium instalado. Não houve validação de compra na Epic real.
