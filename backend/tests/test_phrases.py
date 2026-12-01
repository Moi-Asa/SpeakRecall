import json

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import Settings
from app.main import create_app
from app.phrases import UsageLimiter
from openai import AsyncOpenAI

SUGGESTION = {"english": "Could you say that again, please?", "explanation": "丁寧に聞き直す表現です。", "target_structure": "Could you …, please?", "sentence_practice": {"prompt":"もう一度言うようお願いしましょう。","reference":"Could you say that again, please?"}, "conversation_practice":{"context":"駅で時刻を聞き直します。","partner":"The train leaves at six.","prompt":"時刻をもう一度教えてもらいましょう。","reference":"Could you repeat the time, please?"}}

SUGGESTION["variations"] = [
    {"prompt":"もう少しゆっくり話してもらえますか？","reference":"Could you speak more slowly, please?","structure":SUGGESTION["target_structure"]},
    {"prompt":"それを書いてもらえますか？","reference":"Could you write that down, please?","structure":SUGGESTION["target_structure"]},
    {"prompt":"その単語を説明してもらえますか？","reference":"Could you explain that word, please?","structure":SUGGESTION["target_structure"]},
]

SUGGESTION['variations'] += [
    {'prompt':'窓を開けてもらいましょう。','reference':'Could you open the window, please?','structure':SUGGESTION['target_structure']},
    {'prompt':'ドアを閉めてもらいましょう。','reference':'Could you close the door, please?','structure':SUGGESTION['target_structure']},
]
SUGGESTION['conversations'] = [dict(SUGGESTION['conversation_practice']),
    {'context':'ホテルで受付に道を尋ねます。','partner':'How can I help you?','prompt':'駅への道を教えてもらいましょう。','reference':'Could you show me the way to the station, please?'}]

SUGGESTION['practice_type'] = 'pattern'
SUGGESTION['target_forms'] = ['could you']


def client_for(monkeypatch, handler, **options):
    original = httpx.AsyncClient
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr("app.phrases.AsyncOpenAI", lambda **kwargs: AsyncOpenAI(http_client=original(transport=transport), **kwargs))
    # Historical response fixtures exercise the legacy provider contract; compact tests opt in explicitly.
    options.setdefault("ai_compact_materials",False)
    options.setdefault("quick_suggestions",False)
    settings = Settings(allow_local_ai=True, _env_file=None, openai_api_key=SecretStr("test-server-secret"), **options)
    return TestClient(create_app(settings))


def completed(value=SUGGESTION):
    import copy
    value = copy.deepcopy(value)
    if 'conversations' in value: value['conversations'][0] = dict(value['conversation_practice'])
    if value.get('practiceType',value.get('practice_type')) in ('reaction','fixed_phrase') and 'conversations' in value:
        for item in value['conversations'][1:]: item['reference'] = value['english']
    if 'variations' in value:
        reaction=value.get('practiceType',value.get('practice_type')) in ('reaction','fixed_phrase')
        for category,items in [('application',value['variations']),('conversation',value.get('conversations',[]))]:
            for item in items:
                item.setdefault('category',category)
                item.setdefault('grammar',{'tense_time':'not_applicable' if reaction else 'present' if item['reference'].startswith('Could') else 'past','aspect':'not_applicable' if reaction else 'simple','polarity':'affirmative','sentence_type':'other' if reaction else 'question' if item['reference'].startswith('Could') else 'statement','structures':[],'primary_skill':None})
        if value.get('conversations'):value['conversation_practice']=copy.deepcopy(value['conversations'][0])
    if 'sentence_practice' in value and 'classification' not in value:
        kind = value.get('practiceType', value.get('practice_type', 'pattern'))
        value['classification'] = {'reason':'学習対象に対応する分類です。', 'learning_focus':{'reaction':'fixed_response','fixed_phrase':'fixed_response','pattern':'productive_structure','vocabulary':'lexical_item'}[kind], 'replaceable_part':'動詞句' if kind == 'pattern' else ''}
    return httpx.Response(200, json={"id":"resp_test","object":"response","created_at":0,"model":"gpt-4o-mini","status": "completed", "output": [{"id":"msg_test","role":"assistant","status":"completed","type": "message", "content": [{"type": "output_text", "text": json.dumps(value)}]}]})


