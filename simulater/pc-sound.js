// Short mechanical sounds are synthesized locally so the workbench needs no audio downloads.
const effects={
  pickup:{rattle:[680,.045,.095]},
  part:{rattle:[1550,.09,.21],notes:[[260,0,.06,.035]]},
  powerCable:{rattle:[460,.12,.24]},
  networkCable:{rattle:[2050,.07,.20]},
  panel:{rattle:[530,.13,.27],notes:[[145,0,.09,.05]]},
  boot:{notes:[[392,0,.12,.10],[587,.11,.13,.10],[784,.22,.22,.11]]},
  off:{notes:[[220,0,.11,.075],[120,.09,.12,.065]]},
  thermal:{notes:[[587,0,.12,.12],[587,.17,.12,.12],[294,.34,.24,.11]]},
  complete:{notes:[[523,0,.11,.09],[659,.09,.11,.09],[784,.18,.24,.10]]}
};

export function setupPcSound(button){
  let context,master,noiseBuffer,fanMotor,fanAir,fanLevel;
  let muted=false,fanSetting='';
  button.onclick=()=>{
    muted=!muted;
    button.setAttribute('aria-pressed',String(!muted));
    button.textContent=muted?'PC sound: Off':'PC sound: On';
    if(!muted)wakeAudio();
    updateMaster();
  };
  document.addEventListener('visibilitychange',updateMaster);

  function updateMaster(){
    if(context)master.gain.setTargetAtTime(muted||document.hidden?0:.7,context.currentTime,.025);
  }
  function initialize(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    context=new Audio();
    master=context.createGain();
    master.gain.value=.7;
    master.connect(context.destination);
    noiseBuffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
    const samples=noiseBuffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;

    fanLevel=context.createGain();
    fanLevel.gain.value=0;
    fanLevel.connect(master);
    fanMotor=context.createOscillator();
    fanMotor.type='sine';
    const motorLevel=context.createGain();
    motorLevel.gain.value=.14;
    fanMotor.connect(motorLevel).connect(fanLevel);
    fanMotor.start();
    const air=context.createBufferSource();
    air.buffer=noiseBuffer;
    air.loop=true;
    fanAir=context.createBiquadFilter();
    fanAir.type='lowpass';
    air.connect(fanAir).connect(fanLevel);
    air.start();
  }
  function wakeAudio(){
    try{
      if(!context)initialize();
      if(context&&context.state!=='running')void context.resume().catch(()=>{});
      return !!context;
    }catch{return false;}
  }
  function burst(source,output,start,duration,volume){
    const envelope=context.createGain();
    envelope.gain.setValueAtTime(0,start);
    envelope.gain.linearRampToValueAtTime(volume,start+.007);
    envelope.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(envelope);
    envelope.connect(output);
    source.start(start);
    source.stop(start+duration);
    source.onended=()=>{source.disconnect();envelope.disconnect();};
  }
  return {
    play(effect){
      if(muted||document.hidden||!wakeAudio())return;
      const now=context.currentTime+.012;
      const {notes=[],rattle}=effects[effect];
      if(rattle){
        const [frequency,duration,volume]=rattle;
        const filter=context.createBiquadFilter();
        filter.type='bandpass';
        filter.frequency.value=frequency;
        filter.connect(master);
        const source=context.createBufferSource();
        source.buffer=noiseBuffer;
        burst(source,filter,now,duration,volume);
        const disconnect=source.onended;
        source.onended=()=>{disconnect();filter.disconnect();};
      }
      for(const [pitch,delay,duration,volume] of notes){
        const tone=context.createOscillator();
        tone.type='triangle';
        tone.frequency.value=pitch;
        burst(tone,master,now+delay,duration,volume);
      }
    },
    updateFan(powered,temperature,caseOpen){
      if(!context)return;
      const setting=powered?temperature+':'+caseOpen:'off';
      if(setting===fanSetting)return;
      fanSetting=setting;
      const speed=Math.max(0,Math.min(1,(temperature-33)/60));
      const now=context.currentTime;
      fanMotor.frequency.setTargetAtTime(74+speed*104,now,.22);
      fanAir.frequency.setTargetAtTime(490+speed*1150,now,.22);
      fanLevel.gain.setTargetAtTime(powered?(.065+speed*.095)*(caseOpen?1:.68):0,now,.24);
    }
  };
}
