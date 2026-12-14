import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {attempt} from './browser.mjs'
const browser=await chromium.launch({executablePath:process.env.TEST_CHROMIUM||undefined})
try{
 for(const [value,auto,expected] of [['$0.00',false,'ready'],['$5.00',true,'manual'],['$0.00',true,'claimed'],['$0.00',true,'uncertain']]){
  const page=await browser.newPage()
  let requests=0
  const offer={url:'https://store.epicgames.com/en-US/p/sample',expires:Date.now()+300000}
  const frame='https://payment-website-pci.epicgames.com/test'
  await page.route('**/*',route=>{
   const url=route.request().url()
   if(url===offer.url)return route.fulfill({contentType:'text/html',body:`<h1>Sample</h1><button data-testid="purchase-cta-button" onclick="document.querySelector('iframe').hidden=false">Get</button><div id="webPurchaseContainer"><iframe hidden src="${frame}"></iframe></div><script>onmessage=()=>document.querySelector('button').innerText='In Library'</script>`})
   if(url===frame)return route.fulfill({contentType:'text/html',body:`<div>Sample</div><div>Total</div><div>${value}</div><button onclick="parent.postMessage('ok','*')">Place Order</button>`})
   return route.abort()
  })
  const actual=await attempt(page,{id:1,title:'Sample'},offer,auto,async()=>{
   requests++
   if(expected==='uncertain')await page.close()
   return {reserved:true}
  })
  assert.equal(actual,expected)
  assert.equal(requests,expected==='manual'||expected==='ready'?0:1)
  console.log('OK',value,expected)
  await page.close()
 }
}finally{await browser.close()}
