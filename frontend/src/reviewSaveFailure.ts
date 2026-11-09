// Only bounded status/code diagnostics reach the UI; never echo response bodies.
export function reviewSaveFailure(cause:unknown):{message:string;detail:string}{
 const error=cause as {status?:unknown;code?:unknown;message?:unknown}|null
 const status=typeof error?.status==='number'&&error.status>=400&&error.status<=599?error.status:undefined
 const codes=['practice_update_required','event_conflict','invalid_question','invalid_grammar','invalid_attempts','card_not_found','database_error','sign_in_required','invite_required']
 const code=typeof error?.code==='string'&&codes.includes(error.code)?error.code:undefined
 let message='原因を確認できませんでした。入力を保持したまま保存を再試行してください。'
 if(code==='practice_update_required')message='学習履歴のSQL更新が必要です。管理者に設定を確認してください。'
 else if(status===401)message='ログインの有効期限を確認できません。ログインし直してください。'
 else if(status===403)message='このアカウントの利用権限を確認できません。'
 else if(code==='event_conflict'||status===409)message='保存済みの履歴と今回の中断位置が一致していません。'
 else if(code==='card_not_found'||status===404)message='保存先のフレーズが見つかりません。'
 else if(['invalid_question','invalid_grammar','invalid_attempts'].includes(code??'')||status===422)message='設問・教材と送信した学習履歴の対応を確認できません。'
 else if(status&&status>=500)message='サーバーまたは保存先データベースで処理に失敗しました。'
 else if(cause instanceof TypeError)message='サーバーと通信できませんでした。接続を確認して再試行してください。'
 else if(error?.message==='Conflicting attempt'||error?.message==='Conflicting session')message='端末に保存された履歴と今回の中断位置が一致していません。'
 return {message,detail:[status?`HTTP ${status}`:'',code??''].filter(Boolean).join(' / ')}
}
