/* Gestion Sabil Salam - module « Nouvelle année scolaire » (chargé après app.js) */
(function(){var t=function(){if(typeof TABS==="undefined"||typeof ME==="undefined")return;var has=TABS.some(function(x){return x[0]==="bascule"});
 if(ME.owner&&!has){TABS.splice(TABS.findIndex(function(x){return x[0]==="reglages"})+1,0,["bascule","Nouvelle année"]);try{if(location.hash==="#bascule")go();else render(true)}catch(e){}}
 else if(!ME.owner&&has){TABS.splice(TABS.findIndex(function(x){return x[0]==="bascule"}),1);try{render(true)}catch(e){}}};setInterval(t,1500);setTimeout(t,300)})();

/* ---------- passage à la nouvelle année scolaire (assistant) ---------- */
U.bs={from:"",to:"",plan:null,key:"",done:null};
const nextYear=y=>{const m=String(y||"").match(/^(\d{4})-(\d{4})$/);return m?`${+m[1]+1}-${+m[2]+1}`:""};
const bsYears=()=>[...new Set([annee(),...S.eleves.map(e=>e.annee).filter(Boolean)])].sort().reverse();
function arNext(a){const g=arMapGuess(a);if(!g)return a||"";const i=AR_ALL.findIndex(x=>x[1]===g);return i>=0&&i<AR_ALL.length-1?AR_ALL[i+1][1]:""}
function arDecisionOf(e,y){const a=normC(e.classeArabe);if(!a)return null;const d=S.decisions.find(x=>x.annee===y&&String(x.key||"").startsWith("ar:")&&normC(String(x.key).slice(3))===a);return d?.items?.[e.id]?.d||null}
function bsBuild(){const from=U.bs.from||annee(),to=U.bs.to||nextYear(from);const have=new Set(S.eleves.filter(e=>e.annee===to).map(e=>e.matricule));
  const l=S.eleves.filter(e=>e.annee===from&&(e.statut||"Inscrit")==="Inscrit").sort(byName);
  U.bs.plan=l.map(e=>{const p={id:e.id,cl:null,ar:arCanon(e.classeArabe||""),why:"Pas de décision",src:"none",deja:have.has(e.matricule)};
    const d=decisionOf(e,from);
    if(d){p.src="dec";p.why=d;if(/^Admis/.test(d)){const n=nextClass(e.classeId);if(n)p.cl=n.id;else{p.cl="";p.why="Fin de cycle"}}else if(d==="Redouble")p.cl=e.classeId;else p.cl=""}
    const da=arDecisionOf(e,from);const fr=p.cl===""?null:p.cl===e.classeId?"R":p.cl?"A":null;
    if(e.classeArabe){if(da)p.ar=/^Admis/.test(da)?arNext(e.classeArabe):da==="Redouble"?arCanon(e.classeArabe):"";else if(fr==="A")p.ar=arNext(e.classeArabe)}
    return p});U.bs.key=from+">"+to}
const bsE=p=>S.eleves.find(e=>e.id===p.id);
function bsCounts(){const P=(U.bs.plan||[]).filter(p=>!p.deja);const c={up:0,red:0,out:0,todo:0,tot:P.length};P.forEach(p=>{const e=bsE(p);if(p.cl===null)c.todo++;else if(p.cl==="")c.out++;else if(e&&p.cl===e.classeId)c.red++;else c.up++});return c}
function bsSummary(){const c=bsCounts(),to=U.bs.to||nextYear(U.bs.from||annee());
  return `<div class="tiles"><div class="tile"><div class="k">Passent en classe supérieure</div><div class="v" style="color:var(--ok)">${c.up}</div></div><div class="tile"><div class="k">Redoublent</div><div class="v">${c.red}</div></div><div class="tile"><div class="k">Ne reviennent pas</div><div class="v">${c.out}</div></div><div class="tile"><div class="k">À choisir</div><div class="v" style="color:${c.todo?"var(--bad)":"inherit"}">${c.todo}</div></div></div>
  ${c.todo?`<div class="banner sec">Il reste <b>${c.todo}</b> élève(s) sans nouvelle classe. Choisissez pour chacun, ou utilisez les boutons de chaque classe.</div>`:`<p class="sub sec"><b>${c.up+c.red}</b> élève(s) seront inscrits en <b>${esc(to)}</b> comme « Ancien ». Leurs paiements repartent à zéro pour la nouvelle année.</p>`}
  <div class="actions" style="justify-content:flex-start"><button class="btn pri" data-act="bsGo"${c.todo||!(c.up+c.red)?" disabled":""}>Basculer vers ${esc(to)}</button></div>`}
