// Startup sweeps and blade-pass tones supplement a recorded propeller loop.
const droneAudio = {
  'DJI Avata 2': {hover: 320, load: 175, edge: .43, boot: [510, 690, 910]},
  'DJI Mini 4K': {hover: 178, load: 106, edge: .22, boot: [480, 670, 830]},
  'DJI Air 3': {hover: 151, load: 95, edge: .19, boot: [390, 560, 730]},
  'DJI Mavic 3 Pro': {hover: 132, load: 87, edge: .16, boot: [340, 480, 650]},
  'DJI Neo': {hover: 370, load: 145, edge: .48, boot: [640, 860, 1120]}
};
const fallbackDrone = {hover: 218, load: 120, edge: .29};
const rotorOffsets = [-.032, -.011, .014, .031];
const alertWords={
  terrain:'Pull up',
  stall:'Stall',
  gear:'Landing gear up',
  emergency:'Battery critical. Emergency landing',
  battery:'Low battery'
};
const alertPatterns={
  terrain:[[680,0,.12],[950,.15,.13],[1140,.32,.19]],
  stall:[[920,0,.17],[920,.24,.17]],
  gear:[[590,0,.13],[430,.20,.20]],
  emergency:[[880,0,.13],[700,.18,.13],[520,.36,.24]],
  battery:[[740,0,.12],[500,.19,.16]]
};

