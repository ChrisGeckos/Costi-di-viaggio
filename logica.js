/* Calcoli, lettura delle fiere e tabelle: funzioni senza interfaccia, provate in test/ */
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const uid=()=>Math.random().toString(36).slice(2,10);
const hash=s=>{let h=5381n;for(const c of s)h=(h*33n^BigInt(c.codePointAt(0)))&0xffffffffffffn;return h.toString(36)};
const r2=n=>Math.round((n+Number.EPSILON)*100)/100;
function num(s,prezzo){s=String(s??'').replace(/[\s€]/g,'');if(!s)return null;
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');else if(!prezzo&&/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  return /^(\d+\.?\d*|\.\d+)$/.test(s)?+s:NaN}
const pad=n=>String(n).padStart(2,'0');
const MESI=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
function unaData(v){ // cella -> AAAA-MM-GG oppure ''
  if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*864e5);return d.toISOString().slice(0,10)}
  const s=String(v??'').trim();let m;const ok=(y,mo,d)=>{y=+y;if(y<100)y+=2000;const t=new Date(Date.UTC(y,mo-1,d));return t.getUTCMonth()===mo-1&&t.getUTCDate()===+d?`${y}-${pad(mo)}-${pad(d)}`:''};
  if(m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))return ok(m[1],+m[2],m[3]);
  if(m=s.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)/))return ok(m[3],+m[2],m[1]);
  if(m=s.toLowerCase().match(/(\d{1,2})\s+([a-z]{3})[a-zì]*\.?\s+(\d{4})/)){const k=MESI.indexOf(m[2]);if(k>=0)return ok(m[3],k+1,m[1])}
  return ''}
function periodo(v){ // "10-13 marzo 2027", "28 feb - 2 marzo 2027", "10/03/2027 - 13/03/2027"
  if(typeof v==='number')return[unaData(v),''];const s=String(v??'').trim().toLowerCase();let m;
  if(m=s.match(/^(?:dal\s+)?(\d{1,2})\s*(?:-|–|\/|al|e)\s*(\d{1,2})\s+([a-z]+)\s+(\d{4})/))return[unaData(`${m[1]} ${m[3]} ${m[4]}`),unaData(`${m[2]} ${m[3]} ${m[4]}`)];
  if(m=s.match(/^(?:dal\s+)?(\d{1,2})\s+([a-z]+)\s*(?:-|–|al)\s*(\d{1,2}\s+[a-z]+\s+(\d{4}))/))return[unaData(`${m[1]} ${m[2]} ${m[4]}`),unaData(m[3])];
  const p=s.match(/\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}/g);if(p&&p.length>1)return[unaData(p[0]),unaData(p[1])];
  return[unaData(s),'']}
function colonne(rows){ // riconosce intestazione e colonne
  const R={al:/\bal\b|\bfine\b|termine/,citta:/citt|luogo|localita|dove|sede|destinazione/,nome:/fiera|evento|circuito|manifestazione|nome|titolo/,dal:/\bdal\b|inizio|data|date|quando|periodo/,pres:/presenz|partecip|adesion|conferm/};
  let best={riga:0,nome:0,citta:-1,dal:-1,al:-1,pres:-1},p=0;
  rows.slice(0,10).forEach((r,i)=>{const h=r.map(norm),u={},us=new Set;for(const k of['al','citta','nome','dal','pres']){const j=h.findIndex((x,n)=>!us.has(n)&&x.length<40&&R[k].test(x));u[k]=j;if(j>=0)us.add(j)}
    const n=us.size;if(n>p&&u.nome>=0){p=n;best={riga:i,...u}}});best.solo=valoriPres(rows,best).includes('si')?'si':'';return best}
