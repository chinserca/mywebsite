const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const esbuild=require('esbuild');
const {Uint8ArrayReader,Uint8ArrayWriter,ZipWriter}=require('@zip.js/zip.js');
const root=path.resolve(__dirname,'..');
const site='https://mywebsite-one-beta-41.vercel.app';
const output=path.join(__dirname,'app');
const webFile=/\.(html|js|css|svg|png|jpe?g|webp|mp3|mp4|wav|glb|gif|ico|json)$/i;
const excluded=/(^|\/)(\.cursor|roblox-studio|node_modules)\//;
let source=root;

function write(file,data,base=source){
 const destination=path.join(base,file);
 fs.mkdirSync(path.dirname(destination),{recursive:true});
 fs.writeFileSync(destination,data);
}
function stageSource(){
 const allowed=/^(index\.html|styles\.css|credits\.html|assets\/|game [1-4]\/|website [12]\/|simulater\/|roblox game test\/)/;
 const tracked=execFileSync('git',['ls-tree','-r','--name-only','origin/main'],{cwd:root,encoding:'utf8'}).trim().split('\n');
 for(const file of tracked.filter(file=>allowed.test(file)&&webFile.test(file)&&!excluded.test(file))){
  write(file,execFileSync('git',['show','origin/main:'+file],{cwd:root,maxBuffer:50*1024*1024}));
 }
 for(const folder of ['simulater','roblox game test','website 2']){
  for(const item of fs.readdirSync(path.join(root,folder),{recursive:true})){
   const file=folder+'/'+item;
   const full=path.join(root,file);
   if(fs.statSync(full).isFile()&&webFile.test(file)&&!excluded.test(file))write(file,fs.readFileSync(full));
  }
 }
 for(const file of ['index.html','styles.css','credits.html'])write(file,fs.readFileSync(path.join(root,file)));
}
const offlineNetwork=`<script>
if(location.protocol==='file:'){
 const originalFetch=window.fetch.bind(window);
 window.fetch=(input,options)=>{
  if(typeof input==='string'&&input.startsWith('/api/'))input='${site}'+input;
  return originalFetch(input,options);
 };
}
</script>`;
const modulePlugin={
 name:'offline-dependencies',
 setup(build){
  build.onResolve({filter:/^https:\/\/cdn\.jsdelivr\.net\/npm\/fflate@/},()=>({path:require.resolve('fflate')}));
  build.onResolve({filter:/^https:\/\/cdn\.jsdelivr\.net\/npm\/@gradio\//},args=>({path:args.path,external:true}));
  build.onResolve({filter:/^\..*\?v=/},args=>({path:path.resolve(args.resolveDir,args.path.split('?')[0])}));
  build.onLoad({filter:/roblox game test\/game\.js$/},args=>{
   let contents=fs.readFileSync(args.path,'utf8');
   const data=fs.readFileSync(path.join(source,'roblox game test/3d files/spaistaison.glb')).toString('base64');
   contents=contents.replace('./3d%20files/spaistaison.glb','data:model/gltf-binary;base64,'+data);
   return {contents,loader:'js',resolveDir:path.dirname(args.path)};
  });
 }
};
async function bundle(entry){
 const result=await esbuild.build({
  entryPoints:[entry],bundle:true,write:false,format:'iife',platform:'browser',target:'es2020',
  minify:true,legalComments:'eof',nodePaths:[path.join(root,'node_modules')],plugins:[modulePlugin]
 });
 return result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
}
async function offlineHtml(folder){
 let html=fs.readFileSync(path.join(source,folder,'index.html'),'utf8');
 const entry=html.match(/<script type="module" src="([^"]+)"[^>]*><\/script>/);
 if(!entry)throw new Error('Missing module entry in '+folder);
 const code=await bundle(path.join(source,folder,entry[1].split('?')[0]));
 html=html.replace(/<script type="importmap">[\s\S]*?<\/script>/g,'');
 html=html.replace(entry[0],()=>'<script>'+code+'</script>');
 return html.replace('</head>',offlineNetwork+'</head>');
}
function updateWorkerRevision(revision){
 const file=path.join(__dirname,'sw.js');
 const worker=fs.readFileSync(file,'utf8').replace(/const CACHE='ac-website-offline-[^']+'/,"const CACHE='ac-website-offline-"+revision+"'");
 fs.writeFileSync(file,worker);
}
function offlinePath(file){
 return '/doload/app/'+file.split('/').map(encodeURIComponent).join('/');
}
async function updateSimulator(){
 const folder='simulater';
 const page=(await offlineHtml(folder)).replace('</head>','<script defer src="../update.js"></script></head>');
 const files=fs.readdirSync(path.join(root,folder),{recursive:true})
  .filter(item=>webFile.test(item)&&!excluded.test(item)&&fs.statSync(path.join(root,folder,item)).isFile())
  .map(item=>folder+'/'+item).sort();
 const digest=crypto.createHash('sha256');
 for(const file of files){
  const data=file===folder+'/index.html'?page:fs.readFileSync(path.join(root,file));
  write(file,data,output);
  digest.update(data);
 }
 const manifestFile=path.join(__dirname,'offline-files.json');
 const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
 const paths=manifest.filter(url=>!url.startsWith('/doload/app/'+folder+'/')).concat(files.map(offlinePath)).sort();
 const fileList=JSON.stringify(paths);
 fs.writeFileSync(manifestFile,fileList);
 digest.update(fileList);
 updateWorkerRevision(digest.digest('hex').slice(0,12));
 console.log('Updated installed Simulator assets: '+files.length+' files.');
}
async function main(){
 const passwordFile=path.join(root,'.env.download');
 if(fs.existsSync(passwordFile))process.loadEnvFile(passwordFile);
 const archivePassword=process.env.AC_OFFLINE_ZIP_PASSWORD;
 if(!archivePassword)throw new Error('Set AC_OFFLINE_ZIP_PASSWORD in the environment or .env.download to build the protected ZIP.');
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ac-offline-'));
 source=path.join(temp,'source');
 stageSource();
 fs.mkdirSync(output,{recursive:true});
 for(const file of fs.readdirSync(source,{recursive:true})){
  const full=path.join(source,file);
  if(fs.statSync(full).isFile())write(file,fs.readFileSync(full),output);
 }
 for(const folder of ['simulater','roblox game test','website 2']){
  write(folder+'/index.html',await offlineHtml(folder),output);
 }
 // Supabase is bundled locally so catalog pages can open without fetching a CDN.
 const supabase=await bundle(path.join(root,'doload/supabase-entry.js'));
 write('website 1/supabase.js',supabase,output);
 for(const file of fs.readdirSync(path.join(output,'website 1'))){
  if(!file.endsWith('.html'))continue;
  const target=path.join(output,'website 1',file);
  let html=fs.readFileSync(target,'utf8').replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\/dist\/umd\/supabase.js/g,'supabase.js');
  html=html.replace('</head>',offlineNetwork+'</head>');
  const notice=`<aside style="padding:12px;background:#edf2ed;color:#18382c;font:14px system-ui">Accounts, orders and community updates need internet. <a href="${site}/website%201/${file}" target="_blank" rel="noopener">Open the live page</a></aside>`;
  html=html.replace(/<body[^>]*>/,match=>match+notice);
  fs.writeFileSync(target,html);
 }
 let hub=fs.readFileSync(path.join(output,'index.html'),'utf8');
 hub=hub.replaceAll('href="doload/index.html"','href="'+site+'/doload/index.html"');
 hub=hub.replace(/\s+target="_blank"/g,'');
 hub=hub.replace('<img src="assets/the-invasion.png" alt="The Invasion" />','<span style="font:700 26px system-ui;text-align:center;padding:28px">The Invasion<br><small style="font-size:14px">Online · Scratch</small></span>');

 write('index.html',hub,output);
 write('THREE-LICENSE.txt',fs.readFileSync(path.join(root,'node_modules/three/LICENSE')),output);
 // Bootstrap update checks on every installed app entry, including saved subpages.
 write('update.js',fs.readFileSync(path.join(__dirname,'update.js')),output);
 for(const file of fs.readdirSync(output,{recursive:true})){
  if(!file.endsWith('.html'))continue;
  const target=path.join(output,file);
  const relative=path.relative(path.dirname(target),path.join(output,'update.js')).split(path.sep).join('/');
  const html=fs.readFileSync(target,'utf8').replace('</head>','<script defer src="'+relative+'"></script></head>');
  fs.writeFileSync(target,html);
 }

 const appFiles=fs.readdirSync(output,{recursive:true}).filter(file=>fs.statSync(path.join(output,file)).isFile()).sort();
 const archive=new ZipWriter(new Uint8ArrayWriter(),{password:archivePassword,encryptionStrength:3,level:6});
 for(const file of appFiles){
  const contents=new Uint8ArrayReader(fs.readFileSync(path.join(output,file)));
  await archive.add('AC Website/'+file,contents);
 }
 write('ac-website-offline.zip',await archive.close(),__dirname);
 const paths=appFiles.map(offlinePath);
 write('offline-files.json',JSON.stringify(paths),__dirname);
 const digest=crypto.createHash('sha256');
 for(const file of appFiles)digest.update(fs.readFileSync(path.join(output,file)));
 updateWorkerRevision(digest.digest('hex').slice(0,12));
 console.log('Built complete website app: '+appFiles.length+' files.');
 console.log('Download size: '+(fs.statSync(path.join(__dirname,'ac-website-offline.zip')).size/1024/1024).toFixed(1)+' MB');
}
const build=process.argv.includes('--simulator-only')?updateSimulator:main;
build().catch(error=>{console.error(error);process.exitCode=1});