export function setupSound(button){
  let context, master, motor, harmonics, motorGain, air, airGain, noise;
  let rotorGain, rotorFilter, rotorWave, startupGain, propWash, propWashGain;
  let recordedRotor, recordedRotorGain, rotorLoad;
  const rotors=[];
  let enabled=false, explicitlyMuted=false, startupSelection=0;
  const startupTones=new Set();
  const alertTones=new Set();
  let activeSpeech;
  function stopAlert(){
    stopSpeech('alert');
    for(const tone of alertTones)tone.stop();
    alertTones.clear();
  }

  function alert(type){
    if(!enabled||document.hidden||!Object.hasOwn(alertWords,type))return;
    if(activeSpeech?.channel==='landing')return;
    stopAlert();
    const fallback=()=>playAlertTones(type);
    if(!speak(alertWords[type],'alert',fallback))fallback();
  }

  function playAlertTones(type){
    const time=context.currentTime+.015;
    for(const [frequency,offset,duration] of alertPatterns[type]){
      const tone=context.createOscillator();
      tone.type='triangle';
      const envelope=context.createGain();
      const start=time+offset,end=start+duration;
      tone.frequency.setValueAtTime(frequency,start);
      envelope.gain.setValueAtTime(.001,start);
      envelope.gain.exponentialRampToValueAtTime(.24,start+.019);
      envelope.gain.exponentialRampToValueAtTime(.001,end);
      tone.connect(envelope).connect(master);
      alertTones.add(tone);
      tone.onended=()=>{
        alertTones.delete(tone);
        tone.disconnect();
        envelope.disconnect();
      };
      tone.start(start);
      tone.stop(end+.005);
    }
  }
  function stopSpeech(channel){
    if(!activeSpeech||(channel&&activeSpeech.channel!==channel))return;
    activeSpeech=null;
    globalThis.speechSynthesis.cancel();
  }

  function speak(text,channel,onError){
    if(!globalThis.speechSynthesis||typeof SpeechSynthesisUtterance!=='function')return false;
    stopSpeech();
    const callout=new SpeechSynthesisUtterance(text);
    callout.lang='en-US';
    callout.rate=.95;
    callout.onend=()=>{
      if(activeSpeech?.callout===callout)activeSpeech=null;
    };
    callout.onerror=()=>{
      if(activeSpeech?.callout!==callout)return;
      activeSpeech=null;
      if(enabled&&!document.hidden)onError?.();
    };
    activeSpeech={channel,callout};
    try{
      globalThis.speechSynthesis.speak(callout);
      return true;
    }catch{
      activeSpeech=null;
      return false;
    }
  }

  function stopLanding(){
    stopSpeech('landing');
  }

  function landing(){
    if(!enabled||document.hidden)return;
    stopAlert();
    speak('Landing','landing');
  }

  function stopStartup(){
    startupSelection++;
    for(const tone of startupTones)tone.stop();
    startupTones.clear();
  }

  function initialize(){
    context=new AudioContext();
    master=context.createGain();
    master.gain.value=0;
    master.connect(context.destination);
    motorGain=context.createGain();
    motorGain.gain.value=0;
    motorGain.connect(master);
    const mix=context.createGain();
    mix.gain.value=.22;
    motor=context.createOscillator();
    motor.type='triangle';
    motor.connect(motorGain);
    harmonics=context.createOscillator();
    harmonics.type='sawtooth';
    harmonics.connect(mix).connect(motorGain);
    motor.start();
    harmonics.start();

    rotorWave=context.createPeriodicWave(
      new Float32Array(7),new Float32Array([0,1,.48,.29,.18,.12,.065])
    );
    rotorGain=context.createGain();
    rotorGain.gain.value=0;
    rotorFilter=context.createBiquadFilter();
    rotorFilter.type='lowpass';
    rotorGain.connect(rotorFilter).connect(master);
    for(const offset of rotorOffsets){
      const rotor=context.createOscillator();
      rotor.setPeriodicWave(rotorWave);
      rotor.frequency.value=85;
      rotor.connect(rotorGain);
      rotor.start();
      rotors.push({rotor,offset});
    }

    startupGain=context.createGain();
    startupGain.connect(context.destination);

    noise=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const airflow=context.createBufferSource();
    airflow.buffer=noise;
    airflow.loop=true;
    air=context.createBiquadFilter();
    air.type='lowpass';
    airGain=context.createGain();
    airGain.gain.value=0;
    airflow.connect(air).connect(airGain).connect(master);
    propWash=context.createBiquadFilter();
    propWash.type='bandpass';
    propWash.Q.value=.85;
    propWashGain=context.createGain();
    propWashGain.gain.value=0;
    airflow.connect(propWash).connect(propWashGain).connect(master);
    airflow.start();
  }

  function updateVolume(){
    if(!context)return;
    master.gain.setTargetAtTime(enabled&&!document.hidden?.42:0,context.currentTime,.025);
    startupGain.gain.setTargetAtTime(explicitlyMuted||document.hidden?0:1,context.currentTime,.015);
  }

  async function loadRecordedRotor(){
    try{
      const response=await fetch('./audio/rotor-hover.wav');
      if(!response.ok)return;
      const buffer=await context.decodeAudioData(await response.arrayBuffer());
      const source=context.createBufferSource();
      source.buffer=buffer;
      source.loop=true;
      const gain=context.createGain();
      gain.gain.value=0;
      source.connect(gain).connect(master);
      source.start();
      recordedRotor=source;
      recordedRotorGain=gain;
    }catch{
      // Synthesized rotors are still available if the recording cannot load.
    }
  }
  button.onclick=async()=>{
    if(!enabled){
      button.disabled=true;
      try{
        if(!context)initialize();
        await context.resume();
        rotorLoad??=loadRecordedRotor();
      }catch{
        button.textContent='Sound unavailable';
        return;
      }finally{button.disabled=false;}
    }
    enabled=!enabled;
    explicitlyMuted=!enabled;
    if(explicitlyMuted){stopStartup();stopLanding();stopAlert();}
    button.setAttribute('aria-pressed',String(enabled));
    button.textContent=enabled?'Sound: On':'Sound: Off';
    updateVolume();
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stopStartup();stopLanding();stopAlert();}
    updateVolume();
  });

  return {
    stopStartup,landing,stopLanding,alert,stopAlert,
    async startup(name){
      stopStartup();
      stopLanding();
      const selection=startupSelection;
      if(!Object.hasOwn(droneAudio,name)||explicitlyMuted||document.hidden)return;
      const profile=droneAudio[name];
      try{
        if(!context)initialize();
        await context.resume();
      }catch{return;}
      if(selection!==startupSelection||explicitlyMuted||document.hidden)return;
      updateVolume();
      const now=context.currentTime+.02;
      profile.boot.forEach((pitch,index)=>{
        const tone=context.createOscillator();
        tone.type='triangle';
        const envelope=context.createGain();
        const start=now+[0,.22,.5][index];
        const end=start+(index===2?.24:.14);
        tone.frequency.setValueAtTime(pitch,start);
        envelope.gain.setValueAtTime(.001,start);
        envelope.gain.exponentialRampToValueAtTime(.17,start+.012);
        envelope.gain.exponentialRampToValueAtTime(.08,start+.07);
        envelope.gain.exponentialRampToValueAtTime(.001,end);
        tone.connect(envelope).connect(startupGain);
        startupTones.add(tone);
        tone.onended=()=>{
          startupTones.delete(tone);
          tone.disconnect();
          envelope.disconnect();
        };
        tone.start(start);
        tone.stop(end+.005);
      });
    },
    update(vehicle,speed,climb,wind,throttle,thrust,running,firstPerson,steering=0){
      if(!enabled)return;
      const now=context.currentTime;
      const drone=vehicle?.kind==='drone';
      const electric=vehicle?.thrusters;
      const fixedWing=vehicle?.kind==='plane';
      const load=Math.min(1,speed/(vehicle?.speed||1));
      const pitch=fixedWing?62+throttle*235:electric?85+load*260+thrust*30:36+load*78+throttle*17;
      motor.frequency.setTargetAtTime(pitch,now,.08);
      harmonics.frequency.setTargetAtTime(pitch*(drone?4:electric?3:2),now,.08);
      const drive=fixedWing?throttle*(.03+load*.025):electric?.008+load*.028+thrust*.012:.033+load*.047+throttle*.015;
      motorGain.gain.setTargetAtTime(running&&!drone?drive*(firstPerson?1.25:1):0,now,.08);
      const powered=drone&&running;
      const spinTime=powered?.15:.21;
      if(drone){
        const modelName=vehicle.modelName??vehicle.name;
        const profile=Object.hasOwn(droneAudio,modelName)?droneAudio[modelName]:fallbackDrone;
        const lift=Math.max(-.16,Math.min(.48,climb/22));
        const bladePass=powered?profile.hover*(1+lift)+profile.load*load:85;
        for(const [index,{rotor,offset}] of rotors.entries()){
          const flutter=Math.sin(now*8+index*1.8)*.008;
          const yawLoad=steering*(index%2===0?.075:-.075);
          rotor.frequency.setTargetAtTime(bladePass*(1+offset+flutter+yawLoad),now,spinTime);
        }
        rotorFilter.frequency.setTargetAtTime(bladePass*(3.2+profile.edge*6),now,.08);
        propWash.frequency.setTargetAtTime(bladePass*(4+profile.edge*2),now,.1);
        if(recordedRotor){
          const rate=powered?Math.max(.65,Math.min(2.3,bladePass/178+Math.abs(steering)*.05)):.58;
          recordedRotor.playbackRate.setTargetAtTime(rate,now,spinTime);
        }
      }
      const perspective=firstPerson?1.18:1;
      const syntheticMix=recordedRotor?.36:1;
      rotorGain.gain.setTargetAtTime(powered?(.032+load*.021)*perspective*syntheticMix:0,now,spinTime);
      recordedRotorGain?.gain.setTargetAtTime(powered?(.35+load*.18)*perspective:0,now,spinTime);
      propWashGain.gain.setTargetAtTime(powered?(.016+load*.032+Math.max(0,climb)*.002)*(firstPerson?1.3:1):0,now,spinTime);
      const airflowSpeed=Math.hypot(speed,climb)+wind*.45;
      air.frequency.setTargetAtTime(190+airflowSpeed*32+thrust*350,now,.15);
      airGain.gain.setTargetAtTime(vehicle?Math.min(.22,airflowSpeed*(firstPerson?.005:.003)+thrust*.055):0,now,.15);
    },
    thunder(){
      if(!enabled||document.hidden)return;
      const now=context.currentTime;
      const rumble=context.createBufferSource();
      rumble.buffer=noise;
      const filter=context.createBiquadFilter();
      filter.type='lowpass';
      filter.frequency.setValueAtTime(260,now);
      filter.frequency.exponentialRampToValueAtTime(48,now+1.65);
      const gain=context.createGain();
      gain.gain.setValueAtTime(.001,now);
      gain.gain.exponentialRampToValueAtTime(.29,now+.17);
      gain.gain.exponentialRampToValueAtTime(.001,now+1.8);
      rumble.connect(filter).connect(gain).connect(master);
      rumble.start(now);
    },
    impact(amount){
      if(!enabled||document.hidden)return;
      const now=context.currentTime;
      const hit=context.createBufferSource();
      hit.buffer=noise;
      const filter=context.createBiquadFilter();
      filter.type='lowpass';
      filter.frequency.setValueAtTime(420+Math.min(1600,amount*24),now);
      filter.frequency.exponentialRampToValueAtTime(90,now+.23);
      const gain=context.createGain();
      gain.gain.setValueAtTime(Math.min(.75,.12+amount*.012),now);
      gain.gain.exponentialRampToValueAtTime(.001,now+.28);
      hit.connect(filter).connect(gain).connect(master);
      hit.start(now,Math.random());
      hit.stop(now+.3);
    }
  };
}
