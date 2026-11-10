// Bounded grammatical variants. No arbitrary token gaps, synonym or fuzzy matching.
const pronouns=new Set('i you he she it we they me him her us them'.split(' '))
const modals=new Set(['can','could','will','would','shall','should','may','might','must','<d>'])
const families=[["be", "am", "is", "are", "was", "were", "been", "being"], ["have", "has", "had", "having"], ["do", "does", "did", "done", "doing"], ["take", "takes", "took", "taken", "taking"], ["get", "gets", "got", "gotten", "getting"], ["go", "goes", "went", "gone", "going"], ["keep", "keeps", "kept", "keeping"], ["know", "knows", "knew", "known", "knowing"], ["buy", "buys", "bought", "buying"], ["catch", "catches", "caught", "catching"], ["tell", "tells", "told", "telling"], ["leave", "leaves", "left", "leaving"], ["find", "finds", "found", "finding"], ["make", "makes", "made", "making"]]
const rootsByWord=new Map(families.flatMap(group=>group.map(word=>[word,group[0]] as const)))
export function normalizeForm(value:string){return (value.normalize('NFKC').toLowerCase().replace(/’/g,"'").match(/[a-z0-9]+(?:'[a-z]+)?/g)??[]).join(' ')}
function tokens(value:string,dropBeNegation=true){
 const expanded:string[]=[]
 const negatives:Record<string,string>={"can't":'can',"won't":'will',"shan't":'shall'}
 const suffixes:Record<string,string>={"'m":'am',"'re":'are',"'ve":'have',"'ll":'will',"'d":'<d>'}
 for(const word of normalizeForm(value).split(' ')){
  const suffix=Object.keys(suffixes).find(s=>word.endsWith(s))
  if(negatives[word])expanded.push(negatives[word],'not')
  else if(word.endsWith("n't"))expanded.push(word.slice(0,-3),'not')
  else if(suffix)expanded.push(word.slice(0,-suffix.length),suffixes[suffix])
  else expanded.push(word)
 }
 const result:string[]=[]
 for(let i=0;i<expanded.length;){
  const word=expanded[i];result.push(word);let j=i+1
  if(modals.has(word)){
   if(expanded[j]==='not')j++
   if(pronouns.has(expanded[j]))j++
   if(expanded[j]==='not')j++
   if(expanded[j]==='have'){i=j;continue}
  }
  if(rootsByWord.get(word)==='be'){
   j=i+1
   if(dropBeNegation&&expanded[j]==='not')j++
   if((i===0||['what','why','when','where','how'].includes(expanded[i-1]))&&pronouns.has(expanded[j]))j++
   if(dropBeNegation&&expanded[j]==='not')j++
   if(j>i+1&&['hesitant','reluctant','willing','ready','able','afraid','happy','eager','likely','supposed'].includes(expanded[j])&&expanded[j+1]==='to'){i=j;continue}
  }
  if(dropBeNegation&&word==='not'&&result.at(-2)==='better'&&expanded[i+1]==='to')result.pop()
  i++
 }
 return result
}
function roots(word:string){
 const result=new Set([rootsByWord.get(word)??word])
 if(word.length>4&&/(ies|ied)$/.test(word))result.add(word.slice(0,-3)+'y')
 if(word.length>3&&word.endsWith('s')&&!word.endsWith('ss'))result.add(word.slice(0,-1))
 if(word.length>4&&word.endsWith('es'))result.add(word.slice(0,-2))
 for(const ending of ['ed','ing'])if(word.length>ending.length+2&&word.endsWith(ending)){
  const stem=word.slice(0,-ending.length);result.add(stem);result.add(stem+'e')
  if(stem.length>2&&stem.at(-1)===stem.at(-2))result.add(stem.slice(0,-1))
 }
 return result
}
function equivalent(a:string,b:string){
 if(a===b||a==='<d>'&&['had','would'].includes(b)||b==='<d>'&&['had','would'].includes(a))return true
 const other=roots(b);return [...roots(a)].some(root=>other.has(root))
}
export function matchesTarget(value:string,forms:string[],flexible=false){
 const normalized=` ${normalizeForm(value)} `
 if(forms.some(form=>normalized.includes(` ${normalizeForm(form)} `)))return true
 if(!flexible)return false
 const answers=[tokens(value,false),tokens(value,true)]
 return forms.some(form=>answers.some(answer=>{
  const pattern=tokens(form);if(!pattern.length)return false
  for(let start=0;start<=answer.length-pattern.length;start++){
   if(pattern.every((a,i)=>{
    const b=answer[start+i]
    if(i>0&&pronouns.has(a)&&pronouns.has(b)&&(rootsByWord.get(pattern[i-1])??pattern[i-1])==='take'&&pattern[i+1]==='a'&&pattern[i+2]==='while')return true
    return equivalent(a,b)
   }))return true
  }
  return false
 }))
}