const valoriPres=(rows,c)=>!(c.pres>=0)?[]:[...new Set(rows.slice(c.riga+1).map(r=>norm(r[c.pres])).filter(Boolean))].slice(0,30);
const gm=v=>{const m=typeof v==='string'&&v.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})$/);return m&&+m[2]>0&&+m[2]<13&&+m[1]>0&&+m[1]<32?`${pad(m[2])}-${pad(m[1])}`:''}; // "15/11" senza anno
function leggiFiere(rows,c){const T=rows.slice(c.riga+1).filter(r=>String(r[c.nome]??'').trim()).map(r=>{const q=c.dal<0?'':r[c.dal]??'',f=c.al<0?'':r[c.al]??'';let[dal,al]=periodo(q);al=unaData(f)||al;return{r,q,f,dal,al,g:dal?'':gm(q)}});
  // anno mancante: lo ricava dalla fiera successiva in elenco, altrimenti dalla precedente
  let suc='';for(let i=T.length-1;i>=0;i--){const t=T[i];if(t.g&&suc){const y=+suc.slice(0,4),d=`${y}-${t.g}`;t.dal=d<=suc?d:`${y-1}-${t.g}`}if(t.dal)suc=t.dal}
  let pre='';for(const t of T){if(t.g&&!t.dal){const y=pre?+pre.slice(0,4):new Date().getFullYear(),d=`${y}-${t.g}`;t.dal=pre&&d<pre?`${y+1}-${t.g}`:d}if(t.dal)pre=t.dal;
    if(t.dal&&!t.al&&gm(t.f)){const y=+t.dal.slice(0,4),d=`${y}-${gm(t.f)}`;t.al=d>=t.dal?d:`${y+1}-${gm(t.f)}`}}
  const out=[],seen=new Set;for(const t of T){if(c.pres>=0&&c.solo&&norm(t.r[c.pres])!==c.solo)continue;const nome=String(t.r[c.nome]).trim(),citta=c.citta<0?'':String(t.r[c.citta]??'').trim(),testo=t.dal?'':String(t.q),key=chiave(nome,citta,t.dal||testo);
    if(seen.has(key))continue;seen.add(key);out.push({key,nome,citta,dal:t.dal,al:t.al,testo})}return out.slice(0,1500)}
const chiave=(n,c,d)=>[norm(n),norm(c),norm(d)].join('|');
// in elenco restano le fiere dall'anno in corso in poi, quelle senza data e quelle ancora aperte a cavallo di Capodanno
const dellAnno=(f,oggi)=>!f.dal||f.dal.slice(0,4)>=oggi.slice(0,4)||(f.al||f.dal)>=oggi;
const quando=f=>{if(!f.dal)return f.testo||'Data da definire';const d=s=>{const[y,m,g]=s.split('-');return[+g,MESI[m-1],y]},a=d(f.dal),b=f.al&&f.al!==f.dal?d(f.al):null;return!b?a.join(' '):a[1]===b[1]&&a[2]===b[2]?`${a[0]}–${b[0]} ${a[1]} ${a[2]}`:`${a[0]} ${a[1]} – ${b.join(' ')}`};
// calcolo rapido: null finché manca un valore valido
function rapido(prezzo,kmL,km){if(!(prezzo>0&&kmL>0&&km>0))return null;const l=km/kmL;return{litri:r2(l),costo:r2(l*prezzo)}}
const litri=(t,km)=>t.consumo?km/t.consumo:0;
// i viaggi salvati prima potevano avere il consumo in litri per 100 km
const inKmL=({unita,...t})=>unita==='l100'&&t.consumo?{...t,consumo:100/t.consumo}:t;
function calcTratta(t,x){const km=(x.km||0)*(x.volte||1);return{km,carb:r2(litri(t,km)*(t.prezzo||0)),ped:r2((x.ped||0)*(x.volte||1))}}
const numP=p=>p.num>0?p.num:1;
const persN=n=>n===1?'1 persona':n+' persone';
// i tavoli contano nel totale della fiera ma non si dividono tra i partecipanti
// divisione per tratte: x.no elenca i gruppi che non pagano la voce; se restano fuori tutti, la pagano tutti
const paganti=(t,x)=>{const P=t.persone.filter(p=>!(x.no||[]).includes(p.id));return P.length?P:t.persone};
const perTratte=t=>!!t.divTratte&&t.persone.length>1;
// le spese da dividere, una per riga: tragitti, alloggi e altre spese
const vociSpesa=t=>[...t.tratte.filter(x=>x.km!=null||x.ped!=null).map(x=>{const c=calcTratta(t,x);return{l:'tratte',x,nome:`${x.da||'Partenza'} → ${x.a||'Arrivo'}`,carb:c.carb,ped:c.ped,imp:r2(c.carb+c.ped)}}),
  ...t.alloggi.map(x=>({l:'alloggi',x,nome:x.nome||'Alloggio',imp:r2((x.costo||0)+(x.tasse||0))})).filter(v=>v.imp),...t.altre.map(x=>({l:'altre',x,nome:x.voce||'Altra spesa',imp:x.imp||0})).filter(v=>v.imp)];
