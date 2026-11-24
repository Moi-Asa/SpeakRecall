export type AppleLoginButtonProps={disabled:boolean;onPress:(task:()=>Promise<void>)=>void};
/** Web and non-iOS: Sign in with Apple uses the native iOS sheet only. */
export function AppleLoginButton(_props:AppleLoginButtonProps){return null}
