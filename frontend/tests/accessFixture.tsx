import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import AccessDenied from '../src/AccessDenied'
import '../src/index.css'
import '../src/App.css'
export function Fixture(){
 const [signedIn,setSignedIn]=useState(true),[checks,setChecks]=useState(0)
 return <div className="app"><header className="header">SpeakRecall</header><main className="main"><p className="form-note">ASA-46 モック検証・通信なし</p>{signedIn?<AccessDenied busy={false} onRetry={()=>setChecks(checks+1)} onLogout={()=>setSignedIn(false)}/>:<section><h1 className="small-heading">Google login（モック）</h1><button className="button button-primary" onClick={()=>setSignedIn(true)}>Continue with Google</button></section>}<p className="form-note">{signedIn?'ログイン済み・未許可':'未ログイン'} · 再確認 {checks} 回</p></main></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/> )
