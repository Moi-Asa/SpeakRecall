from typing import Literal
from pydantic import BaseModel,ConfigDict,Field,model_validator
Structure=Literal['passive','conditional','modal','infinitive','gerund','past_participle']
PrimarySkill=Literal['present','past','future_reference','simple','perfect','progressive','perfect_progressive','affirmative','negative','statement','question','other','passive','conditional','modal','infinitive','gerund','past_participle','not_applicable']
class GrammarLabel(BaseModel):
    model_config=ConfigDict(extra='forbid')
    tense_time: Literal['present','past','future_reference','not_applicable']
    aspect: Literal['simple','perfect','progressive','perfect_progressive','not_applicable']
    polarity: Literal['affirmative','negative']
    sentence_type: Literal['statement','question','other']
    structures: list[Structure]=Field(max_length=6)
    primary_skill: PrimarySkill|None
    @model_validator(mode='after')
    def coherent(self):
        if len(set(self.structures))!=len(self.structures):raise ValueError('Duplicate grammar structures')
        if self.primary_skill not in (None,'not_applicable') and self.primary_skill not in {self.tense_time,self.aspect,self.polarity,self.sentence_type,*self.structures}:raise ValueError('Primary skill must match an actual label')
        return self
