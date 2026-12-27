// The word list: lists rare words, and takes words out of index.html.
//   node tools/words.js rare <from> <to> [n]  first n rare words of these lengths
//   node tools/words.js remove [try]          take out the words on stdin and the forms made from them
//   node tools/words.js test                  unpack, repack and compare
// To undo a removal, use git. See "Word list" in README.md.
const fs=require('fs'),path=require('path'),zlib=require('zlib'),{execFileSync}=require('child_process');
const M=require('./meanings.js'),{read,abc,level,baseWords}=M;
const MARK={1:'rare',2:'very common',3:'common'},DIGIT={1:'',2:'1',3:'2'};
const show=ws=>ws.join(' ').replace(/(.{1,180})(?: |$)/g,'$1\n');
const input=()=>[...new Set(fs.readFileSync(0,'utf8').toLowerCase().split(/\s+/).filter(Boolean))];
const table=(file,map)=>fs.writeFileSync(file,[...map].sort((a,b)=>abc(a[0],b[0])).map(r=>r.join('\t')+'\n').join(''));

// ---- Pack ----
// words: Map of word -> level, as in DICT.end
function packText(words){
  let last='',out='';
  for(const w of [...words.keys()].sort(abc)){
    let n=0;while(n<last.length&&last[n]===w[n])n++;
    out+=String.fromCharCode(65+n)+w.slice(n)+DIGIT[words.get(w)];last=w;
  }
  return out;
}
function save(words){
  const {from,to}=M.packed('dict'),nl=M.page[M.page.indexOf('\n',from)-1]==='\r'?'\r\n':'\n';
  fs.writeFileSync(M.PAGE,M.page.slice(0,from)+zlib.gzipSync(packText(words),{level:9}).toString('base64')+nl+M.page.slice(to));
  console.log(`${words.size} words in the list now.`);
  execFileSync(process.execPath,[path.join(__dirname,'meanings.js'),'pack'],{stdio:'inherit'}); // checks first
}

// ---- Commands ----
function rare(words,from,to,n){
  const left=[...words.keys()].filter(w=>w.length>=from&&w.length<=to&&words.get(w)===1&&!baseWords(w).length);
  left.sort((a,b)=>a.length-b.length||abc(a,b));
  console.log(show(left.slice(0,n))+`\n${Math.max(0,left.length-n)} more after these.`);
}
function remove(words,dry){
  const list=input(),no=list.filter(w=>!words.has(w)),out=new Set(list.filter(w=>words.has(w))),extra=[],common=new Set();
  if(no.length)console.log('Not in the list: '+no.join(' '));
  for(let more=true;more;){ // forms of forms too
    more=false;
    for(const w of words.keys())if(!out.has(w)&&!common.has(w)){
      const b=baseWords(w);
      if(!b.length||b.some(x=>!out.has(x)))continue; // another word still explains it
      if(words.get(w)>1)common.add(w);else{out.add(w);extra.push(w);more=true}
    }
  }
  console.log(`${out.size} words go: ${out.size-extra.length} from you, and these ${extra.length} forms:\n${show(extra.sort(abc))}`);
  if(common.size)console.log('Forms left in because they are common: '+[...common].join(' '));
  const big=[...out].filter(w=>words.get(w)>1);
  if(big.length)console.log('Common words that go: '+big.map(w=>`${w} (${MARK[words.get(w)]})`).join(', '));
  if(dry)return console.log('Only a try. Nothing changed.');
  const mean=new Map(M.parse(read(M.FILE)));
  for(const w of out)words.delete(w);
  for(const [w,t] of mean)if(!out.has(w)&&t[0]==='='&&out.has(t.slice(1))){ // its target goes, so it takes over the sentence
    mean.set(w,mean.get(t.slice(1)));console.log(`${w} now has its own line: ${mean.get(w)}`);
  }
  for(const w of out)mean.delete(w);
  table(M.FILE,mean);save(words);
}
function test(words){
  const {from,to}=M.packed('dict'),old=zlib.gunzipSync(Buffer.from(M.page.slice(from,to),'base64')).toString().trim(),same=packText(words)===old;
  console.log(`${words.size} words. Repacked text is ${same?'the same':'DIFFERENT'}.`);
  return same;
}

(async()=>{
  await M.load();
  const words=new Map(M.allWords().map(w=>[w,level(w)])),[cmd,a,b,c]=process.argv.slice(2);
  const run={rare:()=>rare(words,+a,+b,+c||400),remove:()=>remove(words,a==='try'),test:()=>test(words)}[cmd];
  if(!run)return console.log('Use: rare <from> <to> [n] | remove [try] | test');
  if(run()===false)process.exitCode=1;
})();
