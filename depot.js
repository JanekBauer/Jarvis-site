// Tab „Depot“ (Trading-Journal). Zeigt nur an: Die Zahlen rechnet tools/depot-rechnen.mjs beim Bauen
// aus data/trading/*.json. Eintragen und Ändern läuft über Jarvis im Chat (siehe CLAUDE.md, Abschnitt „Trading“).
(function(){
  function $(id){ return document.getElementById(id); }
  function el(tag, cls, txt){ var n=document.createElement(tag); if(cls) n.className=cls; if(txt!=null) n.textContent=txt; return n; }
  function nf(v,d){ return Number(v).toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d}); }
  function eur(v,d){ return v==null?'–':nf(v,d==null?0:d)+' €'; }
  function sgn(v,d){ return v==null?'–':(v>0.004?'+':v<-0.004?'−':'')+nf(Math.abs(v),d==null?0:d)+' €'; }
  function cl(v){ return v>0.005?'pos':v<-0.005?'neg':''; }
  function px(v){ return v==null||v===''?'–':nf(+v,+v<10?3:2); }
  // Kurse, Stop und Ziel in der Währung des Werts (USD wie bei Trading 212); Geld bleibt in Euro
  function sym(w){ return !w||w==='EUR'?'€':w==='USD'?'$':w; }
  function wpx(v,w){ return v==null||v===''?'–':px(v)+' '+sym(w); }
  function qty(v){ return v==null||v===''?'–':nf(+v,+v%1?2:0); }
  function dd(iso){ return iso?iso.slice(8,10)+'.'+iso.slice(5,7)+'.'+iso.slice(0,4):''; }
  function pct(g,i){ return i?(g>=0?'+':'−')+nf(Math.abs(g/i*100),1)+' %':'–'; }
  var NE='— noch nicht erfasst';
  function tag(txt,cls){ return el('span','tag'+(cls?' '+cls:''),txt); }
  function labeled(label,txt){ var p=el('p'); p.appendChild(el('b',null,label)); p.appendChild(document.createTextNode(txt)); return p; }
  function list(items){ var ul=el('ul'); items.forEach(function(x){ ul.appendChild(el('li',null,x)); }); return ul; }
  function table(box,head,rows,right){
    box.textContent='';
    var t=el('table'), th=el('thead'), tr=el('tr');
    head.forEach(function(h,i){ tr.appendChild(el('th',right.indexOf(i)>=0?'r':null,h)); });
    th.appendChild(tr); t.appendChild(th);
    var tb=el('tbody');
    rows.forEach(function(r){
      var tr=el('tr');
      r.forEach(function(v,i){
        var c;
        if(v&&v.node){ c=el('td'); c.appendChild(v.node); }
        else c=el('td',((right.indexOf(i)>=0?'r':'')+(v&&v.c?' '+v.c:'')).trim()||null,v&&v.t!=null?v.t:v);
        tr.appendChild(c);
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb); box.appendChild(t);
  }
  var ACT={buy:['Kauf','gain'],sell:['Verkauf','loss'],adjust:['Stop / Ziel anpassen','acc'],watch:['Beobachten',''],cover:['Eindecken','acc'],short:['Short','warn']};

  // Mini-Ampel: Morgen- (9:50), Mittags- (16:34) und Abendlauf (22:34). Eine Stunde nach Start: grün (Lauf ok) oder rot (Fehler oder fehlt).
  function berlin(){
    var p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(new Date()).map(function(x){ return [x.type,x.value]; }));
    return {d:p.year+'-'+p.month+'-'+p.day, min:(+p.hour)*60+(+p.minute), wd:p.weekday};
  }
  // Stop-Spalte: Hinweis, wenn bei Trading 212 kein (voller) Stop gefunden wurde, mit Uhrzeit der Abfrage (nur Anzeige)
  function stopZelle(p,txt,stand){
    var t={ohne:'kein Stop gefunden',teilweise:'Stop nur für einen Teil',unklar:'Stop nicht sicher lesbar'}[p.stopAuftrag];
    if(!t) return txt;
    var n=el('span'), d=stand?new Date(stand):null; n.appendChild(document.createTextNode(txt)); n.appendChild(document.createElement('br'));
    n.appendChild(tag(t,p.stopAuftrag==='ohne'?'loss':'warn'));
    if(d) { var z=el('small','sig-meta','Stand '+d.toLocaleString('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})); z.style.display='block'; n.appendChild(z); }
    return {node:n};
  }
  function ampel(T){
    var box=$('ampelBox'), tag=$('ampelTag'), lp=$('jLamps'); if(!box&&!lp) return;
    var now=berlin(); if(box) box.textContent=''; if(lp) lp.textContent='';
    var WT={Mon:'Mo',Tue:'Di',Wed:'Mi',Thu:'Do',Fri:'Fr',Sat:'Sa',Sun:'So'};
    if(tag) tag.textContent=dd(now.d).slice(0,6)+' · '+(WT[now.wd]||now.wd);
    if(now.wd==='Sat'||now.wd==='Sun'){ if(box) box.appendChild(el('p','empty','Heute keine Läufe (Wochenende).')); if(lp) lp.appendChild(el('span',null,'Heute keine Läufe')); return; }
    [{k:'Morgen',name:'Morgenlauf',zeit:'09:50',faellig:10*60+50},{k:'Mittag',name:'Mittagslauf',zeit:'16:34',faellig:17*60+34},{k:'Abend',name:'Abendlauf',zeit:'22:34',faellig:23*60+34}].forEach(function(s){
      var r=(T.berichte||[]).find(function(x){ return x.d===now.d && new RegExp(s.k,'i').test(x.title||''); });
      var st, txt, grund=((r&&r.fehler)||[]).join('; '); // der Bot meldet Fehler als eigene Liste, der Berichtstext zählt nicht
      if(r){ if(grund){ st='rot'; txt='Fehler'; } else { st='gruen'; txt='ok'; } }
      else if(now.min>=s.faellig){ st='rot'; txt='fehlt'; }
      else { st=''; txt='wartet'; }
      if(lp){ var ls=el('span','lamp'); ls.appendChild(el('i','ampel-dot'+(st?' '+st:''))); ls.appendChild(document.createTextNode(s.k+' '+s.zeit+' '+txt)); if(grund) ls.title=grund; lp.appendChild(ls); }
      if(box){
        var row=el('div','ampel-row'), l=el('div');
        l.appendChild(el('b',null,s.name)); l.appendChild(el('small',null,'Start '+s.zeit+' Uhr'+(grund?' · '+grund:'')));
        var dot=el('span','ampel-dot'+(st?' '+st:'')); dot.setAttribute('role','img'); dot.setAttribute('aria-label',txt);
        row.appendChild(l); row.appendChild(dot); row.appendChild(el('span','ampel-txt',txt));
        box.appendChild(row);
      }
    });
  }

  // Bausteine des Detailfensters (gemeinsam für geschlossene und offene Trades)
  function openDlg(titel, build){
    var dlg=$('trdDetail'), body=$('trdDetailBody'); if(!dlg||!body) return;
    $('trdDetailTitel').textContent=titel;
    body.textContent='';
    build(body);
    $('trdDetailZu').onclick=function(){ dlg.close(); };
    if(!dlg.open) dlg.showModal();
  }
  // Kacheln oben: [Titel, Wert, Klasse]
  function dlKpis(body, items){
    var kp=el('div','dd-kpis');
    items.forEach(function(k){ var c=el('div','dd-kpi'+(k[2]?' '+k[2]:'')); c.appendChild(el('small',null,k[0])); c.appendChild(el('b',null,k[1])); kp.appendChild(c); });
    body.appendChild(kp);
  }
  // Gruppe: Beschriftung links (feste Breite), Wert rechts. Zeile: [Name, Wert, Klasse?]
  function dlGroup(body, title, rows){
    var s=el('section','dd-sec'); s.appendChild(el('h3',null,title));
    var dl=el('dl','dd-dl');
    rows.forEach(function(r){ dl.appendChild(el('dt',null,r[0])); dl.appendChild(el('dd',r[2]||null,r[1])); });
    s.appendChild(dl); body.appendChild(s);
  }
  // Fließtext (Begründung, Lehre) mit guter Zeilenlänge
  function dlText(body, title, txt){
    var s=el('section','dd-sec'); s.appendChild(el('h3',null,title)); s.appendChild(el('p','dd-text',txt)); body.appendChild(s);
  }

  // Historie eines Trades: jede Zeile ein Kauf (Gesamtpreis) oder Verkauf (Gewinn dieses Verkaufs), offen = noch nicht verkaufte Stück
  function dlHist(body, hist, offen){
    var s=el('section','dd-sec'); s.appendChild(el('h3',null,'Historie'));
    var gek=0, ver=0;
    (hist||[]).forEach(function(h){ if(h.art==='Kauf') gek+=h.stueck; else ver+=h.stueck; });
    s.appendChild(el('p','trd-txt','Gekauft '+qty(gek)+' · verkauft '+qty(ver)+(offen==null?'':' · offen '+qty(offen))));
    if(!(hist&&hist.length)){ s.appendChild(el('p','empty','Keine Einzelbuchungen vorhanden.')); body.appendChild(s); return; }
    var box=el('div','trd-table');
    table(box,['Datum','Uhrzeit','Art','Kurs','Stück','Gesamt / Gewinn'],hist.map(function(h){
      return [dd(h.d),h.t||'–',h.art,h.kursW!=null?wpx(h.kursW,h.waehrung):wpx(h.kurs,'EUR'),qty(h.stueck),
        h.art==='Kauf'?eur(h.gesamt,2):{t:sgn(h.gewinn,2),c:cl(h.gewinn)}];
    }),[3,4,5]);
    s.appendChild(box); body.appendChild(s);
  }

  // Fenster eines abgeschlossenen Trades: alle Daten, dazu die Analyse (Nachbetrachtung)
  function openTrade(t, revs){
    openDlg(t.name+' · geschlossen '+dd(t.geschlossen), function(body){
      var j=t.journal||{}, hasV=function(v){ return v!=null&&v!==''; };
      dlKpis(body,[
        ['Netto',sgn(t.netto,2),cl(t.netto)],
        ['Rendite',(t.rendite>=0?'+':'−')+nf(Math.abs(t.rendite),1)+' %',cl(t.rendite)],
        ['R',t.R==null?'–':(t.R>=0?'+':'−')+nf(Math.abs(t.R),2)+' R',cl(t.R)],
        ['Dauer',t.tage===1?'1 Tag':t.tage+' Tage','']
      ]);
      dlHist(body,t.historie,null);
      var cwT=t.waehrung||'EUR', fwT=cwT!=='EUR';
      dlGroup(body,'Preise',[
        ['Stop (erster)',hasV(j.stop0)?wpx(j.stop0,cwT):'–'],
        ['Einstieg',wpx(fwT&&t.einstiegW!=null?t.einstiegW:t.einstieg,cwT)],
        ['Ausstieg',wpx(fwT&&t.ausstiegW!=null?t.ausstiegW:t.ausstieg,cwT)],
        ['Ziel',hasV(j.target)?wpx(j.target,cwT):'–'],
        ['Stop (zuletzt)',hasV(j.stop)?wpx(j.stop,cwT):'–']
      ]);
      dlGroup(body,'Trade',[
        ['Eröffnet',dd(t.eroeffnet)||'–'],
        ['Geschlossen',dd(t.geschlossen)||'–'],
        ['Stück',qty(t.stueck)],
        ['ISIN',t.isin||'–']
      ]);
      dlGroup(body,'Kosten',[
        ['Brutto',sgn(t.brutto,2),cl(t.brutto)],
        ['Gebühren',eur(t.gebuehren||0,2)],
        ['Steuern',eur(t.steuern||0,2)]
      ]);
      dlGroup(body,'Journal',[
        ['Setup',t.setup||NE],
        ['Gemütslage',j.mood||NE],
        ['Bewertung',hasV(j.rating)?String(j.rating):NE],
        ['Stichworte',j.tags||NE]
      ]);
      dlText(body,'Warum gekauft', j.why||NE);
      dlText(body,'Lehre aus dem Trade', j.lesson||NE);
      body.appendChild(el('h3',null,'Analyse'));
      var rv=(revs||[]).find(function(v){ return v.id===t.id; });
      if(!rv){ body.appendChild(el('p','trd-txt','Noch keine Analyse. Sie kommt eine Woche nach dem Schließen.')); }
      else {
        body.appendChild(el('p','fit-lead',(rv.verdict||'')+(rv.net!=null?(rv.verdict?' · ':'')+sgn(+rv.net,2):'')));
        if(rv.summary) body.appendChild(el('p','trd-txt',rv.summary));
        if(rv.points&&rv.points.length) body.appendChild(list(rv.points));
        if(rv.lesson) body.appendChild(labeled('Mitnehmen: ',rv.lesson));
      }
    });
  }

  // Kursalter einer offenen Position: Tag und Uhrzeit des Kurses, ab 2 Stunden alt = veraltet
  function kursAlter(p){
    if(!p.kursVom) return null;
    var jetzt=new Date(new Date().toLocaleString("sv-SE",{timeZone:"Europe/Berlin"})); // Berliner Zeit als lokale Zeit
    var at=new Date(p.kursVom+"T"+(p.kursUhr||"23:59")+":00");
    return {text:dd(p.kursVom).slice(0,6)+(p.kursUhr?" "+p.kursUhr:""), alt:(jetzt-at)>2*3600*1000};
  }
  // Fenster einer offenen Position: Kurs und Stand, ohne Journal (das gibt es erst nach dem Schließen)
  function openPosition(p){
    openDlg(p.name+' · offen seit '+dd(p.seit), function(body){
      var cwP=p.waehrung||'EUR', fwP=cwP!=='EUR';
      var kP=fwP?p.kurseW:p.kurs, eP=fwP?p.einstiegW:p.einstieg, s0P=fwP?p.stop0W:p.stop0, stP=fwP?p.stopW:p.stop;
      var ka=kursAlter(p), kursTxt=kP==null?'kein Kurs':wpx(kP,cwP)+(ka?' ('+ka.text+')':'');
      // R = (Kurs − Einstieg) ÷ (Einstieg − erster Stop), in derselben Währung
      var R=(kP!=null&&s0P!=null&&eP!==s0P)?(kP-eP)/(eP-s0P):null;
      dlKpis(body,[
        ['Kurs',kursTxt,ka&&ka.alt?'alt':''],
        ['Unrealisiert',p.unrealisiert==null?'–':sgn(p.unrealisiert,2),cl(p.unrealisiert)],
        ['R',R==null?'–':(R>=0?'+':'−')+nf(Math.abs(R),2)+' R',cl(R)],
        ['Börsentage',String(p.boersentage),'']
      ]);
      dlHist(body,p.historie,p.stueck);
      dlGroup(body,'Preise',[
        ['Einstieg',wpx(eP,cwP)],
        ['Stop (erster)',wpx(s0P,cwP)],
        ['Stop (aktuell)',wpx(stP,cwP)],
        ['Ziel',wpx(p.ziel,cwP)],
        ['Risiko bis Stop',p.risikoBisStop==null?'–':(p.risikoBisStop>0?eur(p.risikoBisStop,2):'abgesichert')]
      ]);
      dlGroup(body,'Position',[
        ['Stück',qty(p.stueck)],
        ['Wert',eur(p.wert,2)],
        ['Seit',dd(p.seit)||'–'],
        ['Verkauft',p.verkauft>0?qty(p.verkauft)+' · realisiert '+sgn(p.realisiert,2):'–'],
        ['Setup',p.setup||NE],
        ['ISIN',p.isin||'–']
      ]);
      dlGroup(body,'Gewinnregel',[
        ['Stand',p.regel&&p.regel.text?p.regel.text:'–']
      ]);
    });
  }


  // Trading Journal: Kontokurve aus den geschlossenen Trades (Netto nach Gebühren und Steuern)
  function renderJournal(TR,stand){
    var box=$('trdJournal'), kp=$('jKpis'); if(!box||!kp) return;
    var rows=TR.slice().sort(function(a,b){ return (a.geschlossen||'')<(b.geschlossen||'')?-1:1; });
    var cum=0, gw=0, gl=0, ev=[];
    rows.forEach(function(t){ var n=Number(t.netto)||0; cum+=n; if(n>0.005) gw+=n; else if(n<-0.005) gl+=n; ev.push({d:t.geschlossen,v:cum}); });
    // Diagramm: je Tag ein Knotenpunkt (Stand nach dem letzten Trade des Tages), damit mehrere Trades am selben Tag keine senkrechten Striche ergeben
    var days=[];
    ev.forEach(function(e){ if(days.length&&days[days.length-1].d===e.d) days[days.length-1].v=e.v; else days.push({d:e.d,v:e.v}); });
    var pts=[0].concat(ev.map(function(e){ return e.v; }));
    var win=rows.filter(function(t){ return (+t.netto||0)>0.005; }), los=rows.filter(function(t){ return (+t.netto||0)<-0.005; });
    var rr=rows.filter(function(t){ return t.R!=null; });
    var avgR=rr.length?rr.reduce(function(a,t){ return a+t.R; },0)/rr.length:null;
    var pk=0, mdd=0; pts.forEach(function(v){ pk=Math.max(pk,v); mdd=Math.max(mdd,pk-v); });
    kp.textContent='';
    function kk(label,val,cls){ var k=el('div','k'); k.appendChild(el('b',cls||null,val)); k.appendChild(el('small',null,label)); kp.appendChild(k); }
    var has=rows.length>0;
    kk('Nettogewinn',has?sgn(cum,2):'–',has?cl(cum):'');
    kk('Trefferquote',has?nf(win.length/rows.length*100,1)+' %':'–');
    kk('Profitfaktor',has&&gl<0?nf(gw/Math.abs(gl),2):'–');
    kk('Trades',String(rows.length));
    kk('Ø Gewinn',win.length?sgn(gw/win.length,2):'–',win.length?'pos':'');
    kk('Ø Verlust',los.length?sgn(gl/los.length,2):'–',los.length?'neg':'');
    kk('Ø R je Trade',avgR==null?'–':(avgR>=0?'+':'−')+nf(Math.abs(avgR),2)+' R',avgR==null?'':cl(avgR));
    kk('Max. Drawdown',has?(mdd?'−'+nf(mdd,2)+' €':'0,00 €'):'–',mdd?'neg':'');
    box.textContent='';
    if(!has){ box.appendChild(el('p','empty','Die Kontokurve erscheint, sobald der erste Trade geschlossen ist.')); return; }
    var W=640,H=200,PL=48,PR=16,PT=16,PB=30;
    var dn=function(iso){ return Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10))/864e5; };
    var d0=rows[0].eroeffnet||rows[0].geschlossen, dEnd=stand&&stand>rows[rows.length-1].geschlossen?stand:rows[rows.length-1].geschlossen;
    var span0=Math.max(1,dn(dEnd)-dn(d0));
    var X=function(iso){ return PL+(dn(iso)-dn(d0))/span0*(W-PL-PR); };
    var cpts=[0].concat(days.map(function(e){ return e.v; }));
    var lo=Math.min.apply(null,cpts), hi=Math.max.apply(null,cpts), span=(hi-lo)||1;
    var Y=function(v){ return PT+(1-(v-lo)/span)*(H-PT-PB); };
    var series=[{d:d0,v:0}].concat(days); if(dEnd>rows[rows.length-1].geschlossen) series.push({d:dEnd,v:cum});
    var line=series.map(function(p){ return X(p.d).toFixed(1)+','+Y(p.v).toFixed(1); }).join(' ');
    var lastX=X(dEnd);
    box.appendChild(el('h3',null,'Kontokurve: kumulierter Gewinn netto in €'));
    var ticks='';
    for(var k=0;k<=3;k++){ var tv=lo+(hi-lo)*k/3; ticks+='<line class="grid" x1="'+PL+'" x2="'+(W-PR)+'" y1="'+Y(tv).toFixed(1)+'" y2="'+Y(tv).toFixed(1)+'"/><text x="'+(PL-8)+'" y="'+(Y(tv)+4).toFixed(1)+'" text-anchor="end">'+nf(tv,0)+'</text>'; }
    var area=line+' '+lastX.toFixed(1)+','+(H-PB)+' '+X(d0).toFixed(1)+','+(H-PB);
    var dots=days.map(function(e){ return '<circle class="dot" cx="'+X(e.d).toFixed(1)+'" cy="'+Y(e.v).toFixed(1)+'" r="4"/>'; }).join('');
    box.insertAdjacentHTML('beforeend',
      '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Kontokurve geschlossener Trades">'+ticks+
      (lo<0&&hi>0?'<line class="zero" x1="'+PL+'" x2="'+(W-PR)+'" y1="'+Y(0).toFixed(1)+'" y2="'+Y(0).toFixed(1)+'"/>':'')+
      '<polygon class="area" points="'+area+'"/>'+
      '<polyline class="line" points="'+line+'"/>'+dots+
      '<text x="'+PL+'" y="'+(H-8)+'" text-anchor="start">'+dd(d0)+'</text><text x="'+(W-PR)+'" y="'+(H-8)+'" text-anchor="end">heute</text></svg>');
  }

  window.renderTrading=function(T){
    var E=T.echt, dp=T.depot||{};
    $('bDepot').textContent=T.jetztKaufen||''; // Zahl am Tab: nur Kaufsignale, bei denen der Kauf jetzt möglich ist
    var K=T.konto||null, kOk=!!(K&&K.ok), kStand=K&&K.stand?new Date(K.stand):null;
    var kTxt=kOk&&kStand&&!isNaN(kStand)?'Konto '+kStand.toLocaleString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' Uhr':'Konto: Stand unbekannt';
    $('trdMeta').textContent='Trading 212 · Stand '+dd(T.stand)+' · '+kTxt;
    var qd=$('qDepV'); if(qd) qd.textContent=String(T.offeneSignale||0);

    // Eingeklappt: Depotwert und Gewinn. Gewinn wechselt beim Antippen zwischen Prozent und Euro.
    var top=$('trdTop'); top.textContent='';
    function stat(box,label,val,cls){ var k=el('div','k'); var b=el('b',cls||null,val); k.appendChild(b); k.appendChild(el('small',null,label)); box.appendChild(k); return b; }
    var kWert=kOk&&K.gesamt!=null?K.gesamt:null; // Depotwert = Gesamtwert des Kontos (Cash + Positionen)
    stat(top,'Depotwert',kWert!=null?eur(kWert):'Stand unbekannt');
    // Kapital: Cash (frei zum Kaufen) und Wert der offenen Positionen. Vorrang hat der Konto-Stand von Trading 212 (Bot), sonst die Rechnung.
    var kFrei=kOk&&K.cash!=null?K.cash:E.cash, kInPos=kOk&&K.depotwert!=null&&K.cash!=null?K.depotwert-K.cash:E.wert-E.cash;
    stat(top,'In Positionen',eur(kInPos));
    stat(top,'Frei zum Kaufen',eur(kFrei));
    // Gewinn = netto mit Zinsen (Trades nach Gebühren und Steuern plus Zinsen auf Cash)
    var gp=pct(E.gewinn,E.eingezahlt), ge=sgn(E.gewinn,2);
    var gb=stat(top,'Gewinn',gp,'tgl '+(E.gewinn>0.005?'gain':E.gewinn<-0.005?'loss':''));
    gb.dataset.pct=gp; gb.dataset.eur=ge; gb.dataset.show='pct'; gb.setAttribute('role','button'); gb.setAttribute('tabindex','0');
    gb.title='Antippen: Prozent oder Euro'; gb.setAttribute('aria-label','Gewinn, antippen wechselt zwischen Prozent und Euro');
    // Journal-Kennzahlen aus den geschlossenen Trades (gleiche Zahlen wie in der Zeile darunter)
    var sT=T.statistik||{};

    // Aufgeklappt: weitere Kennzahlen
    var kp=$('trdKpis'); kp.textContent='';
    [['Eingezahlt',eur(E.eingezahlt),dp.naechsteEinzahlung?'nächste Einzahlung '+dd(dp.naechsteEinzahlung)+' (+'+eur(dp.monthly)+')':''],
     ['Zinsen bisher',eur(E.zinsen,2),'auf Cash'],
     ['Offene Positionen',E.offen+(dp.maxOpen?' / '+dp.maxOpen:''),dp.risk?'Risiko je Trade '+eur(dp.risikoEur)+' ('+nf(dp.risk,1)+' %)':'']
    ].forEach(function(it){ var k=el('div','k'); k.appendChild(el('b',null,it[1])); k.appendChild(el('small',null,it[0])); if(it[2]) k.appendChild(el('span','sub',it[2])); kp.appendChild(k); });

    // Signale
    var sigF='open';
    var HOTK={kaufen:1,verkaufen:1,anpassen:1};
    function drawSigs(){
      // Kaufempfehlungen „JETZT“ stehen schon im Kasten „Jetzt handeln“ oben: in der Liste nicht noch einmal zeigen.
      var L=(T.signale||[]).filter(function(g){ var op=g.status==='open'&&!g.abgelaufen; if(sigF==='open'&&op&&HOTK[g.empfehlung]&&!g.lage) return false; return sigF==='all'||(sigF==='open'?op:!op); });
      $('trdSigCount').textContent=T.offeneSignale||0;
      var box=$('trdSigs'); box.textContent='';
      if(!L.length){ box.appendChild(el('p','empty',sigF==='open'?((T.offeneSignale||0)>0?'Alle offenen Signale stehen oben unter „Jetzt handeln“.':'Keine offenen Signale. Der Swing-Bot (werktags 9:50, 16:34 und 22:34) trägt neue ein, sobald ein Wert deine Regeln erfüllt.'):'Noch nichts erledigt.')); return; }
      fill(box,L.slice(0,30));
    }
    var HOT={kaufen:['KAUFEMPFEHLUNG – JETZT','gain','buy'],verkaufen:['VERKAUFSEMPFEHLUNG – JETZT','loss','sell'],anpassen:['STOP JETZT ANPASSEN','acc','adj']};
    // Ausgelöst, aber der Kurs passt nicht mehr (tools/depot-rechnen.mjs, lageVon): kein „JETZT“, sondern der Grund
    var LAGE={limit:'Nicht kaufen: Kurs über dem Limit',stop:'Nicht kaufen: Kurs am Stop',marke:'Abwarten: Kurs unter der Marke'};
    var ENG=window.matchMedia&&matchMedia('(max-width:699px)').matches; // Handy: nur die erste „JETZT“-Karte offen
    function fill(box,L){
      var auf=0;
      L.forEach(function(g){
        var a=ACT[g.action]||[g.action,''], open=g.status==='open'&&!g.abgelaufen, hot=open&&!g.lage&&HOT[g.empfehlung];
        if(open&&!hot&&g.src==='bot'&&g.action==='buy') a=[LAGE[g.lage]||'Wartet auf Auslöser','warn']; // Kauf erst, wenn der Bot „JETZT KAUFEN“ meldet
        var c=el('details','sig'+(open?'':' done')+(hot?' hot '+hot[2]:'')); if(hot&&(!ENG||!auf++)) c.open=true;
        var sum=el('summary','sig-sum');
        sum.appendChild(el('span','sig-nm',g.name));
        if(g.firma) sum.appendChild(el('span','sig-kurz',g.firma)); // Firma gleich sichtbar, ohne Aufklappen
        sum.appendChild(tag(hot?hot[0]:a[0],hot?hot[1]:a[1]));
        var st=g.status==='done'?['umgesetzt','gain']:g.status==='skipped'?['ignoriert','']:(g.status==='expired'||g.abgelaufen)?['abgelaufen','warn']:null;
        if(st) sum.appendChild(tag(st[0],st[1]));
        var bo=open&&g.beob?g.beob:null; // Stand des letzten Bot-Laufs (Kurs), nur solange das Signal offen ist
        var WTG=['So','Mo','Di','Mi','Do','Fr','Sa'];
        function kursZeit(o){ if(!o||!o.kursTag) return ''; var w=WTG[new Date(o.kursTag+'T12:00:00').getDay()]; return w+' '+dd(o.kursTag).slice(0,6)+(o.kursUhr?' '+o.kursUhr:''); }
        var cu=g.cur?' '+g.cur:'';
        function pxc(v){ return v==null||v===''?'–':px(v)+cu; }
        if(g.action!=='watch'&&g.entry){
          // Eingeklappt, ohne Aufklappen lesbar: Zeile 1 Kurs (mit Tag und Uhrzeit) | Einstieg | Stop, Zeile 2 Ziel | Stück | Wert in €
          var wert=g.qty==null||g.qty===''?null:(g.entryEur!=null?+g.qty*+g.entryEur:(g.cur==='EUR'||!g.cur?+g.qty*+g.entry:null)); // Wert = Stück × Einstiegskurs in €, so ist es umrechenbar (anderer Kurs: Stück = Betrag ÷ Kurs in €)
          var lvS=el('div','lv'), lvCs=[
            ['Kurs',bo&&bo.kurs!=null?pxc(bo.kurs):'–',bo?kursZeit(bo):''],
            ['Einstieg',pxc(g.entry)],['Stop',pxc(g.stop)],
            ['Ziel',pxc(g.target)],['Stück',qty(g.qty)],['Wert Einstieg',eur(wert,2)]];
          lvS.style.gridTemplateColumns='repeat(3,minmax(0,1fr))';
          lvCs.forEach(function(x){ var d=el('div'); d.appendChild(el('small',null,x[0])); d.appendChild(el('b',null,x[1])); if(x[2]) d.appendChild(el('small',null,x[2])); lvS.appendChild(d); });
          sum.appendChild(lvS);
        }
        else if(g.entry){
          var kz='Marke '+px(g.entry)+' €';
          if(bo&&bo.kurs!=null) kz+=' · Kurs '+pxc(bo.kurs)+(bo.kursTag?' · '+kursZeit(bo):'')+(bo.abstandPct!=null&&g.level?' · '+(bo.abstandPct>=0?'+':'')+nf(bo.abstandPct,1)+' % zur Marke':'');
          sum.appendChild(el('span','sig-kurz',kz));
        }
        c.appendChild(sum);
        // Aufgeklappt: nur Beobachtung und Warum (Zahlen stehen schon in der eingeklappten Karte)
        var body=el('div','sig-body');
        if(bo&&bo.text){
          var bt=bo.am?new Date(bo.am).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):'';
          body.appendChild(labeled('Stand'+(bt?' (geändert '+bt+' Uhr)':'')+': ',bo.text));
        }
        if(g.trigger&&hot) body.appendChild(labeled('Auslöser: ',g.trigger)); // nur bei JETZT-Meldung
        if(g.why&&g.why.length){ body.appendChild(el('p','sig-meta','Warum')); body.appendChild(list(g.why)); }
        if(g.action==='watch'&&g.missing) body.appendChild(labeled('Wird zum Kaufsignal, wenn: ',g.missing));
        if(g.done) body.appendChild(el('p','sig-meta',(g.done.manual?'Selbst ausgelöst, ':'')+'umgesetzt am '+dd(g.done.d)+(g.done.q?': '+qty(g.done.q)+' Stück zu '+(g.done.pw!=null?wpx(g.done.pw,g.cur):wpx(g.done.p,'EUR')):'')));
        c.appendChild(body);
        box.appendChild(c);
      });
    }
    $('trdSigSeg').addEventListener('click',function(ev){
      var b=ev.target.closest('button[data-k]'); if(!b) return; sigF=b.dataset.k;
      this.querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed',x===b?'true':'false'); });
      drawSigs();
    });
    drawSigs();
    var HL=(T.signale||[]).filter(function(g){ return g.status==='open'&&!g.abgelaufen&&!g.lage&&HOT[g.empfehlung]; });
    $('trdAlertCard').hidden=!HL.length; $('trdAlertCount').textContent=HL.length;
    var ab=$('trdAlert'); ab.textContent=''; fill(ab,HL);

    // Freies Geld: Jedes Kaufsignal ist einzeln gerechnet, zusammen reicht das Geld oft nicht für alle.
    var GE=T.geld, gz=$('trdGeld');
    gz.hidden=!GE; (HL.length?ab:$('trdSigs')).before(gz);
    if(GE) gz.textContent=GE.reicht>=GE.von?'Freies Geld '+eur(GE.frei)+': reicht für alle '+GE.von+' Kaufsignale.':'Freies Geld '+eur(GE.frei)+': reicht in voller Größe für '+GE.reicht+' von '+GE.von+' Kaufsignalen.';

    // Regelvergleich auf dem Papier (tools/papier-vergleich.mjs)
    var PV=T.papier;
    $('papierCard').hidden=!(PV&&PV.seit);
    if(PV&&PV.seit){
      $('papierCount').textContent=PV.anzahl;
      if(!PV.anzahl){ $('papierTab').textContent=''; $('papierTab').appendChild(el('p','empty','Noch kein Trade seit '+dd(PV.seit)+'.')); }
      else table($('papierTab'),['Regeln','Ø je Trade','Treffer','Fertig','Offen'],PV.varianten.map(function(v){
        return [v.name,v.r==null?'–':{t:(v.r>=0?'+':'−')+nf(Math.abs(v.r),2)+' R',c:cl(v.r)},v.treffer==null?'–':v.treffer+' %',String(v.fertig),String(v.offen)];
      }),[1,2,3,4]);
      $('papierNote').textContent='Jedes ausgelöste Kaufsignal seit '+dd(PV.seit)+', nach Kosten gerechnet, offene Trades zum letzten Schlusskurs. Weiter Stop = 2,5 × ATR, Zeitstopp nach 20 statt 5 Börsentagen. Nur Rechnung, es wird nichts gekauft. Aussagekräftig erst ab etwa 30 fertigen Trades.';
    }

    // Lauf-Kontrolle: rot (eigene Karte), wenn ein fälliger Lauf (9:50 / 16:34 / 22:34 Berlin) fehlt. Grün steht bei den Bot-Aktionen.
    var LS=T.lauf, lb=$('trdLauf');
    if(LS&&LS.status==='rot'){
      lb.hidden=false; lb.textContent=''; lb.className='card span-3 trd trd-lauf rot';
      lb.appendChild(el('strong',null,'Achtung: Swing-Bot-Lauf fehlt oder ist fehlgeschlagen'));
      lb.appendChild(el('p',null,'Fehlt: '+LS.fehlt.map(function(f){ var q=f.split(' '); return dd(q[0])+' '+q[1]; }).join(', ')+'. Bitte im Actions-Tab (swing-bot) nachsehen.'));
      lb.appendChild(el('p','sig-meta',LS.letzter?'Letzter Bericht: '+dd(LS.letzter.d)+' · '+LS.letzter.title:'Noch kein Bericht'));
    } else lb.hidden=true;

    // Offene Positionen mit fälliger Gewinnregel
    var P=T.positionen||[];
    $('trdPosCount').textContent=P.length;
    if(!P.length){ $('trdPos').textContent=''; $('trdPos').appendChild(el('p','empty','Keine offenen Positionen.')); }
    else table($('trdPos'),['Wertpapier','Stück','Ø Einstieg','Kurs','Gewinn','Wert','Unrealisiert','Stop','Risiko bis Stop','Börsentage','Gewinnregel'],P.map(function(p){
      var rg=p.regel||{}, nm=el('span'); nm.appendChild(document.createTextNode(p.name));
      if(p.verkauft>0){ nm.appendChild(el('small','sig-meta',qty(p.verkauft)+' verkauft, realisiert '+sgn(p.realisiert,2))); nm.lastChild.style.display='block'; }
      var cwR=p.waehrung||'EUR', fwR=cwR!=='EUR', kR=fwR?p.kurseW:p.kurs, eR=fwR?p.einstiegW:p.einstieg, sR=fwR?p.stopW:p.stop;
      var gpc=kR&&eR?(kR/eR-1)*100:null;
      return [{node:nm},qty(p.stueck),wpx(eR,cwR),kR==null?'–':(function(ka){ return ka?{t:wpx(kR,cwR)+' ('+ka.text+')'+(ka.alt?' · veraltet':''),c:ka.alt?'kurs-alt':''}:wpx(kR,cwR); })(kursAlter(p)),{t:gpc==null?'–':(gpc>=0?'+':'−')+nf(Math.abs(gpc),1)+' %',c:cl(gpc)},eur(p.wert,2),
        {t:p.unrealisiert==null?'–':sgn(p.unrealisiert,2),c:cl(p.unrealisiert)},stopZelle(p,wpx(sR,cwR),T.konto&&T.konto.stand),p.risikoBisStop==null?'–':(p.risikoBisStop>0?eur(p.risikoBisStop,2):'abgesichert'),String(p.boersentage),
        {node:tag(rg.text||'–',rg.art)}];
    }),[1,2,3,4,5,6,7,8,9]);
    if(T.konto&&T.konto.stopsNote) $('trdPos').appendChild(el('p','sig-meta',T.konto.stopsNote));
    // Zeile anklicken öffnet das Fenster der Position
    $("trdPos").querySelectorAll("tbody tr").forEach(function(tr,i){ tr.className="clk-row"; tr.tabIndex=0; tr.setAttribute("role","button"); tr.onclick=function(){ openPosition(P[i]); }; tr.onkeydown=function(e){ if(e.key==="Enter") openPosition(P[i]); }; });


    // Geschlossene Trades
    var TR=T.trades||[], st=T.statistik||{};
    $('trdTrCount').textContent=TR.length;
    renderJournal(TR,T.stand);
    var JS=window.__trdJ||(window.__trdJ={setup:'Alle',day:null,month:null});
    function drawTrades(){
      var setups=['Alle'];
      TR.forEach(function(t){ var v=t.setup||NE; if(setups.indexOf(v)<0) setups.push(v); });
      if(setups.indexOf(JS.setup)<0) JS.setup='Alle';
      var fb=$('trdTrFilter'); fb.textContent='';
      setups.forEach(function(sv){
        var b=el('button',null,sv); b.type='button'; b.setAttribute('aria-pressed',sv===JS.setup?'true':'false');
        b.onclick=function(){ JS.setup=sv; drawTrades(); }; fb.appendChild(b);
      });
      var dfb=$('trdDayFilter'); dfb.textContent=''; dfb.hidden=!JS.day;
      if(JS.day){
        dfb.appendChild(document.createTextNode('Gefiltert auf '+dd(JS.day)+' · '));
        var cb=el('button',null,'Filter aufheben'); cb.type='button'; cb.onclick=function(){ JS.day=null; drawCal(); drawTrades(); }; dfb.appendChild(cb);
      }
      var L=TR.filter(function(t){ return (JS.setup==='Alle'||(t.setup||NE)===JS.setup)&&(!JS.day||t.geschlossen===JS.day||t.eroeffnet===JS.day); });
      $('trdTrCount').textContent=L.length;
      if(!L.length){ $('trdTrades').textContent=''; $('trdTrades').appendChild(el('p','empty',TR.length?'Keine Trades für diesen Filter.':'Noch keine geschlossenen Trades.')); return; }
      table($('trdTrades'),['Geschlossen','Wertpapier','Stück','Einstieg','Ausstieg','Dauer','Gebühren','Steuern','Netto','Rendite','R','Setup'],L.map(function(t){
        var fwL=(t.waehrung||'EUR')!=='EUR';
        return [dd(t.geschlossen),t.name,qty(t.stueck),wpx(fwL&&t.einstiegW!=null?t.einstiegW:t.einstieg,fwL?t.waehrung:'EUR'),wpx(fwL&&t.ausstiegW!=null?t.ausstiegW:t.ausstieg,fwL?t.waehrung:'EUR'),t.tage===1?'1 Tag':t.tage+' Tage',eur(t.gebuehren||0,2),eur(t.steuern||0,2),{t:sgn(t.netto,2),c:cl(t.netto)},
          {t:(t.rendite>=0?'+':'−')+nf(Math.abs(t.rendite),1)+' %',c:cl(t.netto)},t.R==null?'–':(t.R>=0?'+':'−')+nf(Math.abs(t.R),2)+' R',t.setup||{t:NE,c:'muted'}];
      }),[2,3,4,6,7,8,9,10]);
      $('trdTrades').querySelectorAll('tbody tr').forEach(function(tr,i){
        tr.className='clk-row'; tr.tabIndex=0; tr.setAttribute('role','button');
        tr.onclick=function(){ openTrade(L[i],T.reviews||[]); };
        tr.onkeydown=function(e){ if(e.key==='Enter') openTrade(L[i],T.reviews||[]); };
      });
    }
    // Kalender: realisierter Gewinn netto am Tag, an dem ein Trade geschlossen wurde (Teilverkäufe liegen nicht einzeln vor)
    var by={}; TR.forEach(function(t){ if(t.geschlossen) by[t.geschlossen]=(by[t.geschlossen]||0)+(+t.netto||0); });
    var ev={}; TR.forEach(function(t){ if(t.eroeffnet) ev[t.eroeffnet]=1; if(t.geschlossen) ev[t.geschlossen]=1; });
    if(!JS.month){ var lastD=TR.length?TR.map(function(t){ return t.geschlossen||''; }).sort().pop():''; JS.month=(lastD||T.stand||'').slice(0,7); }
    function drawCal(){
      var box=$('trdCal'); box.textContent='';
      if(!JS.month){ box.appendChild(el('p','empty','Noch keine Trades.')); $('trdCalMonth').textContent=''; return; }
      var y=+JS.month.slice(0,4), m=+JS.month.slice(5,7), days=new Date(y,m,0).getDate(), off=(new Date(y,m-1,1).getDay()+6)%7;
      $('trdCalMonth').textContent=new Date(y,m-1,1).toLocaleDateString('de-DE',{month:'long',year:'numeric'});
      ['Mo','Di','Mi','Do','Fr','Sa','So'].forEach(function(d){ box.appendChild(el('div','dow',d)); });
      for(var i=0;i<off;i++) box.appendChild(el('div','day off'));
      for(var d=1;d<=days;d++){
        var key=y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'), v=by[key];
        var c=el('div','day'+(v==null?'':v>0?' win':' loss')+(JS.day===key?' sel':''));
        c.appendChild(el('small',null,String(d)));
        if(v!=null) c.appendChild(el('b',cl(v),sgn(v,0)));
        if(ev[key]){ c.dataset.day=key; c.tabIndex=0; c.setAttribute('role','button'); c.classList.add('hit');
          var pick=(function(k){ return function(){ JS.day=JS.day===k?null:k; drawCal(); drawTrades(); }; })(key);
          c.onclick=pick; c.onkeydown=function(e){ if(e.key==='Enter') pick.call(this); }; }
        box.appendChild(c);
      }
    }
    function moveMonth(n){ var d=new Date(+JS.month.slice(0,4),+JS.month.slice(5,7)-1+n,1); JS.month=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); drawCal(); }
    $('trdCalPrev').onclick=function(){ if(JS.month) moveMonth(-1); };
    $('trdCalNext').onclick=function(){ if(JS.month) moveMonth(1); };
    drawCal(); drawTrades();

    ampel(T);
    $('trdRules').textContent=T.regeln||'';
  };
})();
