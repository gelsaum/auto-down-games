import test from 'node:test'
import assert from 'node:assert/strict'
import {database,normalize} from './core.mjs'
const game={id:5,title:'Example',type:'Game',status:'Active',platforms:'PC, Steam',open_giveaway_url:'https://www.gamerpower.com/open/example',worth:'$20.00'}
test('filter untrusted links, demos and unsupported stores',()=>{
 assert.equal(normalize(game)[6],20)
 for(const change of [{title:'Demo'},{type:'Loot'},{status:'Expired'},{platforms:'Xbox'},{open_giveaway_url:'https://gamerpower.com.evil.test/'}])assert.equal(normalize({...game,...change}),undefined)
})
test('independent histories, expiration, removal and session revocation',()=>{
 const {run,one,sync,list,mark}=database(':memory:')
 run("INSERT INTO members(email) VALUES('a'),('b')")
 run("INSERT INTO sessions VALUES('s','a',123)")
 sync([game,{...game,id:6,end_date:'2000-01-02 00:00:00'}])
 assert.equal(list('a').length,1)
 assert.equal(mark('a',5,'invalid'),false)
 mark('a',5,'claimed')
 sync([game])
 assert.equal(list('a')[0].state,'claimed')
 assert.equal(list('b')[0].state,'pending')
 assert.throws(()=>sync({}))
 assert.equal(list('b').length,1)
 sync([])
 assert.equal(list('b').length,0)
 assert.equal(list('a').length,1)
 run("DELETE FROM members WHERE email='a'")
 assert.equal(one('SELECT * FROM sessions'),undefined)
 assert.equal(one('SELECT * FROM marks'),undefined)
})

import {classify,clean,official,resolveLinks} from './offers.mjs'
test('Julai redirect, cached destination and rejected lookalikes',async()=>{
 const url='https://store.epicgames.com/p/julai-03ca17'
 const g={...game,title:'Julai (Epic Games) Giveaway',platforms:'PC, Epic Games Store'}
 await resolveLinks([g],()=>null,async(_,options)=>{
  assert.equal(options.redirect,'manual')
  assert.equal(options.method,'HEAD')
  return new Response(null,{status:302,headers:{location:url}})
 })
 assert.equal(normalize(g)[8],url)
 assert.equal(normalize(g)[7],'Direto')
 assert.equal(clean(g.title),'Julai')
 assert.equal(official(url.replace('.com/','.com.evil.test/'),'Epic Games Store'),'')
 assert.equal(official(url,'Steam'),'')
 assert.equal(official('https://store.epicgames.com/redirect','Epic Games Store'),'')
 assert.equal(official('https://store.steampowered.com/app/321/Title/?token=test','Steam'),'https://store.steampowered.com/app/321/Title/')
})
test('classify duration separately from unknown access',()=>{
 assert.equal(classify({...game,title:'Example (Steam) Key Giveaway'}),'Chave')
 assert.equal(classify({...game,title:'Example Free Weekend'}),'Acesso temporário')
 assert.equal(classify({...game,title:'Example Free to Play'}),'Grátis permanente')
 assert.equal(classify(game),'A confirmar')
 assert.equal(clean('Letter Quest Remastered Steam Key Giveaway'),'Letter Quest Remastered')
})
test('duplicates, pause and expired offers preserve saved records',()=>{
 const db=database(':memory:')
 db.run("INSERT INTO members(email) VALUES('a'),('b')")
 db.sync([game,{...game,id:7},{...game,id:9,title:'Expired',end_date:'2001-01-01T12:00:00Z'}])
 assert.equal(db.list('a').length,1)
 db.mark('a',5,'claimed')
 db.run("INSERT INTO meta VALUES('off:Steam',1)")
 assert.equal(db.list('a')[0].id,5)
 assert.equal(db.list('b').length,0)
 db.run("UPDATE meta SET v=0 WHERE k='off:Steam'")
 assert.equal(db.list('b').length,1)
})
test('HEAD unavailable keeps the aggregator link and caches a negative result',async()=>{
 const g={...game}
 await resolveLinks([g],()=>null,async()=>new Response(null,{status:405}))
 const db=database(':memory:')
 db.sync([g])
 assert.equal(db.list('one')[0].url,g.open_giveaway_url)
 let calls=0
 await resolveLinks([{...game}],()=>g,async()=>{calls++})
 assert.equal(calls,0)
})
