const {createHmac,scrypt,timingSafeEqual}=require('node:crypto');
const {promisify}=require('node:util');
const deriveKey=promisify(scrypt);
const sessionSeconds=600;
const manifest={
 id:'/doload/ac-website',name:'AC Website',short_name:'AC',
 description:'AC games and website pages, available offline.',
 start_url:'/doload/app/index.html',scope:'/doload/',display:'standalone',
 background_color:'#f3f5f1',theme_color:'#183e32',
 icons:[
  {src:'/doload/icon-192.png',sizes:'192x192',type:'image/png'},
  {src:'/doload/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'}
 ]
};

function sign(expiry,key){
 return createHmac('sha256',key).update('ac-install:'+expiry).digest();
}

module.exports=async (req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 const verifier=/^([a-f0-9]{32}):([a-f0-9]{64})$/.exec(process.env.AC_INSTALL_PASSWORD_VERIFIER??'');
 if(!verifier)return res.status(503).json({error:'App installation is unavailable.'});
 const salt=Buffer.from(verifier[1],'hex');
 const key=Buffer.from(verifier[2],'hex');

 if(req.method==='GET'){
  const cookie=/(?:^|;\s*)ac_install=(\d{10})\.([a-f0-9]{64})(?:;|$)/.exec(req.headers?.cookie??'');
  if(!cookie||Number(cookie[1])<=Math.floor(Date.now()/1000)||!timingSafeEqual(sign(cookie[1],key),Buffer.from(cookie[2],'hex'))){
   return res.status(401).json({error:'Enter the install password first.'});
  }
  res.setHeader('Content-Type','application/manifest+json; charset=utf-8');
  return res.status(200).end(JSON.stringify(manifest));
 }
 if(req.method!=='POST'){
  res.setHeader('Allow','GET, POST');
  return res.status(405).json({error:'Method not allowed.'});
 }
 if(Number(req.headers?.['content-length'])>1024)return res.status(413).json({error:'Request too large.'});
 let input;
 try{input=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{
  return res.status(400).json({error:'Enter the install password.'});
 }
 if(typeof input?.password!=='string'||!input.password||Buffer.byteLength(input.password)>256){
  return res.status(400).json({error:'Enter the install password.'});
 }
 const attempt=await deriveKey(input.password,salt,key.length);
 if(!timingSafeEqual(attempt,key))return res.status(401).json({error:'Incorrect install password.'});

 const expiry=String(Math.floor(Date.now()/1000)+sessionSeconds);
 const cookie='ac_install='+expiry+'.'+sign(expiry,key).toString('hex')+'; Max-Age='+sessionSeconds+'; Path=/api/ac-install; HttpOnly; SameSite=Strict';
 res.setHeader('Set-Cookie',cookie+(process.env.VERCEL||req.headers?.['x-forwarded-proto']==='https'?'; Secure':''));
 return res.status(204).end();
};
