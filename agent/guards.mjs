export const key=t=>String(t||'').replace(/[®™©]/g,'').normalize('NFKC').replace(/\s+/g,' ').toLowerCase().trim()
const base='https://store.epicgames.com'
export function product(job,catalog,now=Date.now()){
 if(!(job.deadline>now+120000)||!key(job.title))return
 const matches=[]
 for(const item of catalog){
  if(key(item.title)!==key(job.title)||item.offerType!=='BASE_GAME')continue
  const price=item.price?.totalPrice
  if(price?.discountPrice!==0||!(price.originalPrice>0))continue
  const promos=item.promotions?.promotionalOffers?.flatMap(group=>group.promotionalOffers||[])||[]
  const active=promos.find(p=>Date.parse(p.startDate)<=now&&Date.parse(p.endDate)>now+120000&&p.discountSetting?.discountPercentage===0)
  if(!active)continue
  const slug=item.offerMappings?.[0]?.pageSlug||item.catalogNs?.mappings?.[0]?.pageSlug||item.productSlug
  if(!/^[a-z0-9_-]+$/i.test(slug||'')||(job.direct&&job.direct.split('/').filter(Boolean).at(-1)!==slug))continue
  matches.push({url:base+'/en-US/p/'+slug,expires:Math.min(job.deadline,Date.parse(active.endDate))})
 }
 return matches.length===1?matches[0]:undefined
}
export function checkoutOK(url,text,title){
 if(!/^https:\/\/(?:payment-website-pci\.epicgames\.com|store\.epicgames\.com|www\.epicgames\.com|purchase\.epicgames\.com)\//.test(url))return false
 if(/rewards applied|account balance|wallet|payment method|credit card|subscription|recurring|coupon|gift card|add.on|free trial|captcha|parental|enter your pin/i.test(text))return false
 const lines=text.split(/\n/).map(key).filter(Boolean)
 const total=lines.filter(s=>/^total(?:\s|:|$)/.test(s))
 if(total.length!==1||lines.filter(s=>s===key(title)).length!==1)return false
 const i=lines.indexOf(total[0])
 const value=lines[i].replace(/^total\s*:?\s*/,'')||lines[i+1]
 return /^(?:free|(?:us\$|usd|\$|€|£|r\$|₲|gs\.?)?\s*0(?:[.,]0{2})?\s*(?:usd|brl|pyg|eur)?)$/.test(value)
}
