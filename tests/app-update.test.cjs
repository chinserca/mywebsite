const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../doload/update.js'),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function page({online=true,controlled=true,fail=false,protocol='http:'}={}){
 const events={},workerEvents={},docEvents={};let checks=0,reloads=0,registrations=0;
 const navigator={onLine:online,serviceWorker:{controller:controlled?{}:null,addEventListener:(name,fn)=>workerEvents[name]=fn,register:async()=>{registrations++;return {update:async()=>{checks++;if(fail)throw Error('Offline')}}}}};
 vm.runInNewContext(source,{navigator,location:{protocol,reload:()=>reloads++},document:{hidden:false,addEventListener:(name,fn)=>docEvents[name]=fn},addEventListener:(name,fn)=>events[name]=fn});
 return {navigator,events,workerEvents,docEvents,get checks(){return checks},get reloads(){return reloads},get registrations(){return registrations}};
}
test('an online app checks on launch and on reconnection',async()=>{
 const app=page();await settle();assert.equal(app.checks,1);
 app.events.online();await settle();assert.equal(app.checks,2);assert.equal(app.registrations,1);
});
test('an offline launch keeps working and checks when internet returns',async()=>{
 const app=page({online:false});await settle();assert.equal(app.checks,0);
 app.navigator.onLine=true;app.events.online();await settle();assert.equal(app.checks,1);
});
test('a ready replacement reloads once while first installation does not loop',async()=>{
 const app=page();await settle();app.workerEvents.controllerchange();app.workerEvents.controllerchange();assert.equal(app.reloads,1);
 const first=page({controlled:false});await settle();first.workerEvents.controllerchange();assert.equal(first.reloads,0);
});
test('network errors preserve the current app and allow a later retry',async()=>{
 const app=page({fail:true});await settle();assert.equal(app.reloads,0);app.events.pageshow();await settle();assert.equal(app.checks,2);
});
test('loose ZIP files do not attempt unsupported service worker updates',async()=>{
 const app=page({protocol:'file:'});await settle();assert.equal(app.registrations,0);
});
test('an app kept open after its first installation applies the next update',async()=>{
 const app=page({controlled:false});await settle();
 app.workerEvents.controllerchange();assert.equal(app.reloads,0);
 app.workerEvents.controllerchange();assert.equal(app.reloads,1);
});

test('installed navigation serves its cached release until the next worker takes control',async()=>{
 const worker=fs.readFileSync(path.join(__dirname,'../doload/sw.js'),'utf8');
 const listeners={};
 const origin='https://example.test';
 const stored=new Response('old release');
 const fetched=[];
 vm.runInNewContext(worker,{
  self:{location:{origin},addEventListener:(name,listener)=>listeners[name]=listener},
  caches:{open:async()=>({match:async request=>request.url.endsWith('/index.html')?stored:undefined})},
  fetch:async request=>{fetched.push(request.url);return new Response('from network');},URL,Response
 });
 async function request(file){
  let result;
  listeners.fetch({
   request:{method:'GET',url:origin+'/doload/app/simulater/'+file,mode:'navigate',headers:new Headers()},
   respondWith(promise){result=promise;}
  });
  return (await result).text();
 }
 assert.equal(await request('index.html'),'old release');
 assert.equal(fetched.length,0);
 assert.equal(await request('new-page.html'),'from network');
 assert.equal(fetched.length,1);
});
