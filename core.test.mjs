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

import {accounts} from './accounts.mjs'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
function fixture(){
 const db=database(':memory:')
 for(const email of ['one','two']){
  db.run('INSERT INTO members(email) VALUES(?)',email)
  db.run('INSERT INTO sessions VALUES(?,?,?)',email,email,Date.now()+600000)
 }
 return db
}
test('import lists are private and independent of existing claims',()=>{
 const db=fixture(),p=accounts(db,'https://test.example',{})
 db.sync([{...game,platforms:'GOG'},{...game,id:8,platforms:'Epic Games Store'}])
 assert.equal(p.start('one'),undefined)
 assert.equal(p.save('one','GOG',['Example™',' EXAMPLE ']),true)
 assert.equal(p.info('one').libraries[1].titles.length,1)
 assert.equal(p.info('two').libraries[1].titles.length,0)
 assert.deepEqual(db.list('one').map(g=>g.id),[8])
 assert.equal(db.list('two').length,2)
 assert.equal(p.save('one','Steam',['Example']),false)
 assert.equal(p.save('one','GOG',['https://example.org']),false)
 db.mark('one',5,'claimed')
 assert.equal(db.list('one').length,2)
 db.run("DELETE FROM members WHERE email='one'")
 assert.equal(db.one('SELECT * FROM imports'),undefined)
})
test('Epic state is one-use, session-bound and stores no OAuth token',async()=>{
 const db=fixture(),env={EPIC_CLIENT_ID:'test',EPIC_CLIENT_SECRET:'test',EPIC_DEPLOYMENT_ID:'test'}
 let requests=0
 const p=accounts(db,'https://test.example',env,async(url,opts)=>{
  requests++
  assert.equal(opts.body.get('redirect_uri'),'https://test.example/auth/epic/callback')
  assert.equal(opts.body.get('grant_type'),'authorization_code')
  return Response.json({account_id:'a'.repeat(32),access_token:'neverpersist'})
 })
 const params=new URL(p.start('one')).searchParams
 params.set('code','sample')
 assert.equal(await p.complete('two','two',params),false)
 assert.equal(await p.complete('one','one',params),true)
 assert.equal(await p.complete('one','one',params),false)
 assert.equal(requests,1)
 assert.ok(p.info('one').linked)
 assert.equal(p.info('two').linked,null)
 assert.equal(JSON.stringify(db.all('SELECT * FROM epic_profile')).includes('neverpersist'),false)
 p.disconnect('one')
 assert.equal(p.info('one').linked,null)
 const expired=new URL(p.start('one')).searchParams
 expired.set('code','test')
 db.run("UPDATE epic_flow SET expires=0")
 assert.equal(await p.complete('one','one',expired),false)
})
test('browser import accepts lines and JSON lists but rejects unexpected account documents',()=>{
 const read=runInNewContext(readFileSync('library.js','utf8')+'\nreadTitles',{document:{addEventListener(){}},window:{addEventListener(){}}})
 for(const input of ['One\r\nTwo','{"products":[{"title":"One"},{"name":"Two"}]}','["One","Two"]']){
  assert.deepEqual([...read(input)],['One','Two'])
 }
 assert.throws(()=>read('{"account":"wrong document"}'))
})

import {jobs} from './jobs.mjs'
test('agent respects user isolation, opt-in, reservation, pause and revocation',()=>{
 const db=fixture()
 db.sync([{...game,platforms:'Epic Games Store',end_date:new Date(Date.now()+600000).toISOString(),instructions:'Free to keep'}])
 let paused=false
 const q=jobs(db,()=>paused)
 const {secret}=q.configure('one','pair')
 const request=(action,result)=>q.handle(secret,action,5,result)
 assert.equal(request('queue').mode,'test')
 assert.equal(request('reserve'),undefined)
 assert.ok(request('report','ready'))
 assert.equal(db.list('one')[0].state,'pending')
 q.configure('one','auto')
 assert.equal(request('queue').offers.length,1)
 paused=true
 assert.equal(request('reserve'),undefined)
 paused=false
 assert.ok(request('reserve').reserved)
 assert.equal(request('reserve'),undefined)
 assert.equal(request('queue').offers.length,0)
 assert.ok(request('report','claimed'))
 assert.equal(db.list('one')[0].state,'claimed')
 assert.equal(db.list('two')[0].state,'pending')
 q.configure('one','off')
 assert.equal(request('queue'),undefined)
})

