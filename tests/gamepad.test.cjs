const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../simulater/gamepad.js'),'utf8');
const readerModule=import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

function pad(index=0){
  return {index,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
}

test('controller hot-plug, deadzone, analog stick directions and disconnect',async()=>{
  const {createControllerReader}=await readerModule;
  let pads=[];
  const read=createControllerReader(()=>pads);
  assert.equal(read(),null);
  const device=pad();
  pads=[null,device];
  device.axes=[.09,-.58,.58,-1];
  const state=read().controls;
  assert.equal(state.yaw,0);
  assert(Math.abs(state.vertical-.5)<1e-9);
  assert(Math.abs(state.strafe-.5)<1e-9);
  assert.equal(state.forward,1);
  assert.equal(state.pitch,-1);
  device.connected=false;
  assert.equal(read(),null);
});

test('activation button is ignored and camera and hover only fire on a fresh press',async()=>{
  const {createControllerReader}=await readerModule;
  const device=pad();
  const read=createControllerReader(()=>[device]);
  device.buttons[0].value=1;
  assert(!read().controls.actionPressed);
  device.buttons[0].value=0;
  read();
  device.buttons[0].value=device.buttons[2].value=1;
  assert.deepEqual([read().controls.actionPressed,read().controls.cameraPressed],[true,false]);
  assert.equal(read().controls.actionPressed,false);
  device.buttons[2].value=0;
  read();
  device.buttons[2].value=1;
  assert.equal(read().controls.cameraPressed,true);
  assert.equal(read().controls.cameraPressed,false);
});

test('standard triggers drive and the right bumper controls boost and flaps',async()=>{
  const {createControllerReader}=await readerModule;
  const device=pad();
  const read=createControllerReader(()=>[device]);
  device.buttons[7].value=1;
  device.buttons[5].value=1;
  let state=read().controls;
  assert.deepEqual([state.drive,state.boost,state.flaps],[1,true,true]);
  device.buttons[7].value=0;
  device.buttons[6].value=1;
  assert.equal(read().controls.drive,-1);
});

test('restricted browsers and controllers without flight axes retain keyboard fallback',async()=>{
  const {createControllerReader}=await readerModule;
  assert.equal(createControllerReader(()=>{throw Error('Access denied');})(),null);
  assert.equal(createControllerReader(()=>[{ ...pad(), axes:[0,0], mapping:'' }])(),null);
});

test('calibration maps reversed and reordered radio sticks with an extra dial',async()=>{
  const {captureAxis,createControllerReader}=await readerModule;
  const radio={...pad(),id:'DJI FPV',mapping:'',axes:[0,0,.18,0,1]};
  const centers=[...radio.axes];
  const mapping=[];
  for(const [index,value] of [[3,-1],[2,1],[0,1],[1,-1]]){
    const values=[...centers];
    values[index]=value;
    mapping.push(captureAxis(centers,values,mapping));
  }
  assert.deepEqual(mapping.map(axis=>[axis.index,axis.sign]),[[3,-1],[2,1],[0,1],[1,-1]]);
  const read=createControllerReader(()=>[radio],()=>mapping);
  assert.equal(read().controls.vertical,0);
  radio.axes=[.58,-1,.59,-1,1];
  radio.buttons[0].value=1;
  const result=read();
  assert(result.calibrated);
  assert.equal(result.controls.yaw,1);
  assert.equal(result.controls.forward,1);
  assert(Math.abs(result.controls.vertical-.40476)<.001);
  assert(!result.controls.action);
});
