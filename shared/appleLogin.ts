/** Provider details stay hidden; only the two cases the user can act on are named. */
export function appleLoginMessage(code:string|undefined):string{
 if(code==='signup_disabled'||code==='user_not_found')return '招待されたメールアドレスを確認できませんでした。Appleの画面で「メールを共有」を選び、招待されたアドレスでログインしてください。'
 return '認証を完了できませんでした。Appleログインをやり直してください。'
}
