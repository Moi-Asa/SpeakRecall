"""Offline preflight + clean source copy. Never pushes, rewrites history or prints secrets."""
from pathlib import Path
import base64
import datetime
import hashlib
import json
import re
import shutil
import subprocess

ROOT=Path(__file__).resolve().parents[1]
EXCLUDED={'.git','.venv','venv','env','node_modules','dist','dist-ssr','__pycache__','.pytest_cache','.mypy_cache','.ruff_cache','.vite','coverage','htmlcov','logs','backups','exports','github-upload','.expo','.eas'}
PATTERNS={
 'openai_key':r'\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}',
 'supabase_secret':r'\bsb_secret_[A-Za-z0-9_-]{15,}',
 'github_token':r'\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}',
 'google_client_secret':r'\bGOCSPX-[A-Za-z0-9_-]{10,}',
 'aws_access_key':r'\bAKIA[0-9A-Z]{16}\b',
 'private_key':r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
 'url_credentials':r'https?://[^/\s:@]+:[^/\s@]+@',
}

def sensitive_path(path):
 p=Path(path);name=p.name.lower()
 return ((name.startswith('.env') and name!='.env.example') or name in {'.npmrc','.pypirc','.netrc','credentials.json','expo-env.d.ts'}
         or p.suffix.lower() in {'.pem','.key','.p12','.pfx','.p8','.mobileprovision','.db','.sqlite','.sqlite3','.log','.jsonl'}
         or any(part in EXCLUDED for part in p.parts))

def candidate(path):
 if sensitive_path(path):return False
 p=Path(path);parts=p.parts
 if len(parts)==1:return p.suffix=='.md' or p.name in {'.gitignore','render.yaml','render-material-cron.yaml','.easignore'}
 if parts[0]=='docs':return p.suffix=='.md' or (parts[:2]==('docs','screenshots') and p.suffix=='.png')
 if parts==('.claude','launch.json'):return True
 if parts[0]=='shared':return p.suffix in {'.ts','.md','.json'}
 if parts[0]=='mobile':
  if len(parts)==2:return p.suffix in {'.json','.ts','.cjs','.md'} or p.name in {'.gitignore','.easignore','.env.example'}
  return len(parts)>2 and parts[1] in {'src','tests','assets'} and p.suffix in {'.ts','.tsx','.mjs','.cjs','.json','.png','.md'}
 if len(parts)>2 and parts[:2] in {('backend','app'),('backend','tests'),('frontend','src'),('frontend','public'),('frontend','tests')}:return True
 if parts[:2]==('scripts','evals') and p.suffix=='.json':return True
 if parts[0] in {'supabase','scripts'}:return p.suffix in {'.sql','.py','.md','.mjs'}
 if len(parts)==2 and parts[0]=='backend':return p.suffix in {'.md','.txt'} or p.name in {'Dockerfile','.dockerignore','.gitignore','.env.example'}
 if len(parts)==2 and parts[0]=='frontend':return p.suffix in {'.json','.ts','.md'} or p.name in {'index.html','.gitignore','.env.example'}
 return False

def known_secrets(root):
 values=[]
 for name in ('.env','.env.local','backend/.env','backend/.env.local','frontend/.env','frontend/.env.local','mobile/.env','mobile/.env.local'):
  path=root/name
  if not path.is_file():continue
  for line in path.read_text(encoding='utf-8-sig').splitlines():
   if not line.strip() or line.lstrip().startswith('#') or '=' not in line:continue
   key,value=line.split('=',1);value=value.strip().strip('\"\'')
   if any(word in key.upper() for word in ('SECRET','PASSWORD','TOKEN','API_KEY','SERVICE_ROLE')) and len(value)>=12:values.append(value)
 return values

def scan(content,secrets):
 text=content.decode('utf-8',errors='ignore');rules=[]
 if any(value.encode() in content for value in secrets):rules.append('known_local_secret')
 rules.extend(name for name,pattern in PATTERNS.items() if re.search(pattern,text))
 for token in re.findall(r'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',text):
  try:
   payload=token.split('.')[1]
   if json.loads(base64.urlsafe_b64decode(payload+'='*((-len(payload))%4))).get('role')=='service_role':rules.append('service_role_jwt')
  except (ValueError,TypeError):pass
 return sorted(set(rules))

