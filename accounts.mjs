import {randomBytes,createHash} from 'node:crypto'
export const supported=['Epic Games Store','GOG']
const digest=s=>createHash('sha256').update(s).digest('hex')
export const titleKey=s=>s.replace(/[™®©]/g,'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
export function accounts({run,all,one},base,env=process.env,transport=fetch){
 const {EPIC_CLIENT_ID:client_id,EPIC_CLIENT_SECRET:secret,EPIC_DEPLOYMENT_ID:deployment_id}=env
 const missing=['EPIC_CLIENT_ID','EPIC_CLIENT_SECRET','EPIC_DEPLOYMENT_ID'].filter(k=>!env[k]?.trim())
 const ready=!missing.length
 run("CREATE TABLE IF NOT EXISTS epic_region(email TEXT PRIMARY KEY REFERENCES members ON DELETE CASCADE,country TEXT NOT NULL CHECK(country IN ('PY','BR')))")
 const region=email=>one('SELECT country FROM epic_region WHERE email=?',email)?.country||'PY'
 function setRegion(email,country){
  if(!['PY','BR'].includes(country))return false
  run('INSERT OR REPLACE INTO epic_region VALUES(?,?)',email,country)
  return true
 }
 const redirect_uri=base+'/auth/epic/callback'
 run('CREATE TABLE IF NOT EXISTS epic_flow(session TEXT PRIMARY KEY REFERENCES sessions(key) ON DELETE CASCADE,state TEXT,expires INTEGER)')
 run('CREATE TABLE IF NOT EXISTS epic_profile(email TEXT PRIMARY KEY REFERENCES members ON DELETE CASCADE,identity TEXT UNIQUE,linked INTEGER)')
 function start(session){
  if(!ready)return
  const state=randomBytes(32).toString('hex')
  run('INSERT OR REPLACE INTO epic_flow VALUES(?,?,?)',session,digest(state),Date.now()+600000)
  return 'https://www.epicgames.com/id/authorize?'+new URLSearchParams({client_id,redirect_uri,state,response_type:'code',scope:'basic_profile'})
 }
 async function complete(session,email,params){
  const state=params.get('state'),code=params.get('code')
  if(!ready||!state||!code||!run('DELETE FROM epic_flow WHERE session=? AND state=? AND expires>?',session,digest(state),Date.now()).changes)return false
  const response=await transport('https://api.epicgames.dev/epic/oauth/v2/token',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'Basic '+Buffer.from(client_id+':'+secret).toString('base64')},
   body:new URLSearchParams({grant_type:'authorization_code',code,deployment_id,redirect_uri})
  })
  if(!response.ok)return false
  const {account_id,access_token}=await response.json()
  if(!access_token||typeof account_id!=='string'||!/^[0-9a-f]{32}$/i.test(account_id))return false
  if(!one('SELECT 1 FROM sessions WHERE key=? AND email=? AND expires>?',session,email,Date.now()))return false
  return !!run('INSERT OR IGNORE INTO epic_profile VALUES(?,?,?)',email,digest(account_id.toLowerCase()),Date.now()).changes
 }
 function disconnect(email){
  run('DELETE FROM epic_flow WHERE session IN (SELECT key FROM sessions WHERE email=?)',email)
  run('DELETE FROM epic_profile WHERE email=?',email)
 }
 function save(email,shop,titles){
  if(!supported.includes(shop)||!Array.isArray(titles)||!titles.length||titles.length>5000)return false
  const unique=new Map()
  for(const t of titles){
   if(typeof t!=='string'||!t.trim()||t.length>240||/[\x00-\x1f]|https?:\/\//i.test(t))return false
   unique.set(titleKey(t),t.trim())
  }
  run('INSERT OR REPLACE INTO imports VALUES(?,?,?,?)',email,shop,JSON.stringify([...unique.values()]),Date.now())
  return true
 }
 function info(email,admin=false){
  return {ready,region:region(email),setup:admin?{missing,redirect_uri}:undefined,linked:one('SELECT linked FROM epic_profile WHERE email=?',email)?.linked||null,
    libraries:supported.map(shop=>{
     const entry=one('SELECT titles,updated FROM imports WHERE email=? AND shop=?',email,shop)
     return {shop,updated:entry?.updated,titles:entry?JSON.parse(entry.titles):[]}
    })}
 }
 return {start,complete,disconnect,save,info,region,setRegion}
}
