// Tab „Verträge“. Zeigt nur an: Die Liste erkennt tools/vertraege.py aus den CSV-Exporten in Drive (Jarvis/Haushaltsbuch).
// Was Janek dazu sagt (eigene Verträge, gekündigt, Frist, kein Vertrag), steht in data/vertraege-notizen.json.
// Test: tools/vertraege.test.mjs.
(function(root){
  function utc(iso){ return new Date(iso+'T12:00:00Z'); }
  function iso(d){ return d.toISOString().slice(0,10); }
  // Nächste erwartete Abbuchung ab heute. Monate zählen nach Kalender, der 31. wird im kurzen Monat zum letzten Tag.
  // mit = der Ankertag selbst zählt schon (von Janek genannter Termin), sonst erst der nächste danach (letzte Zahlung).
  function naechste(v,anker,mit,heute){
    if(!anker||(!v.tage&&!v.monate)) return null;
    var a=utc(anker), i=mit?0:1, d;
    for(;;i++){
      if(v.tage) d=new Date(a.getTime()+i*v.tage*864e5);
      else { var m=a.getUTCMonth()+i*v.monate, l=new Date(Date.UTC(a.getUTCFullYear(),m+1,0)).getUTCDate(); d=new Date(Date.UTC(a.getUTCFullYear(),m,Math.min(a.getUTCDate(),l),12)); }
      if(iso(d)>=heute) return iso(d);
    }
  }
  function tageBis(d,heute){ return Math.round((utc(d)-utc(heute))/864e5); }
  var TAKT={'wöchentlich':{tage:7,proMonat:52/12},'monatlich':{monate:1,proMonat:1},'vierteljährlich':{monate:3,proMonat:1/3},'halbjährlich':{monate:6,proMonat:1/6},'jährlich':{monate:12,proMonat:1/12}};
  function norm(s){ return String(s).toLowerCase().replace(/[^a-z0-9äöüß]/g,''); }
  // Von Hand eingetragen ist ein Vertrag, wenn Betrag und Rhythmus dastehen. Sonst ist es nur eine Angabe zu einem erkannten.
  function vonHand(n){ return n.betrag!=null&&!!n.rhythmus; }
  function heisst(k,n,v){ return [k].concat(n.auch||[]).some(function(x){ return norm(x)===norm(v.name); }); }
  // Ähnlicher Name reicht nur, wenn auch Betrag und Rhythmus passen („Aldi Talk“ und „Aldi Talk Kundenkonto“)
  function aehnlich(k,n,v){
    var a=norm(k), b=norm(v.name);
    return Math.min(a.length,b.length)>=4&&(a.indexOf(b)>=0||b.indexOf(a)>=0)&&(v.rhythmus===n.rhythmus||!TAKT[v.rhythmus])&&Math.abs(v.betrag-n.betrag)<=n.betrag*0.25;
  }

  // Verteilt die Liste auf die Karten. Gekündigte bleiben erhalten, stehen aber unten bei „Beendet“.
  // Von Hand eingetragene Verträge stehen auch ohne CSV da. Taucht der Vertrag später in einer CSV auf, wird daraus EIN Eintrag:
  // Betrag, Konto und Termin kommen dann aus den Buchungen. Fehlt er dort, bleibt der eigene Eintrag stehen.
  root.vertragsAnsicht=function(V,N,heute){
    var o={vertrag:[],zahlung:[],beendet:[],fristen:[],summe:0,naechste:null,datenBis:null,alt:false};
    N=N||{};
    var L=(V&&V.liste||[]).slice(), namen=Object.keys(N), alle=[], offen=[];
    namen.filter(function(k){ return vonHand(N[k]); }).forEach(function(k){
      var n=N[k], c=L.filter(function(v){ return heisst(k,n,v); });
      if(!c.length) c=L.filter(function(v){ return aehnlich(k,n,v)&&!namen.some(function(x){ return x!==k&&heisst(x,N[x],v); }); });
      // Gleicher Name mehrmals (z. B. Monats- und Jahresabo): der passende Rhythmus, dann der nächste Betrag
      c.sort(function(a,b){ return (b.rhythmus===n.rhythmus)-(a.rhythmus===n.rhythmus)||Math.abs(a.betrag-n.betrag)-Math.abs(b.betrag-n.betrag); });
      var v=c[0], T=TAKT[n.rhythmus]||{}, x={name:k,art:'vertrag',status:'aktiv',hand:true,n:n,rhythmus:n.rhythmus,betrag:n.betrag,
        proMonat:T.proMonat?n.betrag*T.proMonat:null,tage:T.tage,monate:T.monate,konten:n.konto?[n.konto]:[],letzte:null};
      if(v){
        L.splice(L.indexOf(v),1);
        x.letzte=v.letzte; x.konten=v.konten;
        if(v.status!=='aktiv') x.vermisst=true;
        else {
          if(TAKT[v.rhythmus]||!TAKT[n.rhythmus]){ x.rhythmus=v.rhythmus; x.tage=v.tage; x.monate=v.monate; x.betrag=v.betrag; x.proMonat=v.proMonat; }
          if(Math.abs(v.betrag-n.betrag)>n.betrag*0.01) x.anders=v.betrag;
        }
      } else offen.push(x);
      x.naechste=x.letzte?naechste(x,x.letzte,false,heute):naechste(x,n.naechste,true,heute);
      alle.push(x);
    });
    L.forEach(function(v){
      var k=namen.find(function(k){ return heisst(k,N[k],v); }), x=Object.assign({},v,{n:k==null?{}:N[k],naechste:naechste(v,v.letzte,false,heute)});
      var d=v.status==='aktiv'&&offen.find(function(h){ return h.rhythmus===v.rhythmus&&Math.abs(h.betrag-v.betrag)<=h.betrag*0.01; });
      if(d&&k==null) x.evtl=d.name;
      alle.push(x);
    });
    alle.forEach(function(x){
      if(x.n.status==='kein-vertrag') return;
      if(x.status!=='aktiv'||x.n.status==='gekuendigt'){ o.beendet.push(x); return; }
      o.summe+=x.proMonat||0;
      if(x.naechste&&(!o.naechste||x.naechste<o.naechste.naechste)) o.naechste=x;
      o[x.art==='vertrag'?'vertrag':'zahlung'].push(x);
    });
    [o.vertrag,o.zahlung].forEach(function(l){ l.sort(function(a,b){ return (b.proMonat||0)-(a.proMonat||0)||(a.name<b.name?-1:1); }); });
    // Fristen kommen nur aus den Notizen: Im Kontoauszug stehen keine
    namen.forEach(function(k){ var f=N[k];
      if(f.kuendigenBis&&!f.status&&f.kuendigenBis>=heute) o.fristen.push({name:k,am:f.kuendigenBis,tage:tageBis(f.kuendigenBis,heute),notiz:f.notiz||''}); });
    o.fristen.sort(function(a,b){ return a.am<b.am?-1:1; });
    // Ältester Kontostand zählt: Ist ein Export alt, fehlen dort neue Zahlungen
    var st=V&&V.datenBis?Object.keys(V.datenBis).map(function(k){ return {konto:k,d:V.datenBis[k]}; }).sort(function(a,b){ return a.d<b.d?-1:1; }):[];
    if(st.length){ o.staende=st; o.datenBis=st[st.length-1].d; o.alt=tageBis(heute,st[0].d)>45; }
    return o;
  };

  root.renderVertraege=function(V,N){
    function $(id){ return document.getElementById(id); }
    function el(tag,cls,txt){ var n=document.createElement(tag); if(cls) n.className=cls; if(txt!=null) n.textContent=txt; return n; }
    function eur(v){ return Number(v).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
    function rund(v){ return Math.round(v).toLocaleString('de-DE')+' €'; }
    function dd(s){ return s.slice(8,10)+'.'+s.slice(5,7)+'.'+s.slice(0,4); }
    var heute=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
    var A=root.vertragsAnsicht(V,N,heute);

    $('vtFristCard').hidden=!A.fristen.length;
    A.fristen.forEach(function(f){
      var li=el('li',f.tage<=14?'crit':f.tage<=42?'soon':''), d=el('div');
      d.appendChild(el('div','t-title',f.name)); d.appendChild(el('div','t-why','Kündigen bis '+dd(f.am)+(f.notiz?' · '+f.notiz:'')));
      li.appendChild(d); li.appendChild(el('span','days',f.tage===0?'heute':f.tage===1?'morgen':'in '+f.tage+' Tagen')); $('vtFristen').appendChild(li);
    });
    $('vtLeer').hidden=!!V;
    if(!V&&!A.vertrag.length&&!A.beendet.length) return;
    if(V) $('vtStand').textContent='Buchungen bis '+dd(A.datenBis);
    [[rund(A.summe),'pro Monat','im Schnitt, alles Bekannte'],[rund(A.summe*12),'pro Jahr','hochgerechnet'],
     [String(A.vertrag.length+A.zahlung.length),'aktive Zahlungen',A.vertrag.length+' Verträge und Abos'],
     [A.naechste?dd(A.naechste.naechste).slice(0,6):'–','nächste Abbuchung',A.naechste?A.naechste.name+', '+eur(A.naechste.betrag):'']
    ].forEach(function(k){ var n=el('div','k'); n.appendChild(el('b',null,k[0])); n.appendChild(el('small',null,k[1])); n.appendChild(el('span','sub',k[2])); $('vtKpis').appendChild(n); });
    if(V) $('vtHinweis').textContent=(A.alt?'Ein Export ist älter als 45 Tage. Lege eine neue CSV in Drive ab. ':'')+
      'Automatisch erkannt, also bitte als Vorschlag lesen. Datenstand: '+A.staende.map(function(s){ return s.konto+' bis '+dd(s.d); }).join(', ')+'.';
    $('vtHinweis').classList.toggle('stale',A.alt);

    function liste(box,L,leer,beendet){
      if(!L.length){ $(box).appendChild(el('li','empty',leer)); return; }
      L.forEach(function(v){
        var li=el('li'), d=el('div'), r=el('div','vt-betrag');
        d.appendChild(el('div','t-title',v.name));
        var wann=v.letzte?'zuletzt '+dd(v.letzte):'';
        d.appendChild(el('div','t-why',[v.rhythmus,v.konten.join(' und '),beendet?(v.n.status==='gekuendigt'?'gekündigt'+(v.n.endet?', endet '+dd(v.n.endet):''):'evtl. beendet'):'',
          !beendet&&v.naechste?'nächste ca. '+dd(v.naechste):wann,v.hand&&!v.letzte?'von dir eingetragen':''].filter(Boolean).join(' · ')));
        if(!beendet&&v.vermisst) d.appendChild(el('div','age','Seit '+dd(v.letzte)+' keine Abbuchung mehr gesehen'));
        if(!beendet&&v.anders!=null) d.appendChild(el('div','age','Abgebucht: '+eur(v.anders)+', eingetragen: '+eur(v.n.betrag)));
        if(v.evtl) d.appendChild(el('div','age','Vielleicht dasselbe wie „'+v.evtl+'“'));
        if(v.n.notiz) d.appendChild(el('div','t-why',v.n.notiz));
        r.appendChild(el('b',null,eur(v.betrag)));
        if(!beendet&&v.monate!==1&&v.proMonat!=null) r.appendChild(el('small',null,eur(v.proMonat)+' im Monat'));
        li.appendChild(d); li.appendChild(r); $(box).appendChild(li);
      });
    }
    $('vtVertragCard').hidden=false; $('vtZahlungCard').hidden=!V; $('vtBeendetCard').hidden=!V&&!A.beendet.length;
    $('vtVertragN').textContent=A.vertrag.length; $('vtZahlungN').textContent=A.zahlung.length; $('vtBeendetN').textContent='('+A.beendet.length+')';
    liste('vtVertrag',A.vertrag,'Keine Verträge erkannt.');
    liste('vtZahlung',A.zahlung,'Keine weiteren wiederkehrenden Zahlungen erkannt.');
    liste('vtBeendet',A.beendet,'Nichts beendet.',true);
  };
})(typeof window!=='undefined'?window:globalThis);
