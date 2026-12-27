// The word list: lists rare words, and takes words out of index.html.
//   node tools/words.js rare <from> <to> [n]  first n rare words of these lengths
//   node tools/words.js remove [try]          take out the words on stdin and the forms made from them
//   node tools/words.js test                  unpack, repack and compare
// To undo a removal, use git. See "Word list" in README.md.
const path=require('path'),{execFileSync}=require('child_process');
const {abc,unpack,pack,baseWords,level,allWords,parse,readMeanings,writeMeanings,stdin,main}=require('./shared.js');
const NAME={1:'rare',2:'very common',3:'common'},DIGIT={1:'',2:'1',3:'2'}; // by level
const show=ws=>ws.join(' ').replace(/(.{1,180})(?: |$)/g,'$1\n');
const input=()=>[...new Set(stdin().toLowerCase().split(/\s+/).filter(Boolean))];
const readWords=()=>new Map(allWords().map(w=>[w,level(w)])); // word -> level

// ---- Pack ----
// The text format is in README.md
function packText(words){
  let last='',out='';
  for(const w of [...words.keys()].sort(abc)){
    let n=0;while(n<last.length&&last[n]===w[n])n++;
    out+=String.fromCharCode(65+n)+w.slice(n)+DIGIT[words.get(w)];last=w;
  }
  return out;
}
function save(words){
  pack('dict',packText(words));
  console.log(`${words.size} words in the list now.`);
  execFileSync(process.execPath,[path.join(__dirname,'meanings.js'),'pack'],{stdio:'inherit'}); // checks first
}

// ---- Commands ----
function rare(from,to,n=400){
  const words=readWords();
  const left=[...words.keys()].filter(w=>w.length>=+from&&w.length<=+to&&words.get(w)===1&&!baseWords(w).length);
  left.sort((a,b)=>a.length-b.length||abc(a,b));
  console.log(show(left.slice(0,n))+`\n${Math.max(0,left.length-n)} more after these.`);
}
function remove(mode){
  const words=readWords(),list=input(),no=list.filter(w=>!words.has(w));
  const out=new Set(list.filter(w=>words.has(w))),extra=[],common=new Set(); // going, the forms among them, and forms that stay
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
  if(big.length)console.log('Common words that go: '+big.map(w=>`${w} (${NAME[words.get(w)]})`).join(', '));
  if(mode==='try')return console.log('Only a try. Nothing changed.');
  const mean=new Map(parse(readMeanings()));
  for(const w of out)words.delete(w);
  for(const [w,t] of mean)if(!out.has(w)&&t[0]==='='&&out.has(t.slice(1))){ // its target goes, so it takes over the sentence
    mean.set(w,mean.get(t.slice(1)));console.log(`${w} now has its own line: ${mean.get(w)}`);
  }
  for(const w of out)mean.delete(w);
  writeMeanings(mean);save(words);
}
function test(){
  const words=readWords(),same=packText(words)===unpack('dict').trim();
  console.log(`${words.size} words. Repacked text is ${same?'the same':'DIFFERENT'}.`);
  return same;
}

main({rare,remove,test},'rare <from> <to> [n] | remove [try] | test');
