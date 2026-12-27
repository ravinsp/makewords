// Word meanings: finds words that need one, checks meanings.txt and packs it into index.html.
//   node tools/meanings.js todo [n]       next n words with no line yet
//   node tools/meanings.js add            merge lines from stdin into meanings.txt, then check
//   node tools/meanings.js review [word]  words that borrow a meaning through their ending, 200 bases from this word on
//   node tools/meanings.js check          look for mistakes in meanings.txt
//   node tools/meanings.js pack           check, then pack into index.html
// See "Word meanings" in README.md for the file format.
const {abc,pack:packLine,MEAN,baseWords,findMeaning,level,allWords,lines,parse,readMeanings,writeMeanings,stdin,main}=require('./shared.js');
const MAX_WORDS=14,MAX_CHARS=90;

// ---- Check ----
// Very common words, and words made from them
const simple=(w,seen=0)=>seen<4&&(level(w)===2||baseWords(w).some(b=>simple(b,seen+1)));

function check(){
  const errs=[],warn=new Map(),rows=parse(readMeanings()),map=new Map(rows);
  rows.forEach(([w,t],i)=>{
    const bad=s=>errs.push(`line ${i+1} ${w}: ${s}`);
    if(i&&abc(rows[i-1][0],w)>=0)bad('out of order or there twice');
    if(!/^[a-z]+$/.test(w)||!level(w))return bad('not in the word list');
    if(t==='-')return;
    if(t[0]==='='){
      const other=map.get(t.slice(1));
      if(!other||other==='-'||other[0]==='=')bad(`${t} has no sentence of its own`);
      return;
    }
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
  const none=rows.filter(([,t])=>t==='-').length,links=rows.filter(([,t])=>t[0]==='=').length;
  console.log(`${rows.length-none-links} sentences, ${links} links to another word, ${none} with no meaning. ${errs.length} errors, ${warn.size} warnings.`);
  return !errs.length;
}

// ---- What is left ----
const wanted=w=>{const l=level(w);return l>1?w.length<=8:l===1&&w.length<=4};
// Has a meaning, or will get one when its turn comes
const covered=w=>{const t=MEAN.map.get(w);return t?t!=='-':wanted(w)||byBase(w)};
function byBase(w){for(const b of baseWords(w)){if(covered(b))return true;if(MEAN.map.get(b)==='-')break}return false}
function todo(n=100){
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
  for(const w of allWords())if(!MEAN.map.has(w)){
    const m=findMeaning(w),b=m&&m.base.toLowerCase();
    if(b&&b>=from)g.set(b,[...(g.get(b)||[]),w]);
  }
  const all=[...g].sort((a,b)=>abc(a[0],b[0]));
  console.log(all.slice(0,200).map(([b,ws])=>`${b}: ${ws.join(' ')}`).join('\n'));
  if(all[200])console.log(`\n${all.length-200} more. Next: review ${all[200][0]}`);
}

// ---- Change the files ----
function pack(){
  if(!check())return false;
  console.log(`Packed ${packLine('meanings',lines(readMeanings()).join('\n')+'\n')} characters into index.html.`);
}
function add(){
  writeMeanings(new Map([...parse(readMeanings()),...parse(stdin())]));
  return check();
}

MEAN.map=new Map(parse(readMeanings())); // the text file, not what is packed in the page
main({todo,add,review,check,pack},'todo [n] | add | review [word] | check | pack');
