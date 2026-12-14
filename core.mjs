import {DatabaseSync} from 'node:sqlite'
import {createHash,randomBytes} from 'node:crypto'
export const token=()=>randomBytes(32).toString('hex')
export const hash=s=>createHash('sha256').update(s).digest('hex')
export const stores=['Steam','Epic Games Store','GOG','itch.io']
export function normalize(g){
  if(!Number.isSafeInteger(g.id)||g.type!=='Game'||g.status!=='Active'||!g.title ||
    /free weekend|free trial|play for free this|free to play|\bdemo\b|\bdlc\b|\bbeta\b/i.test(g.title))return
  const shop=stores.find(s=>String(g.platforms).toLowerCase().split(/,\s*/).includes(s.toLowerCase()))
  if(!shop||!/^https:\/\/(www\.)?gamerpower\.com\//i.test(g.open_giveaway_url))return
  const end=Date.parse(String(g.end_date).replace(' ','T')+'Z')||null
  const image=/^https:\/\/(www\.)?gamerpower\.com\//i.test(g.image)?g.image:''
  return [g.id,g.title,shop,g.open_giveaway_url,image,end,Number(String(g.worth).replace('$',''))||0]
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
 CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v INTEGER);
 `)
 function sync(rows){
   if(!Array.isArray(rows))throw Error('feed')
   const games=rows.map(normalize).filter(Boolean)
   if(rows.length&&!games.length&&!rows.some(g=>g.type==='Game'&&g.status==='Active'))throw Error('schema')
   db.exec('BEGIN')
   try{
     run('UPDATE games SET active=0')
     for(const values of games)run(`INSERT INTO games VALUES(?,?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET
     active=1,title=excluded.title,shop=excluded.shop,url=excluded.url,image=excluded.image,deadline=excluded.deadline,worth=excluded.worth`,...values)
     run("INSERT OR REPLACE INTO meta VALUES('sync',?)",Date.now())
     db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
 }
 const list=email=>all(`SELECT g.*,coalesce(m.state,'pending') state,m.changed FROM games g LEFT JOIN marks m ON m.id=g.id AND m.email=?
 WHERE (g.active=1 AND (deadline IS NULL OR deadline>?)) OR m.state='claimed'
 ORDER BY deadline IS NULL,deadline,id DESC`,email,Date.now())
 function mark(email,id,state){
   if(!['claimed','ignored','pending'].includes(state)||!Number.isSafeInteger(id)||!one('SELECT id FROM games WHERE id=?',id))return false
   run('INSERT OR REPLACE INTO marks VALUES(?,?,?,?)',email,id,state,Date.now())
   return true
 }
 return {run,one,all,list,mark,sync}
}