import {cloudProbe,summary} from './epic-cloud.mjs'
test('cloud comparison distinguishes games absent from radar and rejects paid offers',async()=>{
 const end=Date.now()+86400000
 const item={title:'Example',productSlug:'example',offerType:'BASE_GAME',price:{totalPrice:{originalPrice:500,discountPrice:0}},promotions:{promotionalOffers:[{promotionalOffers:[{startDate:new Date(end-172800000),endDate:new Date(end),discountSetting:{discountPercentage:0}}]}]}}
 let calls=0
 const probe=cloudProbe(()=>[{title:'Example',shop:'Epic Games Store',kind:'Direto',deadline:end}],async url=>{
  calls++
  assert.match(url,/country=PY/)
  const elements=[item,{...item,title:'Extra',productSlug:'extra'},{...item,title:'Paid',price:{totalPrice:{originalPrice:100,discountPrice:50}}}]
  return Response.json({data:{Catalog:{searchStore:{elements}}}})
 })
 const r=await probe('PY')
 assert.equal(r.matched.length,1)
 assert.equal(r.missing[0].title,'Extra')
 assert.doesNotMatch(summary(r),/Paid/)
 await probe('PY')
 assert.equal(calls,1)
 await assert.rejects(probe('XX'))
})
test('cloud reports upstream failure separately from zero promotions',async()=>{
 const probe=cloudProbe(()=>[],async()=>new Response('',{status:503}))
 assert.match(summary(await probe('BR')),/HTTP 503/)
})

test('cloud separates empty response, partial errors and rejected items',async()=>{
 const probe=payload=>cloudProbe(()=>[],async()=>Response.json(payload))('BR')
 const catalog=elements=>({data:{Catalog:{searchStore:{elements}}}})
 assert.match(summary(await probe(catalog([]))),/lista vazia/)
 assert.match(summary(await probe({...catalog([]),errors:[{}]})),/erros/)
 const active={startDate:new Date(Date.now()-10000),endDate:new Date(Date.now()+86400000),discountSetting:{discountPercentage:0}}
 const base={title:'Jogo',offerType:'BASE_GAME',price:{totalPrice:{originalPrice:100,discountPrice:0}},promotions:{promotionalOffers:[{promotionalOffers:[active]}]}}
 const result=await probe(catalog([null,base,{...base,offerType:'BUNDLE'},{...base,price:null},{title:'Depois',promotions:{upcomingPromotionalOffers:[{promotionalOffers:[{startDate:active.endDate}]}]}}]))
 assert.equal(result.total,5)
 assert.equal(Object.values(result.excluded).reduce((a,b)=>a+b,0),5)
 assert.match(summary(result),/Promoção futura/)
 assert.match(summary(result),/Endereço/)
 assert.match(summary(result),/Preço incompleto/)
 assert.match(summary(result),/Tipo diferente/)
 assert.doesNotMatch(summary(result),/lista vazia/)
})

