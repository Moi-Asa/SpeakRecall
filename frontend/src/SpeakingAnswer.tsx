import type {CSSProperties} from 'react'
import {uiText as t,useUiLanguage} from "./uiLanguage";
import type { Rating } from './practiceModel'
import {answerTarget,targetGuide,answerGuide} from '../../shared/domain/answerTarget'
import ReviewRating from './ReviewRating'
import {answerScale} from '../../shared/promptFit.ts'

type Props = { compact?:boolean; showGuide?:boolean; onGood?:()=>void; revealed: boolean; reference: string; target?:string; targetForms?:string[]; flexibleTarget?:boolean; rating?: Rating; onReveal: () => void; onRate: (rating: Rating) => void }

export default function SpeakingAnswer({ showGuide=false,onGood=()=>{},revealed, reference, target,targetForms,flexibleTarget=false, onReveal, onRate }: Props) {
 useUiLanguage();
 const focus=answerTarget(reference,target,targetForms,flexibleTarget)
  return (
    <div className="speaking-answer">
      {!revealed ? <button type="button" className="answer-cover" onClick={onReveal}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>{t("答えを見る")}</button> : (
        <>
          <div className="review-answer"><div aria-live="polite"><h2 className="sr-only">{t("模範英文")}</h2><p lang="en" style={{'--fit':answerScale(reference)} as CSSProperties}>{focus.parts.map((part,index)=>part.target?<strong className="answer-target" key={index}>{part.text}</strong>:part.text)}</p>{focus.label&&<p className="answer-target-label"><span className="sr-only">{t("今回の表現")}: </span><strong lang="en">{focus.label}</strong></p>}</div></div>
          {showGuide&&<p className="form-note self-rating-guide">{t(focus.label?targetGuide:answerGuide)}</p>}
          <ReviewRating onRate={onRate} onGood={onGood}/>
        </>
      )}
    </div>
  )
}