def test_success_and_server_only_credentials(monkeypatch):
    def handler(request):
        assert request.url == "https://api.openai.com/v1/responses"
        assert request.headers["authorization"] == "Bearer test-server-secret"
        body = json.loads(request.content)
        assert body["store"] is False
        assert body["text"]["format"]["strict"] is True
        assert json.loads(body["input"]) == {"japanese": "もう一度言ってもらえますか？", "context": "英会話"}
        return completed()
    client = client_for(monkeypatch, handler)
    response = client.post("/api/v1/phrases/generate", json={"japanese": " もう一度言ってもらえますか？ ", "context": "英会話"}, headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 200
    def legacy_fields(value):
        if isinstance(value,list):return [legacy_fields(item) for item in value]
        if isinstance(value,dict):return {key:legacy_fields(item) for key,item in value.items() if key not in ('question_id','category','grammar','practiceMethods')}
        return value
    assert legacy_fields(response.json()) == SUGGESTION
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "test-server-secret" not in response.text
    preflight = client.options("/api/v1/phrases/generate", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"})
    assert preflight.status_code == 200


@pytest.mark.parametrize("payload", [{"japanese":"   "}, {"japanese":"a"*1001}, {"japanese":"こんにちは", "context":"a"*2001}, {"japanese":"こんにちは", "api_key":"not-allowed"}])
def test_invalid_inputs(payload):
    client = TestClient(create_app(Settings(allow_local_ai=True, _env_file=None)))
    assert client.post("/api/v1/phrases/generate", json=payload).status_code == 422


def test_missing_key():
    client = TestClient(create_app(Settings(allow_local_ai=True, _env_file=None, openai_api_key=SecretStr(""))))
    response = client.post("/api/v1/phrases/generate", json={"japanese":"こんにちは"})
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "ai_not_configured"


@pytest.mark.parametrize("provider_response", [completed({"english":"missing fields"}), completed({**SUGGESTION,"english":" "}), httpx.Response(200,json={"status":"incomplete"})])
def test_invalid_provider_output_is_safe(monkeypatch, provider_response):
    client = client_for(monkeypatch, lambda request: provider_response)
    response = client.post("/api/v1/phrases/generate", json={"japanese":"こんにちは"})
    assert response.status_code == 502
    assert response.json()["detail"]["code"] in ("generation_failed", "invalid_materials")
    assert "test-server-secret" not in response.text


def test_provider_outage_is_reported_separately(monkeypatch):
    client = client_for(monkeypatch, lambda request: httpx.Response(500,text="test-server-secret"))
    response = client.post("/api/v1/phrases/generate", json={"japanese":"こんにちは"})
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "provider_unavailable"
    assert "test-server-secret" not in response.text


def test_timeout(monkeypatch):
    def handler(request):
        raise httpx.ReadTimeout("secret internal error", request=request)
    response = client_for(monkeypatch, handler).post("/api/v1/phrases/generate", json={"japanese":"こんにちは"})
    assert response.status_code == 504
    assert response.json()["detail"]["code"] == "generation_timeout"


def test_refusal(monkeypatch):
    client = client_for(monkeypatch, lambda request: httpx.Response(200,json={"id":"resp_test","object":"response","created_at":0,"model":"gpt-4o-mini","status":"completed","output":[{"id":"msg_test","role":"assistant","status":"completed","type":"message","content":[{"type":"refusal","refusal":"no"}]}]}))
    assert client.post("/api/v1/phrases/generate",json={"japanese":"こんにちは"}).status_code == 422


def test_limits_before_provider_call(monkeypatch):
    calls = []
    def handler(request):
        calls.append(request)
        return completed()
    client = client_for(monkeypatch, handler, ai_requests_per_hour=1)
    assert client.post("/api/v1/phrases/generate",json={"japanese":"こんにちは"}).status_code == 200
    assert client.post("/api/v1/phrases/generate",json={"japanese":"こんにちは"}).status_code == 429
    assert len(calls) == 1


def test_window_expires():
    limiter = UsageLimiter(1, window=10)
    limiter.reserve(now=0)
    with pytest.raises(HTTPException):
        limiter.reserve(now=9)
    limiter.reserve(now=10)


def test_provider_rate_limit(monkeypatch):
    client = client_for(monkeypatch, lambda request: httpx.Response(429))
    response = client.post("/api/v1/phrases/generate",json={"japanese":"こんにちは"})
    assert response.status_code == 429
    assert response.json()["detail"]["code"] == "provider_busy"


# 認証エラーや利用枠エラーでも内部情報を返さないことを確認します。
@pytest.mark.parametrize("status,code,expected_status,expected_code", [(401,"invalid_api_key",503,"ai_not_configured"),(429,"insufficient_quota",429,"provider_quota")])
def test_authentication_and_quota_errors(monkeypatch, status, code, expected_status, expected_code):
    client = client_for(monkeypatch, lambda request: httpx.Response(status,json={"error":{"message":"test-server-secret","type":"error","code":code}}))
    response = client.post("/api/v1/phrases/generate",json={"japanese":"こんにちは"})
    assert response.status_code == expected_status
    assert response.json()["detail"]["code"] == expected_code
    assert "test-server-secret" not in response.text


@pytest.mark.parametrize("kind", ["missing", "two", "duplicate", "wrong_structure", "same_original"])
def test_variations_schema_rejects_invalid_material(monkeypatch, kind):
    import copy
    value = copy.deepcopy(SUGGESTION)
    if kind == "missing":
        value.pop("variations")
    elif kind == "two":
        value["variations"] = value["variations"][:2]
    elif kind == "duplicate":
        value["variations"][1] = value["variations"][0]
    elif kind == "wrong_structure":
        value["variations"][0]["structure"] = "I wish …"
    else:
        value["variations"][0]["reference"] = value["english"]
    client = client_for(monkeypatch, lambda request: completed(value))
    assert client.post("/api/v1/phrases/generate",json={"japanese":"こんにちは"}).status_code == 502

@pytest.mark.parametrize("kind", ["original_japanese", "punctuation_duplicate"])
def test_normalized_duplicate_prompts_are_rejected(monkeypatch, kind):
    import copy
    value = copy.deepcopy(SUGGESTION)
    if kind == "original_japanese":
        value["variations"][0]["prompt"] = "こんにちは。"
    else:
        value["variations"][1]["prompt"] = value["variations"][0]["prompt"] + "。"
    client = client_for(monkeypatch, lambda request: completed(value))
    response = client.post("/api/v1/phrases/generate",json={"japanese":"こんにちは"})
    assert response.status_code == 502

def test_suggest_returns_options_without_generating_exercises(monkeypatch):
    options = {"main":{"english":"I ended up not going.","explanation":"結果を表します。"},"alternatives":[{"english":"In the end, I did not go.","explanation":"最終的な結論を強調します。"}]}
    def handler(request):
        body = json.loads(request.content)
        assert "english" not in json.loads(body["input"])
        assert "Generate NO exercises" in body["instructions"]
        assert "variations" not in body["text"]["format"]["schema"].get("properties",{})
        return completed(options)
    response = client_for(monkeypatch,handler).post("/api/v1/phrases/suggest",json={"japanese":"結局行かなかった"})
    assert response.status_code == 200
    assert response.json() == options


def test_materials_uses_exact_confirmed_expression(monkeypatch):
    def handler(request):
        body=json.loads(request.content)
        assert json.loads(body["input"])["english"] == SUGGESTION["english"]
        assert "preserve confirmed english character for character" in body["instructions"]
        return completed()
    response=client_for(monkeypatch,handler).post("/api/v1/phrases/materials",json={"japanese":"聞き直したい", "english":SUGGESTION["english"]})
    assert response.status_code == 200
    assert response.json()["english"] == SUGGESTION["english"]


def test_materials_rejects_silent_replacement(monkeypatch):
    response=client_for(monkeypatch,lambda request:completed()).post("/api/v1/phrases/materials",json={"japanese":"聞き直したい", "english":"Say it again, please."})
    assert response.status_code == 502


@pytest.mark.parametrize("practice_type",["reaction","fixed_phrase"])
def test_situational_practice_allows_same_expression_in_distinct_contexts(monkeypatch,practice_type):
    import copy
    result=copy.deepcopy(SUGGESTION)
    result.update(english="That makes sense.",target_structure="That makes sense.",practice_type=practice_type)
    result["sentence_practice"]["reference"] = result["english"]
    result["conversation_practice"]["reference"] = result["english"]
    for index,item in enumerate(result["variations"]):
        item.update(prompt=f"相手の説明を理解した場面{index+1}で返答しましょう。",reference="That makes sense.",structure="That makes sense.")
    response=client_for(monkeypatch,lambda request:completed(result)).post("/api/v1/phrases/materials" if practice_type == "reaction" else "/api/v1/phrases/generate",json={"japanese":"なるほど", **({"english":"That makes sense."} if practice_type == "reaction" else {})})
    assert response.status_code == 200
    assert len(response.json()["variations"]) == 5
    assert response.json()["practiceType" if practice_type == "reaction" else "practice_type"] == practice_type


def test_suggestions_reject_more_than_three_alternatives(monkeypatch):
    options={"main":{"english":"Main.","explanation":"説明"},"alternatives":[{"english":f"Option {i}.","explanation":"説明"} for i in range(4)]}
    response=client_for(monkeypatch,lambda request:completed(options)).post("/api/v1/phrases/suggest",json={"japanese":"例"})
    assert response.status_code == 502



@pytest.mark.parametrize("practice_type", ["reaction", "fixed_phrase"])
@pytest.mark.parametrize("location", ["sentence", "variation", "conversation"])
def test_reaction_cannot_drift_into_a_question(monkeypatch, practice_type, location):
    import copy
    value=copy.deepcopy(SUGGESTION)
    value.update(english="No way!!",practice_type=practice_type,target_structure="No way!!",target_forms=[])
    value["sentence_practice"]["reference"]="No way!!"
    value["conversation_practice"]["reference"]="No way!!"
    for item in value["variations"]:
        item.update(reference="No way!!",structure="No way!!")
    if location == "sentence": value["sentence_practice"]["reference"]="Did you hear what happened?"
    elif location == "variation": value["variations"][1]["reference"]="Did you hear what happened?"
    else: value["conversation_practice"]["reference"]="Did you hear what happened?"
    response=client_for(monkeypatch,lambda request:completed(value)).post("/api/v1/phrases/materials",json={"japanese":"信じられない", "english":"No way!!"})
    assert response.status_code == 502
    assert response.json()["detail"]["code"] == "invalid_materials"


@pytest.mark.parametrize("practice_type", ["pattern", "vocabulary"])
def test_all_answers_must_contain_declared_target(monkeypatch, practice_type):
    import copy
    value=copy.deepcopy(SUGGESTION)
    value["practice_type"]=practice_type
    value["conversation_practice"]["reference"]="What happened yesterday?"
    response=client_for(monkeypatch,lambda request:completed(value)).post("/api/v1/phrases/materials",json={"japanese":"聞き直す", "english":value["english"]})
    assert response.status_code == 502
    assert response.json()["detail"]["code"] == "invalid_materials"


def test_missing_anchor_metadata_is_rejected_for_new_materials(monkeypatch):
    import copy
    value=copy.deepcopy(SUGGESTION)
    value["target_forms"]=[]
    response=client_for(monkeypatch,lambda request:completed(value)).post("/api/v1/phrases/materials",json={"japanese":"聞き直す", "english":value["english"]})
    assert response.status_code == 502
    assert response.json()["detail"]["code"] == "invalid_materials"


def test_partner_line_cannot_be_the_reference(monkeypatch):
    import copy
    value=copy.deepcopy(SUGGESTION)
    value["conversation_practice"]["partner"]=value["conversation_practice"]["reference"]
    response=client_for(monkeypatch,lambda request:completed(value)).post("/api/v1/phrases/materials",json={"japanese":"聞き直す", "english":value["english"]})
    assert response.status_code == 502


def test_new_materials_has_three_classifications_and_canonical_field_names(monkeypatch):
    response=client_for(monkeypatch,lambda request:completed()).post("/api/v1/phrases/materials",json={"japanese":"聞き直す", "english":SUGGESTION["english"]})
    assert response.status_code == 200
    data=response.json()
    assert data["practiceType"] == "pattern"
    assert data["targetExpression"] == SUGGESTION["target_structure"]
    assert "practice_type" not in data
    assert "target_structure" not in data
    from app.phrases import ConfirmedMaterials
    assert ConfirmedMaterials.model_json_schema()["properties"]["practiceType"]["enum"] == ["reaction","pattern","vocabulary"]


def test_vocabulary_keeps_target_chunk_in_different_answers(monkeypatch):
    result={"english":"We ran out of milk.","explanation":"在庫がなくなる表現です。","practiceType":"vocabulary","targetExpression":"run out of","target_forms":["run out of","ran out of"],"sentence_practice":{"prompt":"コーヒーを切らしたと言いましょう。","reference":"We ran out of coffee."},"variations":[{"prompt":"時間がなくなった","reference":"We ran out of time.","structure":"run out of"},{"prompt":"電池がなくなった","reference":"I ran out of batteries.","structure":"run out of"},{"prompt":"紙がなくなった","reference":"They ran out of paper.","structure":"run out of"}],"conversation_practice":{"context":"料理中に相談する","partner":"Can we bake a cake?","prompt":"小麦粉が切れたと伝えましょう。","reference":"We ran out of flour."}}
    result['variations'] += [{'prompt':'お金がなくなった','reference':'We ran out of money.','structure':'run out of'},{'prompt':'砂糖がなくなった','reference':'We ran out of sugar.','structure':'run out of'}]
    result['conversations']=[dict(result['conversation_practice']),{'context':'買い物の前に相談する','partner':'Do we need anything else?','prompt':'塩が切れたと伝える','reference':'We ran out of salt.'}]
    response=client_for(monkeypatch,lambda request:completed(result)).post("/api/v1/phrases/materials",json={"japanese":"牛乳が切れた", "english":result["english"]})
    assert response.status_code == 200
    assert response.json()["practiceType"] == "vocabulary"



def classification_fixture(english, kind):
    import copy
    value = copy.deepcopy(SUGGESTION)
    structure = 'end up + -ing' if kind == 'pattern' else english
    value.update(english=english, practice_type=kind, target_structure=structure,
                 target_forms=['end up', 'ended up', 'ends up', 'ending up'] if kind == 'pattern' else [])
    value['sentence_practice']['reference'] = english
    value['conversation_practice']['reference'] = 'She ended up taking the train.' if kind == 'pattern' else english
    for item, reference in zip(value['variations'], ['I ended up buying it.', 'I ended up staying home.', 'I ended up changing my mind.', 'I ended up walking.', 'I ended up swimming.']):
        item.update(reference=reference if kind == 'pattern' else english, structure=structure)
    value['conversations'][1]['reference'] = 'He ended up leaving.' if kind == 'pattern' else english
    return value


@pytest.mark.parametrize('english,kind,expected', [
    ('I ended up not going.', 'pattern', 200),
    ('I ended up not going.', 'reaction', 502),
    ('No way!!', 'reaction', 200),
    ('That makes sense.', 'reaction', 200),
])
def test_classification_regressions(monkeypatch, english, kind, expected):
    value = classification_fixture(english, kind)
    def handler(request):
        instructions = json.loads(request.content)['instructions']
        assert 'NEVER dictate exercise methods' in instructions
        assert 'No fixed quotas' in instructions
        return completed(value)
    response = client_for(monkeypatch, handler).post('/api/v1/phrases/materials', json={'japanese':'結局行かなかった' if 'ended up' in english else '信じられない', 'english':english})
    assert response.status_code == expected
    if expected == 200:
        assert response.json()['practiceType'] == kind
        assert 'classification' not in response.json()
    else:
        assert response.json()['detail']['code'] == 'invalid_materials'


@pytest.mark.parametrize('evidence', [
    None,
    {'reason':'短い返答だから', 'learning_focus':'fixed_response', 'replaceable_part':''},
    {'reason':'構文を学ぶ', 'learning_focus':'productive_structure', 'replaceable_part':''},
])
def test_missing_or_inconsistent_classification_is_rejected(monkeypatch, evidence):
    value = classification_fixture('I ended up not going.', 'pattern')
    value['classification'] = evidence
    response = client_for(monkeypatch, lambda request:completed(value)).post('/api/v1/phrases/materials', json={'japanese':'結局行かなかった', 'english':value['english']})
    assert response.status_code == 502
    assert response.json()['detail']['code'] == 'invalid_materials'


@pytest.mark.parametrize('field,limit', [('context',80), ('prompt',100), ('partner',200)])
def test_overlong_conversation_is_rejected(monkeypatch, field, limit):
    value = classification_fixture('No way!', 'reaction')
    value['conversation_practice'][field] = 'あ' * (limit + 1)
    response = client_for(monkeypatch, lambda request:completed(value)).post('/api/v1/phrases/materials', json={'japanese':'まさか', 'english':value['english']})
    assert response.status_code == 502
    assert response.json()['detail']['code'] == 'invalid_materials'


def test_short_scene_is_preserved(monkeypatch):
    value = classification_fixture('No way!', 'reaction')
    value['conversation_practice']['context'] = '友達から、宝くじが当たったと聞きました。'
    response = client_for(monkeypatch, lambda request:completed(value)).post('/api/v1/phrases/materials', json={'japanese':'まさか', 'english':value['english']})
    assert response.status_code == 200
    assert response.json()['conversation_practice']['context'] == value['conversation_practice']['context']


def test_generation_schema_requires_evidence_and_limits_scene():
    from app.phrases import GeneratedMaterials
    schema = GeneratedMaterials.model_json_schema()
    assert 'classification' not in schema['properties']
    assert 'practiceMethods' in schema['$defs']['GeneratedVariation']['properties']
    assert schema['$defs']['GeneratedConversation']['properties']['context']['maxLength'] == 80


def test_invalid_materials_returns_safe_specific_reason(monkeypatch):
    value = classification_fixture('I ended up not going.', 'pattern')
    value['classification'] = {'reason':'test-server-secret', 'learning_focus':'fixed_response', 'replaceable_part':''}
    response = client_for(monkeypatch, lambda request:completed(value)).post('/api/v1/phrases/materials', json={'japanese':'結局行かなかった', 'english':value['english']})
    assert response.json()['detail']['reason'] == 'classification_mismatch'
    assert 'test-server-secret' not in response.text


def test_classification_proposal_does_not_generate_exercises(monkeypatch):
    result={'practiceType':'pattern','targetExpression':'I believe + clause','replaceablePart':'信じている内容の節','explanation':'後ろの内容を入れ替えられる型です。','example':'I believe it was Monday.'}
    def handler(request):
        body=json.loads(request.content)
        assert 'without generating exercises' in body['instructions']
        return completed(result)
    response=client_for(monkeypatch,handler).post('/api/v1/phrases/classify',json={'japanese':'だった気がする','english':'I believe it was...'})
    assert response.status_code==200
    assert response.json()==result


@pytest.mark.parametrize('mismatch',['type','target',None])
def test_materials_honor_confirmed_learning_choice(monkeypatch,mismatch):
    value=classification_fixture('I ended up not going.','pattern' if mismatch!='type' else 'reaction')
    choice={'practiceType':'pattern','targetExpression':'end up + -ing','replaceablePart':'動名詞句'}
    if mismatch=='target':choice['targetExpression']='end up + gerund'
    def handler(request):
        body=json.loads(request.content)
        assert json.loads(body['input'])['learning_choice']==choice
        assert 'Copy user learning_choice.practiceType' in body['instructions']
        return completed(value)
    response=client_for(monkeypatch,handler).post('/api/v1/phrases/materials',json={'japanese':'結局行かなかった','english':value['english'],'learning_choice':choice})
    assert response.status_code==(502 if mismatch else 200)
    if mismatch:assert response.json()['detail']['reason']=='classification_mismatch'
    else:assert response.json()['practiceType']=='pattern'


def test_user_can_choose_fixed_response_without_default_reclassification(monkeypatch):
    value=classification_fixture('I ended up not going.','reaction')
    response=client_for(monkeypatch,lambda request:completed(value)).post('/api/v1/phrases/materials',json={'japanese':'結局行かなかった','english':value['english'],'learning_choice':{'practiceType':'reaction','targetExpression':value['english'],'replaceablePart':''}})
    assert response.status_code==200
    assert response.json()['practiceType']=='reaction'


@pytest.mark.parametrize('kind,expected,paths',[
 ('prompt','duplicate_prompts',['variations.0.prompt','variations.1.prompt']),
 ('reference','duplicate_references',['variations.0.reference','variations.1.reference']),
 ('original','original_reused',['variations.0.reference']),
])
def test_duplicate_diagnostics_identify_exact_fields_without_text(monkeypatch,kind,expected,paths):
    value=classification_fixture('I ended up not going.','pattern')
    if kind=='prompt':value['variations'][1]['prompt']=value['variations'][0]['prompt']
    elif kind=='reference':value['variations'][1]['reference']=value['variations'][0]['reference']
    else:value['variations'][0]['reference']=value['english']
    response=client_for(monkeypatch,lambda request:completed(value)).post('/api/v1/phrases/materials',json={'japanese':'結局行かなかった','english':value['english']})
    assert response.status_code==502
    detail=response.json()['detail']
    assert detail['reason']==expected
    assert [item['path'] for item in detail['issues']]==paths
    assert value['english'] not in response.text

@pytest.mark.parametrize('kind,english,forms,pairs', [
 ('pattern','I ended up not going.',['ended up'],[('結局それを買った','I ended up buying it.'),('結局家にいた','I ended up staying home.'),('結局バスに乗った','I ended up taking the bus.')]),
 ('vocabulary','I was reluctant to go.',['reluctant'],[('彼は帰るのをためらった','He was reluctant to leave.'),('彼女は答えるのをためらった','She was reluctant to answer.'),('私たちは払うのをためらった','We were reluctant to pay.')]),
 ('reaction','No way!',[],[('友達が宝くじに当たった。驚く','No way!'),('友達が優勝した。驚く','No way!'),('友達が有名人に会った。驚く','No way!')]),
])
def test_paired_application_answers_survive_api(monkeypatch,kind,english,forms,pairs):
    import copy
    result=copy.deepcopy(SUGGESTION)
    target={'pattern':'end up + -ing','vocabulary':'reluctant','reaction':'No way!'}[kind]
    result.update(english=english,practice_type=kind,target_structure=target,target_forms=forms)
    result['sentence_practice']={'prompt':'元の表現を言う','reference':english}
    pairs = pairs + ({'pattern':[('結局歩いた','I ended up walking.'),('結局泳いだ','I ended up swimming.')], 'vocabulary':[('私は泳ぐのをためらった','I was reluctant to swim.'),('私は歩くのをためらった','I was reluctant to walk.')], 'reaction':[('友達が宇宙に行った。驚く','No way!'),('友達が金メダルを取った。驚く','No way!')]}[kind])
    result['conversations'][1]['reference'] = pairs[1][1]
    result['variations']=[{'prompt':prompt,'reference':reference,'structure':target} for prompt,reference in pairs]
    result['conversation_practice'].update(prompt=pairs[-1][0],reference=pairs[-1][1])
    def handler(request):
        assert "A reference must fulfill its own prompt" in json.loads(request.content)['instructions']
        return completed(result)
    response=client_for(monkeypatch,handler).post('/api/v1/phrases/materials',json={'japanese':'元の日本語','english':english})
    assert response.status_code==200
    assert [(item['prompt'],item['reference']) for item in response.json()['variations']]==pairs

@pytest.mark.parametrize('damage',['short-variations','missing-conversations','one-conversation','duplicate-context','duplicate-prompt','second-answer-missing-target'])
def test_five_plus_two_rejects_incomplete_or_duplicate_output(monkeypatch,damage):
    import copy
    value=copy.deepcopy(SUGGESTION)
    if damage=='short-variations':value['variations'].pop()
    if damage=='missing-conversations':value.pop('conversations')
    if damage=='one-conversation':value['conversations'].pop()
    if damage=='duplicate-context':value['conversations'][1]['context']=value['conversation_practice']['context']
    if damage=='duplicate-prompt':value['conversations'][1]['prompt']=value['conversation_practice']['prompt']
    if damage=='second-answer-missing-target':value['conversations'][1]['reference']='I do not know.'
    response=client_for(monkeypatch,lambda request:completed(value)).post('/api/v1/phrases/materials',json={'japanese':'聞き直したい','english':value['english']})
    assert response.status_code==502
    assert response.json()['detail']['code']=='invalid_materials'


def test_legacy_three_question_materials_remain_savable():
    import copy
    from app.phrases import ConfirmedMaterials
    value=copy.deepcopy(SUGGESTION)
    value['variations']=value['variations'][:3];value.pop('conversations')
    parsed=ConfirmedMaterials.model_validate(value)
    assert len(parsed.variations)==3
    assert parsed.conversations is None
