const test=require('node:test');
const assert=require('node:assert/strict');
const weatherModule=import('../simulater/flight-weather.js');

test('weather and time commands change only their own setting',async()=>{
  const {applyWeatherCommand}=await weatherModule;
  let environment={time:'Day',weather:'Clear'};
  environment=applyWeatherCommand(environment,'/night');
  environment=applyWeatherCommand(environment,'/rain');
  assert.deepEqual(environment,{time:'Night',weather:'Rain'});
  environment=applyWeatherCommand(environment,'/thunderstorm');
  environment=applyWeatherCommand(environment,'/day');
  assert.deepEqual(environment,{time:'Day',weather:'Thunderstorm'});
  environment=applyWeatherCommand(environment,'/clearweather');
  assert.deepEqual(environment,{time:'Day',weather:'Clear'});
  assert.equal(applyWeatherCommand(environment,'/follow pilot 1234'),null);
});
