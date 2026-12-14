// Parse locally. The server only receives the reviewed title list.
function readTitles(content){
 const text=content.trim()
 if(!text)return []
 if(!/^[\[{]/.test(text))return text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const doc=JSON.parse(text)
 const games=Array.isArray(doc)?doc:doc.products||doc.games
 if(!Array.isArray(games))throw Error()
 return games.map(g=>{
  const title=typeof g==='string'?g:g.title||g.name||g.Name||g.app_title
  if(typeof title!=='string'||!title.trim())throw Error()
  return title.trim()
 })
}
function integrations(){
 const {ready,linked,libraries}=data.accounts
 return `<section class="account"><small>EPIC ACCOUNT SERVICES</small><h2>Perfil Epic Games</h2>
 <p>${linked?'Perfil vinculado em '+date(linked)+'.':ready?'Autorize seu perfil básico no site da Epic.':'O administrador ainda não configurou o cliente Epic.'} O vínculo identifica a conta. Os jogos são importados separadamente.</p>
 ${linked?btn('Desvincular perfil','epic/unlink'):ready?btn('Conectar Epic Games','epic/start','primary'):''}
 </section>
 <section><h2>Jogos que já tenho</h2>
 <p>Importe uma lista por loja para ocultar ofertas repetidas no radar e no Telegram. Use somente títulos. Não envie dados de login, cookies nem códigos.</p>
 ${libraries.map(({shop,titles,updated},i)=>`<details class="library"><summary>${esc(shop)} · ${titles.length} títulos</summary>
 <p>${updated?'Última importação em '+date(updated)+'. ':''}Cole um jogo por linha ou abra um TXT ou JSON. Confira a lista antes de salvar.</p>
 <input type="file" aria-label="Arquivo de ${esc(shop)}" accept=".txt,.json" data-file="${i}">
 <textarea id="titles${i}" aria-label="Títulos de ${esc(shop)}" rows="6" maxlength="500000" placeholder="Um título por linha">${esc(titles.join('\n'))}</textarea>
 <div class="actions">${btn('Salvar lista','import:'+i,'primary')} ${titles.length?btn('Remover lista','clear:'+i):''}</div></details>`).join('')}
 </section>`
}
document.addEventListener('change',async e=>{
 if(!e.target.matches('[data-file]'))return
 const file=e.target.files[0]
 if(!file)return
 try{
  if(file.size>5000000)throw Error()
  const list=readTitles(await file.text())
  if(!list.length||list.length>5000)throw Error()
  document.querySelector('#titles'+e.target.dataset.file).value=list.join('\n')
 }catch{alert('Use um TXT ou JSON de até 5 MB com 1 a 5.000 títulos.')}
 e.target.value=''
})
function manageList(op,i){
 const {shop,titles:previous}=data.accounts.libraries[i]
 if(op==='clear'){
  if(confirm('Apagar a lista de '+shop+' e voltar a receber ofertas desses jogos?'))return post('library/clear',{shop})
  return
 }
 let titles
 try{titles=readTitles(document.querySelector('#titles'+i).value)}
 catch{return alert('Lista inválida. Confira o formato do arquivo.')}
 if(!titles.length||titles.length>5000||JSON.stringify(titles).length>590000||titles.some(t=>t.length>240||/[\x00-\x1f]|https?:\/\//i.test(t)))return alert('Use até 5.000 títulos de até 240 caracteres, sem links. Para apagar, escolha Remover lista.')
 if(confirm('Salvar '+titles.length+' títulos em '+shop+'?'+(previous.length?' Esta ação substitui a lista anterior.':'')))return post('library/import',{shop,titles})
}
function resumeClaim(){
 if(!data||tab!=='Radar'||document.querySelector('dialog'))return
 const id=sessionStorage.getItem('lastOffer')
 if(!id)return
 sessionStorage.removeItem('lastOffer')
 const g=data.games.find(g=>g.id===Number(id)&&g.state==='pending')
 if(!g||extra(g)||g.deadline&&g.deadline<=Date.now())return
 const d=document.createElement('dialog')
 d.innerHTML=`<small>${esc(g.shop)}</small><h2>${esc(g.title)}</h2><p>A loja confirmou o resgate gratuito? Marque só depois de conferir a biblioteca da loja.</p><button class="primary">Sim, salvar na biblioteca</button> <button>Ainda não</button>`
 d.onclick=e=>{
  if(e.target.tagName!=='BUTTON')return
  if(e.target.matches('.primary'))post('mark',{id:g.id,state:'claimed'})
  d.close()
 }
 d.onclose=()=>d.remove()
 document.body.append(d)
 d.showModal()
}
document.addEventListener('click',e=>{
 const link=e.target.closest('a[data-offer]')
 if(link)sessionStorage.setItem('lastOffer',link.dataset.offer)
})
window.addEventListener('focus',resumeClaim)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumeClaim()})

function agentPanel(){
 const {mode,seen,history}=data.agent
 return `<section><small>EPIC GAMES · EXPERIMENTAL</small><h2>Resgate automático</h2>
 <p>O agente usa uma sessão separada da Epic na máquina onde você o instala. Só funciona enquanto ela estiver ligada e o agente estiver rodando. Não depende do vínculo de perfil abaixo.</p>
 <a href="https://github.com/gelsaum/auto-down-games/tree/main/agent" target="_blank" rel="noopener noreferrer"><em>Guia de instalação ↗</em></a>
 <p>Modo · ${mode==='auto'?'Automático':mode==='test'?'Simulação sem finalizar pedidos':'Desativado'}<br>Último contato · ${seen?date(seen):'Nenhum'}</p>
 <div class="actions">${btn(mode?'Trocar chave':'Gerar chave de teste','agent:pair')}
 ${mode?btn(mode==='auto'?'Voltar à simulação':'Ativar pedidos grátis',mode==='auto'?'agent:test':'agent:auto','primary')+btn('Revogar acesso','agent:off'):''}</div>
 ${history.map(item=>`<div class="row"><b>${esc(item.title)}</b> ${date(item.updated)}<span>${esc(item.detail)}</span></div>`).join('')}
 ${mode&&history.length?btn('Rever testes e pendências','agent:retry'):''}</section>`
}
