const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('the landing callout follows the sound setting and stops when muted',async()=>{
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
  const sound=setupSound(button);
  sound.landing();
  assert.deepEqual(spoken,[]);
  await button.onclick();
  sound.landing();
  assert.deepEqual(spoken,['Landing']);
  await button.onclick();
  assert.equal(canceled,1);
  sound.landing();
  assert.deepEqual(spoken,['Landing']);
});
