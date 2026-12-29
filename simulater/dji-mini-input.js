const miniPort={usbVendorId:0x2ca3,usbProductId:0x1020};
const headerLength=4;
const minimumFrame=13;
const axisResponseLength=38;
const pollInterval=35;
const signalTimeout=500;

function checksum(bytes,seed,polynomial){
  let result=seed;
  for(const byte of bytes){
    result^=byte;
    for(let bit=0;bit<8;bit++)result=(result>>>1)^((result&1)?polynomial:0);
  }
  return result;
}

// Use only the remote controller's simulator-mode and stick-query commands.
export function miniStickCommand(sequence,enableSimulator=false){
  const bytes=new Uint8Array(enableSimulator?14:13);
  const view=new DataView(bytes.buffer);
  bytes.set([0x55,bytes.length,0x04,0,0x0a,0x06]);
  bytes[3]=checksum(bytes.subarray(0,3),0x77,0x8c);
  view.setUint16(6,sequence,true);
  bytes.set([0x40,0x06,enableSimulator?0x24:0x01],8);
  if(enableSimulator)bytes[11]=1;
  view.setUint16(bytes.length-2,checksum(bytes.subarray(0,-2),0x3692,0x8408),true);
  return bytes;
}

export function createMiniStickDecoder(receive){
  let pending=new Uint8Array(0);
  return chunk=>{
    const input=new Uint8Array(pending.length+chunk.length);
    input.set(pending);
    input.set(chunk,pending.length);
    let index=0;
    while(index+headerLength<=input.length){
      const start=input.indexOf(0x55,index);
      if(start<0){index=input.length;break;}
      index=start;
      if(index+headerLength>input.length)break;
      const header=input.subarray(index,index+headerLength);
      const length=header[1]+((header[2]&3)<<8);
      if(length<minimumFrame||header[2]>>2!==1||
        checksum(header.subarray(0,3),0x77,0x8c)!==header[3]){index++;continue;}
      if(index+length>input.length)break;
      const frame=input.subarray(index,index+length);
      const view=new DataView(frame.buffer,frame.byteOffset,length);
      if(view.getUint16(length-2,true)!==checksum(frame.subarray(0,-2),0x3692,0x8408)){index++;continue;}
      index+=length;
      if(length!==axisResponseLength||frame[4]!==0x06||frame[5]!==0x0a||frame[9]!==0x06||frame[10]!==0x01)continue;
      // Calibration maps the physical axes because channel orders can vary by model and mode.
      const values=[13,16,19,22].map(offset=>view.getUint16(offset,true));
      if(values.some(value=>value<200||value>1850))continue;
      receive(values.map(value=>Math.max(-1,Math.min(1,(value-1024)/660))));
    }
    pending=input.slice(index);
  };
}

export function createMiniInput(serial){
  let session=null;
  async function disconnect(){
    const active=session;
    if(!active)return;
    session=null;
    await active.reader.cancel().catch(()=>{});
    await active.finished;
    await active.port.close().catch(()=>{});
  }

  async function read(active){
    const decode=createMiniStickDecoder(axes=>{
      active.axes=axes;
      active.lastInput=performance.now();
    });
    try{
      while(session===active){
        const {value,done}=await active.reader.read();
        if(done)break;
        decode(value);
      }
    }catch{
      // Removing a controller cancels its pending reads.
    }finally{active.reader.releaseLock();}
  }

  async function poll(active){
    let seq=1;
    try{
      await active.writer.write(miniStickCommand(seq++,true));
      while(session===active){
        await active.writer.write(miniStickCommand(seq++));
        await new Promise(resolve=>setTimeout(resolve,pollInterval));
      }
    }catch{
      if(session===active)void disconnect();
    }finally{active.writer.releaseLock();}
  }

  return {
    async connect(){
      if(!serial)throw Error('Mini 4K USB needs desktop Chrome or Edge.');
      // The chooser stays limited to the known RC-N1 serial USB interface.
      const port=await serial.requestPort({filters:[miniPort]});
      if(session?.port===port)return true;
      await disconnect();
      const {usbVendorId,usbProductId}=port.getInfo();
      if(usbVendorId!==miniPort.usbVendorId||usbProductId!==miniPort.usbProductId){
        throw Error('This controller does not expose the compatible DJI RC-N1 serial port.');
      }
      await port.open({baudRate:115200});
      if(!port.readable||!port.writable){
        await port.close();
        throw Error('The controller opened without a usable serial connection.');
      }
      const active={port,reader:port.readable.getReader(),writer:port.writable.getWriter(),
        axes:null,lastInput:-Infinity};
      session=active;
      const reading=read(active);
      active.finished=Promise.all([reading,poll(active)]);
      void reading.then(()=>{if(session===active)void disconnect();});
      return true;
    },
    disconnect,
    sample(){
      if(!session?.axes||performance.now()-session.lastInput>signalTimeout)return null;
      return {id:'DJI RC-N1 serial',name:'DJI Mini remote · USB serial',index:-2,
        connected:true,mapping:'',axes:session.axes,buttons:[]};
    }
  };
}