// quanto paga un gruppo di una voce; le persone non ancora assegnate a un gruppo contano come le altre
const parteDi=(t,o,v,p)=>{const P=paganti(t,v.x);return P.includes(p)?v.imp*numP(p)/(P.reduce((a,q)=>a+numP(q),0)+Math.max(0,o.n-o.assegnate)):0};
function quoteTratte(t,o){const U=Math.max(0,o.n-o.assegnate),V=vociSpesa(t),q=t.persone.map(p=>V.reduce((a,v)=>a+parteDi(t,o,v,p)*100,0));q.push(V.reduce((a,v)=>a+v.imp*100,0)-q.reduce((a,b)=>a+b,0));if(!U)q[q.length-1]=0;
  const v=q.map(x=>Math.floor(x+1e-6));let resto=Math.round(q.reduce((a,b)=>a+b,0))-v.reduce((a,b)=>a+b,0);for(const i of q.map((x,i)=>i).sort((a,b)=>(q[b]-v[b])-(q[a]-v[a])||a-b)){if(resto--<=0)break;v[i]++}
  return v.slice(0,t.persone.length).map(x=>x/100)}
function calc(t){const o={km:0,carb:0,ped:0,allog:0,altre:0};
  for(const x of t.tratte){const c=calcTratta(t,x);o.km+=c.km;o.carb+=c.carb;o.ped+=c.ped}
  for(const a of t.alloggi)o.allog+=(a.costo||0)+(a.tasse||0);for(const a of t.altre)o.altre+=a.imp||0;
  for(const k of['km','carb','ped','allog','altre'])o[k]=r2(o[k]);
  o.tav=r2(t.tavoli||0);o.div=r2(o.carb+o.ped+o.allog+o.altre);o.tot=r2(o.div+o.tav);const ce=Math.round(o.div*100);
  // ogni voce di t.persone è un gruppo di p.num persone; t.quanti è quante persone siete in tutto
  o.assegnate=t.persone.reduce((a,p)=>a+numP(p),0);const n=o.n=t.quanti>0&&!t.divTratte?t.quanti:o.assegnate; // per tratte contano solo le persone dei gruppi
  o.testa=n?r2(o.div/n):0;
  // correzione: il costo di alcuni km passa da un gruppo a un altro
  const idx=k=>t.persone.findIndex(p=>p.id===k),cd=idx(t.corrDa),ca=idx(t.corrA);o.corr=t.persone.map(()=>0);if(t.divTratte!==false&&t.corrKm>0&&cd>=0&&ca>=0&&cd!==ca){const v=r2(litri(t,t.corrKm)*(t.prezzo||0));o.corr[cd]=-v;o.corr[ca]=v}
  let k=0;o.esatte=t.persone.map((p,j)=>{let q=0;for(let i=numP(p);i--;k++)q+=Math.floor(ce/n)+(k<ce%n?1:0);return r2(q/100+o.corr[j])});
  const tr=o.tratte=perTratte(t);o.diverse=tr&&vociSpesa(t).some(v=>paganti(t,v.x).length<t.persone.length);if(tr)o.esatte=quoteTratte(t,o).map((q,j)=>r2(q+o.corr[j]));
  o.quote=t.persone.map((p,i)=>{const m=p.modo||'esatta';if(m==='man')return p.man||0;if(m[0]==='f')return r2(+m.slice(2)*numP(p));if(m.startsWith('su')){const s=+m.slice(2);return Math.max(0,Math.ceil(r2(tr?o.esatte[i]/numP(p):o.testa+o.corr[i]/numP(p))/s-1e-9))*s*numP(p)}return o.esatte[i]});
  o.racc=r2(o.quote.reduce((a,b)=>a+b,0));o.diff=t.persone.length?r2(o.racc-o.div):0;return o}
