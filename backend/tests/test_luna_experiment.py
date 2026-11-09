import asyncio
import copy
import importlib
import json
from pathlib import Path

import pytest
from app.config import Settings
from app.phrases import CompactGeneratedMaterials,MaterialsRequest
from app.prompts import COMPACT_EXERCISE_GENERATION,prompt_for

@pytest.fixture
def experiment(monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[2]/'scripts'))
    return importlib.import_module('tune_luna_materials')

def test_importing_experiments_does_not_change_production(experiment):
    assert Settings(_env_file=None).ai_route(materials=True)==('gpt-6.1-terra','none')
    assert prompt_for('compact_materials')==('exercise_v15_compact',COMPACT_EXERCISE_GENERATION)
    assert experiment.phrases.prompt_for is experiment.ORIGINAL

def test_example_keeps_valid_negative_and_question_transformations(experiment,monkeypatch):
    from luna_prompt_profiles import EXAMPLE
    from pydantic import Field
    from app.phrases import CompactQuestion,CurrentGeneratedMaterials,GeneratedVariation
    class HistoricalCompact(CompactGeneratedMaterials):
        variations: list[CompactQuestion] = Field(min_length=4,max_length=4)
    class HistoricalMaterials(CurrentGeneratedMaterials):
        variations: list[GeneratedVariation] = Field(min_length=4,max_length=4)
    monkeypatch.setattr('app.phrases.CurrentGeneratedMaterials',HistoricalMaterials)
    material=HistoricalCompact.model_validate(EXAMPLE).expand(MaterialsRequest(japanese='何とか電車に乗れた',english='I managed to catch the train.'))
    assert material.variations[0].reference=="I didn't manage to finish the report."
    assert material.variations[1].reference=='Did you manage to book a table?'
    assert material.variations[0].grammar.polarity=='negative'
    assert material.variations[1].grammar.sentence_type=='question'

def test_prompt_selection_is_task_local_and_restores_baseline(experiment):
    async def one(name):
        profile=experiment.PROFILES[name];token=experiment.ACTIVE.set(profile)
        try:
            await asyncio.sleep(0)
            assert experiment.experimental_prompt('compact_materials')==(profile['version'],profile['prompt'])
            assert experiment.experimental_prompt('suggest')==prompt_for('suggest')
        finally:experiment.ACTIVE.reset(token)
    async def run():await asyncio.gather(one('luna_v1'),one('terra_baseline'))
    asyncio.run(run())
    assert experiment.experimental_prompt('compact_materials')==prompt_for('compact_materials')

@pytest.mark.parametrize('changed',['input','prompt','model','effort','version'])
def test_resume_rejects_incomparable_results_before_paid_calls(experiment,changed):
    profile=experiment.PROFILES['luna_v1'];case={'id':1,'japanese':'合成例','context':'','english':'Example.'}
    row={**case,'profile':'luna_v1','model':profile['model'],'effort':profile['effort'],'prompt_version':profile['version'],'prompt_sha256':experiment.sha(profile['prompt'].encode())}
    experiment.validate_rows([row],{1:case});row=copy.deepcopy(row)
    key={'input':'english','prompt':'prompt_sha256','model':'model','effort':'effort','version':'prompt_version'}[changed]
    row[key]='changed'
    with pytest.raises(ValueError):experiment.validate_rows([row],{1:case})

def test_unknown_usage_is_not_treated_as_free_and_results_are_atomic(experiment,tmp_path):
    assert experiment.reserved_cost([{'cost_usd':.01},{'cost_usd':None}])==.04
    path=tmp_path/'results.json'
    experiment.atomic_json(path,{'preserved':'合成例'})
    assert json.loads(path.read_text(encoding='utf-8'))=={'preserved':'合成例'}
    assert not path.with_suffix('.tmp').exists()
