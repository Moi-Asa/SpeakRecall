"""Run after frontend build. No credentials are printed."""
from pathlib import Path
import os
import re
import base64
import json

def service_jwt(content):
 for token in re.findall(r'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',content):
  try:
   payload=token.split('.')[1]
   if json.loads(base64.urlsafe_b64decode(payload+'='*((-len(payload))%4))).get('role')=='service_role':return True
  except (ValueError,TypeError):pass
 return False

root=Path(__file__).resolve().parents[1]
files=list((root/'frontend'/'dist').rglob('*'))
if not files:raise SystemExit('FAIL: build frontend first')
secrets=[os.getenv(name,'') for name in ('OPENAI_API_KEY','SUPABASE_SERVICE_ROLE_KEY')]
for path in files:
 if path.suffix not in ('.js','.html','.json','.map','.css'):continue
 content=path.read_text(encoding='utf-8')
 if path.suffix=='.map' or service_jwt(content) or re.search(r'(?:sb_secret_|sk-)[A-Za-z0-9_-]{15,}',content) or any(value and len(value)>15 and value in content for value in secrets):
  raise SystemExit('FAIL: sensitive content or source map detected in build')
print('PASS: built assets contain no detected server secret or source map')
