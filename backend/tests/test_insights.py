from app.insights import optional_insight
from app.phrases import ExpressionOption,GeneratedMaterials
import pytest

VALID={"keyExpression":"end up + -ing","coreImage":"最終的な結果を表します。","usageNote":"予想と違う結末にも使えます。"}
@pytest.mark.parametrize("bad",[None,{},"invalid",{**VALID,"coreImage":"長"*101},{**VALID,"example":42}])
def test_bad_optional_insight_does_not_reject_english(bad):
    value=ExpressionOption(english="I ended up staying.",explanation="結果",insight=bad)
    assert value.english=="I ended up staying."
    assert value.insight is None

def test_insight_can_be_saved_but_is_not_requested_again_in_material_generation():
    assert optional_insight(VALID).keyExpression=="end up + -ing"
    assert optional_insight({**VALID,"english":"No way!"},saved=True).english=="No way!"
    assert "expressionInsight" not in GeneratedMaterials.model_json_schema()["properties"]
