const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {scryptSync}=require('node:crypto');
const install=require('../api/ac-install.js');
const source=fs.readFileSync(require.resolve('../doload/install.js'),'utf8');

function page(statusCode){
 const elements={
  installApp:{setAttribute(){}},
  installPassword:{value:'test-only',focus(){}},
  installUnlock:{hidden:true,querySelector:()=>({disabled:false})},
  installStatus:{textContent:''}
 };
 const events={};
 const manifests=[];
 let registrations=0;
 let prompts=0;
 vm.runInNewContext(source,{
  document:{getElementById:id=>elements[id],createElement:()=>({}),head:{append:link=>manifests.push(link)}},
  navigator:{serviceWorker:{register:async()=>{registrations++;}}},
  window:{addEventListener:(name,callback)=>{events[name]=callback;}},
  fetch:async()=>({ok:statusCode===204,status:statusCode})
 });
 return {
  ...elements,manifests,
  registrations:()=>registrations,
  prompts:()=>prompts,
  offerPrompt:()=>events.beforeinstallprompt({preventDefault(){},async prompt(){prompts++;},userChoice:Promise.resolve({outcome:'accepted'})}),
  submit:()=>elements.installUnlock.onsubmit({preventDefault(){}})
 };
}

test('install is locked until the password is accepted',async()=>{
 const view=page(204);
 view.offerPrompt();
 await view.installApp.onclick();
 assert.equal(view.installUnlock.hidden,false);
 assert.equal(view.registrations(),0);
 assert.equal(view.manifests.length,0);
 assert.equal(view.prompts(),0);
 await view.submit();
 assert.equal(view.installUnlock.hidden,true);
 assert.equal(view.manifests[0].href,'/api/ac-install');
 assert.equal(view.manifests[0].crossOrigin,'use-credentials');
 assert.equal(view.registrations(),1);
 view.offerPrompt();
 await view.installApp.onclick();
 assert.equal(view.prompts(),1);
});

test('an incorrect password leaves every installer action locked',async()=>{
 const view=page(401);
 await view.installApp.onclick();
 await view.submit();
 view.offerPrompt();
 assert.match(view.installStatus.textContent,/Incorrect install password/);
 assert.equal(view.manifests.length,0);
 assert.equal(view.registrations(),0);
 assert.equal(view.prompts(),0);
});

test('the server requires the right password before issuing the private manifest',async t=>{
 const previous=process.env.AC_INSTALL_PASSWORD_VERIFIER;
 t.after(()=>{
  if(previous===undefined)delete process.env.AC_INSTALL_PASSWORD_VERIFIER;
  else process.env.AC_INSTALL_PASSWORD_VERIFIER=previous;
 });
 const salt=Buffer.alloc(16,48);
 process.env.AC_INSTALL_PASSWORD_VERIFIER=salt.toString('hex')+':'+scryptSync('test-only',salt,32).toString('hex');
 async function request(method,headers={},body){
  const response={headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},
   end(data){this.data=data;return this;},json(data){this.data=data;return this;}};
  await install({method,headers,body},response);
  return response;
 }
 assert.equal((await request('GET')).code,401);
 assert.equal((await request('POST',{}, {password:'wrong'})).code,401);
 const accepted=await request('POST',{'x-forwarded-proto':'https'},{password:'test-only'});
 assert.equal(accepted.code,204);
 const issued=accepted.headers['Set-Cookie'];
 assert.match(issued,/HttpOnly; SameSite=Strict; Secure/);
 const cookie=issued.split(';')[0];
 const granted=await request('GET',{cookie});
 assert.equal(granted.code,200);
 assert.equal(granted.headers['Content-Type'],'application/manifest+json; charset=utf-8');
 assert.equal(JSON.parse(granted.data).start_url,'/doload/app/index.html');
 const altered=cookie.slice(0,-1)+(cookie.endsWith('0')?'1':'0');
 assert.equal((await request('GET',{cookie:altered})).code,401);
});
