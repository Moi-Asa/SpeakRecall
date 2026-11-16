from app import mcp
from tests.test_mcp import client


def test_domain_proof_is_plain_text_without_authentication(tmp_path,monkeypatch):
    proof=tmp_path/'challenge';proof.write_text('draft-proof-'+'a'*30+'\n',encoding='utf-8')
    monkeypatch.setattr(mcp,'CHALLENGE_FILE',proof)
    response=client().get('/.well-known/openai-apps-challenge')
    assert response.status_code==200
    assert response.text=='draft-proof-'+'a'*30
    assert response.headers['content-type'].startswith('text/plain')
    assert response.headers['cache-control']=='no-store'


def test_missing_or_invalid_proof_does_not_expose_arbitrary_file_contents(tmp_path,monkeypatch):
    proof=tmp_path/'challenge';monkeypatch.setattr(mcp,'CHALLENGE_FILE',proof)
    assert client().get('/.well-known/openai-apps-challenge').status_code==404
    proof.write_text('unrelated file contents with spaces',encoding='utf-8')
    response=client().get('/.well-known/openai-apps-challenge')
    assert response.status_code==404
    assert 'unrelated file contents' not in response.text
