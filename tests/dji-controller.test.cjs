const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../simulater/dji-controller.js'),'utf8');
const hidModule=import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

const axisReport={reportId:7,items:[
  {isConstant:true,reportCount:1,reportSize:8},
  {isAbsolute:true,reportCount:4,reportSize:16,usages:[0x10030,0x10031,0x10033,0x10034],
    logicalMinimum:-1024,logicalMaximum:1024}
]};
function Joystick(inputReports=[axisReport]){
  return {usagePage:1,usage:4,inputReports,children:[]};
}

test('reads signed axes while respecting report padding and rejecting short reports',async()=>{
  const {decodeAxes,joystickReports}=await hidModule;
  const [report]=joystickReports([Joystick()]);
  assert.equal(report.id,7);
  const bytes=new DataView(new ArrayBuffer(9));
  [-1024,0,512,1024].forEach((value,index)=>bytes.setInt16(1+index*2,value,true));
  assert.deepEqual(decodeAxes(bytes,report.axes),[-1,0,.5,1]);
  assert.equal(decodeAxes(new DataView(new ArrayBuffer(8)),report.axes),null);
});

test('direct DJI USB is permission-scoped and discards input when unplugged',async()=>{
  const {createDjiInput}=await hidModule;
  const device=new EventTarget();
  Object.assign(device,{vendorId:0x2ca3,productId:0x1021,productName:'DJI simulator test',collections:[Joystick()],
    opened:false,async open(){this.opened=true;}});
  const bus=new EventTarget();
  Object.assign(bus,{
    async getDevices(){return [];},
    async requestDevice(options){assert.deepEqual(options.filters,[{vendorId:0x2ca3}]);return [device];}
  });
  const input=createDjiInput(bus);
  assert.equal(input.sample(),null);
  assert.equal(await input.connect(),true);
  const report=new Event('inputreport');
  Object.assign(report,{reportId:7,data:new DataView(new ArrayBuffer(9))});
  device.dispatchEvent(report);
  assert.deepEqual(input.sample().axes,[0,0,0,0]);
  const unplug=new Event('disconnect');
  unplug.device=device;
  bus.dispatchEvent(unplug);
  assert.equal(input.sample(),null);
});