import {inspectCatalog,visibleGames} from './epic-cloud.mjs'
import {product} from './agent/guards.mjs'
test('special editions are review-only and mystery offers stay future in BR and PY',()=>{
 const now=Date.parse('2026-12-15T01:12:05Z')
 const title='Skull and Bones Deluxe Edition'
 const promo={startDate:'2026-12-10T16:00:00Z',endDate:'2026-12-17T16:00:00Z',discountSetting:{discountPercentage:0}}
 const edition={title,productSlug:'skull-and-bones--deluxe-edition',offerType:'BUNDLE',price:{totalPrice:{originalPrice:4999,discountPrice:0}},promotions:{promotionalOffers:[{promotionalOffers:[promo]}]}}
 const future={title:'Mystery Game 2',promotions:{upcomingPromotionalOffers:[{promotionalOffers:[{startDate:promo.endDate}]}]}}
 const job={shop:'Epic Games Store',title,kind:'Direto',deadline:Date.parse(promo.endDate)}
 for(const offerType of ['BUNDLE','EDITION',undefined]){
  const item={...edition,offerType}
  const r=inspectCatalog([item,future],[job],now)
  assert.equal(r.matched.length,0)
  assert.equal(visibleGames(r).length,1)
  assert.equal(r.manual[0].url,'https://store.epicgames.com/pt-BR/p/skull-and-bones--deluxe-edition')
  assert.equal(r.excluded['Promoção futura'],1)
  assert.equal(product(job,[item],now),undefined)
  for(const country of ['PY','BR'])assert.match(summary({...r,time:now,country}),/Conferir edição/)
 }
 for(const change of [{offerType:'DLC'},{title:'Deluxe Edition Upgrade'},{price:{totalPrice:{originalPrice:100,discountPrice:50}}},{price:null},{promotions:null}]){
  assert.equal(visibleGames(inspectCatalog([{...edition,...change}],[],now)).length,0)
 }
 assert.equal(visibleGames(inspectCatalog([edition],[],Date.parse(promo.endDate))).length,0)
})

test('PY: zero original and final prices during an active edition window allow review only',()=>{
 const now=Date.parse('2026-12-15T01:28:51Z')
 const title='Skull and Bones Deluxe Edition'
 const promo={startDate:'2026-12-10T16:00:00Z',endDate:'2026-12-17T16:00:00Z'}
 const item={title,offerType:'OTHERS',offerMappings:[{pageSlug:'skull-and-bones--deluxe-edition'}],promotions:{promotionalOffers:[{promotionalOffers:[promo]}]}}
 const job={title,shop:'Epic Games Store',kind:'Direto',deadline:Date.parse(promo.endDate)}
 for(const originalPrice of [0,undefined]){
  const edition={...item,price:{totalPrice:{originalPrice,discountPrice:0}}}
  const r=inspectCatalog([edition,{title:'Mystery Game 2',promotions:{upcomingPromotionalOffers:[{promotionalOffers:[{startDate:promo.endDate}]}]}}],[job],now)
  assert.equal(r.manual.length,1)
  assert.equal(r.matched.length,0)
  assert.equal(r.excluded['Promoção futura'],1)
  assert.match(summary({...r,time:now,country:'PY'}),/preço original não confirmado/)
  assert.equal(visibleGames(r)[0].url,'https://store.epicgames.com/pt-BR/p/skull-and-bones--deluxe-edition')
  assert.equal(product(job,[edition],now),undefined)
  for(const changes of [{offerType:'DLC'},{price:{totalPrice:{discountPrice:5}}},{price:null},{promotions:null},{title:'Example',offerType:'BASE_GAME'}])
   assert.equal(visibleGames(inspectCatalog([{...edition,...changes}],[],now)).length,0)
 }
})