const STATI={r:'Da iniziare',g:'Km calcolati',v:'Alloggio deciso'};
const statoDi=t=>t&&STATI[t.stato]?t.stato:'r';
function manca(t){const m=[],c=calc(t);
  if(!t.prezzo||!t.consumo)m.push(['Prezzo carburante e consumo','viaggio']);if(!t.tratte.some(x=>x.km>0))m.push(['Km del viaggio','viaggio']);else if(t.tratte.some(x=>(x.da||x.a)&&x.km==null))m.push(['Km di un tragitto','viaggio']);
  if(!t.alloggi.some(a=>a.nome)){if(!t.noall)m.push(['Alloggio','alloggio'])}else if(t.alloggi.some(a=>a.nome&&a.costo==null))m.push(['Costo dell\'alloggio','alloggio']);
  if(t.divTratte==null)m.push(['Come dividere','quote']);else if(!t.persone.length)m.push(['Partecipanti','quote']);else if(c.assegnate!==c.n)m.push([c.assegnate<c.n?`Assegnare ${persN(c.n-c.assegnate)}`:'Persone assegnate in più','quote']);else if(c.tot&&c.diff<0)m.push([`Quote: mancano ${eur(-c.diff)}`,'quote']);return m}
// viaggio aperto ma mai compilato
const vuoto=t=>statoDi(t)==='r'&&!t.maps?.length&&!t.note&&!t.noall&&!t.altre.length&&!t.persone.length&&!t.quanti&&!t.prezzo&&!t.consumo&&!t.tratte.some(x=>x.km||x.ped||x.ore||x.min||x.tipo||x.da||x.a&&x.a!=='Fiera')&&!t.partenza&&!t.indFiera&&!t.mapFiera&&!t.tavoli&&!t.alloggi.some(a=>a.nome||a.costo||a.tasse||a.pren||a.note||a.ind||a.tel||a.paga||a.map||a.dalA||a.alA||a.pagato||a.dataPag||a.canc);
const TAB={v:'App viaggi',t:'App tratte',a:'App alloggi',l:'App link',b:'App blocchi'};
const cella=v=>typeof v==='string'&&/^[=+@-]/.test(v)?' '+v:v??'';
// indirizzo digitato a mano -> URL http(s) oppure ''
function indirizzo(s){s=String(s??'').trim();if(!s||/\s/.test(s))return'';if(!/^[a-z][a-z0-9+.-]*:/i.test(s)||/^[\w.-]+:\d/.test(s))s='https://'+s;try{const u=new URL(s);return/^https?:$/.test(u.protocol)&&u.hostname.includes('.')?u.href:''}catch{return''}}
// contatti dell'alloggio: numero da chiamare (il primo, se ce n'è più di uno) e testo da cercare sulla mappa
function numeroTel(s){const n=String(s??'').split(/[,;]|\s[/-]\s/)[0].replace(/\(0\)/,'0').replace(/[^\d+]/g,'').replace(/(?!^)\+/g,'');return n.replace('+','').length>=5?n:''}
function luogoAll(a,citta){const i=(a?.ind||'').trim(),c=(citta||'').trim();if(!i)return`${a?.nome||''} ${c}`.trim();return c&&!norm(i).includes(norm(c))?`${i}, ${c}`:i}
// durate dei tragitti in minuti; null se non inserite
const minuti=x=>x.ore==null&&x.min==null?null:Math.round((x.ore||0)*60+(x.min||0));
const durata=m=>m==null?'':[m>=60?Math.floor(m/60)+' h':'',m%60||m<60?m%60+' min':''].filter(Boolean).join(' ');
// "3:45", "3,45", "3.45", "1;15", "345", "2h", "45 min" -> minuti; una cifra sola sono ore, due cifre sono minuti
function leggiDurata(s){s=String(s??'').trim().toLowerCase();if(!s)return null;
  let h=0,m=0,x;if(x=s.match(/^(\d{1,2})\s*(?:[:;.,]|h|or[ea])\s*(?:(\d{1,2})\s*(?:m|min|minut[oi])?\.?)?$/)){h=+x[1];m=+(x[2]||0)}
  else if(x=s.match(/^(\d{1,3})\s*(?:m|min|minut[oi])\.?$/))return+x[1];
  else if(/^\d{1,4}$/.test(s)){if(s.length===1)h=+s;else if(s.length===2)m=+s;else{h=+s.slice(0,-2);m=+s.slice(-2)}}
  else return NaN;return m>59?NaN:h*60+m}
