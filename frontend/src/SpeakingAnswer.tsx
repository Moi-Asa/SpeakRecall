import {uiText as t,useUiLanguage} from "./uiLanguage";
import { ratings } from './practiceModel'
import type { Rating } from './practiceModel'

type Props = { compact?:boolean; revealed: boolean; reference: string; rating?: Rating; onReveal: () => void; onRate: (rating: Rating) => void }

export default function SpeakingAnswer({ compact=false,revealed, reference, rating, onReveal, onRate }: Props) {
 useUiLanguage();
  return (
    <div className="speaking-answer">
      {!compact&&<p className="speaking-instruction">Say it out loud.</p>}
      {!revealed ? <button className="button button-primary" onClick={onReveal}>Show answer</button> : (
        <>
          <div className="phrase-source"><h2>{t("模範英文")}</h2><p lang="en">{reference}</p></div>
          {!compact&&<p className="form-note">{t("模範は一例です。登録した表現を使えたか振り返りましょう。")}</p>}<fieldset className="rating-group"><legend>{t("どのくらい言えましたか？")}</legend>
            {ratings.map((item) => <button type="button" className="button recall-rating" key={item.value} aria-pressed={rating===item.value} onClick={()=>onRate(item.value)}>{t(item.label)}</button>)}
          </fieldset>
        </>
      )}
    </div>
  )
}
