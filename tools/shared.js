// Used by words.js and meanings.js: reads and writes the packed lines in index.html, and meanings.txt.
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const PAGE=path.join(__dirname,'../index.html'),FILE=path.join(__dirname,'meanings.txt');
const page=fs.readFileSync(PAGE,'utf8');
const abc=(a,b)=>a<b?-1:a>b?1:0;

// ---- Packed lines in index.html ----
// Where the packed line of <script id="..."> starts, and where the closing tag is
function packed(id){
  const tag=`\n<script id="${id}" type="text/plain">`,a=page.indexOf(tag);
  if(a<0)throw Error(`index.html has no ${id} block`);
  const from=page.indexOf('\n',a+1)+1;
  return {from,to:page.indexOf('</script>',from)};
}
const packedLine=id=>{const {from,to}=packed(id);return page.slice(from,to)};
const unpack=id=>zlib.gunzipSync(Buffer.from(packedLine(id),'base64')).toString();
// Pack a text into index.html. Returns the length of the new line. Works once per run: page isn't read again.
function pack(id,text){
  const {from,to}=packed(id),line=zlib.gzipSync(text,{level:9}).toString('base64'),nl=page[from-2]==='\r'?'\r\n':'\n';
  fs.writeFileSync(PAGE,page.slice(0,from)+line+nl+page.slice(to));
  return line.length;
}

// ---- The game's own code ----
// The word list reader and the endings rule live only in index.html, so run those sections from there.
function section(name){
  const a=page.indexOf(`// ---- ${name} ----`);
  if(a<0)throw Error(`index.html has no "${name}" section`);
  return page.slice(a,page.indexOf('\n// ---- ',a));
}
const doc={getElementById:id=>({textContent:packedLine(id)})};
const {DICT,loadDict,dictStep,MEAN,baseWords,findMeaning}=new Function('document',
  section('Word list')+section('Word meanings')+'\nreturn {DICT,loadDict,dictStep,MEAN,baseWords,findMeaning}')(doc);
// 0 = not in the word list, 1 = rare, 2 = very common, 3 = common
function level(w){let n=0;for(const c of w){n=dictStep(n,c.charCodeAt(0)-97);if(!n)return 0}return DICT.end[n]}
function allWords(){
  const out=[];
  (function walk(node,w){
    if(DICT.end[node])out.push(w);
    for(let k=DICT.child[node];k;k=DICT.next[k])walk(k,w+String.fromCharCode(97+DICT.letter[k]));
  })(0,'');
  return out;
}

// ---- meanings.txt ----
// Rows are [word, what comes after the tab]
const lines=text=>text.split(/\r?\n/).filter(Boolean);
const parse=text=>lines(text).map(l=>{const i=l.indexOf('\t');return i<0?[l,'']:[l.slice(0,i),l.slice(i+1).trim()]});
const readMeanings=()=>fs.existsSync(FILE)?fs.readFileSync(FILE,'utf8'):'';
const writeMeanings=map=>fs.writeFileSync(FILE,[...map].sort((a,b)=>abc(a[0],b[0])).map(r=>r.join('\t')+'\n').join(''));

// ---- Command line ----
const stdin=()=>fs.readFileSync(0,'utf8');
// Load the word list, then run the named command. A command that returns false failed.
async function main(commands,usage){
  const [name,...args]=process.argv.slice(2);
  if(!Object.hasOwn(commands,name||''))return console.log('Use: '+usage);
  await loadDict();
  if(commands[name](...args)===false)process.exitCode=1;
}

module.exports={abc,unpack,pack,MEAN,baseWords,findMeaning,level,allWords,lines,parse,readMeanings,writeMeanings,stdin,main};
