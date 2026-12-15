import {product,key} from './agent/guards.mjs'

function exclusion(item,now){
 const groups=item.promotions?.promotionalOffers||[]
 const upcoming=item.promotions?.upcomingPromotionalOffers||[]
 const flatten=arr=>Array.isArray(arr)?arr.flatMap(x=>Array.isArray(x?.promotionalOffers)?x.promotionalOffers:[]).filter(Boolean):[]
 const promos=flatten(groups)
 const current=promos.filter(p=>Date.parse(p.startDate)<=now&&Date.parse(p.endDate)>now)
 if(!current.length){
  if([...promos,...flatten(upcoming)].some(p=>Date.parse(p.startDate)>now))return 'Promoção futura'
  return 'Sem período ativo identificado'
 }
 if(!current.some(p=>Date.parse(p.endDate)>now+120000))return 'Faltam até 2 minutos'
 if(item.offerType!=='BASE_GAME')return 'Tipo diferente de jogo base ou ausente'
 const price=item.price?.totalPrice
 if(!Number.isFinite(price?.discountPrice)||!Number.isFinite(price?.originalPrice))return 'Preço incompleto ou formato diferente'
 if(price.discountPrice!==0)return 'Preço final diferente de zero'
 if(price.originalPrice<=0)return 'Sem preço original positivo'
 if(!current.some(p=>p.discountSetting?.discountPercentage===0))return 'Desconto não confirmado'
 return 'Endereço ou dados da oferta incompatíveis'
}
export function inspectCatalog(items,radar,now=Date.now()){
 if(!Array.isArray(items))throw Error('schema')
 const matched=[],missing=[],excluded={},examples=[],accepted=[]
 const eligible=radar.filter(g=>g.shop==='Epic Games Store'&&['Direto','A confirmar'].includes(g.kind))
 for(const item of items){
  let offer,reason
  try{
   if(!item||typeof item.title!=='string'||!item.title.trim())throw Error()
   offer=product({title:item.title,deadline:Infinity},[item],now)
   if(!offer)reason=exclusion(item,now)
  }catch{reason='Formato de item inesperado'}
  if(reason){
   excluded[reason]=(excluded[reason]||0)+1
   if(examples.length<4&&typeof item?.title==='string')examples.push(item.title.slice(0,70)+' — '+reason)
   continue
  }
  accepted.push({item,offer})
 }
 const validated=accepted.map(x=>x.item)
 for(const {item,offer} of accepted){
  const candidates=eligible.filter(g=>key(g.title)===key(item.title))
  const valid=candidates.some(g=>product(g,validated,now))
  const entry={title:item.title.slice(0,140),url:offer.url,end:offer.expires}
  if(valid)matched.push(entry)
  else missing.push({...entry,reason:candidates.length?'Verifique prazo, edição ou endereço':'Fora do radar'})
 }
 return {matched,missing,total:items.length,excluded,examples,radarCount:eligible.length}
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
     const payload=await r.json()
     if(payload?.errors?.length)return {error:'A Epic retornou erros na consulta do catálogo'}
     const items=payload?.data?.Catalog?.searchStore?.elements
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
 return [title,r.total?'Epic enviou '+r.total+' itens · '+games.length+' elegíveis':'A Epic devolveu uma lista vazia.',
  'Radar · '+r.radarCount+' candidatos da Epic · '+r.matched.length+' correspondências',
  ...Object.entries(r.excluded).map(([label,n])=>label+' · '+n),
  ...(!games.length&&r.examples.length?['Exemplos excluídos',...r.examples]:[]),
  ...games.slice(0,10).map(g=>g.title+' — '+(g.reason||'No radar')),
  'Consulta pública. Nenhum pedido enviado.'].join('\n')
}
