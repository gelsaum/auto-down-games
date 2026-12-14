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
