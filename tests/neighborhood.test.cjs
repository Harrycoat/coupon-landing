'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {createHandler,parseInput}=require('../lib/neighborhood.cjs');
const env={DIAGNOSIS_ENABLED:'true',GOOGLE_PLACES_API_KEY:'TEST_KEY_NEVER_REAL',DIAGNOSIS_SIGNING_SECRET:'test-secret-at-least-thirty-two-characters'};
function harness({config=env,provider,clock=()=>1000000}={}){
 const calls=[];const handler=createHandler({env:config,now:clock,fetcher:async(u,o)=>{calls.push({u,o});return provider?provider():{ok:true,status:200,json:async()=>({places:[{id:'one',displayName:{text:'Test shop'},formattedAddress:'Test address',googleMapsUri:'https://maps.google.com/?cid=1'}]})};}});
 return {calls,run:async(body={keyword:'Beauty Supply',region:'Bakersfield, CA'},overrides={})=>{
 const req={method:'POST',headers:{host:'preview.example.test',origin:'https://preview.example.test','content-type':'application/json'},body,...overrides};
 const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};await handler(req,res);return res;
 }};
}
test('readiness is independent of email and does not call Google',async()=>{
 const h=harness();assert.equal((await h.run({}, {method:'GET'})).body.ready,true);assert.equal(h.calls.length,0);
 assert.equal((await harness({config:{}}).run({}, {method:'GET'})).body.ready,false);
});
test('manual region has an explicit query, max five results, minimal fields and no location bias',async()=>{
 const h=harness();const r=await h.run();assert.equal(r.code,200);const body=JSON.parse(h.calls[0].o.body);
 assert.equal(body.textQuery,'Beauty Supply in Bakersfield, CA');assert.equal(body.pageSize,5);assert.equal(body.locationBias,undefined);
 assert(!h.calls[0].o.headers['X-Goog-FieldMask'].includes('rating'));assert.equal(r.headers['Cache-Control'],'no-store');assert(!JSON.stringify(r.body).includes(env.GOOGLE_PLACES_API_KEY));
});
test('only explicit numerical browser coordinates become a 10km location bias',async()=>{
 const h=harness();assert.equal((await h.run({keyword:'Golf Shop',latitude:35.37,longitude:-119.02})).code,200);
 const b=JSON.parse(h.calls[0].o.body);assert.deepEqual(b.locationBias.circle.center,{latitude:35.37,longitude:-119.02});assert.equal(b.locationBias.circle.radius,10000);
});
test('rejects absent, mixed and malformed location before upstream billing',async()=>{
 const h=harness();for(const b of [{keyword:'test'},{keyword:'test',latitude:91,longitude:0},{keyword:'test',latitude:'35',longitude:-119},{keyword:'test',latitude:null,longitude:null},{keyword:'test',latitude:0},{keyword:'test',region:'LA',latitude:35,longitude:-119},{keyword:'x'.repeat(101),region:'LA'},{keyword:'x',region:'x'.repeat(161)},{keyword:'x\nfoo',region:'LA'},[]])assert.equal((await h.run(b)).code,400);
 assert.equal(h.calls.length,0);
});
test('rejects cross-origin, GET bodies, unsupported methods, malformed JSON and oversized requests',async()=>{
 const h=harness();assert.equal((await h.run({}, {method:'DELETE'})).code,405);
 assert.equal((await h.run({}, {headers:{host:'preview.example.test',origin:'https://evil.test','content-type':'application/json'}})).code,403);
 assert.equal((await h.run({}, {headers:{host:'preview.example.test',origin:'https://preview.example.test','content-type':'text/plain'}})).code,415);
 assert.equal((await h.run('{')).code,400);assert.equal((await h.run({keyword:'x',region:'LA',unused:'x'.repeat(2100)})).code,413);assert.equal(h.calls.length,0);
});
test('production origin setting does not disable same-origin preview',async()=>{
 const h=harness({config:{...env,DIAGNOSIS_ALLOWED_ORIGIN:'https://encoremarketingsystem.com'}});assert.equal((await h.run()).code,200);
});
test('empty results stay empty and do not invent stores or ranks',async()=>{
 const h=harness({provider:()=>({ok:true,json:async()=>({places:[]})})});const r=await h.run();assert.deepEqual(r.body.places,[]);assert(!('rank' in r.body));
});
test('provider errors are sanitized and never disclose credentials or bodies',async()=>{
 for(const status of [401,403,429,500]){const h=harness({provider:()=>({ok:false,status,json:async()=>({secret:'PRIVATE_PROVIDER_RESPONSE'})})});const r=await h.run();assert.equal(r.code,status===429?429:502);assert(!JSON.stringify(r.body).includes('PRIVATE'));}
 const h=harness({provider:()=>{throw Error('PRIVATE_KEY');}});const r=await h.run();assert.equal(r.code,504);assert(!JSON.stringify(r.body).includes('PRIVATE'));
});
test('maps URLs are restricted, response count is bounded and credits are retained',async()=>{
 const places=Array.from({length:9},(_,i)=>({id:'p'+i,displayName:{text:'Shop '+i},formattedAddress:'Address',googleMapsUri:i===0?'javascript:alert(1)':'https://www.google.com/maps/place/test',attributions:[{provider:'Provider',providerUri:'https://example.test/credit'}]}));
 const h=harness({provider:()=>({ok:true,json:async()=>({places})})});const r=await h.run();assert.equal(r.body.places.length,4);assert.equal(r.body.places[0].attributions[0].provider,'Provider');assert(!JSON.stringify(r.body).includes('javascript:'));
});
test('bounded per-instance and per-client burst protection stops upstream calls then expires',async()=>{
 let time=1000000;const h=harness({clock:()=>time});for(let i=0;i<8;i++)assert.equal((await h.run()).code,200);
 assert.equal((await h.run()).code,429);assert.equal(h.calls.length,8);time+=60001;assert.equal((await h.run()).code,200);
});