const oreMin=m=>m==null?'':`${Math.floor(m/60)}:${pad(m%60)}`;
// andata: fino al primo arrivo in fiera o all'alloggio; ritorno: dall'ultima partenza da lì in poi
// tempi divisi: conta il tipo scelto su ogni tragitto; se non ne è stato scelto nessuno, andata e ritorno si ricavano dai luoghi
const TIPI={a:'Andata',r:'Ritorno',s:'Spostamento'};
const NOMI_TEMPI={a:'Durata andata',r:'Durata ritorno',s:'Durata spostamenti',n:'Durata da assegnare',tot:'Durata totale'};
function perTipo(L){const o={a:null,r:null,s:null,n:null};for(const x of L){const m=minuti(x);if(m!=null){const k=TIPI[x.tipo]?x.tipo:'n';o[k]=(o[k]||0)+m*(x.volte||1)}}return o}
function tempi(t){let o=perTipo(t.tratte);if(!t.tratte.some(x=>TIPI[x.tipo]))o={...o,...andataRitorno(t),n:null};const v=['a','r','s','n'].map(k=>o[k]).filter(m=>m!=null);return{...o,tot:v.length>1?v.reduce((a,b)=>a+b,0):null}}
function andataRitorno(t){const L=t.tratte,mete=new Set(['fiera','alloggio','appartamento','hotel','albergo','b b',norm(t.citta),...t.alloggi.map(a=>norm(a.nome))].filter(Boolean)),q=s=>mete.has(norm(s)),
  som=X=>{const v=X.map(minuti).filter(m=>m!=null);return v.length?v.reduce((a,b)=>a+b,0):null};if(!L.length)return{a:null,r:null,s:null};
  let i=L.findIndex(x=>q(x.a)),j=L.findLastIndex(x=>q(x.da));if(i<0)i=0;if(j<0&&L.length>1&&norm(L.at(-1).a)===norm(L[0].da))j=L.length-1;
  return{a:som(L.slice(0,i+1)),r:j>i?som(L.slice(j)):null,s:som(j>i?L.slice(i+1,j):L.slice(i+1))}}
