'use client'
import {useState} from 'react'
export default function Invite(){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 return <form onSubmit={async e=>{
 e.preventDefault()
 const code=new FormData(e.currentTarget).get('code')
 setBusy(true);setError('')
 try{
 const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json','X-EF':'1'},body:JSON.stringify({code})})
 if(r.ok){location.replace('/');return}
 setError(r.status===429?'15 dakika sonra yeniden dene.':r.status===403?'Davet kodu hatalı.':r.status===401?'Oturum sona erdi. Tekrar giriş yap.':'Bağlantı kurulamadı.')
 }catch{setError('Bağlantını kontrol et.')}finally{setBusy(false)}
 }}>
 <label>Davet kodu<input name="code" type="password" required maxLength={128} autoComplete="off" /></label>
 {error&&<p role="alert">{error}</p>}
 <button className="primary" disabled={busy}>{busy?'Kontrol ediliyor…':'Hesabımı etkinleştir'}</button></form>
}
