import {createRoot} from 'react-dom/client'
import VoiceFeedback from '../src/VoiceFeedback'
import {voiceGradeColor,type VoiceAssessment} from '../../shared/voice'
import '../src/index.css'
import '../src/App.css'
const examples:[string,string,VoiceAssessment][]=[
 ['結局バスに乗った','I took the bus in the end.',{meaning:'correct',grammar:'correct',target:'missing',confidence:'high',label:'Good',recommended_rating:'not_yet',feedback:'最終的にバスに乗った、と結果を伝える言い方です。',nuance:'最終的にバスに乗った、と結果を伝える言い方です。'}],
 ['以前は働いていなかった','I used to work.',{meaning:'incorrect',grammar:'correct',target:'used',confidence:'high',label:'Bad',recommended_rating:'not_yet',feedback:'肯定になっています。否定形にしましょう。',mistake:'働いていた、という肯定の意味です。',improvement:"否定形の「didn't use to work」にしましょう。"}],
]
export function Fixture(){return <div className="app"><main className="main"><h1>音声評価の表示確認</h1><p className="form-note">検証用サンプル · API通信なし</p>{examples.map(([prompt,answer,result])=><section key={answer} className="phrase-source"><p className="question-label">問題</p><h2>{prompt}</h2><p lang="en">{answer}</p><h3 style={{color:voiceGradeColor(result.label)}}>{result.label}</h3><VoiceFeedback result={result}/></section>)}</main></div>}
createRoot(document.getElementById('root')!).render(<Fixture/>)
