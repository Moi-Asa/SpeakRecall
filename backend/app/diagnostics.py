"""Bounded, structured diagnostics without learner text or provider error messages."""
import json
import logging
import re
from logging.handlers import RotatingFileHandler
from pathlib import Path

from fastapi import HTTPException
from pydantic import ValidationError

from app.prompts import PROMPT_VERSION
FIELDS = {'exerciseVersion','practiceMethods','classification','reason','learning_focus','replaceable_part','practiceType','practice_type',
          'targetExpression','target_structure','target_forms','english','explanation',
          'replaceablePart','example','learning_choice','sentence_prompt','sentence_practice','conversation_practice','conversations','variations','prompt','reference','context','partner','structure','question_id','category','grammar','tense_time','aspect','polarity','sentence_type','structures','primary_skill'}


def validation_issues(error: ValidationError):
    result=[]
    for item in error.errors(include_input=False,include_url=False)[:20]:
        if item['type'] in ('duplicate_prompts','duplicate_references','original_reused','target_mismatch'):
            paths=(item.get('ctx') or {}).get('paths',[])
            allowed={'english','sentence_practice.reference',*[f'variations.{i}.{field}' for i in range(5) for field in ('prompt','reference')],*[f'conversations.{i}.reference' for i in range(2)]}
            for path in paths:
                if path not in allowed:continue
                entry={'path':path,'type':item['type']}
                qid=((item.get('ctx') or {}).get('question_ids') or {}).get(path)
                if isinstance(qid,str) and re.fullmatch(r'[A-Za-z0-9_-]{1,100}',qid):entry['question_id']=qid
                result.append(entry)
        else:
            result.append({'path':'.'.join(str(part) if isinstance(part,int) or part in FIELDS else '?' for part in item['loc']),'type':item['type']})
    return result[:20]


def failure_info(error: BaseException):
    if isinstance(error,HTTPException) and isinstance(error.detail,dict):
        detail=error.detail
        allowed={'invalid_materials','generation_failed','generation_timeout','generation_refused','provider_quota','provider_busy','provider_unavailable','ai_not_configured','database_error'}
        code=detail.get('code')
        return {'code':code if code in allowed else 'request_failed',
                'reason':detail.get('reason',''), 'issues':detail.get('issues',[])}
    return {'code':'cancelled' if isinstance(error,BaseException) and not isinstance(error,Exception) else 'internal_error','reason':'','issues':[]}


def write_failure(record):
    logger=logging.getLogger('speakrecall.ai_failures')
    if not logger.handlers:
        directory=Path(__file__).resolve().parents[1]/'logs'
        directory.mkdir(exist_ok=True)
        handler=RotatingFileHandler(directory/'ai_failures.jsonl',maxBytes=2_000_000,backupCount=3,encoding='utf-8')
        handler.setFormatter(logging.Formatter('%(message)s'))
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate=False
    logger.info(json.dumps(record,ensure_ascii=False))


def write_generation(record):
    """Only operational metadata; no inputs, answers or provider messages."""
    logger=logging.getLogger('speakrecall.ai_generations')
    if not logger.handlers:
        directory=Path(__file__).resolve().parents[1]/'logs'
        directory.mkdir(exist_ok=True)
        handler=RotatingFileHandler(directory/'ai_generations.jsonl',maxBytes=2_000_000,backupCount=3,encoding='utf-8')
        handler.setFormatter(logging.Formatter('%(message)s'))
        logger.addHandler(handler);logger.setLevel(logging.INFO);logger.propagate=False
    allowed={'operation','model','reasoning_effort','prompt_version','input_tokens','output_tokens','duration_ms','status'}
    logger.info(json.dumps({key:value for key,value in record.items() if key in allowed},ensure_ascii=False))
