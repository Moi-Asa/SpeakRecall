import base64
import importlib.util
import json
from pathlib import Path

spec=importlib.util.spec_from_file_location('prepare_github',Path(__file__).resolve().parents[2]/'scripts'/'prepare_github.py')
prepare=importlib.util.module_from_spec(spec);spec.loader.exec_module(prepare)

def test_upload_candidates_exclude_real_env_credentials_builds_and_screenshots():
 for name in ['backend/.env','frontend/.env.local','.env.production','frontend/node_modules/a.js','backend/.venv/a.py','frontend/dist/index.html','backend/logs/ai_failures.jsonl','backend/private.key','frontend/screenshot.png','.claude/settings.local.json','docs/capture.png']:
  assert not prepare.candidate(name)
 for name in ['backend/.env.example','frontend/.env.example','frontend/src/App.tsx','frontend/public/favicon.svg','frontend/package-lock.json','supabase/migrations/20261103_asa26.sql','render.yaml','.gitignore','CLAUDE.md','mobile/CLAUDE.md','docs/README.md','docs/records/ASA85-validation.md','scripts/check.mjs','.claude/launch.json']:
  assert prepare.candidate(name)

def test_secret_detection_reports_rules_without_values():
 secret='sk-proj-'+'x'*30
 rules=prepare.scan(('test='+secret).encode(),[secret])
 assert 'openai_key' in rules and 'known_local_secret' in rules
 assert secret not in json.dumps(rules)

def test_service_jwt_is_secret_but_anon_jwt_is_public():
 def token(role):
  encode=lambda value:base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
  return (encode({'alg':'HS256'})+'.'+encode({'role':role})+'.signature').encode()
 assert 'service_role_jwt' in prepare.scan(token('service_role'),[])
 assert prepare.scan(token('anon'),[])==[]

def test_cannot_inspect_existing_history_stops_upload(tmp_path,monkeypatch):
 (tmp_path/'.git').mkdir()
 monkeypatch.setattr(prepare,'git_binary',lambda:None)
 result,findings=prepare.audit_git(tmp_path,[])
 assert result['status']=='git_unavailable'
 assert findings[0]['rule']=='cannot_inspect_history'

def test_env_examples_contain_names_only():
 root=Path(__file__).resolve().parents[2]
 for path in [root/'backend/.env.example',root/'frontend/.env.example']:
  for line in path.read_text(encoding='utf-8').splitlines():
   if line.strip() and not line.startswith('#'):
    key,value=line.split('=',1)
    assert key and value==''
