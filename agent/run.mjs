import {attempt} from './browser.mjs'
import {chromium} from 'playwright'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
import {createInterface} from 'node:readline/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import {product} from './guards.mjs'

const {RADAR_URL:base,RADAR_KEY:secret,EPIC_COUNTRY:country='PY'}=process.env
const folder=join(homedir(),'.lootradar','epic')
const command=process.argv[2]||'check'
if(!['login','check','watch'].includes(command))throw Error('Use login, check ou watch')
if(!/^[A-Z]{2}$/.test(country))throw Error('País inválido')
if(command!=='login'&&(!/^https:\/\/[a-z0-9.-]+$/i.test(base)||!/^[a-f0-9]{64}$/.test(secret)))throw Error('Confira RADAR_URL e RADAR_KEY')
mkdirSync(folder,{recursive:true,mode:0o700})
const launch=headless=>chromium.launchPersistentContext(folder,{headless,locale:'en-US',chromiumSandbox:true})
async function api(action,id,report){
 const r=await fetch(base+'/agent',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
  headers:{authorization:'Bearer '+secret,'content-type':'application/json'},body:JSON.stringify({action,id,report})})
 if(!r.ok)throw Error('Configuração ou estado mudou')
 return r.json()
}
async function catalog(){
 const url='https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country='+country+'&allowCountries='+country
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error('Catálogo indisponível')
 const items=(await res.json()).data.Catalog.searchStore.elements
 if(!Array.isArray(items))throw Error('Catálogo inválido')
 return items
}
async function cycle(){
 const {mode,offers}=await api('queue')
 console.log(new Date().toISOString(),mode,offers.length,'oferta(s) na fila')
 if(!offers.length)return
 let items
 try{items=await catalog()}
 catch{
  await api('report',offers[0].id,'unavailable')
  throw Error('Catálogo indisponível')
 }
 let context
 try{
  for(const job of offers){
   const offer=product(job,items)
   if(!offer){console.log(job.id,"Sem correspondência segura no catálogo");await api("report",job.id,"manual");continue}
   try{context??=await launch(true)}
   catch{await api('report',job.id,'manual');throw Error('Navegador indisponível')}
   const page=await context.newPage()
   const outcome=await attempt(page,job,offer,mode==='auto',api)
   await page.close().catch(()=>{})
   console.log(job.id,outcome)
   await api('report',job.id,outcome)
   if(['manual','uncertain'].includes(outcome))break
  }
 }finally{await context?.close()}
}
if(command==='login'){
 const browser=await launch(false)
 const rl=createInterface({input:process.stdin,output:process.stdout})
 try{
  const page=browser.pages()[0]||await browser.newPage()
  await page.goto('https://store.epicgames.com/en-US/free-games',{waitUntil:'domcontentloaded'})
  await rl.question('Entre pessoalmente na Epic no navegador, confira a conta e pressione Enter aqui para encerrar. ')
 }finally{rl.close();await browser.close()}
}else{
 do{
  try{await cycle()}catch{console.error('Falha na consulta, no navegador ou no pareamento. Confira o painel e a instalação.');if(command==='check')process.exitCode=1}
  if(command==='watch')await sleep(30*60*1000)
 }while(command==='watch')
}
