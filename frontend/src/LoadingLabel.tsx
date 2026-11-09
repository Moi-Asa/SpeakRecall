import type {ReactNode} from 'react'

export default function LoadingLabel({busy,children}:{busy:boolean;children:ReactNode}){
 return <span className="button-label">{busy&&<span className="loading-spinner" aria-hidden="true"/>}{children}</span>
}
