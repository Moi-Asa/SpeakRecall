/** True when Apple is one of the ways this account signs in. */
export function usesApple(user:{app_metadata?:{provider?:unknown;providers?:unknown};identities?:{provider?:unknown}[]|null}|null|undefined):boolean{
 const listed=user?.app_metadata?.providers
 return user?.app_metadata?.provider==='apple'||(Array.isArray(listed)&&listed.includes('apple'))||!!user?.identities?.some(item=>item.provider==='apple')
}
/** Provider details stay hidden; only the two cases the user can act on are named. */
export function appleLoginMessage(code:string|undefined):string{
 if(code==='signup_disabled'||code==='user_not_found')return '招待されたメールアドレスを確認できませんでした。Appleの画面で「メールを共有」を選び、招待されたアドレスでログインしてください。'
 return '認証を完了できませんでした。Appleログインをやり直してください。'
}
