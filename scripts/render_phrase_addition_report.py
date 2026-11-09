"""Render saved synthetic live-test results without additional AI calls."""
from pathlib import Path
import argparse,json,html,sys
ROOT=Path(__file__).resolve().parents[1]
def text(value):return str(value if value is not None else '')
def insight_lines(option):
 i=option.get('insight') or {}
 return [f"- 中心表現：{text(i.get('keyExpression')) or 'なし'}",f"- コアイメージ：{text(i.get('coreImage')) or '生成なし'}",f"- ニュアンス：{text(i.get('usageNote')) or '生成なし'}"]+([f"- 例文：{i['example']}"] if i.get('example') else [])
def build(directory):
 source=json.loads((directory/'results.json').read_text(encoding='utf-8'));cases=source['cases']
 success=sum(c['status']=='succeeded' for c in cases)
 counts={len((c.get('materials') or next((s.get('rejected_output',{}) for s in c['stages'] if s['operation']=='materials'),{})).get('variations',[])) for c in cases}
 application_count=4 if counts=={4} else 5
 flow=f'日本語→英文候補（Luna）→分類（Luna）→応用{application_count}問＋会話2問（Terra）' if any(s['operation']=='classify' for c in cases for s in c['stages']) else f'日本語→英文候補・コアイメージ（Luna）→分類＋応用{application_count}問＋会話2問（Terra）'
 sys.path.insert(0,str(ROOT/'backend'))
 from app.phrases import normalize_form,contains_target
 notes=[]
 for c in cases:
  for stage in c['stages']:
   raw=stage.get('rejected_output')
   if stage['status']=='failed' and raw:
    forms=raw.get('target_forms',[]);normalized=[normalize_form(form) for form in forms]
    missing=[{'part':part,'number':i+1,'english':q.get('reference')} for part,items in [('original',[{'reference':raw.get('english','')}]),('application',raw.get('variations',[])),('conversation',raw.get('conversations',[]))] for i,q in enumerate(items) if not contains_target(q.get('reference',''),normalized)]
    notes.append({'id':c['id'],'allowed_forms':forms,'answers_missing_allowed_form':missing})
 (directory/'diagnostics.json').write_text(json.dumps(notes,ensure_ascii=False,indent=2),encoding='utf-8')
 lines=['# AIフレーズ追加テスト・全30件','',f"結果の記録日時：{source['created_at_jst']}",'',f"完了 {len(cases)}/30件 · AI生成検証成功 {success}件 · 失敗 {len(cases)-success}件",'', f'{flow}の実生成。各件はメイン英訳を採用。実際のカードやSupabaseへは保存していない。再試行による差し替えは行わず、失敗も記録。以下はAIの実出力であり、人による全件の意味的正確性の保証ではない。','', '失敗時に取得できた未採用の生成文も、検証不合格と明記して掲載する。模範英文は自然な別解を排除するものではない。','']
 lines += ['## 30件の英訳一覧','', '| No. | 日本語 | メイン英訳 | 結果 |','|---:|---|---|---|']
 for c in cases:lines += [f"| {c['id']} | {c['japanese']} | {c.get('english','生成なし')} | {'成功' if c['status']=='succeeded' else '失敗'} |"]
 lines += ['','各件のコアイメージ・別候補・応用・会話は以下にすべて掲載。tokensが0またはNoneの失敗は使用量を取得できていない場合があり、無課金という意味ではない。','']
 storage_path=directory/'storage-check.json'
 if storage_path.exists():
  stored=json.loads(storage_path.read_text(encoding='utf-8'))['results'];lines += [f"保存・再読込の検証：成功した生成のうち{len(stored)}件を隔離メモリで検証し、{sum(r['status']=='succeeded' for r in stored)}件成功。実データの保存先には影響なし。",'']
 for c in cases:
  lines += [f"## {c['id']:02d}. {c['japanese']}",'',f"**結果：{'生成検証成功' if c['status']=='succeeded' else '失敗'}** · {c['duration_ms']/1000:.2f}秒",'',f"場面：{c['context']}",'']
  suggestion=c.get('suggestions') or next((s.get('rejected_output',{}) for s in c['stages'] if s['operation']=='suggest'),{})
  main=suggestion.get('main') or {}
  lines += ['### 英訳・コアイメージ','',f"**{text(main.get('english')) or '生成なし'}**",'',f"表現のポイント：{text(main.get('explanation')) or '生成なし'}",'']+insight_lines(main)+['']
  for i,alt in enumerate(suggestion.get('alternatives') or [],1):lines += [f"#### 別候補 {i}：{text(alt.get('english'))}",'',text(alt.get('explanation')),'']+insight_lines(alt)+['']
  classification=c.get('classification') or {}
  if classification:lines += [f"分類：{classification.get('practiceType')} / 学習対象：{classification.get('targetExpression')}",'']
  rejected=next((s.get('rejected_output') for s in c['stages'] if s['operation']=='materials' and s.get('rejected_output')),None)
  material=c.get('materials') or rejected or {}
  if rejected and not c.get('materials'):lines += ['**以下は検証不合格の未採用生成です。実際の教材として保存されていません。**','']
  lines += [f'### 応用問題（{len(material.get("variations",[]))}問）','']
  for i,q in enumerate(material.get('variations') or [],1):lines += [f"{i}. {q.get('prompt','')}",f"   - 模範：{q.get('reference','')}",f"   - 応用方法：{', '.join(q.get('practiceMethods') or []) or 'なし'}"]
  if not material.get('variations'):lines+=['生成なし。下記の失敗理由を参照。']
  lines += ['','### 会話問題（2問）','']
  for i,q in enumerate(material.get('conversations') or [],1):lines += [f"{i}. 場面：{q.get('context','')}",f"   - 相手：{q.get('partner','')}",f"   - あなたの発話指示：{q.get('prompt','')}",f"   - 模範：{q.get('reference','')}",f"   - 応用方法：{', '.join(q.get('practiceMethods') or []) or 'なし'}"]
  if not material.get('conversations'):lines+=['生成なし。下記の失敗理由を参照。']
  lines += ['','### 実行記録','']
  for s in c['stages']:
   lines += [f"- {s['operation']}：{s['status']} / {s.get('model')} / {s['prompt_version']} / {s['duration_ms']/1000:.2f}秒 / tokens {s['input_tokens']}→{s['output_tokens']}"]
   if s['status']=='failed':lines += [f"  - 理由：{s.get('code','unknown')} / {s.get('reason') or '詳細コードなし'}",f"  - 検証箇所：{json.dumps(s.get('issues',[]),ensure_ascii=False)}"]
  if c['status']!='succeeded' and material.get('conversations') and material.get('conversation_practice'):
   first=material['conversations'][0];alias=material['conversation_practice']
   differences=[key for key in set(first)|set(alias) if first.get(key)!=alias.get(key)]
   if differences:lines += ['',f"**会話1問目と互換用フィールドの不一致：{', '.join(sorted(differences))}。同じ内容である必要があるため、保存前に停止しました。**"]
  for note in notes:
   if note['id']==c['id'] and note['answers_missing_allowed_form']:
    lines += ['','**ターゲット照合で止まった箇所（生成文の英語自体が不自然という判定ではありません）**',f"- 許可形：{', '.join(note['allowed_forms'])}"]
    for problem in note['answers_missing_allowed_form']:lines += [f"- {problem['part']} {problem['number']}：{problem['english']}"]
  if c.get('code'):lines += [f"- 失敗種別：{c['code']}"]
  lines += ['','---','']
 md='\n'.join(lines);(directory/'30件_AIフレーズ追加テスト.md').write_text(md,encoding='utf-8')
 # HTML uses escaped text only and no external resources. Each complete phrase remains readable/searchable.
 sections=md.split('\n## ');header=sections.pop(0)
 body=f'<h1>AIフレーズ追加テスト・全30件</h1><p>英訳・コアイメージ・応用{application_count}問・会話2問。ブラウザ検索でも探せます。</p><pre>'+html.escape(header)+'</pre>'
 for section in sections:
  heading,_,content=section.partition('\n')
  body+='<details open><summary>'+html.escape(heading)+'</summary><pre>'+html.escape(content)+'</pre></details>'
 page='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AIフレーズ追加テスト30件</title><style>body{max-width:1000px;margin:24px auto;padding:0 20px;background:#111;color:#eee;font:16px/1.8 system-ui}summary{font-weight:700;cursor:pointer}details{border-top:1px solid #555;padding:20px 0}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}h1{font-size:28px}</style>'+body+'</html>'
 (directory/'30件_AIフレーズ追加テスト.html').write_text(page,encoding='utf-8')
 print(json.dumps({'cases':len(cases),'success':success,'failed':len(cases)-success,'report':str(directory/'30件_AIフレーズ追加テスト.md')},ensure_ascii=False))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--name',default='phrase-addition-30-20261105');args=parser.parse_args();build(ROOT/'exports'/args.name)
