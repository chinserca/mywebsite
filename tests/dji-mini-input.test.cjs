const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../simulater/dji-mini-input.js'),'utf8');
const moduleReady=import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));

function checksum(bytes,seed,polynomial){
  for(const byte of bytes){
    seed^=byte;
    for(let bit=0;bit<8;bit++)seed=seed&1?(seed>>>1)^polynomial:seed>>>1;
  }
  return seed;
}

function stickResponse(values){
  const bytes=Buffer.alloc(38);
  bytes.set([0x55,38,4,0,6,10,1,0,0x80,6,1]);
  bytes[3]=checksum(bytes.subarray(0,3),0x77,0x8c);
  values.forEach((value,index)=>bytes.writeUInt16LE(value,13+index*3));
  bytes.writeUInt16LE(checksum(bytes.subarray(0,-2),0x3692,0x8408),36);
  return bytes;
}

test('Mini stick polling encodes the known remote-controller request',async()=>{
  const {miniStickCommand}=await moduleReady;
  assert.equal(Buffer.from(miniStickCommand(0x34eb)).toString('hex'),'550d04330a06eb344006017424');
  const enable=miniStickCommand(1,true);
  assert.deepEqual([...enable.subarray(9,12)],[6,0x24,1]);
});

test('Mini stick decoding handles split packets and discards malformed frames',async()=>{
  const {createMiniStickDecoder}=await moduleReady;
  const reports=[];
  const read=createMiniStickDecoder(report=>reports.push(report));
  const valid=stickResponse([364,1024,1354,1684]);
  const corrupted=Buffer.from(valid);
  corrupted[14]^=0xff;
  read(Buffer.concat([Buffer.from([0x88,0x55,0x17,0x02]),corrupted,valid.subarray(0,12)]));
  assert.equal(reports.length,0);
  read(valid.subarray(12));
  read(stickResponse([0,1024,1354,1684]));
  assert.deepEqual(reports,[[-1,0,.5,1]]);
});

test('Mini USB reads only the selected RC-N1 serial interface and clears controls on disconnect',async()=>{
  const {createMiniInput}=await moduleReady;
  let stream,closed=false;
  const commands=[];
  const port={
    getInfo:()=>({usbVendorId:0x2ca3,usbProductId:0x1020}),
    async open(options){assert.deepEqual(options,{baudRate:115200});},
    readable:new ReadableStream({start(controller){stream=controller;}}),
    writable:new WritableStream({write(bytes){commands.push([...bytes]);}}),
    async close(){closed=true;}
  };
  const input=createMiniInput({
    async requestPort(options){
      assert.deepEqual(options,{filters:[{usbVendorId:0x2ca3,usbProductId:0x1020}]});
      return port;
    }
  });
  assert(await input.connect());
  stream.enqueue(stickResponse([364,1024,1354,1684]));
  assert.equal(input.sample(),null);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(input.sample()?.axes,[-1,0,.5,1]);
  await input.disconnect();
  assert.equal(input.sample(),null);
  assert(closed);
  assert.equal(commands[0][10],0x24);
  assert.equal(commands[1][10],1);
});
