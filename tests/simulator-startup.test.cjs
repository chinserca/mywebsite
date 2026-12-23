const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const startupScript=readFileSync(require.resolve('../simulater/startup.js'),'utf8');

function startSimulator(){
 const elements=new Map();
 const timers=[];
 const documentListeners=new Map();
 const windowListeners=new Map();
 const documentElement={dataset:{}};
 function element(id){
  if(!elements.has(id))elements.set(id,{
    id,hidden:id!=='startup',inert:false,focused:false,classList:{add(){}},
    addEventListener(){},focus(){this.focused=true;}
  });
  return elements.get(id);
 }
 class HTMLScriptElement{
  getAttribute(){return 'simulator.js?v=ready';}
 }
 runInNewContext(startupScript,{
  document:{getElementById:element,documentElement,addEventListener:(event,listener)=>documentListeners.set(event,listener)},
  window:{addEventListener:(event,listener)=>windowListeners.set(event,listener)},
  location:{search:''},URLSearchParams,HTMLScriptElement,matchMedia:()=>({matches:false}),
  setTimeout:fn=>timers.push(fn)
 });
 return {
  element,
  runTimers(){while(timers.length)timers.shift()();},
  ready(){documentElement.dataset.simulatorReady='true';documentListeners.get('simulator-ready')();},
  fail(){windowListeners.get('error')({target:new HTMLScriptElement()});}
 };
}
test('the mode picker waits for the intro and for the simulator module',()=>{
 for(const first of ['intro','module']){
  const sim=startSimulator();
  if(first==='intro')sim.runTimers();else sim.ready();
  assert.equal(sim.element('modePicker').hidden,true);
  if(first==='intro')sim.ready();
  sim.runTimers();
  assert.equal(sim.element('modePicker').hidden,false);
  assert.equal(sim.element('modePicker').inert,false);
  assert.equal(sim.element('normalMode').focused,true);
 }
});
test('a failed simulator does not expose the mode picker when the intro timer elapses',()=>{
 const sim=startSimulator();
 sim.fail();
 sim.runTimers();
 assert.equal(sim.element('startup').hidden,true);
 assert.equal(sim.element('bootError').hidden,false);
 assert.equal(sim.element('modePicker').hidden,true);
});
