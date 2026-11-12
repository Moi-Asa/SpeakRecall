import {uiText as t,useUiLanguage} from "./uiLanguage";
import { ratings } from './practiceModel'
import type { Rating } from './practiceModel'
import {answerTarget,targetGuide,answerGuide} from '../../shared/domain/answerTarget'

type Props = { compact?:boolean; revealed: boolean; reference: string; target?:string; targetForms?:string[]; flexibleTarget?:boolean; rating?: Rating; onReveal: () => void; onRate: (rating: Rating) => void }

export default function SpeakingAnswer({ compact=false,revealed, reference, target,targetForms,flexibleTarget=false,rating, onReveal, onRate }: Props) {
 useUiLanguage();
 const focus=answerTarget(reference,target,targetForms,flexibleTarget)
  return (
    <div className="speaking-answer">
      {!compact&&<p className="speaking-instruction">{t("声に出して言ってみましょう。")}</p>}
      {!revealed ? <button className="button button-primary" onClick={onReveal}>{t("答えを見る")}</button> : (
        <>
          <div className="phrase-source"><h2>{t("模範英文")}</h2><p lang="en">{focus.parts.map((part,index)=>part.target?<strong className="answer-target" key={index}>{part.text}</strong>:part.text)}</p>{focus.label&&<p className="form-note answer-target-label">{t("今回の表現")}: <strong lang="en">{focus.label}</strong></p>}</div>
          <p className="form-note self-rating-guide">{t(focus.label?targetGuide:answerGuide)}</p><fieldset className="rating-group"><legend>{t("どのくらい言えましたか？")}</legend>
            {ratings.map((item) => <button type="button" className="button recall-rating" key={item.value} aria-pressed={rating===item.value} onClick={()=>onRate(item.value)}>{t(item.label)}</button>)}
          </fieldset>
        </>
      )}
    </div>
  )
}
