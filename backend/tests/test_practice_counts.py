import copy,json
from pathlib import Path
import pytest
from pydantic import ValidationError
from app.phrases import CurrentGeneratedMaterials,ConfirmedMaterials
CASE=json.loads((Path(__file__).resolve().parents[2]/'scripts/evals/curated_v2.json').read_text(encoding='utf-8'))[0]['materials']
@pytest.mark.parametrize('count',[3,4,5])
def test_new_generation_requires_exactly_five_applications(count):
 value=copy.deepcopy(CASE);value['variations']=value['variations'][:count]
 if count==5:assert len(CurrentGeneratedMaterials.model_validate(value).variations)==5
 else:
  with pytest.raises(ValidationError):CurrentGeneratedMaterials.model_validate(value)
def test_existing_five_application_cards_remain_readable():
 assert len(ConfirmedMaterials.model_validate(CASE).variations)==5