function bsClsOpts(sel){return `<option value="__"${sel===null?" selected":""}>— À choisir —</option>`+classes().map(c=>`<option value="${esc(c.id)}"${c.id===sel?" selected":""}>${esc(c.nom)}</option>`).join("")+`<option value=""${sel===""?" selected":""}>Ne revient pas</option>`}
VIEWS.bascule={shell:()=>`<div class="head"><div><h2>Nouvelle année scolaire</h2><p class="sub">Passer d'une année scolaire à la suivante, classe par classe</p></div></div><div id="res"></div>`,
 sig:()=>U.bs.done?"done":"w",
 body(){if(!ME.owner)return `<div class="banner">Seul le directeur peut faire le passage à une nouvelle année.</div>`;
  if(U.bs.done){const D=U.bs.done;return `<div class="card"><h3>✅ Passage à ${esc(D.to)} terminé</h3><p class="sub"><b>${D.ids.length}</b> élève(s) inscrits en ${esc(D.to)}. L'année en cours est maintenant <b>${esc(annee())}</b>. Les données de ${esc(D.from)} sont conservées : pour les revoir, remettez ${esc(D.from)} dans Réglages.</p>
   <h3 class="sec">À faire maintenant</h3><ul class="sub"><li>Vérifiez dans <a href="#reglages">Réglages</a> les frais et le maître de chaque classe.</li><li>Inscrivez les nouveaux élèves avec le bouton « Inscrire ».</li><li>Ceux qui ont un reste de l'année passée sont signalés dans la liste ci-dessous.</li></ul>
   ${D.arr.length?`<div class="tw sec"><table><thead><tr><th>Élève</th><th>Classe ${esc(D.to)}</th><th class="n">Reste ${esc(D.from)}</th></tr></thead><tbody>${D.arr.map(a=>`<tr><td>${esc(a.n)}</td><td>${esc(a.c)}</td><td class="n">${money(a.r)}</td></tr>`).join("")}</tbody></table></div>`:""}
   <div class="actions sec" style="justify-content:flex-start"><a class="btn pri" href="#accueil">Aller au tableau de bord</a><button class="btn" data-act="bsUndo">Annuler ce passage</button></div></div>`}
  const ys=bsYears();if(!U.bs.from)U.bs.from=annee();if(!U.bs.to)U.bs.to=nextYear(U.bs.from);if(!U.bs.plan||U.bs.key!==U.bs.from+">"+U.bs.to)bsBuild();
  const P=U.bs.plan,deja=P.filter(p=>p.deja).length;const groups=classes().map(c=>[c,P.filter(p=>!p.deja&&bsE(p)?.classeId===c.id)]).filter(g=>g[1].length);
  return `<div class="card"><h3>1. Avant de commencer</h3><p class="sub">Téléchargez une sauvegarde complète : elle permet de tout retrouver en cas d'erreur.</p><div class="actions" style="justify-content:flex-start"><button class="btn gold" data-act="bkJson">Télécharger la sauvegarde complète</button></div>
   <p class="sub">Pour un passage automatique, validez d'abord les décisions de fin d'année dans <a href="#moyennes">Moyennes et décisions</a>. Sinon, choisissez la classe de chaque élève ci-dessous.</p></div>
  <div class="card sec"><h3>2. Les années</h3><div class="form"><label>Année qui se termine<select data-bsy="from">${ys.map(y=>`<option${y===U.bs.from?" selected":""}>${esc(y)}</option>`).join("")}</select></label><label>Nouvelle année<input data-bsy="to" value="${esc(U.bs.to)}" pattern="\\d{4}-\\d{4}" inputmode="numeric" placeholder="2027-2028"></label></div>
   ${deja?`<p class="sub sec">${deja} élève(s) sont déjà inscrits en ${esc(U.bs.to)} : ils sont laissés de côté.</p>`:""}</div>
  <div class="card sec"><div class="head" style="margin-bottom:6px"><h3 style="margin:0">3. Où va chaque élève ?</h3>${P.some(p=>!p.deja&&p.cl===null)?`<button class="btn sm" data-act="bsAll" data-v="up">Tous les élèves sans décision en classe supérieure</button>`:""}</div>
   ${groups.length?groups.map(([c,l])=>`<h3 class="sec">${esc(c.nom)} <span class="sub">(${l.length})</span></h3><div class="bar" style="margin:4px 0 8px"><button class="btn sm" data-act="bsAll" data-v="up" data-c="${esc(c.id)}">Toute la classe en classe supérieure</button><button class="btn sm" data-act="bsAll" data-v="red" data-c="${esc(c.id)}">Toute la classe redouble</button></div>
    <div class="tw"><table><thead><tr><th>Élève</th><th>Classe ${esc(U.bs.to)}</th><th>Classe d'arabe</th><th class="n">Reste ${esc(U.bs.from)}</th></tr></thead><tbody>${l.map((p,i)=>{const e=bsE(p);const r=fin(e).reste;return `<tr><td><b>${i+1}. ${esc(fullName(e))}</b><br>${p.src==="dec"?`<small>${esc(p.why)}</small>`:`<span class="pill warn">${esc(p.why)}</span>`}</td>
     <td><select style="min-width:120px" data-bsc="${esc(p.id)}" aria-label="Nouvelle classe de ${esc(fullName(e))}">${bsClsOpts(p.cl)}</select></td><td><select data-bsa="${esc(p.id)}" aria-label="Classe d'arabe de ${esc(fullName(e))}"${p.cl===""?" disabled":""}>${arOpts(p.ar)}</select></td><td class="n">${r>0?`<b style="color:var(--bad)">${money(r)}</b>`:"—"}</td></tr>`}).join("")}</tbody></table></div>`).join(""):`<div class="empty">Aucun élève inscrit en ${esc(U.bs.from)} à faire passer.</div>`}</div>
  <div class="card sec"><h3>4. Confirmer</h3><div id="bs-sum">${bsSummary()}</div></div>`}};
const bsRefresh=()=>{const s=$("#bs-sum");if(s)s.innerHTML=bsSummary()};
document.addEventListener("change",e=>{const t=e.target;if(t.dataset?.bsy){const v=t.value.trim();if(t.dataset.bsy==="from"){U.bs.from=v;U.bs.to=nextYear(v)}else{if(!/^\d{4}-\d{4}$/.test(v)){toast("Année au format 2027-2028.","bad");return}U.bs.to=v}U.bs.plan=null;body();return}
  if(t.dataset?.bsc){const p=U.bs.plan?.find(x=>x.id===t.dataset.bsc);if(!p)return;p.cl=t.value==="__"?null:t.value;const e=bsE(p);if(p.cl&&e?.classeArabe&&p.src!=="dec"){p.ar=p.cl===e.classeId?arCanon(e.classeArabe):arNext(e.classeArabe);const a=document.querySelector(`[data-bsa="${CSS.escape(p.id)}"]`);if(a)a.outerHTML=`<select data-bsa="${esc(p.id)}">${arOpts(p.ar)}</select>`}const a=document.querySelector(`[data-bsa="${CSS.escape(p.id)}"]`);if(a)a.disabled=p.cl==="";bsRefresh();return}
  if(t.dataset?.bsa){const p=U.bs.plan?.find(x=>x.id===t.dataset.bsa);if(p)p.ar=t.value}});
Object.assign(ACT,{
 bsAll:el=>{const v=el.dataset.v,c=el.dataset.c;(U.bs.plan||[]).forEach(p=>{const e=bsE(p);if(!e||p.deja)return;if(c){if(e.classeId!==c)return}else if(p.cl!==null)return;
   if(v==="red"){p.cl=e.classeId;p.ar=arCanon(e.classeArabe||"")}else{const n=nextClass(e.classeId);p.cl=n?n.id:"";p.ar=n&&e.classeArabe?arNext(e.classeArabe):""}p.src="choix";p.why=v==="red"?"Redouble":n0(e)});body()},
 bsGo:async el=>{const from=U.bs.from,to=U.bs.to;if(!/^\d{4}-\d{4}$/.test(to)||to===from){toast("Choisissez une nouvelle année différente, au format 2027-2028.","bad");return}
   const P=(U.bs.plan||[]).filter(p=>!p.deja&&p.cl);if((U.bs.plan||[]).some(p=>!p.deja&&p.cl===null)){toast("Choisissez la classe de chaque élève.","bad");return}
   if(!el.dataset.armed){el.dataset.armed="1";el.textContent=`Confirmer : ${P.length} élèves vers ${to}`;setTimeout(()=>{if(el.isConnected&&!el.disabled){delete el.dataset.armed;el.textContent=`Basculer vers ${to}`}},5000);return}
   el.disabled=true;try{await ensurePhotos()}catch(x){}const ids=[],arr=[];let i=0;
   for(let k=0;k<P.length;k+=8){const chunk=P.slice(k,k+8);try{await Promise.all(chunk.map(async p=>{const e=bsE(p);if(!e)return;const {id,...r}=e;const nid=uid()+Math.random().toString(36).slice(2,4);const reste=fin(e).reste;
       await put("eleves",nid,Object.assign({},r,{annee:to,classeId:p.cl,classeArabe:p.ar||"",nouveau:"Ancien",statut:"Inscrit",dateInscription:today(),remise:"",ancienId:e.id},reste>0?{arriere:reste,arriereAnnee:from}:{}));ids.push(nid);
       if(reste>0)arr.push({n:fullName(e),c:clsName(p.cl),r:reste});const ph=S.photos?.[e.id];if(ph)db.collection("photos").doc(nid).set({img:ph,at:new Date().toISOString()}).catch(()=>{})}))}catch(x){el.disabled=false;el.textContent="Reprendre";toast(`Arrêt après ${ids.length} élève(s). Appuyez sur « Reprendre ».`,"bad");U.bs.plan=null;return}
     i+=chunk.length;el.textContent=`${i} / ${P.length}…`}
   try{await put("config","ecole",Object.assign({},S.config||{},{annee:to}))}catch(x){el.disabled=false;el.textContent="Reprendre";return}
   U.bs.done={from,to,ids,arr};U.bs.plan=null;toast(`Bienvenue en ${to} : ${ids.length} élèves réinscrits`);render(true);window.scrollTo(0,0)},
 bsUndo:async el=>{const D=U.bs.done;if(!D)return;if(!el.dataset.armed){el.dataset.armed="1";el.textContent=`Confirmer : retirer ${D.ids.length} élèves et revenir en ${D.from}`;return}
   el.disabled=true;let i=0;for(const id of D.ids){i++;el.textContent=`${i} / ${D.ids.length}…`;try{await del("eleves",id);db.collection("photos").doc(id).delete().catch(()=>{})}catch(x){el.disabled=false;return}}
   try{await put("config","ecole",Object.assign({},S.config||{},{annee:D.from}))}catch(x){el.disabled=false;return}U.bs.done=null;toast(`Retour en ${D.from}`);render(true)}});
const n0=e=>nextClass(e.classeId)?"Classe supérieure":"Fin de cycle";