import {epicLinks,epicCard} from './epic-cloud.mjs'
test('Epic Telegram offers keep separate personal histories and original IDs',()=>{
 const db=database(':memory:')
 db.run("INSERT INTO members(email) VALUES('a'),('b')")
 const title='Skull and Bones Deluxe Edition'
 db.sync([{...game,title:title+' (Epic Games) Giveaway',platforms:'Epic Games Store'}])
 const offer={title,url:'https://store.epicgames.com/pt-BR/p/skull-and-bones--deluxe-edition',manual:true,end:Date.now()+3600000}
 const result={country:'PY',manual:[offer]}
 const links=email=>epicLinks(result,db.list(email))
 const card=epicCard(links('a').get(5),5)
 assert.match(card.text,/Confira a edição/)
 assert.equal(card.buttons[0][0].url,offer.url)
 assert.deepEqual(card.buttons[1].map(b=>b.callback_data),['claimed:5','ignored:5'])
 db.mark('a',5,'claimed')
 assert.equal(links('a').size,0)
 assert.equal(links('b').size,1)
 db.mark('b',5,'ignored')
 assert.equal(links('b').size,0)
 assert.equal(db.list('a')[0].state,'claimed')
})
test('Epic Telegram falls back when unavailable, ambiguous, expired or conflicting',()=>{
 const g={id:1,title:'Example',shop:'Epic Games Store',kind:'Direto',state:'pending'}
 const offer={title:g.title,end:100,url:'https://store.epicgames.com/en-US/p/example'}
 const r={country:'BR',matched:[offer]}
 assert.equal(epicLinks(r,[g],1).get(1).url,'https://store.epicgames.com/pt-BR/p/example')
 for(const catalog of [null,{error:'offline'},{...r,manual:[offer]},{matched:[{...offer,url:'https://other.example'}]}])
  assert.equal(epicLinks(catalog,[g],1).size,0)
 for(const rows of [[g,g],[{...g,kind:'Chave'}],[{...g,direct:'https://store.epicgames.com/p/different'}]])
  assert.equal(epicLinks(r,rows,1).size,0)
 assert.equal(epicLinks(r,[g],100).size,0)
})
test('country selection persists per member and setup never reveals credentials',()=>{
 const db=fixture(),env={EPIC_CLIENT_SECRET:'hidden-value',EPIC_CLIENT_ID:'  '}
 const p=accounts(db,'https://example.test',env)
 assert.equal(p.info('one').setup,undefined)
 const admin=p.info('one',true)
 assert.deepEqual(admin.setup.missing,['EPIC_CLIENT_ID','EPIC_DEPLOYMENT_ID'])
 assert.equal(admin.setup.redirect_uri,'https://example.test/auth/epic/callback')
 assert.ok(!JSON.stringify(admin).includes('hidden-value'))
 assert.equal(p.setRegion('one','BR'),true)
 assert.equal(p.setRegion('one','US'),false)
 assert.equal(accounts(db,'https://example.test',env).region('one'),'BR')
 assert.equal(p.info('two').region,'PY')
 db.run("DELETE FROM members WHERE email='one'")
 assert.equal(p.region('one'),'PY')
})
test('profile setup and local activation are independent',()=>{
 const db=fixture(),p=accounts(db,'https://test.example',{})
 const q=jobs(db,()=>false)
 const {secret}=q.configure('one','pair')
 const data={accounts:p.info('one',true),shops:[],enabled:[],agent:q.status('one')}
 const render=runInNewContext(readFileSync('library.js','utf8')+'\n()=>integrations()+agentPanel()',
 {document:{addEventListener(){}},window:{addEventListener(){}},data,btn:x=>x,date:String,esc:String})
 assert.match(render(),/EPIC_CLIENT_ID/)
 assert.doesNotMatch(render(),/Ativar pedidos|Conectar perfil Epic Games/)
 assert.equal(q.configure('one','auto'),null)
 assert.equal(q.handle(secret,'queue').mode,'test')
 data.agent=q.status('one')
 data.accounts=accounts(db,'https://test.example',{EPIC_CLIENT_ID:'id',EPIC_CLIENT_SECRET:'test',EPIC_DEPLOYMENT_ID:'d'}).info('one')
 assert.match(render(),/Conectar perfil Epic Games/)
 assert.match(render(),/Ativar pedidos no agente local/)
 assert.doesNotMatch(render(),/EPIC_CLIENT_ID/)
})
