/* PDF im Layout des Lauterbach-Vordrucks „Baustellen-Tagesbericht" (2021) */
(function(){
  const BLAU=[34,70,121], ROT=[228,33,39], GRAU=[230,231,233], TXT=[88,89,91], LINIE=[150,152,156];
  const L=14, R=196, W=R-L, BOTTOM=282;

  // Standard-PDF-Schrift kann nur Westeuropäisch: alles andere vereinfachen (ł → l, ś → s …)
  const WIN=/[\u0000-\u00ff€–—„“”‚‘’•…]/;
  function clean(s){
    s=String(s??'').replace(/\r/g,'');
    let out='';
    for(const ch of s){
      if(WIN.test(ch)){out+=ch;continue}
      const map={'ł':'l','Ł':'L','đ':'d','Đ':'D','ı':'i','ß':'ss','œ':'oe','Œ':'OE'};
      if(map[ch]){out+=map[ch];continue}
      const base=ch.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      out+= WIN.test(base)&&base.length===1 ? base : (/\s/.test(ch)?' ':'');
    }
    return out;
  }
  const deDate=iso=>{if(!iso)return'';const[y,m,d]=iso.split('-');return `${d}.${m}.${y}`};
  const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isNaN(n)?0:n};
  const fmt=n=>(Math.round(n*100)/100).toLocaleString('de-DE');

  window.btbStunden=function(r){return (r.ma||[]).reduce((s,m)=>s+num(m.std),0)};

  window.makeBtbPdf=function(r,logo){
    const {jsPDF}=window.jspdf;
    const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
    let y=0;

    const color=(c,fn='setTextColor')=>doc[fn](c[0],c[1],c[2]);
    function frame(){
      color(BLAU,'setFillColor'); doc.rect(0,0,4.5,297,'F');
    }
    function header(){
      frame();
      color(GRAU,'setFillColor'); doc.rect(4.5,18,138,16,'F');
      doc.setFont('helvetica','bold'); doc.setFontSize(17); color(BLAU);
      doc.text('BAUSTELLEN - TAGESBERICHT',L,28.6);
      if(logo) doc.addImage(logo,'PNG',162,7,34,25.4);
      y=42;
    }
    function smallHeader(title){
      doc.addPage(); frame();
      doc.setFont('helvetica','bold'); doc.setFontSize(12); color(BLAU);
      doc.text(clean(title),L,16);
      if(logo) doc.addImage(logo,'PNG',178,6,18,13.5);
      doc.setDrawColor(...BLAU); doc.setLineWidth(.4); doc.line(L,21,R,21);
      y=27;
    }
    function ensure(h,title){ if(y+h>BOTTOM){ smallHeader(title||`Tagesbericht ${clean(r.projekt)} – ${deDate(r.datum)} (Fortsetzung)`);} }
    function box(x,yy,w,h,fill){ doc.setDrawColor(...LINIE); doc.setLineWidth(.25); if(fill){color(fill,'setFillColor');doc.rect(x,yy,w,h,'FD')}else doc.rect(x,yy,w,h); }
    function label(t,x,yy){ doc.setFont('helvetica','normal'); doc.setFontSize(8.5); color(TXT); doc.text(clean(t),x,yy); }
    function val(t,x,yy,size=11,bold=false){ doc.setFont('helvetica',bold?'bold':'normal'); doc.setFontSize(size); doc.setTextColor(20,24,32); doc.text(clean(t),x,yy); }
    function wrapped(t,x,yy,w,size=10.5){
      doc.setFont('helvetica','normal'); doc.setFontSize(size); doc.setTextColor(20,24,32);
      const lines=doc.splitTextToSize(clean(t),w); const lh=size*0.42;
      lines.forEach((ln,i)=>doc.text(ln,x,yy+i*lh)); return lines.length*lh;
    }
    function textHeight(t,w,size=10.5){ doc.setFontSize(size); return doc.splitTextToSize(clean(t),w).length*size*0.42; }

    header();
    const ja=r.sonder==='ja';
    if(ja){ color(ROT,'setFillColor'); doc.rect(L,y-4,W,8,'F'); doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.setTextColor(255,255,255);
      doc.text('SONDERARBEITEN / EXTRASTUNDEN – bitte im Büro prüfen (Nachtrag)',L+2,y+1.4); y+=8; }

    // Kopf: Baustelle | Datum
    const cD=34, cB=W-cD;
    box(L,y,cB,6); box(L+cB,y,cD,6);
    label('Baustellenbezeichnung',L+1.5,y+4.2); label('Datum',L+cB+1.5,y+4.2);
    y+=6;
    doc.setFont('helvetica','bold'); doc.setFontSize(11.5);
    const projLines=doc.splitTextToSize(clean(r.projekt),cB-3);
    const hHead=Math.max(10,projLines.length*5+5);
    box(L,y,cB,hHead); box(L+cB,y,cD,hHead);
    doc.setTextColor(20,24,32); projLines.forEach((ln,i)=>doc.text(ln,L+1.5,y+6.5+i*5));
    val(deDate(r.datum),L+cB+1.5,y+6.5,11.5,true);
    y+=hHead+4;

    // Mitarbeiter (2 Spalten wie Vordruck: links 1–4, rechts 5–8)
    const ma=(r.ma||[]).filter(m=>m.name||m.std);
    const rows=Math.max(4,Math.ceil(ma.length/2));
    ensure(6+6+rows*7+8);
    box(L,y,W,6,GRAU); label('Mitarbeiter',L+1.5,y+4.2); y+=6;
    const half=W/2, cN=8, cS=22, cName=half-cN-cS;
    [0,1].forEach(c=>{const x=L+c*half; box(x,y,cN,6); box(x+cN,y,cName,6); box(x+cN+cName,y,cS,6);
      label('Nr.',x+1.5,y+4.2); label('Name',x+cN+1.5,y+4.2); label('Stunden',x+cN+cName+1.5,y+4.2);});
    y+=6;
    for(let i=0;i<rows;i++){
      [0,1].forEach(c=>{
        const idx=c*rows+i, x=L+c*half, m=ma[idx];
        box(x,y,cN,7); box(x+cN,y,cName,7); box(x+cN+cName,y,cS,7);
        doc.setFont('helvetica','normal'); doc.setFontSize(9.5); color(TXT); doc.text(String(idx+1),x+1.5,y+4.8);
        if(m){ doc.setFontSize(10.5); doc.setTextColor(20,24,32);
          doc.text(doc.splitTextToSize(clean(m.name),cName-3)[0]||'',x+cN+1.5,y+4.9);
          doc.text(m.std!==''&&m.std!=null?fmt(num(m.std)):'',x+cN+cName+cS-2,y+4.9,{align:'right'}); }
      });
      y+=7;
    }
    doc.setFont('helvetica','bold'); doc.setFontSize(10.5); color(BLAU);
    doc.text(`Summe Stunden: ${fmt(btbStunden(r))}`,R,y+5,{align:'right'});
    y+=9;

    // Sonderarbeiten
    const sTxtH=ja&&r.sonderText?textHeight(r.sonderText,W-4)+6:0;
    ensure(16+sTxtH);
    doc.setFont('helvetica','normal'); doc.setFontSize(10); color(TXT);
    doc.text('Gibt es heute Sonderarbeiten auf Extrastunden:',L,y+3); y+=5;
    const chk=(x,on,t)=>{box(x,y,7,6); if(on){doc.setFont('helvetica','bold');doc.setFontSize(12);color(ROT);doc.text('X',x+2,y+4.8)}
      doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(20,24,32);doc.text(t,x+10,y+4.5)};
    chk(L,!ja,'Nein'); chk(L+30,ja,'Ja'); y+=9;
    if(sTxtH){ doc.setDrawColor(...ROT); doc.setLineWidth(.5); doc.rect(L,y,W,sTxtH); wrapped(r.sonderText,L+2,y+5,W-4); y+=sTxtH+3; }

    // Material + Fragen füllen den Platz bis zum Unterschriftsblock unten auf der Seite (wie Vordruck)
    const SIG_H=58, SIG_TOP=BOTTOM-SIG_H, cM=24;
    const mat=(r.material||[]).filter(m=>m.menge||m.text);
    const matH=mat.map(m=>Math.max(7,textHeight(m.text,W-cM-3,10.5)+3));
    const fragenMin=Math.max(18,textHeight(r.fragen,W-4)+6);
    const matHead=()=>{ box(L,y,cM,6,GRAU); box(L+cM,y,W-cM,6,GRAU); label('Menge',L+1.5,y+4.2); label('Material',L+cM+1.5,y+4.2); y+=6; };
    const matRow=(m,h)=>{ box(L,y,cM,h); box(L+cM,y,W-cM,h); if(m){ val(m.menge,L+1.5,y+4.9,10.5); wrapped(m.text,L+cM+1.5,y+4.9,W-cM-3);} y+=h; };
    const fragenBox=h=>{ box(L,y,W,6,GRAU); label('Fragen an Projektleiter / Klärungspunkte / Behinderungsanzeigen',L+1.5,y+4.2); y+=6;
      box(L,y,W,h); if(r.fragen) wrapped(r.fragen,L+2,y+5,W-4); y+=h; };
    const sumMat=matH.reduce((a,b)=>a+b,0);
    const needed=6+sumMat+3+6+fragenMin+3;
    if(y+needed<=SIG_TOP){
      // alles passt auf Seite 1: freie Materialzeilen auffüllen, Rest an „Fragen“
      let free=SIG_TOP-(y+needed); const fill=Math.min(Math.floor(free*0.75/7),20); free-=fill*7;
      matHead(); mat.forEach((m,i)=>matRow(m,matH[i])); for(let i=0;i<fill;i++) matRow(null,7);
      y+=3; fragenBox(fragenMin+free); y+=3;
    } else {
      // viel Material: läuft über mehrere Seiten, Kopfzeile wird wiederholt
      ensure(6+(matH[0]||7)); matHead();
      mat.forEach((m,i)=>{ if(y+matH[i]>BOTTOM){ ensure(BOTTOM); matHead(); } matRow(m,matH[i]); });
      y+=3;
      if(y+6+fragenMin+3>SIG_TOP){
        if(fragenMin+6>SIG_TOP-27){ // extrem langer Text: zeilenweise
          ensure(20); box(L,y,W,6,GRAU); label('Fragen an Projektleiter / Klärungspunkte / Behinderungsanzeigen',L+1.5,y+4.2); y+=7;
          doc.setFontSize(10.5); doc.splitTextToSize(clean(r.fragen),W-4).forEach(ln=>{ensure(5);doc.setFont('helvetica','normal');doc.setFontSize(10.5);doc.setTextColor(20,24,32);doc.text(ln,L+2,y+4);y+=4.4;});
          if(y>SIG_TOP-3) ensure(BOTTOM);
        } else { ensure(BOTTOM); fragenBox(Math.max(fragenMin,SIG_TOP-3-y-6)); }
      } else fragenBox(SIG_TOP-3-y-6);
    }

    // Unterschriften rechts + Hinweis/Adresse links – immer unten auf der Seite
    y=SIG_TOP;
    const sx=L+W*0.52, sw=W*0.48, gy=y;
    color(GRAU,'setFillColor'); doc.rect(4.5,gy,sx-4.5-3,SIG_H,'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(10); color(ROT);
    doc.text('Nicht vergessen:',L,gy+10); doc.text('Nachweise sind täglich zu schreiben!',L,gy+15);
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); color(TXT);
    ['Lauterbach GmbH','Brüsselstraße 8, D-54516 Wittlich','Fon: 06571 950 25-0','www.lauterbach-im.de · info@lauterbach-im.de']
      .forEach((t,i)=>doc.text(t,L,gy+30+i*4.6));
    if(r.erstellt){ doc.setFontSize(7.5); doc.text(clean(`Erstellt mit der BTB-App am ${r.erstellt}`),L,gy+52); }
    const sig=(t,img,name,yy)=>{
      box(sx,yy,sw,6); label(t,sx+1.5,yy+4.2);
      box(sx,yy+6,sw,22);
      if(img){ try{ doc.addImage(img,'PNG',sx+2,yy+7,sw*0.62,20); }catch(e){} }
      if(name){ doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(20,24,32); doc.text(clean(name),sx+sw-2,yy+26.5,{align:'right'}); }
    };
    sig('Unterschrift Bauleiter / Obermonteur',r.sigBL,r.blName,gy);
    sig('Unterschrift Kunde',r.sigKD,r.kdName,gy+30);
    y=BOTTOM;

    // Fotos: 2 je Seite
    const fotos=r.fotos||[];
    fotos.forEach((f,i)=>{
      if(i%2===0) smallHeader(`Fotos – ${clean(r.projekt)} – ${deDate(r.datum)}`);
      const maxW=W, maxH=112;
      let w=maxW, h=w*(f.h/f.w); if(h>maxH){h=maxH; w=h*(f.w/f.h);}
      try{ doc.addImage(f.data,'JPEG',L+(W-w)/2,y,w,h); }catch(e){}
      y+=h+5;
      doc.setFont('helvetica','bold'); doc.setFontSize(10); color(BLAU); doc.text(`Foto ${i+1}`,L,y);
      if(f.note){ y+=1; y+=wrapped(f.note,L+16,y,W-16,10)-4; }
      y+=9;
    });

    // Seitenzahlen
    const n=doc.getNumberOfPages();
    for(let p=1;p<=n;p++){ doc.setPage(p); doc.setFont('helvetica','normal'); doc.setFontSize(8); color(TXT);
      doc.text(`${clean(r.projekt)} · ${deDate(r.datum)} · Seite ${p} von ${n}`,R,291,{align:'right'}); }
    return doc.output('blob');
  };
})();
