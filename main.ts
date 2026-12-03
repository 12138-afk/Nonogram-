const fs = require('node:fs');
const path = require('node:path');

function clues(line) {
  return String(line ?? '').match(/\d+/g)?.map(Number).filter(v => v > 0) ?? [];
}

function solve(w, h, rows, cols, budget = 220000000) {
  const n = w * h, nl = w + h, grid = new Uint8Array(n).fill(3);
  const trail = [], queue = [], queued = new Uint8Array(nl);
  const predictions = Array.from({length: nl}, () => new Float64Array(Math.max(w,h)));
  const rv = new Uint16Array(n), cv = new Uint16Array(n);
  for (let p = 0; p < n; p++) rv[p] = (p / w) | 0, cv[p] = p % w;
  const lines = [...rows,...cols].map((c, id) => {
    const stride = id < h ? 1 : w, z = id < h ? id*w : id-h, len = id < h ? w : h;
    const off=Array.from({length:len},(_,i)=>z+i*stride), k=c.length, W=len+1, S=(k+1)*W;
    return {len,off,c,k,W,f:new Float64Array(S),g:new Float64Array(S),cache:new Map()};
  });
  let effort=0, aborted=false, best=grid.slice(), bestCount=0;
  const push = j => {if (!queued[j]){queued[j]=1;queue.push(j);}};
  function assign(p, d, from=-1) {
    grid[p]=d; trail.push(p);
    if (rv[p]!==from) push(rv[p]);
    if (h+cv[p]!==from) push(h+cv[p]);
  }
  function reset(to) {
    while (trail.length>to) grid[trail.pop()]=3;
    while(queue.length) queued[queue.pop()]=0;
  }
  const code=['','0','1','?'];
  function calc(id, change) {
    const {len,off,c,k,W,f,g,cache}=lines[id];
    let key='';
    for(let i=0;i<len;i++)key+=code[grid[off[i]]];
    let info=cache.get(key);
    if(info===undefined){
      effort+=len*(k+2)*4;
      if(effort>budget){aborted=true;return false;}
      const pre=new Uint8Array(W), fill=new Uint8Array(len), blank=new Uint8Array(len);
      for(let i=0;i<len;i++){
        const d=grid[off[i]]; fill[i]=d&2;blank[i]=d&1; pre[i+1]=pre[i]+!fill[i];
      }
      f.fill(0);g.fill(0);
      f[0]=1;g[k*W+len]=1;
      for(let i=1;i<=len;i++)f[i]=blank[i-1]?f[i-1]:0;
      for(let i=len-1;i>=0;i--)g[k*W+i]=blank[i]?g[k*W+i+1]:0;
      for(let j=1;j<=k;j++){
        const t=c[j-1], p=(j-1)*W,z=j*W;
        for(let i=1;i<=len;i++){
          const a=i-t;
          let v=blank[i-1]?f[z+i-1]:0;
          if(a>=0 && pre[a]===pre[i])v+=a>0?(blank[a-1]?f[p+a-1]:0):f[p];
          f[z+i]=v;
        }
      }
      const total=f[k*W+len];
      if(!total){
        if(cache.size>=320) cache.clear();
        cache.set(key,null);
        return false;
      }
      for(let j=k-1;j>=0;j--){
        const t=c[j], p=(j+1)*W,z=j*W;
        for(let i=len-1;i>=0;i--){
          const a=i+t;
          let v=blank[i]?g[z+i+1]:0;
          if(a<=len && pre[a]===pre[i])v+=a<len?(blank[a]?g[p+a+1]:0):g[p+len];
          g[z+i]=v;
        }
      }
      // In each valid start of a run, the prefix and suffix have independent
      // choices after reserving the separator. A range increment marks support.
      const sup=new Int16Array(W);
      for(let j=0;j<k;j++){
        const t=c[j], p=j*W,z=(j+1)*W;
        for(let i=0;i+t<=len;i++){
          const a=i+t;
          if(pre[a]!==pre[i])continue;
          const l=i?(blank[i-1]?f[p+i-1]:0):f[p];
          if(!l)continue;
          const r=a<len?(blank[a]?g[z+a+1]:0):g[z+len];
          if(r) {sup[i]++;sup[a]--;}
        }
      }
      info=new Float64Array(len);
      let support=0;
      for(let i=0;i<len;i++){
        support+=sup[i];
        if(!support){info[i]=0;continue;}
        if(!blank[i]){info[i]=1;continue;}
        let count=0;
        for(let j=0;j<=k;j++){const z=j*W; count+=f[z+i]*g[z+i+1];}
        info[i]=count?Math.min(1-1e-12,Math.max(1e-12,1-count/total)):1;
      }
      if(cache.size>=320) cache.clear();
      cache.set(key,info);
    } else if(!info) return false;
    predictions[id]=info;
    if(change) for(let i=0;i<len;i++){
      const p=off[i],q=info[i];
      if(grid[p]===3 && (q===0 || q===1))assign(p,q?2:1,id);
    }
    return true;
  }
  function propagate(){
    while(queue.length){const id=queue.pop();queued[id]=0;if(!calc(id,true))return false;}
    if(trail.length>bestCount)bestCount=trail.length,best=grid.slice();
    return true;
  }
  let nodes=0, probes=0;
  function choose() {
    for(let i=0;i<nl;i++){
      // Branch evaluations roll back grid values. Recompute current path counts
      // so branch selection never uses probabilities from an abandoned branch.
      if(!calc(i,false)) return [-1,0];
    }
    const entries=[];
    for(let p=0;p<n;p++) if(grid[p]===3){
      const r=rv[p], c=cv[p], row=predictions[r][c], col=predictions[h+c][r];
      const yes=row*col,no=(1-row)*(1-col), q=yes/(yes+no);
      const bias=Math.abs(q-.5), tension=1-(yes+no);
      let adjacent=0;
      if(p>=w) adjacent+=grid[p-w]!==3?1:0;
      if(p+w<n) adjacent+=grid[p+w]!==3?1:0;
      if(c>0) adjacent+=grid[p-1]!==3?1:0;
      if(c+1<w) adjacent+=grid[p+1]!==3?1:0;
      const rank=bias + .5*tension + .12*adjacent;
      entries.push({p,q,rank});
    }
    entries.sort((a,b)=>b.rank-a.rank);
    const mark=trail.length, max= (w*h>1500 ? (nodes<90?92:34) : (w*h>700 ? 30 : 12));
    let cand=entries[0], weight=-1, sign=cand.q>=.5?2:1;
    const memo=new Uint8Array(n);
    for(let i=0;i<Math.min(max,entries.length);i++){
      const ix=(i<max/2 || entries.length<max*2)?i:Math.floor((i-max/2)*(entries.length-max/2)/(max-max/2))+Math.floor(max/2);
      const {p,q}=entries[ix];
      let q1=0,q2=0;
      probes++;
      assign(p,1);
      let okay=propagate();
      if(okay){
        if(trail.length===n) return [-2,0];
        q1=trail.length-mark;
        for(let j=mark;j<trail.length;j++)memo[trail[j]]=grid[trail[j]];
      }
      reset(mark);
      if(aborted) return [-1,0];
      if(!okay){assign(p,2);return [-3,0];}
      assign(p,2);
      okay=propagate();
      const common=[];
      if(okay){
        if(trail.length===n) return [-2,0];
        q2=trail.length-mark;
        for(let j=mark;j<trail.length;j++){
          const t=trail[j];
          if(grid[t]===memo[t])common.push([t,grid[t]]);
        }
      }
      reset(mark);
      if(aborted) return [-1,0];
      if(!okay){assign(p,1);return [-3,0];}
      if(common.length){
        for(const [t,d] of common) assign(t,d);
        return [-3,0];
      }
      memo.fill(0);
      const strength=Math.min(q1,q2)+.17*Math.max(q1,q2)+.06*(max-i);
      if(strength>weight){
        weight=strength; cand=entries[i];
        sign=q>=.5?2:1;
      }
    }
    return [cand.p,sign];
  }
  function dfs(){
    let p,d;
    while(true){
      if(!propagate())return false;
      if(trail.length===n)return true;
      if(++nodes>14000) {aborted=true;return false;}
      [p,d]=choose();
      if(p===-2)return true;
      if(p===-3)continue;
      if(p<0 || aborted)return false;
      break;
    }
    const mark=trail.length;
    assign(p,d);
    if(dfs())return true;
    reset(mark);
    if(aborted)return false;
    assign(p,3-d);
    if(dfs())return true;
    reset(mark);
    return false;
  }
  for(let j=0;j<nl;j++)push(j);
  const ok=dfs();
  return {grid:ok?grid:best, ok, effort,nodes,probes};
}

function parse(s) {
  let [dims,...rest]=s.trimStart().replace(/\r/g,'').split('\n');
  let [w,h]=clues(dims);
  if(!w||!h) throw new Error('invalid dimensions');
  return {w,h,rows:rest.slice(0,h).map(clues),cols:rest.slice(h,h+w).map(clues)};
}

function render(g,w,h,on='#',off='.') {
  return Array.from({length:h},(_,r)=>Array.from(g.slice(r*w,(r+1)*w), v=>v===2?on:off).join('')).join('\n')+'\n';
}
function main(){
  const input=process.env.MAKEFUN_INPUT_DIR || '/input', output=process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const tasks=fs.readdirSync(input).filter(id=>fs.existsSync(path.join(input,id,'puzzle.txt'))).sort();
  for(const id of tasks){
    const t=parse(fs.readFileSync(path.join(input,id,'puzzle.txt'),'utf8'));
    const out=solve(t.w,t.h,t.rows,t.cols);
    const dir=path.join(output,id);
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'solution.txt'),render(out.grid,t.w,t.h));
    if(process.env.BOT_DEBUG)console.error(id,out.ok,out.effort,out.nodes,out.probes);
  }
}
module.exports={solve,parse,render};
if(require.main===module)main();
