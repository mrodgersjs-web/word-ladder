const fs=require('fs');
function load(f){const h=fs.readFileSync(f,'utf8');const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const window={};const ls={};const ctx={window,localStorage:{getItem:k=>null,setItem(){},removeItem(){}},document:{},navigator:{},location:{}};
 new Function('window','localStorage','document','navigator','location',blocks[0]+';'+blocks[1])(window,ctx.localStorage,{},{},{});return window.WLEngine;}
for(const f of process.argv.slice(2)){const E=load(f);const r={};
 for(const mode of ['classic','kids']){E.setMode(mode);const banks=mode==='kids'?{4:E.KPUZ[4]}:{4:E.PUZ[4],5:E.PUZ[5]};
  for(const L in banks){let vs=0,vc=0,miss=0,ban=0,tie=0,n=banks[L].length;banks[L].forEach((p,i)=>{const path=E.optimalPath(p[0],p[1],+L);if(!path){miss++;return;}
   const len=path.length-1;if(len>p[3])vs++;if(len>E.parFor(p,i))vc++;if(path.some(w=>E.isBanned(w)))ban++;if(path.every(w=>E.isEveryday(w,+L)))tie++;});
   r[mode+L]={n,overStored:vs,overShown:vc,missing:miss,banned:ban,allEveryday:tie};}}
 E.setMode('classic');const bt=E.optimalPath('bear','text',4);const i=E.PUZ[4].findIndex(p=>p[0]=='bear'&&p[1]=='text');
 console.log(f,JSON.stringify(r),'bear->text',bt.join('>'),'rungs',bt.length-1,'par',E.parFor(E.PUZ[4][i],i),'idx',i);}
