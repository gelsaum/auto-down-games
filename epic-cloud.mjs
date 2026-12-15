import {product,key} from './agent/guards.mjs'

export function inspectCatalog(items,radar,now=Date.now()){
 if(!Array.isArray(items)||items.some(i=>!i||typeof i.title!=='string'))throw Error('schema')
 const matched=[],missing=[]
 const eligible=radar.filter(g=>g.shop==='Epic Games Store'&&['Direto','A confirmar'].includes(g.kind))
 for(const item of items){
  const offer=product({title:item.title,deadline:Infinity},[item],now)
  if(!offer)continue
  const candidates=eligible.filter(g=>key(g.title)===key(item.title))
  const valid=candidates.some(g=>product(g,items,now))
  const entry={title:item.title.slice(0,140),url:offer.url,end:offer.expires}
  if(valid)matched.push(entry)
  else missing.push({...entry,reason:candidates.length?'Verifique prazo, edição ou endereço':'Fora do radar'})
 }
 return {matched,missing}
}
export function cloudProbe(active,transport=fetch){
 const cache=new Map()
 return async country=>{
  if(!['PY','BR'].includes(country))throw Error('country')
  const now=Date.now()
  let hit=cache.get(country)
  if(!hit||now-hit.time>60000){
   const url='https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country='+country+'&allowCountries='+country
   const read=async()=>{
    try{
     const r=await transport(url,{signal:AbortSignal.timeout(12000),redirect:'error'})
     if(!r.ok)return {error:'Epic retornou HTTP '+r.status}
     const items=(await r.json()).data?.Catalog?.searchStore?.elements
     if(!Array.isArray(items))return {error:'Resposta da Epic em formato inesperado'}
     return {items}
    }catch(e){return {error:e.name==='TimeoutError'?'Tempo de consulta esgotado':'Falha de conexão ou resposta inválida da Epic'}}
   }
   hit={time:now,promise:read()}
   cache.set(country,hit)
  }
  const {items,error}=await hit.promise
  const info={country,time:hit.time}
  if(error)return {...info,error}
  try{return {...info,...inspectCatalog(items,active())}}
  catch{return {...info,error:'Não foi possível comparar os dados do catálogo'}}
 }
}
export function summary(r){
 const title='Epic · '+r.country+' · '+new Date(r.time).toLocaleString('pt-BR',{timeZone:'America/Asuncion'})+' (Assunção)'
 if(r.error)return title+'\n'+r.error+'. Tente novamente em um minuto.'
 const games=[...r.matched,...r.missing]
 return [title,'Catálogo acessível · '+games.length+' promoções elegíveis · '+r.matched.length+' coincidem com o radar',
  ...games.slice(0,10).map(g=>g.title+' — '+(g.reason||'No radar')),
  'Consulta pública. Nenhum pedido enviado.'].join('\n')
}
