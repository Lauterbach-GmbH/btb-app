/* Musterdaten für die Vorführung (nur wenn kein Server da ist). Alle Namen sind erfunden.
   Die Daten liegen immer um die aktuelle Woche herum, damit die Tafel „lebt“. */
function demoDaten(){
  const p=n=>String(n).padStart(2,'0');
  const iso=d=>`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
  const t=new Date();t.setHours(12);t.setDate(t.getDate()-((t.getDay()+6)%7));      // Montag dieser Woche
  const M=n=>{const d=new Date(t);d.setDate(d.getDate()+n);return iso(d);};
  const mon=n=>{const d=new Date(t);d.setDate(1);d.setMonth(d.getMonth()+n);return `${d.getFullYear()}-${p(d.getMonth()+1)}`;};
  let i=0;const id=()=>'d'+(++i);
  const frei=['12-24','12-25','12-26','12-31','01-01'];   // Muster: nichts auf Feiertage legen
  const E=(tag,res,art,ref,mann,notiz)=>({id:id(),datum:M(tag),res,art,ref,mann:mann||1,notiz:notiz||''});
  const ok=e=>!frei.includes(e.datum.slice(5));
  return{
    rev:0,
    ressourcen:[
      {id:'m1',name:'Monteur Becker',typ:'eigen',gewerk:'alle',mann:1},
      {id:'m2',name:'Monteur Schmitz',typ:'eigen',gewerk:'alle',mann:1,notiz:'Kundendienst'},
      {id:'m3',name:'Monteur Wagner',typ:'eigen',gewerk:'L',mann:1},
      {id:'m4',name:'Monteur Klein',typ:'eigen',gewerk:'HS',mann:1},
      {id:'k1',name:'Kolonne Lüftung',typ:'kolonne',gewerk:'L',mann:6},
      {id:'k2',name:'Kolonne HS 1',typ:'kolonne',gewerk:'HS',mann:3},
      {id:'k3',name:'Kolonne HS 2',typ:'kolonne',gewerk:'HS',mann:3},
      {id:'k4',name:'Kolonne HS 3',typ:'kolonne',gewerk:'HS',mann:2}
    ],
    projekte:[
      {nr:'2701',name:'Supermarkt Nord',ort:'Musterstadt, Hauptstraße 1',quelle:'GU-Bauzeitenplan (Muster) + Kalkulation',
       phasen:[
        {id:id(),name:'Rohinstallation Lüftung',gewerk:'L',von:M(-7),bis:M(18),mann:6,trupp:'k1',entwurf:true},
        {id:id(),name:'Rohinstallation Heizung/Sanitär',gewerk:'HS',von:M(0),bis:M(11),mann:3,trupp:'k2',entwurf:true},
        {id:id(),name:'Geräte stellen (RLT, WP)',gewerk:'alle',von:M(14),bis:M(16),mann:2,trupp:'m1',entwurf:true},
        {id:id(),name:'Feininstallation Lüftung',gewerk:'L',von:M(21),bis:M(32),mann:4,trupp:'k1',entwurf:true},
        {id:id(),name:'Inbetriebnahme / Einregulierung',gewerk:'alle',von:M(35),bis:M(39),mann:1,trupp:'m2',entwurf:true}],
       meilensteine:[{datum:M(14),text:'Autokran + Anlieferung RLT-Gerät'},{datum:M(42),text:'Abnahme GU'}]},
      {nr:'2702',name:'Gewerbehalle Ost',ort:'Beispieldorf, Industriestraße 5',quelle:'eigener Plan',
       phasen:[
        {id:id(),name:'Rohinstallation Lüftung',gewerk:'L',von:M(-14),bis:M(11),mann:1,trupp:'m3'},
        {id:id(),name:'Brandschutzklappen setzen',gewerk:'L',von:M(1),bis:M(3),mann:2,trupp:''}],
       meilensteine:[{datum:M(2),text:'Baubesprechung 9 Uhr'}]},
      {nr:'2703',name:'Wohnanlage Musterweg',ort:'Musterhausen, Musterweg 12',quelle:'GU-Bauzeitenplan (Muster)',
       phasen:[
        {id:id(),name:'Rohinstallation Heizung/Sanitär',gewerk:'HS',von:M(7),bis:M(40),mann:3,trupp:'k3',entwurf:true},
        {id:id(),name:'Lüftung Wohnungen (Einzelraumlüfter)',gewerk:'L',von:M(28),bis:M(37),mann:2,trupp:'m3',entwurf:true}],
       meilensteine:[]}
    ],
    einsaetze:[
      ...[0,1,2,3,4].map(d=>E(d,'k1','bau','2701',6,'Rohinstallation Lüftung')),
      ...[0,1,2].map(d=>E(d,'k2','bau','2701',3,'Rohinstallation Heizung/Sanitär')),
      ...[0,1,2,3,4].map(d=>E(d,'m3','bau','2702',1,'')),
      E(1,'m2','wartung','w2',1,'Filter liegen im Lager, Regal 3'),
      E(3,'m2','service','s2',1,'Kunde vorher anrufen'),
      E(2,'m1','abw','Urlaub',1,''),E(3,'m1','abw','Urlaub',1,''),
      E(0,'m4','abw','Krank',1,''),
      ...[-7,-6,-5,-4,-3].map(d=>E(d,'k1','bau','2701',5,'Rohinstallation Lüftung'))
    ].filter(ok),
    wartungen:[
      {id:'w1',kunde:'Musterkunde Markt',objekt:'RLT Verkauf',ort:'Altstadt',faellig:mon(-3),intervall:12,status:'angefragt',bemerkung:'Filter angefragt'},
      {id:'w2',kunde:'Beispiel GmbH',objekt:'Lüftung Büro',ort:'Musterstadt',faellig:mon(0),intervall:12,status:'termin',bemerkung:''},
      {id:'w3',kunde:'Getränkemarkt Muster',objekt:'Heizung + Lüftung',ort:'Neudorf',faellig:mon(0),intervall:6,status:'lager',bemerkung:'halbjährlich'},
      {id:'w4',kunde:'Kita Sonnenschein',objekt:'Lüftungsanlage',ort:'Musterhausen',faellig:mon(1),intervall:12,status:'bestellt',bemerkung:''},
      {id:'w5',kunde:'Hotel am Fluss',objekt:'Küchenabluft',ort:'Flussheim',faellig:mon(-1),intervall:4,status:'offen',bemerkung:'alle 4 Monate!'},
      {id:'w6',kunde:'Discounter Süd',objekt:'Lüftung',ort:'Südstadt',faellig:'',intervall:12,status:'neu',bemerkung:'neuer Vertrag, noch kein Termin'},
      {id:'w7',kunde:'Sporthalle West',objekt:'RLT 1+2',ort:'Weststadt',faellig:mon(3),intervall:12,status:'offen',bemerkung:''},
      {id:'w8',kunde:'Altkunde Mitte',objekt:'Lüftung',ort:'Mitte',faellig:mon(2),intervall:12,status:'gekuendigt',bemerkung:'gekündigt'}
    ],
    service:[
      {id:'s1',kunde:'Supermarkt Nord (2701)',ort:'Musterstadt, Hauptstraße 1',kontakt:'Marktleitung',tel:'0000 123456',problem:'Lüftung Backshop läuft nicht, Störung am Gerät',prio:1,von:'Büro',am:M(0),status:'offen'},
      {id:'s2',kunde:'Beispiel GmbH',ort:'Musterstadt',kontakt:'Hausmeister',tel:'0000 654321',problem:'Heizung im Besprechungsraum kalt',prio:2,von:'Büro',am:M(-2),status:'eingeplant'},
      {id:'s3',kunde:'Praxis Dr. Muster',ort:'Neudorf',kontakt:'',tel:'',problem:'Ventilator WC macht Geräusche',prio:3,von:'Büro',am:M(-1),status:'offen'}
    ],
    buero:['Büro']
  };
}
