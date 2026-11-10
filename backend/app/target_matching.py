"""Bounded token matching for grammatical variants, not fuzzy substring similarity."""
import re,unicodedata
PRONOUNS={'i','you','he','she','it','we','they','me','him','her','us','them'}
MODALS={'can','could','will','would','shall','should','may','might','must','<d>'}
FAMILIES=[['use','uses','used','using'],['be','am','is','are','was','were','been','being'],['have','has','had','having'],['do','does','did','done','doing'],['take','takes','took','taken','taking'],['get','gets','got','gotten','getting'],['go','goes','went','gone','going'],['keep','keeps','kept','keeping'],['know','knows','knew','known','knowing'],['buy','buys','bought','buying'],['catch','catches','caught','catching'],['tell','tells','told','telling'],['leave','leaves','left','leaving'],['find','finds','found','finding'],['make','makes','made','making']]
ROOTS={word:group[0] for group in FAMILIES for word in group}
def normalize_form(value):
 return ' '.join(re.findall(r"[a-z0-9]+(?:'[a-z]+)?",unicodedata.normalize('NFKC',value).casefold().replace('’',"'")))
def tokens(value,drop_be_negation=True):
 words=normalize_form(value).split();expanded=[]
 negatives={"can't":'can',"won't":'will',"shan't":'shall'}
 suffixes={"'m":'am',"'re":'are',"'ve":'have',"'ll":'will',"'d":'<d>'}
 for word in words:
  if word in negatives:expanded.extend([negatives[word],'not'])
  elif word.endswith("n't"):expanded.extend([word[:-3],'not'])
  else:
   suffix=next((s for s in suffixes if word.endswith(s)),None)
   if suffix:expanded.extend([word[:-len(suffix)],suffixes[suffix]])
   else:expanded.append(word)
 # Only remove a grammatical subject/negation inside a modal + have construction.
 result=[];i=0
 while i<len(expanded):
  word=expanded[i];result.append(word);j=i+1
  if word in MODALS:
   if j<len(expanded) and expanded[j]=='not':j+=1
   if j<len(expanded) and expanded[j] in PRONOUNS:j+=1
   if j<len(expanded) and expanded[j]=='not':j+=1
   if j<len(expanded) and expanded[j]=='have':i=j;continue
  if ROOTS.get(word)== 'be':
   j=i+1
   if drop_be_negation and j<len(expanded) and expanded[j]=='not':j+=1
   if (i==0 or expanded[i-1] in {'what','why','when','where','how'}) and j<len(expanded) and expanded[j] in PRONOUNS:j+=1
   if drop_be_negation and j<len(expanded) and expanded[j]=='not':j+=1
   if j>i+1 and j+1<len(expanded) and expanded[j] in {'hesitant','reluctant','willing','ready','able','afraid','happy','eager','likely','supposed'} and expanded[j+1]=='to':i=j;continue
  if drop_be_negation and word=='not' and result[-2:-1]==['better'] and i+1<len(expanded) and expanded[i+1]=='to':result.pop()
  i+=1
 return result
def roots(word):
 result={ROOTS.get(word,word)}
 if len(word)>4 and word.endswith(('ies','ied')):result.add(word[:-3]+'y')
 if len(word)>3 and word.endswith('s') and not word.endswith('ss'):result.add(word[:-1])
 if len(word)>4 and word.endswith('es'):result.add(word[:-2])
 for ending in ['ed','ing']:
  if len(word)>len(ending)+2 and word.endswith(ending):
   stem=word[:-len(ending)];result.update([stem,stem+'e'])
   if len(stem)>2 and stem[-1]==stem[-2]:result.add(stem[:-1])
 return result
def equivalent(left,right):
 if left==right:return True
 if left=='<d>' and right in {'had','would'} or right=='<d>' and left in {'had','would'}:return True
 return bool(roots(left)&roots(right))
def matches_target(value,forms,flexible=False):
 normalized=' '+normalize_form(value)+' '
 if any(' '+normalize_form(form)+' ' in normalized for form in forms):return True
 if not flexible:return False
 answers=[tokens(value,False),tokens(value,True)]
 for form in forms:
  for answer in answers:
   pattern=tokens(form)
   if not pattern:continue
   for start in range(len(answer)-len(pattern)+1):
    def match(index):
     a,b=pattern[index],answer[start+index]
     # The experiencer in take + person + a while is a grammatical slot.
     if index>0 and a in PRONOUNS and b in PRONOUNS and ROOTS.get(pattern[index-1],pattern[index-1])=='take' and pattern[index+1:index+3]==['a','while']:return True
     return equivalent(a,b)
    if all(match(i) for i in range(len(pattern))):return True
 return False
