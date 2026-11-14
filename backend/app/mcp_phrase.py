from pydantic import BaseModel, ConfigDict, Field


class Phrase(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    english: str = Field(min_length=1, max_length=2000)
    japanese: str = Field(min_length=1, max_length=1000)
    context: str = Field(default='', max_length=500)
    target_expression: str = Field(default='', max_length=200)
    reason: str = Field(default='', max_length=200)
