import {hash,token} from './core.mjs'
import {official} from './offers.mjs'
const epic='Epic Games Store'
export const outcomes={
 ready:'Simulação concluída até o checkout. Nenhum pedido enviado.',
 manual:'Confira a loja. A oferta ou o checkout exige intervenção.',
 owned:'Já estava na biblioteca da Epic.',
 claimed:'A Epic confirmou a inclusão na biblioteca.',
 uncertain:'Não foi possível confirmar o pedido. Confira sua biblioteca.',
 unavailable:'Não foi possível verificar as promoções da Epic.'
}
export function jobs({run,all,one,list,mark},paused){
 run('CREATE TABLE IF NOT EXISTS agents(email TEXT PRIMARY KEY REFERENCES members ON DELETE CASCADE,secret TEXT UNIQUE,mode TEXT,seen INTEGER)')
 run('CREATE TABLE IF NOT EXISTS attempts(email TEXT REFERENCES members ON DELETE CASCADE,id INTEGER REFERENCES games,updated INTEGER,status TEXT,PRIMARY KEY(email,id))')
 function status(email){
  const config=one('SELECT mode,seen FROM agents WHERE email=?',email)
  const history=all('SELECT title,status,updated FROM attempts JOIN games USING(id) WHERE email=? ORDER BY updated DESC LIMIT 8',email)
  return {...config,history:history.map(r=>({...r,detail:outcomes[r.status]||'Pedido reservado. Confira a loja antes de repetir.'}))}
 }
 function configure(email,mode){
  if(mode==='auto'&&!one('SELECT 1 FROM agents WHERE email=? AND seen IS NOT NULL',email))return null
  if(mode==='retry'){
   run("DELETE FROM attempts WHERE email=? AND status IN ('manual','unavailable','ready')",email)
   return {}
  }
  if(mode==='pair'){
   const secret=token()
   run("INSERT OR REPLACE INTO agents VALUES(?,?,'test',NULL)",email,hash(secret))
   return {secret}
  }
  if(mode==='off')run('DELETE FROM agents WHERE email=?',email)
  else if(mode==='test'||mode==='auto')run('UPDATE agents SET mode=? WHERE email=?',mode,email)
  else return null
  return {}
 }
 function handle(secret,action,id,report){
  if(!/^[a-f0-9]{64}$/.test(secret))return
  const agent=one('SELECT email,mode FROM agents WHERE secret=?',hash(secret))
  if(!agent)return
  const {email,mode}=agent
  const now=Date.now()
  const allowed=()=>paused()?[]:list(email).filter(g=>g.shop===epic&&g.state==='pending'&&['Direto','A confirmar'].includes(g.kind)&&g.deadline>now+120000&&(!g.direct||official(g.direct,epic)))
  const previous=id=>one('SELECT status FROM attempts WHERE email=? AND id=?',email,id)?.status
  const available=id=>!previous(id)||(previous(id)==='ready'&&mode==='auto')
  if(action==='queue'){
   run('UPDATE agents SET seen=? WHERE email=?',now,email)
   return {mode,offers:allowed().filter(g=>available(g.id)).map(({id,title,direct,deadline})=>({id,title,direct,deadline}))}
  }
  if(!Number.isSafeInteger(id))return
  const offer=allowed().find(g=>g.id===id)
  if(action==='reserve'&&mode==='auto'&&offer&&available(id)){
   run("INSERT OR REPLACE INTO attempts VALUES(?,?,?,'reserved')",email,id,now)
   return {reserved:true}
  }
  if(action!=='report'||!Object.hasOwn(outcomes,report))return
  const submitted=['claimed','uncertain'].includes(report)
  if(submitted?previous(id)!=='reserved':!offer||!available(id))return
  if(report==='ready'&&mode!=='test')return
  const g=one('SELECT title,url,direct FROM games WHERE id=?',id)
  run('INSERT OR REPLACE INTO attempts VALUES(?,?,?,?)',email,id,now,report)
  if(report==='claimed')mark(email,id,'claimed')
  if(report==='owned')mark(email,id,'ignored')
  return {accepted:true,notice:{email,title:g.title,url:g.direct||g.url,detail:outcomes[report]}}
 }
 return {status,configure,handle}
}