const GIORNI=['domenica','lunedì','martedì','mercoledì','giovedì','venerdì','sabato'];
const dataBreve=s=>{if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return'';const[y,m,g]=s.split('-');return`${+g} ${MESI[m-1]} ${y}`};
const dataLunga=s=>dataBreve(s)&&`${GIORNI[new Date(s+'T00:00Z').getUTCDay()]} ${dataBreve(s)}`;
const cercaMaps=s=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(s);
// la mappa si cerca dall'indirizzo; il link incollato in passato vale solo se l'indirizzo manca
const mappaAll=(a,citta)=>(a.ind||'').trim()?cercaMaps(luogoAll(a,citta)):indirizzo(a.map);
const mappaFiera=t=>(t.indFiera||'').trim()?cercaMaps(luogoAll({ind:t.indFiera},t.citta)):indirizzo(t.mapFiera);
const CANC={no:'Non rimborsabile',si:'Gratuita'};
const testoCanc=a=>a.canc==='si'?'Gratuita'+(a.cancEntro?` fino al ${dataBreve(a.cancEntro)}`:''):CANC[a.canc]||'';
const periodo2=a=>[dataBreve(a.dalA),dataBreve(a.alA)].filter(Boolean).join(' – ');
const totAll=a=>r2((a.costo||0)+(a.tasse||0));
function tabelle(viaggi,storico,link=[]){viaggi=[...viaggi];const v=[['ID viaggio','Fiera','Destinazione','Dal','Al','Partenza','Indirizzo fiera','Mappa fiera','Stato','Durata andata','Durata ritorno','Durata spostamenti','Km','Carburante €','Pedaggi €','Alloggi €','Altre spese €','Tavoli €','Totale €','Persone','Partecipanti','Quote €','Raccolto €','Aggiornato','Dati app (non modificare)']],
    t=[['ID tratta','Fiera','N.','Da','A','Km','Volte','Km totali','Carburante €','Pedaggio €','Totale €','Durata','Tipo']],a=[['ID alloggio','Fiera','Destinazione','Dal','Alloggio','Indirizzo','Telefono','Mappa','Periodo','Prenotato con','Notti','Costo €','Alloggio pagato con','Tasse €','Totale €','Data pagamento','Cancellazione','A notte €','Colazione','Parcheggio','Cucina','Voto','Note','Dati app (non modificare)']];
  const sn=b=>b?'Sì':'No',al=(x,f,dati)=>a.push([x.id,f.nome,f.citta,f.dal,x.nome,x.ind,x.tel,x.map,periodo2(x),x.pren,x.notti,x.costo,x.paga,x.tasse,totAll(x),x.dataPag,testoCanc(x),aNotte(x)??'',sn(x.col),sn(x.park),sn(x.cuc),x.voto||'',x.note,dati]);
  for(const g of[...viaggi].filter(g=>!g.esempio).sort((x,y)=>(x.dal||'').localeCompare(y.dal||'')||x.id.localeCompare(y.id))){const c=calc(g),ar=tempi(g);
    v.push([g.id,g.nome,g.citta,g.dal,g.al,g.partenza,g.indFiera,g.mapFiera,STATI[statoDi(g)],durata(ar.a),durata(ar.r),durata(ar.s),c.km,c.carb,c.ped,c.allog,c.altre,c.tav,c.tot,c.n||'',g.persone.map(p=>(p.nome||'?')+(numP(p)>1?` (${numP(p)})`:'')).join(', '),g.persone.map((p,i)=>`${p.nome||'?'}: ${eur(c.quote[i])}`).join(' | '),c.racc,new Date(g.agg||0).toISOString().slice(0,16).replace('T',' '),JSON.stringify(g)]);
    for(const x of g.tratte){const k=calcTratta(g,x);t.push([x.id,g.nome,g.tratte.indexOf(x)+1,x.da,x.a,x.km,x.volte||1,r2(k.km),k.carb,k.ped,r2(k.carb+k.ped),durata(minuti(x)),TIPI[x.tipo]||''])}
    for(const x of g.alloggi)al(x,g,'')}
  for(const s of storico)al(s,{nome:s.fiera,citta:s.citta,dal:s.dal},JSON.stringify(s));
  const b=[['ID viaggio','Anno','Dal','Blocco 1','Blocco 2'],...viaggi.filter(g=>!g.esempio&&!vuoto(g)).map(g=>{const j=JSON.stringify(impagina(g));return[g.id,(g.dal||'').slice(0,4)||'Senza data',g.dal||'','|'+j.slice(0,45000),'|'+j.slice(45000,90000)]})];
  const l=[['ID link','Nome','Indirizzo','Dati app (non modificare)'],...[...link].map(x=>[x.id,x.nome,x.url,JSON.stringify(x)])];
  return{b,l:l.map(r=>r.map(cella)),v:v.map(r=>r.map(cella)),t:t.map(r=>r.map(cella)),a:a.map(r=>r.map(cella))}}
