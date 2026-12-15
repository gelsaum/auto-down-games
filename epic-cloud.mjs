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
 const price=item.price?.totalPrice
 if(!Number.isFinite(price?.discountPrice)||!Number.isFinite(price?.originalPrice))return 'Preço incompleto ou formato diferente'
 if(price.discountPrice!==0)return 'Preço final diferente de zero'
 if(price.originalPrice<=0)return 'Sem preço original positivo'
 if(!current.some(p=>p.discountSetting?.discountPercentage===0))return 'Desconto não confirmado'
 if(item.offerType!=='BASE_GAME')return 'Tipo diferente de jogo base'
 return 'Endereço ou dados da oferta incompatíveis'
}
// Display-only review. Never turn a non-base product into a checkout job.
function reviewEdition(item,now,eligible){
 // A zero final price during an active window is a review signal, not proof of a discount.
 const price=item.price?.totalPrice
 if(price?.discountPrice!==0)return
 const type=String(item.offerType||'ausente').slice(0,30)
 const edition=/\b(edition|edição|edición)\b/i.test(item.title)||/^(EDITION|GAME_EDITION)$/i.test(type)
 if(!edition||/DLC|ADD.?ON|UPGRADE|VIRTUAL.?CURRENCY|SEASON.?PASS|DEMO|TRIAL|EXPANSION|SOUNDTRACK/i.test(type+' '+item.title))return
 const groups=item.promotions?.promotionalOffers
 if(!Array.isArray(groups))return
 const promo=groups.flatMap(g=>g?.promotionalOffers||[]).find(p=>
  Date.parse(p?.startDate)<=now&&Date.parse(p?.endDate)>now+120000)
 if(!promo)return
 const paths=[item.offerMappings,item.catalogNs?.mappings].filter(Array.isArray).flat().map(m=>m?.pageSlug)
 const slug=[...paths,item.productSlug].find(s=>typeof s==='string'&&/^[a-z0-9_-]{1,200}$/i.test(s))
 const found=eligible.some(g=>key(g.title)===key(item.title))
 return {title:item.title.slice(0,140),end:Date.parse(promo.endDate),manual:true,
  url:slug?'https://store.epicgames.com/pt-BR/p/'+slug:'https://store.epicgames.com/pt-BR/free-games',
  reason:'Conferir edição na loja · '+type+
    (Number.isFinite(price.originalPrice)&&price.originalPrice>0?'':' · preço original não confirmado')+
    (found?' · título no radar':' · fora do radar')}
}
export function inspectCatalog(items,radar,now=Date.now()){
 if(!Array.isArray(items))throw Error('schema')
 const matched=[],manual=[],missing=[],excluded={},examples=[],accepted=[]
 const eligible=radar.filter(g=>g.shop==='Epic Games Store'&&['Direto','A confirmar'].includes(g.kind))
 for(const item of items){
  let offer,reason
  try{
   if(!item||typeof item.title!=='string'||!item.title.trim())throw Error()
   offer=product({title:item.title,deadline:Infinity},[item],now)
   if(!offer){
    const review=reviewEdition(item,now,eligible)
    if(review){manual.push(review);continue}
    reason=exclusion(item,now)
   }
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
 return {matched,manual,missing,total:items.length,excluded,examples,radarCount:eligible.length}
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
export const visibleGames=r=>[...(r.matched||[]),...(r.manual||[]),...(r.missing||[])]
export function summary(r){
 const title='Epic · '+r.country+' · '+new Date(r.time).toLocaleString('pt-BR',{timeZone:'America/Asuncion'})+' (Assunção)'
 if(r.error)return title+'\n'+r.error+'. Tente novamente em um minuto.'
 const games=visibleGames(r)
 return [title,r.total?'Epic enviou '+r.total+' itens · '+(r.matched.length+r.missing.length)+' jogos base · '+r.manual.length+' para conferir manualmente':'A Epic devolveu uma lista vazia.',
  'Radar · '+r.radarCount+' candidatos da Epic · '+r.matched.length+' jogos base correspondentes',
  ...Object.entries(r.excluded).map(([label,n])=>label+' · '+n),
  ...(!games.length&&r.examples.length?['Exemplos excluídos',...r.examples]:[]),
  ...games.slice(0,10).map(g=>g.title+' — '+(g.reason||'No radar')+' · até '+new Date(g.end).toLocaleString('pt-BR',{timeZone:'America/Asuncion',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})),
  'Consulta pública. Nenhum pedido enviado.'].join('\n')
}

// Keep the original radar ID so existing personal marks and reminder history apply.
export function epicLinks(result,radar,now=Date.now()){
 const links=new Map()
 if(!result||result.error)return links
 const offers=visibleGames(result)
 for(const offer of offers){
  if(!(offer.end>now)||!/^https:\/\/store\.epicgames\.com\/(?:en-US|pt-BR)\/p\/[\w-]+$/.test(offer.url))continue
  const same=g=>key(g.title)===key(offer.title)
  if(offers.filter(same).length!==1)continue
  const games=radar.filter(g=>g.shop==='Epic Games Store'&&same(g))
  if(games.length!==1)continue
  const [game]=games
  if(!['Direto','A confirmar'].includes(game.kind)||game.state!=='pending')continue
  if(game.direct&&game.direct.split('/').filter(Boolean).at(-1)!==offer.url.split('/').at(-1))continue
  links.set(game.id,{...offer,url:offer.url.replace('/en-US/','/pt-BR/'),country:result.country})
 }
 return links
}
export function epicCard(offer,id){
 const end=new Date(offer.end).toLocaleString('pt-BR',{timeZone:'America/Asuncion'})
 return {
  text:'Epic · '+offer.country+' · '+offer.title+'\nAté '+end+' (Assunção)\n'+
    (offer.manual?'Confira a edição e se o jogo completo é grátis.':'Confira se o total é zero.')+
    ' Confirme na Epic antes de marcar o resgate.\nFonte: Epic Games Store e GamerPower',
  buttons:[[{text:'Abrir na Epic ↗',url:offer.url}],[{text:'Já resgatei',callback_data:'claimed:'+id},{text:'Ignorar',callback_data:'ignored:'+id}]]
 }
}
