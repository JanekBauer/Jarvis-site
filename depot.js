// Tab „Depot“ (Trading-Journal). Zeigt nur an: Die Zahlen rechnet tools/trading-calc.mjs beim Bauen
// aus data/trading/*.json. Eintragen und Ändern läuft über Jarvis im Chat (siehe CLAUDE.md, Abschnitt „Trading“).
(function(){
  function $(id){ return document.getElementById(id); }
  function el(tag, cls, txt){ var n=document.createElement(tag); if(cls) n.className=cls; if(txt!=null) n.textContent=txt; return n; }
  function nf(v,d){ return Number(v).toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d}); }
  function eur(v,d){ return v==null?'–':nf(v,d==null?0:d)+' €'; }
  function sgn(v,d){ return v==null?'–':(v>0.004?'+':v<-0.004?'−':'')+nf(Math.abs(v),d==null?0:d)+' €'; }
  function cl(v){ return v>0.005?'pos':v<-0.005?'neg':''; }
  function px(v){ return v==null||v===''?'–':nf(+v,+v<10?3:2); }
  function qty(v){ return v==null||v===''?'–':nf(+v,+v%1?2:0); }
  function dd(iso){ return iso?iso.slice(8,10)+'.'+iso.slice(5,7)+'.'+iso.slice(0,4):''; }
  function pct(g,i){ return i?(g>=0?'+':'−')+nf(Math.abs(g/i*100),1)+' %':'–'; }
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

  // Mini-Ampel: Morgenlauf (10:00) und Abendlauf (20:00). Vor 11:00 bzw. 21:00 keine Farbe, danach grün (Lauf ok), rot (Fehler oder fehlt).
  var FEHLER=/fehlten|nicht lesbar|Konto nicht gelesen|Fehler|Euro-Kurs/i;
  function berlin(){
    var p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(new Date()).map(function(x){ return [x.type,x.value]; }));
    return {d:p.year+'-'+p.month+'-'+p.day, min:(+p.hour)*60+(+p.minute), wd:p.weekday};
  }
  function ampel(T){
    var box=$('ampelBox'), tag=$('ampelTag'); if(!box) return;
    var now=berlin(); box.textContent='';
    var WT={Mon:'Mo',Tue:'Di',Wed:'Mi',Thu:'Do',Fri:'Fr',Sat:'Sa',Sun:'So'};
    tag.textContent=dd(now.d).slice(0,6)+' · '+(WT[now.wd]||now.wd);
    if(now.wd==='Sat'||now.wd==='Sun'){ box.appendChild(el('p','empty','Heute keine Läufe (Wochenende).')); return; }
    [{k:'Morgen',name:'Morgenlauf',zeit:'10:00',faellig:11*60},{k:'Abend',name:'Abendlauf',zeit:'20:00',faellig:21*60}].forEach(function(s){
      var r=(T.berichte||[]).find(function(x){ return x.d===now.d && new RegExp(s.k,'i').test(x.title||''); });
      var st, txt;
      if(r){ if(FEHLER.test(r.summary||'')){ st='rot'; txt='Fehler'; } else { st='gruen'; txt='ok'; } }
      else if(now.min>=s.faellig){ st='rot'; txt='fehlt'; }
      else { st=''; txt='wartet'; }
      var row=el('div','ampel-row'), l=el('div');
      l.appendChild(el('b',null,s.name)); l.appendChild(el('small',null,'Start '+s.zeit+' Uhr'));
      var dot=el('span','ampel-dot'+(st?' '+st:'')); dot.setAttribute('role','img'); dot.setAttribute('aria-label',txt);
      row.appendChild(l); row.appendChild(dot); row.appendChild(el('span','ampel-txt',txt));
      box.appendChild(row);
    });
  }

  // Fenster eines abgeschlossenen Trades: alle Daten, dazu die Analyse (Nachbetrachtung)
  function openTrade(t, revs){
    var dlg=$('trdDetail'), body=$('trdDetailBody'); if(!dlg||!body) return;
    $('trdDetailTitel').textContent=t.name+' · geschlossen '+dd(t.geschlossen);
    body.textContent='';
    var j=t.journal||{};
    table(body,['Feld','Wert'],[
      ['Netto',{t:sgn(t.netto,2),c:cl(t.netto)}],
      ['Brutto',{t:sgn(t.brutto,2),c:cl(t.brutto)}],
      ['Gebühren',eur(t.gebuehren||0,2)],
      ['Steuern',eur(t.steuern||0,2)],
      ['Rendite',(t.rendite>=0?'+':'−')+nf(Math.abs(t.rendite),1)+' %'],
      ['R',t.R==null?'–':(t.R>=0?'+':'−')+nf(Math.abs(t.R),2)+' R'],
      ['Eröffnet',dd(t.eroeffnet)||'–'],
      ['Geschlossen',dd(t.geschlossen)||'–'],
      ['Dauer',t.tage===1?'1 Tag':t.tage+' Tage'],
      ['Stück',qty(t.stueck)],
      ['Einstieg',px(t.einstieg)+' €'],
      ['Ausstieg',px(t.ausstieg)+' €'],
      ['Stop (erster)',j.stop0!=null&&j.stop0!==''?px(j.stop0)+' €':'–'],
      ['Stop (zuletzt)',j.stop!=null&&j.stop!==''?px(j.stop)+' €':'–'],
      ['Ziel',j.target!=null&&j.target!==''?px(j.target)+' €':'–'],
      ['Setup',t.setup||'–'],
      ['Gemütslage',j.mood||'–'],
      ['Bewertung',j.rating!=null&&j.rating!==''?String(j.rating):'–'],
      ['Stichworte',j.tags||'–'],
      ['ISIN',t.isin||'–']
    ],[1]);
    if(j.why) body.appendChild(labeled('Warum gekauft: ',j.why));
    if(j.lesson) body.appendChild(labeled('Lehre aus dem Trade: ',j.lesson));
    body.appendChild(el('h3',null,'Analyse'));
    var rv=(revs||[]).find(function(v){ return v.id===t.id; });
    if(!rv){ body.appendChild(el('p','trd-txt','Noch keine Analyse. Sie kommt eine Woche nach dem Schließen.')); }
    else {
      body.appendChild(el('p','fit-lead',(rv.verdict||'')+(rv.net!=null?(rv.verdict?' · ':'')+sgn(+rv.net,2):'')));
      if(rv.summary) body.appendChild(el('p','trd-txt',rv.summary));
      if(rv.points&&rv.points.length) body.appendChild(list(rv.points));
      if(rv.lesson) body.appendChild(labeled('Mitnehmen: ',rv.lesson));
    }
    $('trdDetailZu').onclick=function(){ dlg.close(); };
    if(!dlg.open) dlg.showModal();
  }

  window.renderTrading=function(T){
    var E=T.echt, B=T.etf, S=T.spar, dp=T.depot||{};
    $('bDepot').textContent=T.offeneSignale||'';
    var K=T.konto||null, kOk=!!(K&&K.ok), kStand=K&&K.stand?new Date(K.stand):null;
    var kTxt=kOk&&kStand&&!isNaN(kStand)?'Konto '+kStand.toLocaleString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' Uhr':'Konto: Stand unbekannt';
    $('trdMeta').textContent='Trading 212 · Stand '+dd(T.stand)+' · '+kTxt;
    var qd=$('qDepV'); if(qd) qd.textContent=String(T.offeneSignale||0);

    // Eingeklappt: Depotwert und Gewinn. Gewinn wechselt beim Antippen zwischen Prozent und Euro.
    var top=$('trdTop'); top.textContent='';
    function stat(box,label,val,cls){ var k=el('div','k'); var b=el('b',cls||null,val); k.appendChild(b); k.appendChild(el('small',null,label)); box.appendChild(k); return b; }
    var kWert=kOk&&K.gesamt!=null?K.gesamt:null; // Depotwert = Gesamtwert des Kontos (Cash + Positionen)
    stat(top,'Depotwert',kWert!=null?eur(kWert):'Stand unbekannt');
    var gp=pct(E.gewinn,E.eingezahlt), ge=sgn(E.gewinn,2);
    var gb=stat(top,'Gewinn',gp,'tgl '+(E.gewinn>0.005?'gain':E.gewinn<-0.005?'loss':''));
    gb.dataset.pct=gp; gb.dataset.eur=ge; gb.dataset.show='pct'; gb.setAttribute('role','button'); gb.setAttribute('tabindex','0');
    gb.title='Antippen: Prozent oder Euro'; gb.setAttribute('aria-label','Gewinn, antippen wechselt zwischen Prozent und Euro');

    // Aufgeklappt: weitere Kennzahlen
    var kp=$('trdKpis'); kp.textContent='';
    [['Eingezahlt',eur(E.eingezahlt),dp.naechsteEinzahlung?'nächste Einzahlung '+dd(dp.naechsteEinzahlung)+' (+'+eur(dp.monthly)+')':''],
     [kOk?'Cash (Konto)':'Cash',kOk?eur(K.cash):'Stand unbekannt',kOk?kTxt:'Konto nicht gelesen'],
     ['Zinsen bisher',eur(E.zinsen,2),'auf Cash'],
     ['Offene Positionen',E.offen+(dp.maxOpen?' / '+dp.maxOpen:''),dp.risk?'Risiko je Trade '+eur(dp.risikoEur)+' ('+nf(dp.risk,1)+' %)':'']
    ].forEach(function(it){ var k=el('div','k'); k.appendChild(el('b',null,it[1])); k.appendChild(el('small',null,it[0])); if(it[2]) k.appendChild(el('span','sub',it[2])); kp.appendChild(k); });

    // Gewinn brutto, Gebühren, Steuern, netto (geschlossene Trades), dazu Zinsen und Summe
    var st0=T.statistik||{};
    var neg=function(v){ return v?{t:'−'+nf(Math.abs(v),2)+' €',c:'neg'}:'0,00 €'; };
    table($('trdPnl'),['Posten','Betrag'],[
      ['Gewinn brutto (Trades)',{t:sgn(st0.brutto||0,2),c:cl(st0.brutto)}],
      ['Gebühren',neg(st0.gebuehren)],
      ['Steuern',neg(st0.steuern)],
      ['Gewinn netto (Trades)',{t:sgn(st0.netto||0,2),c:cl(st0.netto)}],
      ['Zinsen auf Cash',{t:sgn(E.zinsen||0,2),c:cl(E.zinsen)}],
      ['Gewinn gesamt',{t:sgn(E.gewinn,2),c:cl(E.gewinn)}]
    ],[1]);
    var pr=$('trdPnl').querySelectorAll('tbody tr'); if(pr.length) pr[pr.length-1].className='sum';

    // Vergleich Dein Depot, ETF, Sparbuch
    var N=S?S.kaufkraft:null;
    function inf(w){ return N!=null&&w!=null?[w-N]:'–'; }
    var rows=[
      ['Depotwert',eur(E.wert),B?eur(B.wert):'–',S?eur(S.wert):'–'],
      ['Eingezahlt',eur(E.eingezahlt),B?eur(B.eingezahlt):'–',S?eur(S.eingezahlt):'–'],
      ['Gewinn / Verlust',[E.gewinn],B?[B.gewinn]:'–',S?[S.gewinn]:'–'],
      ['Nach Inflation',inf(E.wert),B?inf(B.wert):'–',S?inf(S.wert):'–'],
      ['Realisiert',[E.realisiert],'–','–'],
      ['Zinsen auf Cash',[E.zinsen,2],'–','–'],
      ['Geschlossene Trades',String(E.geschlossen),'–','–']];
    var cmp=$('trdCmp'); cmp.textContent='';
    ['','Dein Depot','ETF','Sparbuch'].forEach(function(h,i){ cmp.appendChild(el('span','h'+(i?' v':''),h)); });
    rows.forEach(function(r){
      cmp.appendChild(el('span','k',r[0]));
      r.slice(1).forEach(function(c){ if(Array.isArray(c)) cmp.appendChild(el('span','v '+cl(c[0]),sgn(c[0],c[1]))); else cmp.appendChild(el('span','v',c)); });
    });

    // Signale
    var sigF='open';
    function drawSigs(){
      var L=(T.signale||[]).filter(function(g){ var op=g.status==='open'&&!g.abgelaufen; return sigF==='all'||(sigF==='open'?op:!op); });
      $('trdSigCount').textContent=T.offeneSignale||0;
      var box=$('trdSigs'); box.textContent='';
      if(!L.length){ box.appendChild(el('p','empty',sigF==='open'?'Keine offenen Signale. Der Swing-Bot (werktags 10:00 und 20:00) trägt neue ein, sobald ein Wert deine Regeln erfüllt.':'Noch nichts erledigt.')); return; }
      fill(box,L.slice(0,30));
    }
    var HOT={kaufen:['KAUFEMPFEHLUNG – JETZT','gain','buy'],verkaufen:['VERKAUFSEMPFEHLUNG – JETZT','loss','sell'],anpassen:['STOP JETZT ANPASSEN','acc','adj']};
    function fill(box,L){
      L.forEach(function(g){
        var a=ACT[g.action]||[g.action,''], open=g.status==='open'&&!g.abgelaufen, hot=open&&HOT[g.empfehlung];
        var c=el('details','sig'+(open?'':' done')+(hot?' hot '+hot[2]:'')); if(hot) c.open=true;
        var sum=el('summary','sig-sum');
        sum.appendChild(el('span','sig-nm',g.name));
        sum.appendChild(tag(hot?hot[0]:a[0],hot?hot[1]:a[1]));
        var st=g.status==='done'?['umgesetzt','gain']:g.status==='skipped'?['ignoriert','']:(g.status==='expired'||g.abgelaufen)?['abgelaufen','warn']:null;
        if(st) sum.appendChild(tag(st[0],st[1]));
        if(g.action!=='watch'&&g.entry) sum.appendChild(el('span','sig-kurz','Einstieg '+px(g.entry)+(g.stop?' · Stop '+px(g.stop):'')+(g.target?' · Ziel '+px(g.target):'')+(g.qty?' · '+qty(g.qty)+' Stück':'')));
        else if(g.entry) sum.appendChild(el('span','sig-kurz','Marke '+px(g.entry)+' €'));
        c.appendChild(sum);
        var body=el('div','sig-body');
        if(g.action!=='watch'&&g.entry){
          var lv=el('div','lv');
          [['Einstieg',px(g.entry)],['Stop',px(g.stop)],['Ziel',px(g.target)],['Stück',qty(g.qty)]].forEach(function(x){ var d=el('div'); d.appendChild(el('small',null,x[0])); d.appendChild(el('b',null,x[1])); lv.appendChild(d); });
          body.appendChild(lv);
        }
        body.appendChild(el('p','sig-meta',(g.isin||'')+' · '+dd(g.created)+(g.valid?' · gilt bis '+dd(g.valid):'')));
        if(g.trigger) body.appendChild(labeled('Auslöser: ',g.trigger));
        if(g.reason) body.appendChild(el('p',null,g.reason));
        if(g.why&&g.why.length){ var dt=el('details'); dt.appendChild(el('summary',null,'Warum')); dt.appendChild(list(g.why)); body.appendChild(dt); }
        if(g.action==='watch'&&g.missing) body.appendChild(labeled('Wird zum Kaufsignal, wenn: ',g.missing));
        var rr=(g.entry&&g.stop&&g.target)?Math.abs(g.target-g.entry)/Math.abs(g.entry-g.stop):null;
        var meta=[g.setup,g.riskEur?'Risiko '+eur(+g.riskEur):'',rr?'Chance-Risiko '+nf(rr,1)+' : 1':''].filter(Boolean).join(' · ');
        if(meta) body.appendChild(el('p','sig-meta',meta));
        if(g.done) body.appendChild(el('p','sig-meta',(g.done.manual?'Selbst ausgelöst, ':'')+'umgesetzt am '+dd(g.done.d)+(g.done.q?': '+qty(g.done.q)+' Stück zu '+px(g.done.p)+' €':'')));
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
    var HL=(T.signale||[]).filter(function(g){ return g.status==='open'&&!g.abgelaufen&&HOT[g.empfehlung]; });
    $('trdAlertCard').hidden=!HL.length; $('trdAlertCount').textContent=HL.length;
    var ab=$('trdAlert'); ab.textContent=''; fill(ab,HL);

    // Lauf-Kontrolle: rot (eigene Karte), wenn ein fälliger Lauf (10:00 / 20:00 Berlin) fehlt. Grün steht bei den Bot-Aktionen.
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
    else table($('trdPos'),['Wertpapier','Stück','Ø Einstieg','Kurs','Wert','Unrealisiert','Stop','Risiko bis Stop','Börsentage','Gewinnregel'],P.map(function(p){
      var rg=p.regel||{};
      return [p.name,qty(p.stueck),px(p.einstieg),p.kurs==null?'–':px(p.kurs)+(p.kursVom&&p.kursVom<T.stand?' ('+dd(p.kursVom).slice(0,6)+')':''),eur(p.wert,2),
        {t:p.unrealisiert==null?'–':sgn(p.unrealisiert,2),c:cl(p.unrealisiert)},px(p.stop),p.risikoBisStop==null?'–':(p.risikoBisStop>0?eur(p.risikoBisStop,2):'abgesichert'),String(p.boersentage),
        {node:tag(rg.text||'–',rg.art)}];
    }),[1,2,3,4,5,6,7,8]);


    // Geschlossene Trades
    var TR=T.trades||[], st=T.statistik||{};
    $('trdTrCount').textContent=TR.length;
    $('trdStats').textContent=st.anzahl?('Netto '+sgn(st.netto,2)+' nach Gebühren und Steuern'+(st.brutto!=null?' (brutto '+sgn(st.brutto,2)+', Gebühren '+eur(st.gebuehren||0,2)+', Steuern '+eur(st.steuern||0,2)+')':'')+' · Trefferquote '+st.trefferquote+' % ('+st.gewinner+' Gewinner, '+st.verlierer+' Verlierer)'+(st.profitfaktor!=null?' · Profitfaktor '+nf(st.profitfaktor,2):'')):'';
    if(!TR.length){ $('trdTrades').textContent=''; $('trdTrades').appendChild(el('p','empty','Noch keine geschlossenen Trades.')); }
    else { table($('trdTrades'),['Geschlossen','Wertpapier','Stück','Einstieg','Ausstieg','Dauer','Gebühren','Steuern','Netto','Rendite','R','Setup'],TR.map(function(t){
      return [dd(t.geschlossen),t.name,qty(t.stueck),px(t.einstieg),px(t.ausstieg),t.tage===1?'1 Tag':t.tage+' Tage',eur(t.gebuehren||0,2),eur(t.steuern||0,2),{t:sgn(t.netto,2),c:cl(t.netto)},
        {t:(t.rendite>=0?'+':'−')+nf(Math.abs(t.rendite),1)+' %',c:cl(t.netto)},t.R==null?'–':(t.R>=0?'+':'−')+nf(Math.abs(t.R),2)+' R',t.setup||'–'];
    }),[2,3,4,6,7,8,9,10]);
      $('trdTrades').querySelectorAll('tbody tr').forEach(function(tr,i){
        tr.className='clk-row'; tr.tabIndex=0; tr.setAttribute('role','button');
        tr.onclick=function(){ openTrade(TR[i],T.reviews||[]); };
        tr.onkeydown=function(e){ if(e.key==='Enter') openTrade(TR[i],T.reviews||[]); };
      });
    }

    ampel(T);
    $('trdRules').textContent=T.regeln||'';
  };
})();
