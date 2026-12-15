const main=document.querySelector('main'), nav=document.querySelector('nav')
let kind='Ofertas',refreshTimer,data,tab='Radar',filter='Todas',search=''
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(title,action,cls='')=>`<button class="${cls}" data-act="${esc(action)}">${esc(title)}</button>`
const date=t=>new Date(t).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})
async function load(){
 clearTimeout(refreshTimer)
 const r=await fetch('/api')
 if(r.status===401){
  data=null
  nav.innerHTML=''
  main.innerHTML=`<section class="welcome"><div class="scope"></div><small>ACESSO POR CONVITE</small><h1>Jogos grátis<br>no seu <em>radar.</em></h1>
  <p>Acompanhe Steam, Epic Games, GOG e itch.io.<br>Receba alertas no Telegram e guarde seus resgates.</p>
  <a class="primary" href="/auth/google">Entrar com Google ↗</a>
  ${location.search?'<p>Confira se o e-mail foi convidado e tente entrar de novo.</p>':''}</section>`
  return
 }
 data=await r.json()
 const epic=new URLSearchParams(location.search).get('epic')
 if(epic){
   tab='Integrações'
   history.replaceState(null,'','/')
   alert(epic==='linked'?'Perfil Epic vinculado. O resgate continua na loja.':'Vínculo não concluído. Confira o cliente Epic, a conta e a autorização.')
 }
 render()
}
function render(){
 const {members,shops,connected,bot,stores,email,games,last,paused}=data
 nav.innerHTML=['Radar','Biblioteca','Perfil','Integrações',...(members?['Admin']:[])].map(t=>btn(t,'tab:'+t,t===tab?'selected':'')).join('')
 if(tab==='Perfil'){
  main.innerHTML=`<h1>Meu perfil</h1><p>${esc(email)}</p><section><h2>Minha conta</h2>
  <p>Login pelo Google · ${members?'Administrador':'Membro'} · Telegram ${connected?'vinculado':'desconectado'}</p>
  ${btn('Configurar integrações','tab:Integrações','primary')} ${btn('Sair da conta','logout')}</section>`
  return
 }
 if(tab==='Integrações'){
  main.innerHTML=`<h1>Integrações</h1>${integrations()}${agentPanel()}<section><h2>Fontes de ofertas</h2>
  <p>As lojas são monitoradas pela GamerPower. O resgate é confirmado por você na loja.</p>
  ${stores.map(shop=>`<div class="row">${shop}<b>${data.enabled.includes(shop)?'Monitorada':'Pausada'}</b></div>`).join('')}
  <h2>Alertas pelo Telegram</h2>
  <p>${connected?'Conectado':bot?'Abra o bot e toque em Iniciar. O link vale por 5 minutos.':'O administrador ainda precisa configurar o bot.'}</p>
  ${bot?btn(connected?'Desconectar':'Vincular Telegram',connected?'unlink':'link','primary'):''}
  <h2>Lojas nos alertas</h2>${stores.map(s=>`<label><input type="checkbox" value="${s}" ${shops.includes(s)?'checked':''}>${s}</label>`).join('')}
  ${btn('Salvar preferências','shops')}</section>`
  return
 }
 if(tab==='Admin'){
  const m=data.metrics
  const when=t=>t?date(t):'Sem registro'
  main.innerHTML=`<small>LOOTRADAR / V0.5.4 · PILOTO</small><h1>Administração<em>.</em></h1>
  <div class="stats"><div>Última sincronização<strong>${when(last)}</strong></div><div>Memória do processo<strong>${m.memory} MiB</strong></div><div>CPU · 1 núcleo / 5 s<strong>${m.cpu}%</strong></div><div>Contas e convites<strong>${members.length} / 25</strong></div></div>
  <section><h2>${paused?'Radar pausado':m.busy?'Sincronização em curso':m.failure>last?'Falha na última consulta':'Monitoramento ativo'}</h2>
  <p>Última tentativa · ${when(m.attempt)} &nbsp; / &nbsp; Vencidas no lote · ${m.expired}</p>
  ${m.failure?'<p>Última falha da GamerPower · '+date(m.failure)+'</p>':''}
  <p>Telegram · ${!bot?'Sem configuração':m.telegramError?'Última falha em '+date(m.telegramError):'Configurado'}</p>
  ${m.busy||paused?'':btn('Atualizar agora','refresh','primary')} ${btn(paused?'Retomar monitoramento':'Pausar monitoramento','pause')}
  <h2>Lojas para todo o grupo</h2><p>Pausar uma loja oculta suas ofertas e interrompe os avisos. Os jogos salvos permanecem na biblioteca.</p>
  ${stores.map(shop=>`<div class="row">${shop}${btn(data.enabled.includes(shop)?'Pausar':'Ativar','platform:'+shop)}</div>`).join('')}</section>
  <section><h2>Diagnóstico da Epic</h2>
  <p>Compara as promoções públicas de jogos base e edições especiais com o último lote da GamerPower. Não acessa contas nem realiza pedidos.</p>
  ${btn('Testar Paraguai','probe:PY','primary')} ${btn('Testar Brasil','probe:BR')}
  <div id="probe" aria-live="polite"></div></section>
  <section><h2>Acessos</h2><p>Autorize o e-mail Google e compartilhe o endereço do painel.</p>
  <form><input type="email" placeholder="E-mail Google" required><button class="primary">Autorizar</button></form>
  ${members.map(m=>`<div class="row">${esc(m.email)} · ${m.registered?'Ativo':'Convidado'}<span>${m.total} resgates · Último acesso ${when(m.last_seen)}</span> ${m.email===email?'Você':btn('Remover','remove:'+m.email)}</div>`).join('')}
  </section>`
  if(m.busy)refreshTimer=setTimeout(()=>{if(tab==='Admin'&&!main.querySelector('form input')?.value&&document.activeElement?.tagName!=='INPUT')load()},5000)
  return
 }
 const lib=tab==='Biblioteca', saved=games.filter(g=>g.state==='claimed')
 main.innerHTML=`<small>${paused?'MONITORAMENTO PAUSADO':last?'ÚLTIMA CONSULTA · '+date(last):'AGUARDANDO PRIMEIRA CONSULTA'}</small>
 <h1>${lib?'Minha biblioteca':'Ofertas no radar'}<em>.</em></h1>
 <p>${lib?saved.length+' resgates informados · Valor de tabela estimado US$ '+saved.reduce((a,g)=>a+g.worth,0).toFixed(2):'Confira as condições na loja antes de resgatar. A classificação é estimada.'}</p>
 ${lib?'':`<div class="stats"><div>Ofertas pendentes<strong>${games.filter(g=>g.state==='pending'&&!extra(g)).length}</strong></div><div>Na biblioteca<strong>${saved.length}</strong></div><div>Valor de tabela registrado<strong>US$ ${saved.reduce((a,g)=>a+g.worth,0).toFixed(2)}</strong></div></div>`}
 <div class="bar"><input type="search" placeholder="Buscar jogo" value="${esc(search)}"><select aria-label="Loja">${['Todas',...stores].map(s=>`<option ${filter===s?'selected':''}>${s}</option>`).join('')}</select><select aria-label="Tipo de oferta" id="kind">${[...(lib?[]:['Ofertas']),'Todos os tipos',...data.kinds].map(k=>`<option ${kind===k?'selected':''}>${k}</option>`).join('')}</select>${lib?'':btn('Ignorados','ignored')}</div><div id="grid"></div>`
 main.querySelector('#kind').onchange=e=>{kind=e.target.value;cards()}
 main.querySelector('select').onchange=e=>{filter=e.target.value;cards()}
 main.querySelector('input').oninput=e=>{search=e.target.value;cards()}
 cards()
}
const extra=g=>['Acesso temporário','Grátis permanente'].includes(g.kind)
let ignored=false
function tick(){
 for(const el of document.querySelectorAll('[data-end]')){
  const n=Math.ceil((Number(el.dataset.end)-Date.now())/60000)
  if(n<=0){el.closest('article').remove();continue}
  el.textContent=n>=1440?Math.floor(n/1440)+'d '+Math.floor(n%1440/60)+'h':Math.floor(n/60)+'h '+n%60+'min'
 }
}
setInterval(tick,30000)
function cards(){
 const lib=tab==='Biblioteca'
 const games=data.games.filter(g=>(lib||!g.deadline||g.deadline>Date.now())&&(kind==='Todos os tipos'||(kind==='Ofertas'?!extra(g):kind===g.kind))&&g.state===(lib?'claimed':ignored?'ignored':'pending')&&(filter==='Todas'||filter===g.shop)&&g.title.toLowerCase().includes(search.toLowerCase()))
 if(!lib)main.querySelector('[data-act=ignored]').textContent=ignored?'Voltar ao radar':'Ignorados'
 const highlight=!lib&&!ignored&&games.length>1?games.filter(g=>g.kind==='Direto'&&g.worth>0).sort((a,b)=>b.worth-a.worth)[0]:null
 if(highlight)games.unshift(...games.splice(games.indexOf(highlight),1))
 document.querySelector('#grid').innerHTML=games.map(g=>`<article class="${highlight===g?'featured':''}">
 <div class="cover">${g.image?`<img loading="lazy" src="${esc(g.image)}" alt="">`:''}
 <small>${highlight===g?'DESTAQUE · ':''}${esc(g.shop)}</small></div>
 <div class="body"><div class="tags"><b>${esc(g.kind)}</b>${!lib&&g.deadline?`<time data-end="${g.deadline}"></time>`:''}</div>
 <h2>${esc(g.title)}</h2><p>${lib?'Registrado em '+date(g.changed):g.deadline?'Até '+date(g.deadline)+' (estimativa)':'Prazo não informado'}</p>
 <div class="price">${g.worth>0?`<s>US$ ${g.worth.toFixed(2)}</s>`:''} ${lib?'Salvo':g.kind==='Acesso temporário'?'Teste grátis':'Grátis'}</div>
 <div class="actions">${lib||ignored?btn('Desfazer','pending:'+g.id):`<a class="primary" data-offer="${g.id}" target="_blank" rel="noopener noreferrer" href="${esc(g.url)}">${g.direct?'Abrir loja':'Ver oferta'} ↗</a> ${extra(g)?'':btn('Já resgatei','claimed:'+g.id)} ${btn('Ignorar','ignoredGame:'+g.id)}`}</div></div></article>`).join('')||'<p>Nenhum jogo por aqui com esses filtros.</p>'
 tick()
}
async function post(path,body={}){
 try{
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(r.status===409&&path==='refresh')return alert('Aguarde um minuto entre consultas e confira se o radar está ativo.')
 if(!r.ok)throw Error()
 if(path==='epic/start'||path==='link'){location.href=(await r.json()).url;return}
 if(path==='agent/config'&&body.mode==='pair'){
  const {secret}=await r.json()
  const d=document.createElement('dialog')
  d.innerHTML='<h2>Chave individual</h2><p>Copie agora para RADAR_KEY no arquivo .env do agente. Não compartilhe.</p><input readonly aria-label="Chave individual"><button>Fechar</button>'
  d.querySelector('input').value=secret
  d.querySelector('button').onclick=()=>d.close()
  d.onclose=()=>d.remove()
  document.body.append(d)
  d.showModal()
  d.querySelector('input').select()
 }
 if(path==='shops')alert('Preferências salvas.')
 await load()
 }catch{alert('Ação não concluída. Confira os dados e recarregue o painel.')}
}
document.onsubmit=e=>{e.preventDefault();post('invite',{email:e.target.querySelector('input').value})}
document.onclick=async e=>{
 const a=e.target.dataset.act
 if(!a)return
 const [op,...parts]=a.split(':'),arg=parts.join(':')
 if(op==='tab'){tab=arg;kind=arg==='Biblioteca'?'Todos os tipos':'Ofertas';ignored=false;search='';filter='Todas';return load()}
 if(op==='region')return post('epic/region',{country:arg})
 if(op==='offers')return showEpicOffers()
 if(op==='probe'){
  clearTimeout(refreshTimer)
  const box=document.querySelector('#probe')
  box.innerHTML='<p>Consultando a Epic…</p>'
  const target=box.firstChild
  try{
   const r=await fetch('/admin/epic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({country:arg})})
   if(!r.ok)throw Error()
   const result=await r.json()
   if(!target.isConnected)return
   target.style.whiteSpace='pre-line'
   target.textContent=result.summary
   for(const g of result.games){
    const a=document.createElement('a')
    a.className='row'
    a.href=g.url
    a.target='_blank'
    a.rel='noopener noreferrer'
    a.textContent=g.title+' · até '+date(g.end)+' ↗'
    box.append(a)
   }
  }catch{target.textContent='Consulta indisponível. Atualize o painel e tente novamente.'}
  return
 }
 if(op==='agent'){
  const warnings={auto:'Autorizo o agente a concluir automaticamente pedidos de jogos grátis da Epic nesta conta. Entendo que há risco de erro, mudança de preço ou restrição da conta. Ativar?',pair:'Gerar chave individual e invalidar a anterior? O agente começa em simulação.',off:'Revogar a chave deste agente? Um pedido já iniciado pode terminar.'}
  if(!warnings[arg]||confirm(warnings[arg]))return post('agent/config',{mode:arg})
  return
 }
 if(op==='import'||op==='clear')return manageList(op,Number(arg))
 if(op==='ignored'){ignored=!ignored;return cards()}
 if(op==='shops')return post(op,{shops:[...main.querySelectorAll(':checked')].map(x=>x.value)})
 if(op==='platform')return confirm('Alterar o monitoramento de '+arg+' para todos os usuários?')&&post('platform',{shop:arg})
 if(op==='remove')return confirm('Excluir acesso e histórico de '+arg+'?')&&post(op,{email:arg})
 if(arg)return post('mark',{id:Number(arg),state:op==='ignoredGame'?'ignored':op})
 post(op)
}
load().catch(()=>main.textContent='Radar indisponível. Recarregue em instantes.')
