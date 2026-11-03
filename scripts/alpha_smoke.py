"""Read-only HTTPS production smoke checks. No AI calls or data changes."""
import argparse
import json
import os
import urllib.request
import urllib.error

p=argparse.ArgumentParser();p.add_argument('--frontend',required=True);p.add_argument('--api',required=True);p.add_argument('--token-env',default='SPEAKRECALL_TEST_TOKEN');args=p.parse_args()
if not all(url.startswith('https://') for url in (args.frontend,args.api)):raise SystemExit('HTTPS URLs are required')
def fetch(url,headers=None):
 try:
  with urllib.request.urlopen(urllib.request.Request(url,headers=headers or {}),timeout=60) as response:return response.status,response.read().decode()
 except urllib.error.HTTPError as error:return error.code,''
assert fetch(args.frontend)[0]==200,'frontend unavailable'
assert fetch(args.api.rstrip('/')+'/api/v1/ready')[0]==200,'backend or private access configuration not ready'
assert fetch(args.api.rstrip('/')+'/api/v1/cards')[0]==401,'anonymous cards access must fail'
assert fetch(args.api.rstrip('/')+'/docs')[0]==404,'production API docs should be disabled'
token=os.getenv(args.token_env)
if token:
 assert fetch(args.api.rstrip('/')+'/api/v1/cards',{'Authorization':'Bearer '+token})[0]==200,'invited account cannot read cards'
 print('PASS: HTTPS frontend, readiness, anonymous denial, invited read and docs checks')
else:print('PASS: public checks; SKIP: invited account check (test token not configured)')
