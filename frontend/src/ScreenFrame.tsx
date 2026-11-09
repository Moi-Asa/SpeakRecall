import type {ReactNode} from 'react'

// Main actions stay in one view; lengthy details remain accessible without pagination.
export default function ScreenFrame({children,fit=false}:{children:ReactNode;fit?:boolean}){
 return <div className={`screen-pages ${fit?'screen-fit':'screen-static'}`}><div className="screen-viewport"><div className="screen-flow">{children}</div></div></div>
}
