const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function mockSound(){
  const spoken=[];
  let canceled=0;
  const speechSynthesis={speak(utterance){spoken.push(utterance.text);},cancel(){canceled++;}};
  const audioNode={
    gain:{setTargetAtTime(){}},frequency:{},Q:{},
    connect(){return this;},start(){},setPeriodicWave(){}
  };
  class AudioContext{
    constructor(){this.sampleRate=8;}
    createGain(){return audioNode;}
    createOscillator(){return audioNode;}
    createPeriodicWave(){return {};}
    createBiquadFilter(){return audioNode;}
    createBufferSource(){return audioNode;}
    createBuffer(){return {getChannelData:()=>new Float32Array(16)};}
    async resume(){}
  }
  class SpeechSynthesisUtterance{
    constructor(text){this.text=text;}
  }
  const code=fs.readFileSync(require.resolve('../simulater/sound.js'),'utf8').replace('export function','function');
  const setupSound=vm.runInNewContext(code+'\nsetupSound',{
    AudioContext,SpeechSynthesisUtterance,speechSynthesis,
    fetch:async()=>({ok:false}),document:{hidden:false,addEventListener(){}}
  });
  const button={setAttribute(){}};
  return {button,sound:setupSound(button),spoken,get canceled(){return canceled;}};
}

test('the landing callout follows the sound setting and stops when muted',async()=>{
  const audio=mockSound();
  const {button,sound,spoken}=audio;
  sound.landing();
  assert.deepEqual(spoken,[]);
  await button.onclick();
  sound.landing();
  assert.deepEqual(spoken,['Landing']);
  await button.onclick();
  assert.equal(audio.canceled,1);
  sound.landing();
  assert.deepEqual(spoken,['Landing']);
});

test('flight alerts speak the problem in English and yield to the touchdown callout',async()=>{
  const audio=mockSound();
  const {button,sound,spoken}=audio;
  sound.alert('stall');
  assert.deepEqual(spoken,[]);
  await button.onclick();
  sound.alert('stall');
  sound.alert('terrain');
  sound.alert('battery');
  sound.alert('gear');
  sound.alert('emergency');
  assert.deepEqual(spoken,['Stall','Pull up','Low battery','Landing gear up','Battery critical. Emergency landing']);
  sound.landing();
  const canceled=audio.canceled;
  sound.stopAlert();
  assert.equal(audio.canceled,canceled);
  assert.equal(spoken.at(-1),'Landing');
});
