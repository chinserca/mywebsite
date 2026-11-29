'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const core = require('../server/hawk-core.cjs');
const { createStore } = require('../server/hawk-store.cjs');
const { createHandler } = require('../server/hawk-handler.cjs');
const { weekKey } = require('../server/hawk-capacity.cjs');
function memoryBlob() {
  const rows = new Map(); let version=0;
  return {
    rows,
    async get(path) { const row=rows.get(path); return row ? { stream: new Response(JSON.stringify(row.value)).body,blob: { etag: row.etag } } : null; },
    async put(path,text,opts) {
      const old=rows.get(path);
      if ((old && !opts.allowOverwrite) || (opts.ifMatch && opts.ifMatch!==old?.etag)) { const e=new Error('conflict'); e.name='BlobPreconditionFailedError'; throw e; }
      const etag=String(++version); rows.set(path,{ value: JSON.parse(text),etag }); return { etag };
    }
  };
}
const user = { id: 'student-a',email: 'student@gmail.com',user_metadata: { name: 'Sam Student',grade: 8,class_name: '8A' } };
const order = () => ({ id: crypto.randomUUID(),items: [{ id: 'infinity-cube',quantity: 2 }],terms: core.TERMS,accepted: true });
test('email uses verified account details, all quantities, authoritative catalog costs, and 25% rule', () => {
  const result=core.prepareEmail(user,order());
  assert.equal(result.to,'leocoobie@gmail.com');
  for (const text of ['Sam Student','student@gmail.com','Grade: 8','Class: 8A','2 × Infinity cube','$6.00','25%','will not receive the item']) assert.ok(result.body.includes(text),text);
  assert.throws(() => core.prepareEmail({ ...user,user_metadata: {} },order()),/name, grade, and class/);
});
test('invalid products, duplicate products, fractional/oversized quantities and missing terms are rejected', () => {
  for (const change of [{accepted:false},{terms:'old'},{items:[{id:'fake',quantity:1}]},{items:[{id:'castle',quantity:1.5}]},{items:[{id:'castle',quantity:21}]},{items:[{id:'castle',quantity:1},{id:'castle',quantity:2}]}]) assert.throws(() => core.validateOrder({...order(),...change}));
});
test('ratings exclude unrated comments and editing removes the previous rating', async () => {
  const blob=memoryBlob(),store=createStore(blob);
  await store.saveComment('castle',user,'Great',5);
  await store.saveComment('castle',{...user,id:'student-b'},'No rating from me',null);
  let result=await store.comments('castle'); assert.deepEqual(result.rating,{average:5,count:1});
  await store.saveComment('castle',{...user,id:'student-c'},'',2);
  result=await store.comments('castle'); assert.deepEqual(result.rating,{average:3.5,count:2});
  const rows=blob.rows.get('hawk/community/castle.json'); rows.value[0].updated_at=new Date(Date.now()-20000).toISOString();
  await store.saveComment('castle',user,'Updated',null);
  result=await store.comments('castle'); assert.deepEqual(result.rating,{average:2,count:1}); assert.equal(result.comments.length,3);
});
test('public feed omits private profile and owner fields, while own comment is scoped by user', async () => {
  const store=createStore(memoryBlob()); await store.saveComment('castle',user,'Hello',null);
  const result=await store.comments('castle');
  assert.equal(result.comments[0].display_name,'Sam');
  for (const field of ['owner','email','grade','class_name','user_id']) assert.equal(result.comments[0][field],undefined);
  assert.equal(await store.myComment('castle','other-user'),null);
  assert.deepEqual(await store.myComment('castle',user.id),{body:'Hello',rating:null});
});
test('concurrent comment saves retain both students', async () => {
  const store=createStore(memoryBlob());
  await Promise.all([store.saveComment('castle',user,'First',4),store.saveComment('castle',{...user,id:'student-b'},'Second',2)]);
  assert.equal((await store.comments('castle')).comments.length,2);
});
test('admin attempts are shared, stop after five, and sessions reject tampering', async () => {
  const store=createStore(memoryBlob()); for(let i=0;i<5;i++) assert.equal(await store.adminAttempt('one-ip'),true);
  assert.equal(await store.adminAttempt('one-ip'),false);
  assert.equal(core.adminSession({headers:{cookie:'hawk_admin=forged.forged'}}),false);
});
test('API requires account authorization for orders and rejects cross-site posts', async () => {
  const handler=createHandler({store:createStore(memoryBlob())});
  async function run(req) {
    const result={status:200,headers:{}};
    const res={setHeader(k,v){result.headers[k]=v;},status(s){result.status=s;return this;},json(data){result.data=data;}};
    await handler(req,res); return result;
  }
  let result=await run({method:'POST',url:'/?action=prepare-order',headers:{host:'site.test',origin:'https://evil.test'},body:order()}); assert.equal(result.status,403);
  result=await run({method:'POST',url:'/?action=prepare-order',headers:{host:'site.test',origin:'https://site.test'},body:order()}); assert.equal(result.status,401);
  result=await run({method:'GET',url:'/?action=ratings',headers:{host:'site.test'}}); assert.equal(result.status,200); assert.equal(Object.keys(result.data).length,6);
});
test('server reads identity from Supabase instead of trusting client-supplied identity', async () => {
  const original=global.fetch;
  global.fetch=async url => { assert.ok(String(url).endsWith('/auth/v1/user')); return new Response(JSON.stringify({...user,email_confirmed_at:'2026-01-01'}),{status:200}); };
  try {
    const auth=await core.authenticate({headers:{authorization:'Bearer test-token'}});
    const email=core.prepareEmail(auth.user,{...order(),email:'fake@gmail.com',name:'Fake'});
    assert.ok(email.body.includes('Sam Student')); assert.ok(!email.body.includes('fake@gmail.com'));
  } finally { global.fetch=original; }
});
test('new products persist and work in inventory emails and review validation', async () => {
  const store=createStore(memoryBlob());
  const added=await store.addProduct({name:'Desk dragon',price:425,description:'A small dragon for your desk.'});
  const catalog=await store.products();assert.ok(catalog.some(p=>p.id===added.id));
  const email=core.prepareEmail(user,{...order(),items:[{id:added.id,quantity:2}]},catalog);
  assert.ok(email.body.includes('2 × Desk dragon'));assert.ok(email.body.includes('$8.50'));
  assert.equal(core.validateReview({topic:added.id,body:'Nice',rating:4},catalog).p_topic,added.id);
});
test('adding products requires a valid server admin session', async () => {
  const handler=createHandler({store:createStore(memoryBlob())});let status;
  const res={setHeader(){},status(s){status=s;return this;},json(data){assert.match(data.error,/admin/);}};
  await handler({method:'POST',url:'/?action=add-product',headers:{host:'site.test',origin:'https://site.test'},body:{name:'Unauthorized',price:100,description:'Not allowed'}},res);
  assert.equal(status,403);
});
test('weekly spots count quantities across buyers, reject overflow, and retry without double counting', async () => {
  const store=createStore(memoryBlob()), now=new Date('2026-11-29T17:00:00Z');
  const input=order(), validated=core.validateOrder(input);
  assert.equal((await store.reserveOrder(user.id,validated,now)).remaining,13);
  assert.equal((await store.reserveOrder(user.id,validated,now)).remaining,13);
  await assert.rejects(store.reserveOrder(user.id,{...validated,p_items:[{id:'castle',quantity:1}]},now),/already used/);
  const mixed=core.validateOrder({...order(),items:[{id:'castle',quantity:10},{id:'spiral-big',quantity:3}]});
  assert.equal((await store.reserveOrder('student-b',mixed,now)).remaining,0);
  await assert.rejects(store.reserveOrder('student-c',core.validateOrder({...order(),items:[{id:'castle',quantity:1}]}),now),/full/);
  assert.equal((await store.availability(now)).used,15);
  assert.equal((await store.reserveOrder(user.id,validated,now)).remaining,0);
});
test('simultaneous orders cannot oversell the final spots', async () => {
  const store=createStore(memoryBlob()),now=new Date('2026-11-29T17:00:00Z');
  await store.reserveOrder('first',core.validateOrder({...order(),items:[{id:'castle',quantity:14}]}),now);
  const results=await Promise.allSettled(['a','b'].map(id=>store.reserveOrder(id,core.validateOrder({...order(),items:[{id:'castle',quantity:1}]}),now)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.filter(r=>r.status==='rejected' && r.reason.status===409).length,1);
  assert.equal((await store.availability(now)).remaining,0);
});
test('weekly reset is Monday midnight Toronto time, including daylight saving changes', async () => {
  for(const [before,after,key] of [
    ['2026-11-30T04:59:59Z','2026-11-30T05:00:00Z','2026-11-30'],
    ['2026-03-09T03:59:59Z','2026-03-09T04:00:00Z','2026-03-09'],
    ['2026-11-02T04:59:59Z','2026-11-02T05:00:00Z','2026-11-02'],
    ['2027-01-04T04:59:59Z','2027-01-04T05:00:00Z','2027-01-04']
  ]) {
    const store=createStore(memoryBlob());
    await store.reserveOrder(user.id,core.validateOrder(order()),new Date(before));
    assert.equal((await store.availability(new Date(before))).remaining,13);
    assert.equal((await store.availability(new Date(after))).remaining,15);
    assert.equal(weekKey(new Date(after)),key);
    await assert.rejects(store.reserveOrder(user.id,{...core.validateOrder(order()),week:weekKey(new Date(before))},new Date(after)),/new week/);
  }
});
test('API reserves authenticated orders and exposes only aggregate capacity', async () => {
  const original=global.fetch, store=createStore(memoryBlob()),handler=createHandler({store});
  global.fetch=async()=>new Response(JSON.stringify({...user,email_confirmed_at:'2026-01-01'}));
  async function run(method,action,body){let status,data;await handler({method,url:'/?action='+action,headers:{host:'site.test',origin:'https://site.test',authorization:'Bearer test-token'},body},{setHeader(){},status(s){status=s;return this;},json(value){data=value;}});return {status,data};}
  try {
    const input=order();
    const first=await run('POST','prepare-order',input); assert.equal(first.status,200); assert.equal(first.data.capacity.remaining,13);
    assert.equal((await run('POST','prepare-order',input)).data.capacity.remaining,13);
    const result=await run('GET','availability'); assert.equal(result.status,200);
    assert.deepEqual(Object.keys(result.data).sort(),['week','limit','used','remaining','timeZone'].sort());
    assert.equal(result.data.remaining,13);
    const bad=await run('POST','prepare-order',{...order(),accepted:false}); assert.equal(bad.status,400);
    assert.equal((await store.availability()).remaining,13);
  } finally {global.fetch=original;}
});
