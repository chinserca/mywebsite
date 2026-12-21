// Small synthetic datasets for the in-game classification jobs.
export const trainingJobs=[
  {name:'Sort the workshop parcels',labels:['Small parcel','Large parcel'],centers:[[.28,.33],[.72,.71]],reward:350},
  {name:'Check cooling fans',labels:['Healthy fan','Worn fan'],centers:[[.76,.23],[.47,.70]],reward:500},
  {name:'Classify sensor readings',labels:['Normal','Needs inspection'],centers:[[.43,.40],[.63,.64]],reward:700},
  {name:'Grade reclaimed components',labels:['Ready','Repair','Recycle'],centers:[[.78,.24],[.42,.73],[.22,.28]],reward:1100,requires:2,examples:60},
  {name:'Inspect greenhouse telemetry',labels:['Stable','Dry','Overheated'],centers:[[.38,.37],[.29,.72],[.73,.49]],reward:1750,requires:4,examples:72}
];

function sample(job,index){
  const label=index%job.labels.length;
  const center=job.centers[label];
  return {label,features:center.map((value,axis)=>value+Math.sin(index*(axis?17.127:52.971)+axis)*.21)};
}

export function createTrainingRun(job){
  const totals=job.labels.map(()=>({count:0,sum:[0,0]}));
  let samples=0;
  return {
    get samples(){return samples;},
    step(){
      if(samples>=(job.examples??48))return;
      const entry=sample(job,samples+1);
      const category=totals[entry.label];
      category.count++;
      entry.features.forEach((value,axis)=>{category.sum[axis]+=value;});
      samples++;
    },
    score(){
      if(totals.some(category=>!category.count))return null;
      const centers=totals.map(({sum,count})=>sum.map(value=>value/count));
      let correct=0;
      for(let i=101;i<125;i++){
        const entry=sample(job,i);
        const distances=centers.map(center=>Math.hypot(...center.map((value,axis)=>value-entry.features[axis])));
        if(distances.indexOf(Math.min(...distances))===entry.label)correct++;
      }
      return Math.round(correct/24*100);
    }
  };
}