def git_binary():
 found=shutil.which('git')
 if found:return found
 for path in [Path('C:/Program Files/Git/cmd/git.exe'),*Path.home().glob('AppData/Local/GitHubDesktop/app-*/resources/app/git/cmd/git.exe')]:
  if path.is_file():return str(path)
 return None

def audit_git(root,secrets):
 metadata=any((path/'.git').exists() for path in [root,*root.parents])
 git=git_binary()
 if not git:return {'status':'not_a_local_repository' if not metadata else 'git_unavailable','blobs_checked':0},([] if not metadata else [{'location':'Git','rule':'cannot_inspect_history'}])
 def run(*args):return subprocess.run([git,'-C',str(root),*args],capture_output=True,check=False)
 top=run('rev-parse','--show-toplevel')
 if top.returncode:return {'status':'not_a_local_repository','blobs_checked':0},([] if not metadata else [{'location':'Git','rule':'cannot_inspect_history'}])
 if Path(top.stdout.decode().strip()).resolve()!=root.resolve():return {'status':'parent_repository','blobs_checked':0},[{'location':'Git','rule':'unexpected_parent_repository'}]
 findings=[]
 tracked=run('ls-files','-z')
 objects=run('rev-list','--objects','--all')
 if tracked.returncode or objects.returncode:return {'status':'inspection_failed','blobs_checked':0},[{'location':'Git','rule':'cannot_inspect_history'}]
 for name in tracked.stdout.decode('utf-8',errors='replace').split('\0'):
  if name and sensitive_path(name):findings.append({'location':name,'rule':'sensitive_or_generated_file_tracked'})
 checked=0
 for line in objects.stdout.decode('utf-8',errors='replace').splitlines():
  object_id,_,name=line.partition(' ')
  kind=run('cat-file','-t',object_id)
  if kind.returncode:return {'status':'inspection_failed','blobs_checked':checked},[{'location':'Git','rule':'cannot_inspect_object'}]
  if kind.stdout.strip()!=b'blob':continue
  blob=run('cat-file','blob',object_id)
  if blob.returncode:return {'status':'inspection_failed','blobs_checked':checked},[{'location':'Git','rule':'cannot_inspect_blob'}]
  checked+=1
  if name and Path(name).name.startswith('.env') and Path(name).name!='.env.example':findings.append({'location':object_id[:12],'rule':'environment_file_in_history'})
  findings.extend({'location':object_id[:12],'rule':rule} for rule in scan(blob.stdout,secrets))
 return {'status':'inspected','blobs_checked':checked},findings

def main():
 real_env=[path for path in ROOT.rglob('.env*') if path.is_file() and path.name!='.env.example' and not any(part in EXCLUDED for part in path.relative_to(ROOT).parts)]
 fingerprints={path:hashlib.sha256(path.read_bytes()).digest() for path in real_env}
 secrets=known_secrets(ROOT);paths=[];findings=[]
 for directory,dirs,files in __import__('os').walk(ROOT):
  dirs[:]=[name for name in dirs if name not in EXCLUDED]
  for name in files:
   path=Path(directory)/name;relative=path.relative_to(ROOT)
   if not candidate(relative):continue
   if path.is_symlink():findings.append({'location':str(relative),'rule':'symlink_requires_review'});continue
   paths.append(path)
   findings.extend({'location':str(relative),'rule':rule} for rule in scan(path.read_bytes(),secrets))
 git,history_findings=audit_git(ROOT,secrets);findings+=history_findings
 report={'checked_files':len(paths),'git':git,'findings':findings,'remote_visibility_and_history':'not_checked','push_performed':False}
 if findings:
  print(json.dumps(report,ensure_ascii=False,indent=2));raise SystemExit('STOP: review findings before uploading. Secret values are omitted.')
 stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d-%H%M%S-%f')
 target=ROOT/'github-upload'/stamp/'SpeakRecall'
 for path in paths:
  destination=target/path.relative_to(ROOT);destination.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,destination)
 report['upload_copy']=str(target)
 report['real_env_unchanged']=all(path.is_file() and hashlib.sha256(path.read_bytes()).digest()==digest for path,digest in fingerprints.items())
 if not report['real_env_unchanged']:raise SystemExit('STOP: environment files changed during preparation')
 (ROOT/'GITHUB_PRECHECK.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
