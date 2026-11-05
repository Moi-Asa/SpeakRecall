import { ratings } from './practiceModel'
import type { Rating } from './practiceModel'

type Props = { compact?:boolean; revealed: boolean; reference: string; rating?: Rating; onReveal: () => void; onRate: (rating: Rating) => void }

export default function SpeakingAnswer({ compact=false,revealed, reference, rating, onReveal, onRate }: Props) {
  return (
    <div className="speaking-answer">
      {!compact&&<p className="speaking-instruction">Say it out loud.</p>}
      {!revealed ? <button className="button button-primary" onClick={onReveal}>Show answer</button> : (
        <>
          <div className="phrase-source"><h2>模範英文</h2><p lang="en">{reference}</p></div>
          <p className="form-note">模範は一例です。別の自然な言い方もあります。今回は登録した表現を使えたか振り返りましょう。</p><fieldset className="rating-group"><legend>どのくらい言えましたか？</legend>
            {ratings.map((item) => <label className="rating-option" key={item.value}><input type="radio" name="self-rating" value={item.value} checked={rating === item.value} onChange={() => onRate(item.value)} /><span><strong>{item.label}</strong><small>{item.description}</small></span></label>)}
          </fieldset>
        </>
      )}
    </div>
  )
}
