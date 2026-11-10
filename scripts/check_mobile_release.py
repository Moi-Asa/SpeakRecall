"""Check the native JS export; secret values are never printed."""
from pathlib import Path
import sys
from prepare_github import known_secrets, scan
root=Path(__file__).resolve().parents[1]
folder=Path(sys.argv[1]) if len(sys.argv)>1 else root/'exports/asa69/ios'
files=[path for path in folder.rglob('*') if path.is_file() and path.suffix in {'.js','.json','.map','.html'}]
if not files:raise SystemExit('FAIL: export the mobile bundle first')
secrets=known_secrets(root)
for path in files:
 content=path.read_bytes()
 if scan(content,secrets):raise SystemExit('FAIL: sensitive material found in '+str(path.relative_to(folder)))
 if b'OPENAI_API_KEY' in content or b'SUPABASE_SERVICE_ROLE_KEY' in content:raise SystemExit('FAIL: server-only config referenced in mobile bundle')
print(f'PASS: {len(files)} mobile export files scanned; no detected server secrets')
