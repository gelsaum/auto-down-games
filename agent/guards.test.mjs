import test from 'node:test'
import assert from 'node:assert/strict'
import {checkoutOK,product} from './guards.mjs'
const page='https://payment-website-pci.epicgames.com/test'
test('reject any ambiguous checkout',()=>{
 for(const text of ['Total $0.01','Total $1','Total -$2','Subtotal $0','Total $0\nTotal $1','Total Free\nAccount balance','Free','Total $0\nCoupon'])assert.equal(checkoutOK(page,'Demo\n'+text,'Demo'),false,text)
 assert.equal(checkoutOK(page,'Demo\nTotal\n$0.00','Demo'),true)
 assert.equal(checkoutOK(page+'','Demo\nTotal\n$0.00','Another'),false)
 assert.equal(checkoutOK('https://store.epicgames.com.evil.test/','Demo\nTotal Free','Demo'),false)
})
test('require exact match and active paid-to-free base game',()=>{
 const now=Date.now(),job={title:'Demo',deadline:now+400000}
 const item={title:'Demo',offerType:'BASE_GAME',productSlug:'demo',price:{totalPrice:{discountPrice:0,originalPrice:299}},
 promotions:{promotionalOffers:[{promotionalOffers:[{startDate:new Date(now-5000),endDate:new Date(now+300000),discountSetting:{discountPercentage:0}}]}]}}
 assert.ok(product(job,[item],now))
 for(const changes of [{title:'Demo Plus'},{offerType:'DLC'},{productSlug:'../x'},{price:{}},{promotions:{}}])assert.equal(product(job,[{...item,...changes}],now),undefined)
 assert.equal(product(job,[item,item],now),undefined)
 assert.equal(product(job,[item],now+310000),undefined)
})
