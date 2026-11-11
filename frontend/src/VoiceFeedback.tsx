import {voiceFeedbackDetails,voiceNuance,type VoiceAssessment} from '../../shared/voice'
import {uiText as t,useUiLanguage} from './uiLanguage'
export default function VoiceFeedback({result}:{result:VoiceAssessment}){
 useUiLanguage()
 const details=voiceFeedbackDetails(result)
 const nuance=voiceNuance(result)
 return details?<div className="voice-feedback"><p className="form-note"><strong>{t('違い')}: </strong>{details.mistake}</p><p className="form-note"><strong>{t('改善')}: </strong>{details.improvement}</p></div>:nuance?<p className="form-note"><strong>{t('ニュアンス')}: </strong>{nuance}</p>:<p className="form-note">{t(result.feedback)}</p>
}
