export const kinds=['Direto','Chave','Acesso temporário','Grátis permanente','A confirmar']
export const stores=['Steam','Epic Games Store','GOG','itch.io']
export function official(link,shop){
 try{
  const u=new URL(link)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return ''
  const rules=[
   ['store.steampowered.com',/^\/app\/\d+(?:\/|$)/],
   ['store.epicgames.com',/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?p\/[\w-]+\/?$/i],
   ['www.gog.com',/^\/(?:[a-z]{2}\/)?game\/[\w-]+\/?$/i],
   [/^[\w-]+\.itch\.io$/, /^\/[\w-]+\/?$/]
  ]
  const [host,path]=rules[stores.indexOf(shop)]
  if((typeof host==='string'?u.hostname===host:host.test(u.hostname))&&path.test(u.pathname))return u.origin+u.pathname
 }catch{}
 return ''
}
export function classify(g,link){
 const words=[g.title,g.description,g.instructions].join(' ')
 if(/free weekend|free trial|play for free (?:this|until)|limited[- ]time access|free to play until|free play days/i.test(words))return kinds[2]
 if(/\b(?:keys?|activation codes?|redeem codes?)\b/i.test(g.title+' '+(g.instructions||'')))return kinds[1]
 if(/free[- ]to[- ]play/i.test(g.title)||/permanently free|always free/i.test(words))return kinds[3]
 if(link||/add (?:the game |it )?to (?:your )?library|free to keep|keep (?:it )?forever/i.test(words))return kinds[0]
 return kinds[4]
}
export const clean=s=>s.replace(/\s*(?:\((?:steam|epic games(?: store)?|gog|itch\.io)\)\s*)?(?:(?:steam|gog) )?(?:key )?giveaway\s*$/i,'').trim()||s
export async function resolveLinks(rows,lookup,request=fetch){
 if(!Array.isArray(rows))throw Error('feed')
 let budget=24
 for(const g of rows){
  const shop=stores.find(s=>String(g.platforms).toLowerCase().split(/,\s*/).includes(s.toLowerCase()))
  g.direct=''
  if(!shop||g.type!=='Game'||g.status!=='Active'||!Number.isSafeInteger(g.id)||!/^https:\/\/(www\.)?gamerpower\.com\/open\/[a-z0-9_-]+\/?$/i.test(g.open_giveaway_url)||classify(g)==='Chave')continue
  const old=lookup(g)
  if(old?.checked>Date.now()-86400000){g.direct=official(old.direct,shop);g.checked=old.checked;continue}
  if(budget--<=0)continue
  try{
   const res=await request(g.open_giveaway_url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(3000)})
   if(res.status>=300&&res.status<400)g.direct=official(res.headers.get('location'),shop)
   if(res.status===429)break
   g.checked=Date.now()
  }catch{g.checked=Date.now()}
  await new Promise(done=>setTimeout(done,150))
 }
 return rows
}
