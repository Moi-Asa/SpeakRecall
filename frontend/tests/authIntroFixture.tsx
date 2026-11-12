import {createRoot} from 'react-dom/client'
import AuthScreen from '../src/AuthScreen'
import LanguagePicker from '../src/LanguagePicker'
import '../src/index.css'
import '../src/App.css'
window.fetch=async()=>{throw Error('Network prohibited in auth introduction fixture')}
export function Fixture(){return <div className="app"><header className="header">SpeakRecall</header><main className="main">{!new URLSearchParams(location.search).has('embedded')&&<LanguagePicker/>}<AuthScreen/></main></div>}
createRoot(document.getElementById('root')!).render(<Fixture/>)
