import {cloudProbe,summary,visibleGames,epicLinks,epicCard} from './epic-cloud.mjs'
import {jobs} from './jobs.mjs'
import {accounts,supported} from './accounts.mjs'
import {kinds,resolveLinks} from './offers.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {database,stores,hash,token} from './core.mjs'
const {BASE_URL:base,ADMIN_EMAIL,GOOGLE_CLIENT_ID:client_id,GOOGLE_CLIENT_SECRET:client_secret,TELEGRAM_TOKEN:bot,TELEGRAM_NAME:name}=process.env
if(!base||new URL(base).origin!==base||!base.startsWith('https://')||!ADMIN_EMAIL||!client_id||!client_secret||!!bot!==!!name)throw Error('Confira .env.example, use HTTPS sem barra final')
const admin=ADMIN_EMAIL.toLowerCase()
const {run,one,all,list,mark,sync,enabled}=database(process.env.DB_PATH||'loot.sqlite')
const testEpic=cloudProbe(()=>all("SELECT title,shop,kind,deadline,direct FROM games WHERE shop='Epic Games Store' AND active=1 AND (deadline IS NULL OR deadline>?)",Date.now()))
const profiles=accounts({run,all,one},base)
run('INSERT OR IGNORE INTO members(email) VALUES(?)',admin)
const member=e=>one('SELECT * FROM members WHERE email=?',e)
const getMeta=k=>one('SELECT v FROM meta WHERE k=?',k)?.v||0
const setMeta=(k,v)=>run('INSERT OR REPLACE INTO meta VALUES(?,?)',k,v)
const agents=jobs({run,all,one,list,mark},()=>!!getMeta('paused')||Date.now()-getMeta('sync')>7200000)
async function request(url,body){
 const r=await fetch(url,{signal:AbortSignal.timeout(15000),...body})
 if(!r.ok)throw Error('upstream')
 return r.status===201?[]:r.json()
}
const redirect_uri=base+'/auth/callback'
const files={'/library.js':['library.js','text/javascript'],'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript'],'/icon.svg':['icon.svg','image/svg+xml'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json']}
async function handle(req,res){
 const url=new URL(req.url,base), path=url.pathname
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' https://www.gamerpower.com https://gamerpower.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
 const send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 const go=location=>{res.writeHead(302,{location});res.end()}
 const cookies=Object.fromEntries((req.headers.cookie||'').split(/; */).map(x=>x.split('=')))
 const cookie=(k,v,t)=>res.setHeader('Set-Cookie', '__Host-'+k+'='+v+'; Max-Age='+t+'; Path=/; Secure; HttpOnly; SameSite=Lax')
 if(Object.hasOwn(files,path)){
   const [file,type]=files[path]
   res.writeHead(200,{'Content-Type':type+'; charset=utf-8'})
   return res.end(readFileSync(file))
 }
 if(path==='/agent'&&req.method==='POST'){
   if(req.headers.origin||req.headers['content-type']!=='application/json')return send({},403)
   const match=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization||'')
   if(!match)return send({},401)
   let raw=''
   for await(const chunk of req){raw+=chunk;if(raw.length>1024)return send({},413)}
   const {action,id,report}=JSON.parse(raw)
   const result=agents.handle(match[1],action,id,report)
   if(!result)return send({},403)
   const {notice,...value}=result
   if(notice&&bot){
     const m=member(notice.email)
     if(m?.chat&&JSON.parse(m.shops).includes('Epic Games Store')){
       message(m.chat,'Epic · '+notice.title+'\n'+notice.detail,[[{text:'Conferir oferta',url:notice.url}]]).catch(()=>setMeta('telegramError',Date.now()))
     }
   }
   return send(value)
 }
 if(path==='/health')return send({ok:!!one('SELECT 1'),version:'0.7.0'})
 if(path==='/auth/google'){
   const state=token()
   cookie('state',state,600)
   return go('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id,redirect_uri,state,response_type:'code',scope:'openid email',prompt:'select_account'}))
 }
 if(path==='/auth/callback'){
   const state=url.searchParams.get('state'),code=url.searchParams.get('code')
   if(!state||!code||state!==cookies['__Host-state'])return go('/?error=login')
   cookie('state','',0)
   const auth=await request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,redirect_uri,code,grant_type:'authorization_code'})})
   const user=await request('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+auth.access_token}})
   const email=user.email?.toLowerCase(), m=email&&member(email)
   if(!user.sub||!user.email_verified||!m||(m.sub&&m.sub!==user.sub))return go('/?error=invite')
   run('UPDATE members SET sub=? WHERE email=?',user.sub,email)
   const key=token()
   run('INSERT INTO sessions VALUES(?,?,?)',hash(key),email,Date.now()+604800000)
   cookie('session',key,604800)
   return go('/')
 }
 const key=hash(cookies['__Host-session']||'')
 const email=one('SELECT email FROM sessions WHERE key=? AND expires>?',key,Date.now())?.email
 if(!email)return send({},401)
 if(req.method==='GET'&&path==='/auth/epic/callback'){
   const linked=await profiles.complete(key,email,url.searchParams).catch(()=>false)
   return go(linked?'/?epic=linked':'/?epic=failed')
 }
 const root=email===admin
 if(req.method==='GET'&&path==='/api'){
   const m=member(email)
   run('UPDATE members SET last_seen=? WHERE email=?',Date.now(),email)
   return send({agent:agents.status(email),accounts:profiles.info(email,root),email,stores,kinds,enabled:enabled(),metrics:root?metrics():undefined,shops:JSON.parse(m.shops),connected:!!m.chat,bot:!!bot,games:list(email),last:getMeta('sync'),paused:!!getMeta('paused'),
     members:root?all('SELECT email,sub IS NOT NULL AS registered,last_seen,(SELECT count(*) FROM marks WHERE marks.email=members.email AND state=\'claimed\') AS total FROM members'):undefined})
 }
 if(req.method!=='POST'||req.headers.origin!==base||req.headers['content-type']!=='application/json')return send({},403)
 let body=''
 req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>(path==='/library/import'?600000:4096))return send({},413)}
 const b=JSON.parse(body)
 if(path==='/admin/epic'){
   if(!root)return send({},403)
   if(!['PY','BR'].includes(b.country))return send({},400)
   const result=await testEpic(b.country)
   return send({summary:summary(result),games:visibleGames(result)})
 }
 if(path==='/agent/config'){
   const value=agents.configure(email,b.mode)
   return value?send(value):send({},400)
 }
 if(path==='/epic/region')return profiles.setRegion(email,b.country)?send({}):send({},400)
 if(path==='/epic/offers'){
   const country=profiles.region(email)
   if(!enabled().includes('Epic Games Store'))return send({error:'A loja está pausada pelo administrador.'})
   const result=await testEpic(country)
   if(result.error)return send({error:result.error})
   const links=epicLinks(result,list(email))
   return send({country,offers:[...links].map(([id,offer])=>({id,...offer}))})
 }
 if(path==='/epic/start'){
   const url=profiles.start(key)
   return url?send({url}):send({},409)
 }
 if(path==='/epic/unlink')profiles.disconnect(email)
 else if(path==='/library/import'){
   if(!profiles.save(email,b.shop,b.titles))return send({},400)
 }
 else if(path==='/library/clear'&&supported.includes(b.shop))run('DELETE FROM imports WHERE email=? AND shop=?',email,b.shop)
 else if(path==='/logout'){run('DELETE FROM sessions WHERE key=?',key);cookie('session','',0)}
 else if(path==='/mark'&&mark(email,b.id,b.state))return send({})
 else if(path==='/shops'&&Array.isArray(b.shops))run('UPDATE members SET shops=? WHERE email=?',JSON.stringify(stores.filter(x=>b.shops.includes(x))),email)
 else if(path==='/link'&&bot){
   const t=token()
   run('DELETE FROM links WHERE email=?',email)
   run('INSERT INTO links VALUES(?,?,?)',hash(t),email,Date.now()+300000)
   return send({url:'https://t.me/'+name+'?start='+t})
 }else if(path==='/unlink'){
   run('DELETE FROM links WHERE email=?',email)
   run('UPDATE members SET chat=NULL WHERE email=?',email)
 }else if(root&&path==='/pause')setMeta('paused',Number(!getMeta('paused')))
 else if(root&&path==='/platform'&&stores.includes(b.shop))setMeta('off:'+b.shop,Number(enabled().includes(b.shop)))
 else if(root&&path==='/refresh'){
   if(busy||getMeta('paused')||Date.now()-getMeta('attempt')<60000)return send({},409)
   cycle()
   return send({started:true},202)
 }
 else if(root&&['/invite','/remove'].includes(path)){
   const e=String(b.email).trim().toLowerCase()
   if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)||e===admin)return send({},400)
   if(path==='/remove')run('DELETE FROM members WHERE email=?',e)
   else if(one('SELECT count(*) n FROM members').n<25)run('INSERT OR IGNORE INTO members(email) VALUES(?)',e)
   else return send({},409)
 }else return send({},400)
 send({})
}
createServer((req,res)=>handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end('Falha na solicitação. Tente novamente.')})).listen(3000)

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function telegram(method,data){
 const response=await request('https://api.telegram.org/bot'+bot+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!response.ok)throw Error('telegram')
 return response.result
}
const message=(chat_id,text,buttons)=>telegram('sendMessage',{chat_id,text,link_preview_options:{is_disabled:true},reply_markup:buttons&&{inline_keyboard:buttons}})
const pending=m=>list(m.email).filter(g=>g.state==='pending'&&!['Acesso temporário','Grátis permanente'].includes(g.kind)&&JSON.parse(m.shops).includes(g.shop))
async function update(u){
 const cb=u.callback_query,msg=cb?.message||u.message
 if(msg?.chat.type!=='private')return
 const chat=String(msg.chat.id)
 const m=one('SELECT * FROM members WHERE chat=?',chat)
 const text=msg.text||''
 if(!cb&&text.startsWith('/start ')){
   const link=one('SELECT email FROM links WHERE key=? AND expires>?',hash(text.slice(7)),Date.now())
   if(!link||m&&m.email!==link.email)return message(chat,'Link inválido ou conta já vinculada. Gere outro no painel.')
   run('DELETE FROM links WHERE email=?',link.email)
   run('UPDATE members SET chat=? WHERE email=?',chat,link.email)
   return message(chat,'Radar conectado! Use /gratis, /epic, /biblioteca ou /parar.')
 }
 if(!m)return message(chat,'Vincule sua conta pelo painel '+base)
 if(cb){
   const [state,id]=cb.data.split(':')
   const ok=mark(m.email,Number(id),state)
   return telegram('answerCallbackQuery',{callback_query_id:cb.id,text:ok?'Atualizado no painel':'Ação inválida'})
 }
 if(/^\/epic(?: (PY|BR|MEUS))?$/i.test(text.trim())){
   const option=text.trim().toUpperCase().split(' ')[1]
   const country=option==='MEUS'||(!option&&m.email!==admin)?profiles.region(m.email):option==='BR'?'BR':'PY'
   const result=await testEpic(country)
   const current=member(m.email)
   if(current?.chat!==chat)return
   if(m.email!==admin||option==='MEUS'){
     if(result.error)return message(chat,summary(result))
     const links=epicLinks(result,pending(current))
     if(!links.size)return message(chat,'Epic · '+country+' · Nenhuma oferta pendente correspondente no seu radar. Veja /gratis.')
     for(const [id,offer] of [...links].slice(0,5)){
       const user=member(m.email)
       if(user?.chat!==chat)return
       if(!pending(user).some(g=>g.id===id))continue
       const card=epicCard(offer,id)
       await message(chat,card.text,card.buttons)
       await delay(1100)
     }
     return
   }
   const buttons=visibleGames(result).slice(0,5).map(g=>[{text:g.title.slice(0,50)+' ↗',url:g.url}])
   return message(chat,summary(result),buttons.length?buttons:undefined)
 }
 if(text==='/parar'){
   run('UPDATE members SET chat=NULL WHERE email=?',m.email)
   run('DELETE FROM links WHERE email=?',m.email)
   return message(chat,'Alertas desconectados.')
 }
 const games=text==='/biblioteca'?list(m.email).filter(g=>g.state==='claimed'):pending(m)
 return message(chat,(games.slice(0,12).map(g=>g.shop+' · '+g.title).join('\n')||'Nenhum jogo por aqui.')+'\n'+base+'\n/gratis · /epic · /biblioteca · /parar')
}
async function poll(){
 while(true){
  try{
   const updates=await telegram('getUpdates',{offset:getMeta('offset'),timeout:9,allowed_updates:['message','callback_query']})
   for(const u of updates){
    try{await update(u)}catch{setMeta('telegramError',Date.now());console.warn('Erro ao responder Telegram')}
    setMeta('offset',u.update_id+1)
   }
  }catch{setMeta('telegramError',Date.now());console.warn('Telegram indisponível');await delay(10000)}
  await delay(300)
 }
}
async function notify(){
 const catalogs=new Map()
 for(const m of all('SELECT * FROM members WHERE chat IS NOT NULL')){
  const games=pending(m)
  const region=profiles.region(m.email)
  if(games.some(g=>g.shop==='Epic Games Store')&&!catalogs.has(region))
   catalogs.set(region,await testEpic(region).catch(()=>null))
  const links=epicLinks(catalogs.get(region),games)
  for(const g of games){
   if(getMeta('paused'))return
   const current=member(m.email)
   if(current?.chat!==m.chat||!pending(current).some(x=>x.id===g.id))continue
   const sent=kind=>one('SELECT 1 FROM alerts WHERE email=? AND id=? AND kind=?',m.email,g.id,kind)
   const offer=region===profiles.region(m.email)?links.get(g.id):undefined
   const deadline=offer?.end||g.deadline
   if(deadline&&deadline<=Date.now())continue
   const soon=deadline&&deadline-Date.now()<86400000
   const repeat=sent('new')
   if(repeat&&(!soon||sent('soon')))continue
   const end=g.deadline?new Date(g.deadline).toLocaleString('pt-BR',{timeZone:'America/Asuncion'})+' (Assunção, estimativa)':'Sem prazo informado'
   try{
    if(offer){
     const card=epicCard(offer,g.id)
     await message(m.chat,(repeat?'Últimas horas':'Novo no radar')+' · '+card.text,card.buttons)
    }else await message(m.chat,(repeat?'Últimas horas':'Novo no radar')+' · '+g.shop+' · '+g.kind+'\n'+g.title+'\n'+end+'\nConfira o preço final na loja. Fonte: https://www.gamerpower.com',
      [[{text:'Ver oferta',url:g.url}],[{text:'Já resgatei',callback_data:'claimed:'+g.id},{text:'Ignorar',callback_data:'ignored:'+g.id}]])
    for(const k of soon?['new','soon']:['new'])run('INSERT OR IGNORE INTO alerts VALUES(?,?,?)',m.email,g.id,k)
   }catch{setMeta('telegramError',Date.now());console.warn('Alerta não entregue');break}
   await delay(1100)
  }
 }
}
let busy=false, timer, cpu=0, sample=process.cpuUsage(), sampleTime=performance.now()
setInterval(()=>{
 const delta=process.cpuUsage(sample)
 cpu=Math.round((delta.user+delta.system)/(performance.now()-sampleTime)/10)
 sampleTime=performance.now()
 sample=process.cpuUsage()
},5000).unref()
function metrics(){
 return {busy,attempt:getMeta('attempt'),failure:getMeta('failure'),telegramError:getMeta('telegramError'),
  uptime:Math.floor(process.uptime()),memory:Math.round(process.memoryUsage().rss/1048576),cpu,
  expired:one('SELECT count(*) n FROM games WHERE active=1 AND deadline<=?',Date.now()).n}
}
async function cycle(){
 if(busy)return
 clearTimeout(timer)
 busy=true
 try{
   for(const table of ['links','sessions'])run('DELETE FROM '+table+' WHERE expires<=?',Date.now())
   if(getMeta('paused'))return
   setMeta('attempt',Date.now())
   const rows=await request('https://www.gamerpower.com/api/giveaways?type=game')
   await resolveLinks(rows,g=>one('SELECT checked,direct FROM games WHERE id=? AND url=?',g.id,g.open_giveaway_url))
   if(getMeta('paused'))return
   sync(rows)
   if(bot)await notify().catch(()=>setMeta('telegramError',Date.now()))
 }catch{
   setMeta('failure',Date.now())
   console.warn('Falha ao atualizar o radar')
 }finally{
   busy=false
   timer=setTimeout(cycle,1800000)
 }
}
cycle()
if(bot)poll()
