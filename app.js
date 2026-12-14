const main=document.querySelector('main'), nav=document.querySelector('nav')
let data,tab='Radar',filter='Todas',search=''
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(title,action,cls='')=>`<button class="${cls}" data-act="${esc(action)}">${esc(title)}</button>`
const date=t=>new Date(t).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})
async function load(){
 const r=await fetch('/api')
 if(r.status===401){
  nav.innerHTML=''
  main.innerHTML=`<section class="welcome"><div class="scope"></div><small>ACESSO POR CONVITE</small><h1>Jogos grátis<br>no seu <em>radar.</em></h1>
  <p>Acompanhe Steam, Epic Games, GOG e itch.io.<br>Receba alertas no Telegram e guarde seus resgates.</p>
  <a class="primary" href="/auth/google">Entrar com Google ↗</a>
  ${location.search?'<p>Confira se o e-mail foi convidado e tente entrar de novo.</p>':''}</section>`
  return
 }
 data=await r.json()
 render()
}
function render(){
 const {members,shops,connected,bot,stores,email,games,last,paused}=data
 nav.innerHTML=['Radar','Biblioteca','Perfil',...(members?['Admin']:[])].map(t=>btn(t,'tab:'+t,t===tab?'selected':'')).join('')
 if(tab==='Perfil'){
  main.innerHTML=`<h1>Meu perfil</h1><p>${esc(email)}</p><section><h2>Alertas pelo Telegram</h2>
  <p>${connected?'Conectado':bot?'Abra o bot e toque em Iniciar. O link vale por 5 minutos.':'O administrador ainda precisa configurar o bot.'}</p>
  ${bot?btn(connected?'Desconectar':'Vincular Telegram',connected?'unlink':'link','primary'):''}
  <h2>Lojas nos alertas</h2>${stores.map(s=>`<label><input type="checkbox" value="${s}" ${shops.includes(s)?'checked':''}>${s}</label>`).join('')}
  ${btn('Salvar preferências','shops')} ${btn('Sair da conta','logout')}</section>`
  return
 }
 if(tab==='Admin'){
  main.innerHTML=`<h1>Acessos · ${members.length}/25</h1><section><p>Autorize o e-mail Google e compartilhe o endereço do painel.</p>
  <form><input type="email" placeholder="E-mail Google" required><button class="primary">Autorizar</button></form>
  ${members.map(m=>`<div class="row">${esc(m.email)} · ${m.registered?'Ativo':'Convidado'} ${m.email===email?'Você':btn('Remover','remove:'+m.email)}</div>`).join('')}
  ${btn(paused?'Retomar monitoramento':'Pausar monitoramento','pause')}</section>`
  return
 }
 const lib=tab==='Biblioteca', saved=games.filter(g=>g.state==='claimed')
 main.innerHTML=`<small>${paused?'MONITORAMENTO PAUSADO':last?'ÚLTIMA CONSULTA · '+date(last):'AGUARDANDO PRIMEIRA CONSULTA'}</small>
 <h1>${lib?'Minha biblioteca':'Ofertas no radar'}<em>.</em></h1>
 <p>${lib?saved.length+' resgates informados · Valor de tabela estimado US$ '+saved.reduce((a,g)=>a+g.worth,0).toFixed(2):'Abra a oferta e confirme o resgate na loja. Depois marque aqui para salvar.'}</p>
 <div class="bar"><input type="search" placeholder="Buscar jogo" value="${esc(search)}"><select aria-label="Loja">${['Todas',...stores].map(s=>`<option ${filter===s?'selected':''}>${s}</option>`).join('')}</select>${lib?'':btn('Ignorados','ignored')}</div><div id="grid"></div>`
 main.querySelector('select').onchange=e=>{filter=e.target.value;cards()}
 main.querySelector('input').oninput=e=>{search=e.target.value;cards()}
 cards()
}
let ignored=false
function cards(){
 const lib=tab==='Biblioteca'
 const games=data.games.filter(g=>g.state===(lib?'claimed':ignored?'ignored':'pending')&&(filter==='Todas'||filter===g.shop)&&g.title.toLowerCase().includes(search.toLowerCase()))
 if(!lib)main.querySelector('[data-act=ignored]').textContent=ignored?'Voltar ao radar':'Ignorados'
 document.querySelector('#grid').innerHTML=games.map(g=>`<article>
 ${g.image?`<img loading="lazy" src="${esc(g.image)}" alt="">`:''}<div><small>${esc(g.shop)}</small>
 <h2>${esc(g.title)}</h2><p>${lib?'Registrado em '+date(g.changed):g.deadline?'Até '+date(g.deadline)+' (estimativa)':'Prazo não informado'} ${g.worth?' · US$ '+g.worth.toFixed(2):''}</p>
 ${lib||ignored?btn('Desfazer','pending:'+g.id):`<a class="primary" target="_blank" rel="noopener noreferrer" href="${esc(g.url)}">Ver oferta ↗</a> ${btn('Já resgatei','claimed:'+g.id)} ${btn('Ignorar','ignoredGame:'+g.id)}`}</div></article>`).join('')||'<p>Nenhum jogo por aqui com esses filtros.</p>'
}
async function post(path,body={}){
 try{
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!r.ok)throw Error()
 if(path==='link'){location.href=(await r.json()).url;return}
 if(path==='shops')alert('Preferências salvas.')
 await load()
 }catch{alert('Ação não concluída. Confira os dados e recarregue o painel.')}
}
document.onsubmit=e=>{e.preventDefault();post('invite',{email:e.target.querySelector('input').value})}
document.onclick=e=>{
 const a=e.target.dataset.act
 if(!a)return
 const [op,...parts]=a.split(':'),arg=parts.join(':')
 if(op==='tab'){tab=arg;ignored=false;search='';filter='Todas';return load()}
 if(op==='ignored'){ignored=!ignored;return cards()}
 if(op==='shops')return post(op,{shops:[...main.querySelectorAll(':checked')].map(x=>x.value)})
 if(op==='remove')return confirm('Excluir acesso e histórico de '+arg+'?')&&post(op,{email:arg})
 if(arg)return post('mark',{id:Number(arg),state:op==='ignoredGame'?'ignored':op})
 post(op)
}
load().catch(()=>main.textContent='Radar indisponível. Recarregue em instantes.')
