import Script from 'next/script'
import markup from './markup'
import {getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath} from './chatgpt-auth'
import {membership} from './membership'
import Invite from './Invite'
export const dynamic='force-dynamic'
export default async function Page(){
 const user=await getChatGPTUser()
 const scope=user&&await membership(user.userId)
 if(!scope)return <main className="entry"><article>
 <strong>EF</strong><h1>Raf etiketleri</h1>
 {user?<><p>{user.email}</p><p>İlk girişinde davet kodunu bir kez gir.</p><Invite/><a href={chatGPTSignOutPath()} target="_top">Hesap değiştir</a></>:<>
 <p>Ürünlerini ve etiketlerini yönetmek için giriş yap.</p>
 <a className="primary" href={chatGPTSignInPath('/')} target="_top">ChatGPT ile giriş yap</a>
 <details><summary>Şifremi unuttum</summary><p>Giriş ekranında e-posta adresini gir ve şifre adımında “Şifremi unuttum”u seç. Google, Apple veya Microsoft ile üye olduysan o hesabın şifresini sıfırla.</p>
 <a href={chatGPTSignInPath('/')} target="_top">Giriş ekranına git</a> · <a href="https://help.openai.com/en/articles/4936828" target="_blank" rel="noreferrer">Yardım</a></details></>}
 </article></main>
 return <><div id="workspace" data-scope={scope} dangerouslySetInnerHTML={{__html:markup}}/><Script src="/ef.js?v=11" strategy="afterInteractive"/></>
}
