import {titleKey} from './accounts.mjs'
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomBytes} from 'node:crypto'
export const token=()=>randomBytes(32).toString('hex')
export const hash=s=>createHash('sha256').update(s).digest('hex')
import {stores,clean,official,classify} from './offers.mjs'
export {stores}
export function normalize(g){
  if(!Number.isSafeInteger(g.id)||g.type!=='Game'||g.status!=='Active'||typeof g.title!=='string'||!g.title ||
    /\bdemo\b|\bdlc\b|\bbeta\b/i.test(g.title))return
  const shop=stores.find(s=>String(g.platforms).toLowerCase().split(/,\s*/).includes(s.toLowerCase()))
  if(!shop||!/^https:\/\/(www\.)?gamerpower\.com\//i.test(g.open_giveaway_url))return
  const date=String(g.end_date).replace(' ','T')
  const end=Date.parse(/Z$|[+-]\d\d:\d\d$/i.test(date)?date:date+'Z')||null
  const direct=official(g.direct,shop)
  const kind=classify(g,direct)
  const image=/^https:\/\/(www\.)?gamerpower\.com\//i.test(g.image)?g.image:''
  return [g.id,clean(g.title),shop,g.open_giveaway_url,image,end,Number(String(g.worth).replace('$',''))||0,kind,kind==='Chave'?'':direct,g.checked||0]
}
export function database(path){
 const db=new DatabaseSync(path)
 const run=(q,...args)=>db.prepare(q).run(...args)
 const one=(q,...args)=>db.prepare(q).get(...args)
 const all=(q,...args)=>db.prepare(q).all(...args)
 db.exec(`
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS members(email TEXT PRIMARY KEY,sub TEXT UNIQUE,chat TEXT UNIQUE,shops TEXT DEFAULT '["Steam","Epic Games Store","GOG","itch.io"]');
 CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,email TEXT REFERENCES members ON DELETE CASCADE,expires INTEGER);
 CREATE TABLE IF NOT EXISTS links(key TEXT PRIMARY KEY,email TEXT REFERENCES members ON DELETE CASCADE,expires INTEGER);
 CREATE TABLE IF NOT EXISTS games(id INTEGER PRIMARY KEY,title TEXT,shop TEXT,url TEXT,image TEXT,deadline INTEGER,worth REAL,active INTEGER);
 CREATE TABLE IF NOT EXISTS marks(email TEXT REFERENCES members ON DELETE CASCADE,id INTEGER REFERENCES games,state TEXT,changed INTEGER,PRIMARY KEY(email,id));
 CREATE TABLE IF NOT EXISTS alerts(email TEXT REFERENCES members ON DELETE CASCADE,id INTEGER REFERENCES games,kind TEXT,PRIMARY KEY(email,id,kind));
 CREATE TABLE IF NOT EXISTS imports(email TEXT REFERENCES members ON DELETE CASCADE,shop TEXT,titles TEXT,updated INTEGER,PRIMARY KEY(email,shop));
 CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v INTEGER);
 `)
 // Migrations are additive and safe to repeat after an interrupted deployment.
 for(const [table,column,type] of [['members','last_seen','INTEGER'],['games','kind',"TEXT DEFAULT 'A confirmar'"],['games','direct',"TEXT DEFAULT ''"],['games','checked','INTEGER DEFAULT 0']]){
   if(!all('PRAGMA table_info('+table+')').some(c=>c.name===column))run('ALTER TABLE '+table+' ADD COLUMN '+column+' '+type)
 }
 const enabled=()=>stores.filter(shop=>!one('SELECT v FROM meta WHERE k=?','off:'+shop)?.v)
 function sync(rows){
   if(!Array.isArray(rows))throw Error('feed')
   const games=rows.map(normalize).filter(Boolean)
   if(rows.length&&!games.length&&!rows.some(g=>g.type==='Game'&&g.status==='Active'))throw Error('schema')
   db.exec('BEGIN')
   try{
     run('UPDATE games SET active=0')
     for(const values of games)run(`INSERT INTO games(id,title,shop,url,image,deadline,worth,kind,direct,checked,active) VALUES(?,?,?,?,?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET
     active=1,title=excluded.title,shop=excluded.shop,url=excluded.url,image=excluded.image,deadline=excluded.deadline,worth=excluded.worth,kind=excluded.kind,direct=excluded.direct,checked=excluded.checked`,...values)
     run("INSERT OR REPLACE INTO meta VALUES('sync',?)",Date.now())
     db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
 }
 function list(email){
 const owned=new Map(all('SELECT shop,titles FROM imports WHERE email=?',email).map(row=>[row.shop,new Set(JSON.parse(row.titles).map(titleKey))]))
 const allowed=enabled(), seen=new Set()
 return all(`SELECT g.*,coalesce(m.state,'pending') state,m.changed FROM games g LEFT JOIN marks m ON m.id=g.id AND m.email=?
 WHERE (g.active=1 AND (deadline IS NULL OR deadline>?)) OR m.state='claimed'
 ORDER BY CASE m.state WHEN 'claimed' THEN 0 WHEN 'ignored' THEN 1 ELSE 2 END, deadline IS NULL,deadline,id DESC`,email,Date.now()).filter(g=>{
   if(g.state!=='claimed'&&(!allowed.includes(g.shop)||owned.get(g.shop)?.has(titleKey(g.title))))return false
   const key=JSON.stringify([g.shop,g.kind,g.title.toLowerCase().replace(/\s+/g,' ')])
   if(seen.has(key))return false
   seen.add(key)
   return true
 }).map(g=>({...g,url:g.direct||g.url}))
 }
 function mark(email,id,state){
   if(!['claimed','ignored','pending'].includes(state)||!Number.isSafeInteger(id)||!one('SELECT id FROM games WHERE id=?',id))return false
   run('INSERT OR REPLACE INTO marks VALUES(?,?,?,?)',email,id,state,Date.now())
   return true
 }
 return {run,one,all,list,mark,sync,enabled}
}
