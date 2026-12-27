// Word meanings: finds words that need one, checks meanings.txt and packs it into index.html.
//   node tools/meanings.js todo [n]    next n words with no line yet
//   node tools/meanings.js add         merge lines from stdin into meanings.txt, then check
//   node tools/meanings.js review [word]  words that borrow a meaning through their ending, 200 bases from this word on
//   node tools/meanings.js check
//   node tools/meanings.js pack
// See "Word meanings" in README.md for the file format.
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const PAGE=path.join(__dirname,'../index.html'),FILE=path.join(__dirname,'meanings.txt');
const MAX_WORDS=14,MAX_CHARS=90;
const read=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split(/\r?\n/).filter(Boolean):[];
const abc=(a,b)=>a<b?-1:a>b?1:0;

// ---- The game's own code ----
// The word list reader and the endings rule live only in index.html, so run those sections from there.
const page=fs.readFileSync(PAGE,'utf8');
function section(name){
  const a=page.indexOf(`// ---- ${name} ----`);
  if(a<0)throw Error(`index.html has no "${name}" section`);
  return page.slice(a,page.indexOf('\n// ---- ',a));
}
function packed(id){
  const tag=`\n<script id="${id}" type="text/plain">`,a=page.indexOf(tag);
  if(a<0)throw Error(`index.html has no ${id} block`);
  const from=page.indexOf('\n',a+1)+1;
  return {from,to:page.indexOf('</script>',from)};
}
const doc={getElementById(id){const {from,to}=packed(id);return {textContent:page.slice(from,to)}}};
const game=new Function('document',section('Word list')+section('Word meanings')+'\nreturn {DICT,loadDict,dictStep,MEAN,baseWords,findMeaning}')(doc);
const {DICT,MEAN,baseWords,findMeaning}=game;
// 0 = not in the word list, 1 = rare, 2 = very common, 3 = common
function level(w){let n=0;for(const c of w){n=game.dictStep(n,c.charCodeAt(0)-97);if(!n)return 0}return DICT.end[n]}
function allWords(){
  const out=[];
  (function walk(node,w){if(DICT.end[node])out.push(w);for(let k=DICT.child[node];k;k=DICT.next[k])walk(k,w+String.fromCharCode(97+DICT.letter[k]))})(0,'');
  return out;
}

// ---- meanings.txt ----
const parse=lines=>lines.map(l=>{const i=l.indexOf('\t');return i<0?[l,'']:[l.slice(0,i),l.slice(i+1).trim()]});
const setMap=()=>MEAN.map=new Map(parse(read(FILE)));
const simple=(w,seen=0)=>seen<4&&(level(w)===2||baseWords(w).some(b=>simple(b,seen+1)));

function check(){
  const errs=[],warn=new Map(),rows=parse(read(FILE)),map=new Map(rows);
  rows.forEach(([w,t],i)=>{
    const bad=s=>errs.push(`line ${i+1} ${w}: ${s}`);
    if(i&&abc(rows[i-1][0],w)>=0)bad('out of order or there twice');
    if(!/^[a-z]+$/.test(w)||!level(w))return bad('not in the word list');
    if(t==='-')return;
    if(t[0]==='='){const o=map.get(t.slice(1));return !o||o==='-'||o[0]==='='?bad(`${t} has no sentence of its own`):0}
    const words=t.toLowerCase().match(/[a-z]+(?:’[a-z]+)?/g)||[];
    if(/['"`]/.test(t))bad('use curly quotes and apostrophes');
    if(!/^[A-Z][A-Za-z ,’“”;:-]*[.!]$/.test(t))bad('must be one plain sentence: capital first, full stop last');
    if(words.length>MAX_WORDS||t.length>MAX_CHARS)bad(`too long (${words.length} words, ${t.length} characters)`);
    const self=x=>x===w||baseWords(x).includes(w);
    if(words.some(x=>self(x.replace(/’.*/,''))))bad('uses the word itself');
    const plain=(t[0].toLowerCase()+t.slice(1)).replace(/\b[A-Z][a-z]+/g,'').match(/[a-z]+(?:’[a-z]+)?/g)||[]; // skip names
    const hard=plain.filter(x=>!x.includes('’')&&x.length>1&&!simple(x));
    if(hard.length)warn.set(w,hard);
  });
  for(const [w,h] of warn)console.log(`warning ${w}: hard words: ${h.join(', ')}`);
  for(const e of errs)console.log('ERROR '+e);
  const n=k=>rows.filter(([,t])=>(t==='-'?'-':t[0]==='='?'=':'t')===k).length;
  console.log(`${n('t')} sentences, ${n('=')} links to another word, ${n('-')} with no meaning. ${errs.length} errors, ${warn.size} warnings.`);
  return !errs.length;
}

// ---- What is left ----
const wanted=w=>{const l=level(w);return l>1?w.length<=8:l===1&&w.length<=4};
// Has a meaning, or will get one when its turn comes
const covered=w=>{const t=MEAN.map.get(w);return t?t!=='-':wanted(w)||byBase(w)};
function byBase(w){for(const b of baseWords(w)){if(covered(b))return true;if(MEAN.map.get(b)==='-')break}return false}
function todo(n){
  const rank={2:0,3:1,1:2},left=allWords().filter(w=>wanted(w)&&!MEAN.map.has(w)&&!byBase(w));
  left.sort((a,b)=>rank[level(a)]-rank[level(b)]||a.length-b.length||abc(a,b));
  const names=['very common','common','rare'];
  console.log(left.slice(0,n).join(' '));
  console.log(`\n${left.length} left: `+names.map((s,i)=>`${left.filter(w=>rank[level(w)]===i).length} ${s}`).join(', '));
}

// ---- Review ----
// Lists "base: the words that borrow its meaning"
function review(from=''){
  const g=new Map();
  for(const w of allWords())if(!MEAN.map.has(w)){const m=findMeaning(w),b=m&&m.base.toLowerCase();if(b&&b>=from)g.set(b,[...(g.get(b)||[]),w])}
  const all=[...g].sort((a,b)=>abc(a[0],b[0]));
  console.log(all.slice(0,200).map(([b,ws])=>`${b}: ${ws.join(' ')}`).join('\n'));
  if(all[200])console.log(`\n${all.length-200} more. Next: review ${all[200][0]}`);
}

// ---- Pack ----
function pack(){
  if(!check())return false;
  const {from,to}=packed('meanings'),text=read(FILE).join('\n')+'\n',nl=page[from-2]==='\r'?'\r\n':'\n';
  const line=zlib.gzipSync(text,{level:9}).toString('base64');
  fs.writeFileSync(PAGE,page.slice(0,from)+line+nl+page.slice(to));
  console.log(`Packed ${line.length} characters into index.html.`);
  return true;
}

function add(){
  const map=new Map(parse(read(FILE)));
  for(const [w,t] of parse(fs.readFileSync(0,'utf8').split(/\r?\n/).filter(Boolean)))map.set(w,t);
  fs.writeFileSync(FILE,[...map].sort((a,b)=>abc(a[0],b[0])).map(r=>r.join('\t')+'\n').join(''));
  return check();
}

module.exports={PAGE,FILE,page,packed,read,abc,parse,level,allWords,baseWords,load:game.loadDict}; // for words.js
if(require.main===module)(async()=>{
  await game.loadDict();setMap();
  const [cmd,arg]=process.argv.slice(2);
  const run={todo:()=>todo(+arg||100),add,review:()=>review(arg),check,pack}[cmd];
  if(!run)return console.log('Use: todo [n] | add | review [word] | check | pack');
  if(run()===false)process.exitCode=1;
})();
