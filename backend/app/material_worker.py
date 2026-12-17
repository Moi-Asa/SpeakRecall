"""Durable Supabase queue consumer. Also run by Render Cron when the web service sleeps."""
import argparse
import asyncio
import logging
import time

from app.cloud import SupabaseGateway
from app.config import Settings
from app.diagnostics import failure_info
from app.phrases import MaterialsRequest, ConfirmedMaterials, generate_materials, ai_metrics
from app.prompts import prompt_for
from app.ai_cost import AiBudgetError, CostGuard, ai_api_key, reserve_text_amount, usage_fields

logger=logging.getLogger('speakrecall.material_worker')

async def process_one(settings:Settings,cloud:SupabaseGateway|None=None)->bool:
    cloud=cloud or SupabaseGateway(settings)
    if not settings.ai_configured:
        return False
    model,effort=settings.ai_route(materials=True)
    version,_=prompt_for('compact_materials' if settings.ai_compact_materials else 'materials')
    job=await cloud.rpc('speakrecall_claim_material',{'p_model':model,'p_prompt':version})
    if not job:return False
    metrics={'calls':0,'input':0,'output':0,'cached':0,'usage_known':False,'model':model,'reasoning_effort':effort,'prompt_version':version}
    context=ai_metrics.set(metrics);started=time.monotonic()
    result=None;error=None;retry=False;failure_details=None;costs=CostGuard(settings,cloud);cost_id=None
    try:
        payload=MaterialsRequest.model_validate({key:value for key,value in job['payload'].items() if key in ('japanese','context','english','learning_choice','prompt_language','paraphrase_level','paraphrase_base','paraphrase_siblings')})
        if payload.prompt_language!='ja':metrics['prompt_version']=prompt_for(('compact_materials' if settings.ai_compact_materials else 'materials')+'_'+payload.prompt_language+(f'@{payload.paraphrase_level}' if payload.prompt_language=='paraphrase' and payload.paraphrase_level else ''))[0]
        # The job owner's plan picks the key and the budget. A full Free budget is not retried by the queue.
        cost_id,_,key=await costs.reserve(user_id=job.get('user_id'),feature='material_worker',model=model,
            amount=reserve_text_amount(settings,model,len(payload.model_dump_json()),3600),request_id=job['lease_token'])
        key_context=ai_api_key.set(key)
        try:generated=await generate_materials(payload,settings)
        finally:ai_api_key.reset(key_context)
        result=ConfirmedMaterials.model_validate(generated.model_dump(by_alias=True))
        insight=job['payload'].get('insight')
        if insight and insight.get('english')==payload.english:
            result=ConfirmedMaterials.model_validate({**result.model_dump(by_alias=True),'expressionInsight':insight})
        result=result.model_dump(mode='json',by_alias=True)
    except asyncio.CancelledError:
        # Lease remains durable. Another process recovers it; never claim success on cancellation.
        raise
    except AiBudgetError as exc:
        error=exc.code;failure_details={'code':exc.code,'reason':'','issues':[]}
        logger.warning('material_budget job=%s code=%s',job['id'],error)
    except Exception as exc:
        info=failure_info(exc);failure_details=info;error=info.get('code') or 'generation_failed'
        retry=error in ('generation_timeout','provider_busy','provider_unavailable','generation_failed')
        logger.warning('material_failed job=%s code=%s',job['id'],error)
    finally:
        ai_metrics.reset(context)
    metrics['failure']=failure_details
    metrics['duration_ms']=round((time.monotonic()-started)*1000)
    # Cost estimate, not an invoice. Unknown usage stays explicitly unknown here and keeps the reservation in the ledger.
    cost=costs.usage_cost(model,metrics)
    metrics['estimated_cost_usd']=None if cost is None else cost/1_000_000
    if cost_id:
        await costs.settle(cost_id,success=error is None,cost=0 if not metrics['calls'] else cost,usage=usage_fields(model,metrics),error=error)
    body={'p_job':job['id'],'p_token':job['lease_token'],'p_result':result,'p_error':error,'p_retry':retry,'p_metrics':metrics}
    # Retry ONLY the fenced database commit, never the provider call.
    for attempt in range(3):
        try:
            await cloud.rpc('speakrecall_finish_material',body)
            return True
        except Exception:
            if attempt==2:raise
            await asyncio.sleep(1+attempt)
    return True

async def run_batch(settings:Settings,limit=10):
    for _ in range(limit):
        if not await process_one(settings):break

async def consume(settings:Settings):
    while True:
        try:
            if await process_one(settings):continue
        except Exception:
            logger.warning('material_queue_unavailable')
        await asyncio.sleep(settings.material_poll_seconds)

async def main():
    parser=argparse.ArgumentParser();parser.add_argument('--once',action='store_true');args=parser.parse_args()
    settings=Settings()
    if not settings.supabase_configured:raise RuntimeError('Supabase worker configuration required')
    if args.once:await run_batch(settings)
    else:await consume(settings)

if __name__=='__main__':asyncio.run(main())
