// Lauf-Wache: Wann lief welcher geplante Lauf zuletzt, und fehlt einer? Rechnet im Browser mit der Uhrzeit in Berlin,
// damit auch ein ausgefallener Lauf auffällt, der selbst nichts mehr melden kann.
// Quellen: data/laeufe/<lauf>.json ({"am": ISO}, schreibt jeder Lauf am Ende), beim Morgenlauf zusätzlich "date" im Briefing,
// beim Swing-Bot die Lauf-Kontrolle aus tools/depot-rechnen.mjs. Test: tools/laeufe.test.mjs.
(function(root){
  // ab = erster überwachter Tag, faellig = Minuten seit Mitternacht, ab denen der Lauf fertig sein muss, wt = nur an diesem Wochentag (0 = Sonntag)
  var LAEUFE=[
    {k:'morgen',name:'Morgenlauf',zeit:'6:15',faellig:7*60+30,ab:'2026-12-24'},
    {k:'abend',name:'Abendlauf',zeit:'18:15',faellig:19*60+30,ab:'2026-12-24'},
    {k:'sonntag',name:'Sonntagslauf',zeit:'So 18:00',faellig:19*60+30,ab:'2026-12-27',wt:0}
  ];
  function berlin(d){
    var p={}; new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).forEach(function(x){ p[x.type]=x.value; });
    return {d:p.year+'-'+p.month+'-'+p.day, min:(+p.hour)*60+(+p.minute), hm:p.hour+':'+p.minute};
  }
  function minus(iso,n){ return new Date(Date.parse(iso+'T12:00:00Z')-n*864e5).toISOString().slice(0,10); }
  // Letzter Tag, an dem der Lauf schon fertig sein müsste
  function soll(l,now){
    var d=now.min>=l.faellig?now.d:minus(now.d,1);
    if(l.wt!=null) while(new Date(d+'T12:00:00Z').getUTCDay()!==l.wt) d=minus(d,1);
    return d;
  }
  function kurz(iso){ return iso.slice(8,10)+'.'+iso.slice(5,7)+'.'; }
  // Rückgabe je Lauf: {name, zeit, st: gruen|rot|'', txt, fehlt: null | Text für die Warnung}
  root.laufWache=function(D,jetzt){
    var now=berlin(jetzt||new Date()), L=D.laeufe||{};
    var out=LAEUFE.map(function(l){
      var am=L[l.k]&&L[l.k].am?berlin(new Date(L[l.k].am)):null, tag=am?am.d:null;
      if(l.k==='morgen'&&D.date&&(!tag||D.date>tag)){ tag=D.date; am=null; }
      var s=soll(l,now), rot=s>=l.ab&&(!tag||tag<s);
      return {name:l.name,zeit:l.zeit,st:rot?'rot':tag?'gruen':'',txt:tag?(tag===now.d?'heute':kurz(tag))+(am?' '+am.hm:''):'noch nicht gelaufen',
        fehlt:rot?l.name+' '+(s===now.d?'heute':'am '+kurz(s)):null};
    });
    var T=D.trading&&D.trading.lauf;
    if(T){ var b=T.letzter, r=T.status==='rot';
      out.push({name:'Swing-Bot',zeit:'werktags 9:50, 16:34, 22:34',st:r?'rot':'gruen',txt:b?(b.d===now.d?'heute':kurz(b.d))+' '+String(b.title||'').split('-')[0]:'–',
        fehlt:r?'Swing-Bot '+T.fehlt.map(function(f){ return kurz(f.slice(0,10))+' '+f.slice(11); }).join(', '):null}); }
    return out;
  };
})(typeof window!=='undefined'?window:globalThis);
