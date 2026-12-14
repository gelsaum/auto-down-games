import {checkoutOK,key} from './guards.mjs'
export async function attempt(page,job,offer,auto,api){
 let reserved=false
 try{
  page.setDefaultTimeout(18000)
  await page.goto(offer.url,{waitUntil:'domcontentloaded'})
  const cta=page.locator('button[data-testid="purchase-cta-button"]')
  const validPage=async()=>page.url().split(/[?#]/)[0]===offer.url&&key(await page.locator('h1').first().innerText())===key(job.title)
  await cta.filter({hasText:/^(get|in library)$/i}).waitFor()
  if(!await validPage())return 'manual'
  if(key(await cta.innerText())==='in library')return 'owned'
  if(key(await cta.innerText())!=='get')return 'manual'
  await cta.filter({hasText:/^get$/i}).click({timeout:2500})
  const frame=page.locator('#webPurchaseContainer iframe')
  await frame.waitFor()
  const checkout=await (await frame.elementHandle()).contentFrame()
  const order=checkout.getByRole('button',{name:'Place Order',exact:true})
  await order.waitFor()
  async function safe(){
   if(Date.now()+60000>=offer.expires||!await validPage()||!await order.isEnabled())return false
   if(await checkout.locator('input:visible,select:visible,iframe:visible').count())return false
   return checkoutOK(checkout.url(),await checkout.locator('body').innerText(),job.title)
  }
  if(!await safe())return 'manual'
  if(!auto)return 'ready'
  if(!(await api('reserve',job.id)).reserved)return 'manual'
  reserved=true
  if(!await safe())return 'uncertain'
  await order.click({timeout:2000})
  await cta.filter({hasText:/^in library$/i}).waitFor({timeout:35000})
  return await validPage()?'claimed':'uncertain'
 }catch{return reserved?'uncertain':'manual'}
}
