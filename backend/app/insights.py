from pydantic import BaseModel,ConfigDict,Field,ValidationError
class ExpressionInsight(BaseModel):
    model_config=ConfigDict(str_strip_whitespace=True,extra='forbid')
    keyExpression: str=Field(min_length=1,max_length=80)
    coreImage: str=Field(min_length=1,max_length=100)
    usageNote: str=Field(min_length=1,max_length=100)
    example: str|None=Field(default=None,min_length=1,max_length=160)
class SavedExpressionInsight(ExpressionInsight):
    english: str=Field(min_length=1,max_length=2000)
def optional_insight(value,saved=False):
    if value is None:return None
    try:return (SavedExpressionInsight if saved else ExpressionInsight).model_validate(value)
    except (ValidationError,TypeError,ValueError):return None
