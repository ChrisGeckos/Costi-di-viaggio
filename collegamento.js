/* Collega l'app allo script Google personale: indirizzo e chiave restano solo in questo dispositivo. */
window.archivio=(()=>{
const NOME='spese-fiere',mem=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(NOME+'-'+k));v===null?localStorage.removeItem(NOME+'-'+k):localStorage.setItem(NOME+'-'+k,JSON.stringify(v))}catch{return null}};
const URL_OK=/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;
let col=mem('collegamento');if(!col||!URL_OK.test(col.u)||!col.k)col=null;
const casuale=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
const chiaveNuova=()=>{let k=mem('chiave-nuova');if(!k){k=casuale();mem('chiave-nuova',k)}return k};
async function chiama(c,f,a){let r;try{const x=await fetch(c.u,{method:'POST',body:JSON.stringify({k:c.k,f,a}),redirect:'follow',credentials:'omit'});r=await x.json()}catch{throw{code:'unavailable',message:'Google non risponde. Controlla la connessione.'}}
  if(r.errore)throw{code:r.errore==='chiave'?'chiave':'errore',message:r.errore==='chiave'?'Collegamento non valido.':r.errore};return r.ok}
const server=(f,...a)=>chiama(col,f,a);
const md={fromCache:false,hasPendingWrites:false},copia=o=>JSON.parse(JSON.stringify(o)),ascolto=new Set;let D=null,attesa=0;
// modifiche non ancora arrivate a Google: restano nel dispositivo e ripartono alla prossima apertura
const pend=col&&mem('da-inviare')||{};const segna=()=>mem('da-inviare',Object.keys(pend).length?pend:null);
const avvisa=()=>ascolto.forEach(f=>f());
const leggi=()=>server('leggiTutto').then(t=>{if(attesa)return;D=JSON.parse(t);for(const p in pend)pend[p]===null?delete D[p]:D[p]=pend[p];mem('copia',D);avvisa()});
const uno=p=>({id:p.split('/')[1],exists:!!D[p],data:()=>D[p],metadata:md});
const manda=(p,o)=>{pend[p]=o;segna();attesa++;return(o===null?server('eliminaDoc',p):server('scriviDoc',p,JSON.stringify(o))).then(()=>{if(pend[p]===o){delete pend[p];segna()}mem('copia',D)}).finally(()=>attesa--)};
const scrivi=(p,o)=>{o=copia(o);D[p]=o;avvisa();return manda(p,o)};
let primo=null;const parti=()=>primo=primo||leggi().catch(x=>{const c=mem('copia');if(x.code==='unavailable'&&c){D=c;for(const p in pend)pend[p]===null?delete D[p]:D[p]=pend[p];avvisa()}else throw x}).then(()=>{for(const p in pend)manda(p,pend[p]).catch(()=>{})});
const segui=(f,ko)=>{const g=()=>{if(D)f()};ascolto.add(g);if(D)setTimeout(g);else parti().catch(ko);return()=>ascolto.delete(g)};
const db={doc:p=>({get:async()=>uno(p),set:o=>scrivi(p,o),update:o=>scrivi(p,{...D[p],...o}),delete:()=>{delete D[p];avvisa();return manda(p,null)},onSnapshot:(f,ko)=>segui(()=>f(uno(p)),ko)}),
  collection:n=>({onSnapshot:(f,ko)=>segui(()=>f({docs:Object.keys(D).filter(k=>k.startsWith(n+'/')).map(uno),metadata:md}),ko)})};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&D&&!attesa)leggi().catch(()=>{})});
// link per aprire l'app già collegata su un altro dispositivo: #collega-<dati>
let proposta=null;{const m=location.hash.match(/^#collega-([\w-]+)$/);if(m){try{const o=JSON.parse(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')));if(URL_OK.test(o.u)&&/^[0-9a-f]{64}$/.test(o.k))proposta={u:o.u,k:o.k}}catch{}history.replaceState(null,'',location.pathname+location.search);if(proposta&&col&&proposta.u===col.u&&proposta.k===col.k)proposta=null}}
const collega=async c=>{await chiama(c,'leggiTutto',[]);for(const k of['da-inviare','copia'])mem(k,null);mem('collegamento',c);mem('chiave-nuova',null)};
return{collegata:!!col,proposta,db,fogli:(op,input)=>server('foglio',op,input).then(JSON.parse),copiaDrive:()=>server('salvataggioGiornaliero').then(async r=>{await leggi();return r}),
  indirizzoValido:u=>URL_OK.test(u),collega:u=>collega({u,k:chiaveNuova()}),accetta:()=>collega(proposta),scollega:()=>{for(const k of['collegamento','da-inviare','copia'])mem(k,null)},
  inSospeso:()=>Object.keys(pend).length,linkIniziale:v=>mem('link-fiere',v),
  linkDispositivo:()=>location.origin+location.pathname+'#collega-'+btoa(JSON.stringify(col)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),
  codice:t=>t.replace("'INCOLLA_CHIAVE'","'"+chiaveNuova()+"'")};
})();
