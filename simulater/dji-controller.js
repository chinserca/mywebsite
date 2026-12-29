const djiVendor=0x2ca3;
const deviceNames={0x1021:'DJI FPV Remote Controller 3 · Avata 2'};
const axisUsages=new Set([0x30,0x31,0x32,0x33,0x34,0x35,0x36,0x37,0x38]);

function inputAxes(collection){
  const reports=[];
  for(const report of collection.inputReports??[]){
    let offset=0;
    const axes=[];
    for(const item of report.items){
      for(let index=0;index<item.reportCount;index++){
        const usage=item.usages?.[index]??item.usageMinimum+index;
        const size=item.reportSize;
        if(!item.isConstant&&item.isAbsolute&&(usage>>>16)===1&&axisUsages.has(usage&0xffff)&&
          size>0&&size<=32&&item.logicalMaximum>item.logicalMinimum){
          axes.push({offset,size,min:item.logicalMinimum,max:item.logicalMaximum});
        }
        offset+=size;
      }
    }
    if(axes.length>=4)reports.push({id:report.reportId,axes});
  }
  for(const child of collection.children??[])reports.push(...inputAxes(child));
  return reports;
}

export function joystickReports(collections){
  return collections.filter(({usagePage,usage})=>usagePage===1&&[4,5,8].includes(usage)).flatMap(inputAxes);
}

export function decodeAxes(bytes,axes){
  if(axes.some(({offset,size})=>offset+size>bytes.byteLength*8))return null;
  return axes.map(({offset,size,min,max})=>{
    let value=0;
    for(let i=0;i<size;i++){
      const bit=offset+i;
      value+=((bytes.getUint8(bit>>3)>>(bit&7))&1)*2**i;
    }
    if(min<0&&value>=2**(size-1))value-=2**size;
    return Math.max(-1,Math.min(1,2*(value-min)/(max-min)-1));
  });
}

export function createDjiInput(hid){
  let device=null, axes=null, reports=[];
  function receive(event){
    const report=reports.find(entry=>entry.id===event.reportId);
    if(!report)return;
    const decoded=decodeAxes(event.data,report.axes);
    if(!decoded)return;
    axes=decoded;
  }
  hid?.addEventListener('disconnect',event=>{
    if(event.device!==device)return;
    device.removeEventListener('inputreport',receive);
    device=null;
    axes=null;
  });
  async function openJoystick(selected){
    if(selected===device&&selected.opened)return true;
    const nextReports=joystickReports(selected.collections);
    if(!nextReports.length)throw Error('This DJI device did not expose four joystick axes.');
    if(!selected.opened)await selected.open();
    if(device){
      device.removeEventListener('inputreport',receive);
      if(device.opened&&device!==selected)void device.close().catch(()=>{});
    }
    reports=nextReports;
    axes=null;
    device=selected;
    device.addEventListener('inputreport',receive);
    return true;
  }
  if(hid){
    // Resume only a joystick the browser has already granted this site access to.
    const restore=devices=>{
      const approved=devices.find(item=>item.vendorId===djiVendor&&joystickReports(item.collections).length);
      if(approved&&!device)return openJoystick(approved);
    };
    void hid.getDevices().then(restore).catch(()=>{});
    hid.addEventListener('connect',event=>{
      if(event.device.vendorId===djiVendor)void hid.getDevices().then(restore).catch(()=>{});
    });
  }
  return {
    async connect(){
      if(!hid)throw Error('Direct DJI connection needs desktop Chrome or Edge.');
      const [selected]=await hid.requestDevice({filters:[{vendorId:djiVendor}]});
      if(!selected)return false;
      return openJoystick(selected);
    },
    sample(){
      if(!device?.opened||!axes)return null;
      return {id:`DJI USB ${device.productId.toString(16)}`,name:deviceNames[device.productId]??(device.productName||'DJI USB controller'),
        index:-1,connected:true,mapping:'',axes,buttons:[]};
    }
  };
}