const nottiTra=(dal,al)=>{const n=dal&&al?Math.round((Date.parse(al)-Date.parse(dal))/864e5):0;return n>0?n:null};
const aNotte=x=>x.notti?r2(((x.costo||0)+(x.tasse||0))/x.notti):null;
const eur=n=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR',useGrouping:'always'}).format(n||0);
const it=(n,d=2)=>n==null||Number.isNaN(n)?'':new Intl.NumberFormat('it-IT',{maximumFractionDigits:d,useGrouping:false}).format(n);
const idFoglio=s=>(String(s).match(/\/d\/([\w-]{20,})/)||String(s).trim().match(/^([\w-]{20,})$/)||[])[1]||'';
/* Una fiera nel backup: 14 colonne con tragitti, costi e alloggio affiancati, poi divisione e note.
   Ogni riga ha valori e una lettera di stile per cella (la legenda è in google/Codice.gs); nelle formule {n} è la riga n del blocco. */
const LARGH=[8,20,20,9,13,12,2,18,13,2,15,34,17,27];
function impagina(t){const c=calc(t),ar=tempi(t),V=[],S=[],unite=[],alte=[];
  const riga=r=>{while(V.length<=r){V.push(Array(14).fill(''));S.push(Array(14).fill('_'))}},
    metti=(r,k,v,s,n=1)=>{riga(r);V[r][k]=s==='f'||s==='F'||s==='K'?v:cella(typeof v==='string'?v.trim():v);S[r][k]=s;for(let i=1;i<n;i++)S[r][k+i]=s;if(n>1)unite.push([r,k,n]);
      if(typeof v==='string'&&s!=='u'&&v[0]!=='='){const w=LARGH.slice(k,k+n).reduce((a,b)=>a+b,0);alte[r]=Math.max(alte[r]||1,v.split('\n').reduce((a,x)=>a+Math.max(1,Math.ceil(x.length/w)),0))}};
  metti(0,0,[t.nome,t.citta].filter(Boolean).join(' - ').toUpperCase(),'t',6);metti(0,6,'','t');metti(0,7,quando(t),'t',3);metti(0,10,STATI[statoDi(t)],'t',4);
  // tragitti
  metti(1,0,'Partenza','l');metti(1,1,dataLunga(t.partenza),'x',2);metti(1,3,'Consumo','l');metti(1,4,t.consumo??'','k');metti(1,5,'km/l','l');
  metti(2,0,'Fiera','l');metti(2,1,t.indFiera||'','x',2);metti(2,3,'Prezzo','l');metti(2,4,t.prezzo??'','p');metti(2,5,'€/litro','l');
  metti(3,0,'Mappa','l');metti(3,1,mappaFiera(t),'u',2);
  ['Durata','Da','A','Km','Carburante','Pedaggio'].forEach((x,i)=>metti(4,i,x,i>2?'H':i?'h':'c'));let r=5;
  for(const x of t.tratte){const k=calcTratta(t,x);metti(r,0,oreMin(minuti(x)),'d');metti(r,1,x.da||'','x');metti(r,2,(x.a||'')+(x.volte>1?` (${x.volte} volte)`:''),'x');metti(r,3,r2(k.km),'k');metti(r,4,k.carb,'n');metti(r,5,k.ped,'n');r++}
  const T=r,som=k=>t.tratte.length?`=SUM(${k}{5}:${k}{${T-1}})`:0;metti(T,0,'Totale','L',3);metti(T,3,som('D'),'K');metti(T,4,som('E'),'F');metti(T,5,som('F'),'F');r++;
  for(const k in NOMI_TEMPI)if(ar[k]!=null){metti(r,0,oreMin(ar[k]),'d');metti(r++,1,NOMI_TEMPI[k],'l',2)}
  // costi
  metti(1,7,'Costi','h');metti(1,8,'Importo','H');let q=2;metti(q,7,'Viaggio','x');metti(q++,8,`=E{${T}}+F{${T}}`,'f');
  metti(q,7,'Alloggio e tasse','x');metti(q++,8,c.allog,'n');for(const a of t.altre)if(a.voce||a.imp){metti(q,7,a.voce||'Altra spesa','x');metti(q++,8,a.imp||0,'n')}
  metti(q,7,'Tavoli','x');metti(q++,8,c.tav,'n');metti(q,7,'Totale','L');metti(q,8,`=SUM(I{2}:I{${q-1}})`,'F');q++;
  // alloggi
  let h=1;const AL=t.alloggi.filter(a=>a.nome||a.costo||a.ind||a.tel||a.pren||a.note),sn=b=>b?'Sì':'No';
  if(!AL.length)metti(h++,10,t.noall?'Alloggio non necessario':'Alloggio da inserire','h',4);
  AL.forEach((a,i)=>{metti(h++,10,AL.length>1?`Alloggio ${i+1}`:'Alloggio','h',4);
    for(const[a1,b1,s1,a2,b2,s2]of[['Nome',a.nome||'','x','Prenotato con',a.pren||'','x'],['Indirizzo',a.ind||'','x','Pagato con',a.paga||'','x'],['Mappa',mappaAll(a,t.citta),'u','Data pagamento',dataBreve(a.dataPag),'x'],['Telefono',a.tel||'','x','Cancellazione',testoCanc(a),'x'],['Periodo',periodo2(a),'x','Colazione',sn(a.col),'x'],['Notti',a.notti==null?'':it(a.notti),'x','Cucina',sn(a.cuc),'x'],['Costo',a.costo??'','s','Parcheggio',sn(a.park),'x'],['Tasse',a.tasse??'','s','','','x'],['Valutazione',a.voto?`${a.voto} su 5`:'','x','','','x']]){metti(h,10,a1,'l');metti(h,11,b1,s1);metti(h,12,a2,'l');metti(h,13,b2,s2);h++}
    if(a.note){metti(h,10,'Note','l');metti(h++,11,a.note,'x',3)}});
  // divisione tra i gruppi, tavoli esclusi
  r=Math.max(r,q);if(t.persone.length){r++;const I=r;['Persone','Gruppo','Viaggio','Alloggio','Altre spese','Correzione','','Quota','Paga'].forEach((x,i)=>metti(r,i,x,!i?'c':i===1||!x?'h':'H'));
    t.persone.forEach((p,i)=>{r++;const n=numP(p),di=(l,tot)=>!c.n?0:r2(c.tratte?vociSpesa(t).filter(v=>v.l===l).reduce((a,v)=>a+parteDi(t,c,v,p),0):tot/c.n*n),al=di('alloggi',c.allog),at=di('altre',c.altre);metti(r,0,n,'i');metti(r,1,p.nome||'Senza nome','x');metti(r,2,r2(c.esatte[i]-c.corr[i]-al-at),'n');metti(r,3,al,'n');metti(r,4,at,'n');metti(r,5,c.corr[i],'n');metti(r,7,`=SUM(C{${r}}:F{${r}})`,'f');metti(r,8,c.quote[i],'n')});
    r++;metti(r,0,c.assegnate,'I');metti(r,1,'Somma','L');for(const[k,l]of[[2,'C'],[3,'D'],[4,'E'],[5,'F'],[7,'H'],[8,'I']])metti(r,k,`=SUM(${l}{${I+1}}:${l}{${r-1}})`,'F');metti(r,6,'','L');r++;
    if(c.tav)metti(r++,0,'Tavoli esclusi dalla divisione.','l',6);
    if(c.diverse){metti(r++,0,'Diviso per tratte. Spese non pagate da tutti:','l',6);for(const v of vociSpesa(t)){const P=paganti(t,v.x);if(P.length<t.persone.length)metti(r++,0,`${v.nome}: solo ${P.map(p=>p.nome||'Senza nome').join(', ')}`,'x',6)}}}
  r=Math.max(r,h);if(t.note){metti(r,0,'Note','l');metti(r,1,t.note,'x',13)}
  return{stato:statoDi(t),v:V,s:S.map(x=>x.join('')),u:unite,a:V.map((_,i)=>alte[i]||1)}}
