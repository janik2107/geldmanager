'use strict';
/* ---------- Stempeluhr-Export: Excel (.xlsx) und PDF (.pdf), komplett lokal ---------- */
const CRC_TABLE=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC_TABLE[(c^u8[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
function concatBytes(parts){let n=0;parts.forEach(p=>n+=p.length);const o=new Uint8Array(n);let i=0;parts.forEach(p=>{o.set(p,i);i+=p.length});return o}
function u16(n){return new Uint8Array([n&255,(n>>>8)&255])}
function u32(n){return new Uint8Array([n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255])}
function zipStore(files){const enc=new TextEncoder();const locals=[],centrals=[];let offset=0;
 files.forEach(f=>{const name=enc.encode(f.name);const data=typeof f.data==='string'?enc.encode(f.data):f.data;const crc=crc32(data);
  const local=concatBytes([u32(0x04034b50),u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data]);
  const central=concatBytes([u32(0x02014b50),u16(20),u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]);
  locals.push(local);centrals.push(central);offset+=local.length});
 const central=concatBytes(centrals);const eocd=concatBytes([u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(central.length),u32(offset),u16(0)]);
 return concatBytes([...locals,central,eocd])}
const xmlEsc=s=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function colLetter(n){let s='';n++;while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=Math.floor((n-1)/26)}return s}
function xlsxCell(ref,v,style){if(v==null||v==='')return `<c r="${ref}"${style?` s="${style}"`:''}/>`;
 if(typeof v==='number'&&Number.isFinite(v))return `<c r="${ref}"${style?` s="${style}"`:''}><v>${v}</v></c>`;
 return `<c r="${ref}" t="inlineStr"${style?` s="${style}"`:''}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`}
function xlsxSheet(rows,cols){const maxC=Math.max(1,...rows.map(r=>r.length));
 const colXml=cols&&cols.length?`<cols>${cols.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`:'';
 const body=rows.map((r,ri)=>`<row r="${ri+1}">${Array.from({length:Math.max(r.length,1)},(_,ci)=>{const cell=r[ci];if(cell==null)return '';
  const v=cell&&typeof cell==='object'&&'v' in cell?cell.v:cell;const s=cell&&typeof cell==='object'?cell.s:0;return xlsxCell(colLetter(ci)+(ri+1),v,s)}).join('')}</row>`).join('');
 return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${colXml}<sheetData>${body}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>`}
function buildClockXlsx(d){
 const S={t:1,h:1,n:2,e:3,nb:4,eb:5};
 const rows=[
  [{v:d.title,s:S.t}],
  ['Person',d.person],
  ['Monat',d.monthLabel],
  ['Stundenlohn',{v:round2(d.wage),s:S.e},'€/h'],
  [],
  ['Datum','Start (Kommen)','Ende (Gehen)','Pause (Min.)','Arbeitszeit (Std.)','Verdienst (€)','Notiz'].map(v=>({v,s:S.h}))
 ];
 d.entries.forEach(e=>rows.push([e.dateDe,e.start,e.end,{v:e.pause,s:S.n},{v:round2(e.hours),s:S.n},{v:round2(e.earn),s:S.e},e.note||'']));
 rows.push([]);
 rows.push([{v:'Gesamtstunden',s:S.h},{v:round2(d.totalHours),s:S.nb}]);
 rows.push([{v:'Brutto-Verdienst',s:S.h},{v:round2(d.brutto),s:S.eb}]);
 if(d.hasCosts){
  COST_KINDS.forEach(([key,lab])=>{if(d.costs[key]>0)rows.push([lab,{v:round2(d.costs[key]),s:S.e}])});
  rows.push([{v:'Gesamtkosten',s:S.h},{v:round2(d.costTotal),s:S.eb}]);
  rows.push([{v:'Netto-Verdienst',s:S.h},{v:round2(d.netto),s:S.eb}]);
 }
 const files=[
  {name:'[Content_Types].xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`},
  {name:'_rels/.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
  {name:'xl/workbook.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Stempeluhr" sheetId="1" r:id="rId1"/></sheets></workbook>`},
  {name:'xl/_rels/workbook.xml.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`},
  {name:'xl/styles.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.00"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/><xf numFmtId="165" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`},
  {name:'xl/worksheets/sheet1.xml',data:xlsxSheet(rows,[18,16,16,14,18,14,28])}
 ];
 return zipStore(files)}
const round2=n=>Math.round((+n||0)*100)/100;
const HELV=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const HELVB=[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const WINANSI={0x20AC:0x80,0x201A:0x82,0x0192:0x83,0x201E:0x84,0x2026:0x85,0x2020:0x86,0x2021:0x87,0x02C6:0x88,0x2030:0x89,0x0160:0x8A,0x2039:0x8B,0x0152:0x8C,0x017D:0x8E,0x2018:0x91,0x2019:0x92,0x201C:0x93,0x201D:0x94,0x2022:0x95,0x2013:0x96,0x2014:0x97,0x02DC:0x98,0x2122:0x99,0x0161:0x9A,0x203A:0x9B,0x0153:0x9C,0x017E:0x9E,0x0178:0x9F};
function winByte(ch){const c=ch.charCodeAt(0);if(c===0x20AC)return 0x80;if(c<=0x7F)return c;if(c>=0xA0&&c<=0xFF)return c;return WINANSI[c]||0x3F}
function pdfSafe(s){return String(s??'').replace(/\u00a0/g,' ')}
function pdfWidth(s,size,bold){const tab=bold?HELVB:HELV;let w=0;for(const ch of pdfSafe(s)){const b=winByte(ch);
  if(b>=32&&b<=126)w+=tab[b-32];
  else if(b===0x80)w+=556;
  else if(b===0xC4)w+=bold?722:667;
  else if(b===0xE4)w+=bold?556:556;
  else if(b===0xD6)w+=778;
  else if(b===0xF6)w+=bold?611:556;
  else if(b===0xDC)w+=722;
  else if(b===0xFC)w+=bold?611:556;
  else if(b===0xDF)w+=611;
  else w+=556}
 return w*size/1000}
function pdfLiteral(s){let o='';for(const ch of pdfSafe(s)){const b=winByte(ch);if(b===0x28||b===0x29||b===0x5C)o+='\\'+String.fromCharCode(b);else if(b<32||b>126)o+='\\'+b.toString(8).padStart(3,'0');else o+=String.fromCharCode(b)}return o}
function wrapPdf(text,size,bold,maxW){const words=pdfSafe(text).split(/\s+/).filter(Boolean);if(!words.length)return[''];const lines=[];let cur='';
 words.forEach(w=>{const next=cur?cur+' '+w:w;if(pdfWidth(next,size,bold)<=maxW)cur=next;else{if(cur)lines.push(cur);if(pdfWidth(w,size,bold)<=maxW)cur=w;else{let chunk='';for(const ch of w){if(pdfWidth(chunk+ch,size,bold)<=maxW)chunk+=ch;else{if(chunk)lines.push(chunk);chunk=ch}}cur=chunk}}});
 if(cur)lines.push(cur);return lines}
function fmtEuroPdf(n){return (Math.round((+n||0)*100)/100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'}
function fmtHoursPdf(n){return (Math.round((+n||0)*100)/100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})}
function buildClockPdf(d){
 const W=595.28,H=841.89,ML=36,MR=36,MT=40,MB=40;
 const pages=[];let ops=[],y=H-MT;
 const add=s=>ops.push(s);
 const newPage=()=>{if(ops.length)pages.push(ops.join('\n'));ops=[];y=H-MT};
 const need=h=>{if(y-h<MB){newPage();drawHead(true)}};
 const text=(x,yy,s,size,bold,align)=>{const t=pdfSafe(s);const w=pdfWidth(t,size,bold);let xx=x;if(align==='right')xx=x-w;else if(align==='center')xx=x-w/2;
  add(`BT /${bold?'F2':'F1'} ${size} Tf ${xx.toFixed(2)} ${yy.toFixed(2)} Td (${pdfLiteral(t)}) Tj ET`)};
 const line=(x1,y1,x2,y2)=>{add(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`)};
 const rect=(x,yy,w,h,fill)=>{if(fill)add(`${fill} rg ${x.toFixed(2)} ${yy.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f 0 0 0 rg`);else add(`${x.toFixed(2)} ${yy.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`)};
 const cols=[
  {k:'dateDe',lab:'Datum',w:68,align:'left'},
  {k:'start',lab:'Kommen',w:52,align:'left'},
  {k:'end',lab:'Gehen',w:52,align:'left'},
  {k:'pause',lab:'Pause',w:48,align:'right'},
  {k:'hours',lab:'Stunden',w:58,align:'right'},
  {k:'earn',lab:'Verdienst',w:70,align:'right'},
  {k:'note',lab:'Notiz',w:W-ML-MR-68-52-52-48-58-70,align:'left'}
 ];
 function drawHead(cont){
  text(ML,y,d.title,14,true);y-=18;
  if(!cont){
   text(ML,y,`Person: ${d.person}`,10,false);y-=13;
   text(ML,y,`Monat: ${d.monthLabel}`,10,false);y-=13;
   text(ML,y,`Stundenlohn: ${fmtEuroPdf(d.wage)} / h`,10,false);y-=16;
  }else{text(ML,y,`${d.person} · ${d.monthLabel} · Fortsetzung`,10,false);y-=16}
  rect(ML,y-4,W-ML-MR,16,'0.90 0.90 0.92');
  let x=ML+4;cols.forEach(c=>{text(c.align==='right'?x+c.w-8:x,y,c.lab,8,true,c.align==='right'?'right':'left');x+=c.w});
  y-=18;
 }
 function cellVal(e,c){if(c.k==='pause')return e.pause?`${e.pause} min`:'–';if(c.k==='hours')return fmtHoursPdf(e.hours);if(c.k==='earn')return fmtEuroPdf(e.earn);return e[c.k]||''}
 drawHead(false);
 d.entries.forEach((e,i)=>{
  const noteLines=wrapPdf(e.note||'',8,false,cols[6].w-8);
  const rh=Math.max(14,noteLines.length*11+4);
  need(rh+8);
  if(i%2===1)rect(ML,y-rh+10,W-ML-MR,rh,'0.96 0.96 0.97');
  let x=ML+4;cols.forEach((c,ci)=>{
   if(ci===6){noteLines.forEach((ln,li)=>text(x,y-li*11,ln,8,false));}
   else text(c.align==='right'?x+c.w-8:x,y,cellVal(e,c),8,false,c.align==='right'?'right':'left');
   x+=c.w});
  y-=rh;
 });
 y-=6;need(d.hasCosts?110:70);
 line(ML,y+8,W-MR,y+8);
 const sum=(lab,val,bold)=>{need(16);text(ML,y,lab,10,!!bold);text(W-MR,y,val,10,!!bold,'right');y-=15};
 sum('Gesamtstunden',`${fmtHoursPdf(d.totalHours)} h`,true);
 sum('Brutto-Verdienst',fmtEuroPdf(d.brutto),true);
 if(d.hasCosts){
  COST_KINDS.forEach(([key,lab])=>{if(d.costs[key]>0)sum(lab,fmtEuroPdf(d.costs[key]))});
  sum('Gesamtkosten',fmtEuroPdf(d.costTotal),true);
  sum('Netto-Verdienst',fmtEuroPdf(d.netto),true);
 }
 if(ops.length)pages.push(ops.join('\n'));
 const objs=[];
 const addObj=s=>{objs.push(s);return objs.length};
 addObj('<< /Type /Catalog /Pages 2 0 R >>');
 const kids=pages.map((_,i)=>`${3+i*2} 0 R`).join(' ');
 addObj(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
 pages.forEach((content,i)=>{
  const pageId=3+i*2,contId=pageId+1;
  addObj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${3+pages.length*2} 0 R /F2 ${4+pages.length*2} 0 R >> >> /Contents ${contId} 0 R >>`);
  addObj(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
 });
 const enc='<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [128 /Euro] >>';
 addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding ${enc} >>`);
 addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding ${enc} >>`);
 let out='%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
 const xref=[0];
 objs.forEach((body,i)=>{xref.push(out.length);out+=`${i+1} 0 obj\n${body}\nendobj\n`});
 const xrefPos=out.length;
 out+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`;
 for(let i=1;i<=objs.length;i++)out+=`${String(xref[i]).padStart(10,'0')} 00000 n \n`;
 out+=`trailer\n<< /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
 const bytes=new Uint8Array(out.length);for(let i=0;i<out.length;i++)bytes[i]=out.charCodeAt(i)&255;return bytes}
function clockExportPayload(p){const rows=monthRows(p);if(!rows.length)return null;
 const entries=rows.map(e=>{const mi=entryMin(e);return{date:e.date,dateDe:fmtDate(e.date),start:e.start,end:e.end,pause:+e.pause||0,minutes:mi,hours:mi/60,earn:earnCents(mi,p)/100,note:e.note||''}});
 const totMin=entries.reduce((s,e)=>s+e.minutes,0);const bruttoC=rows.reduce((s,e)=>s+earnCents(entryMin(e),p),0);const k=monthCosts(p);
 return{person:p,monthKey:monthKey(),monthLabel:`${MONTHS[cur.m]} ${cur.y}`,title:`Stempeluhr – ${p} – ${MONTHS[cur.m]} ${cur.y}`,wage:wageOf(p),
  entries,totalHours:totMin/60,totalMinutes:totMin,brutto:bruttoC/100,costs:{auto:k.auto/100,vers:k.vers/100,tank:k.tank/100},
  costTotal:costSum(k)/100,hasCosts:costSum(k)>0,netto:(bruttoC-costSum(k))/100,days:new Set(entries.map(e=>e.date)).size}}
function exportFileName(person,mk,ext){const safe=String(person||'Person').replace(/[\\/:*?"<>|]+/g,'_').replace(/\s+/g,'_').slice(0,40)||'Person';
 return `Stempeluhr_${safe}_${mk}.${ext}`}
function isAppleTouch(){return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
async function saveExportBlob(filename,bytes,mime){const blob=new Blob([bytes],{type:mime});
 const file=typeof File==='function'?new File([blob],filename,{type:mime}):null;
 if(isAppleTouch()&&file&&navigator.canShare&&navigator.canShare({files:[file]})){
  try{await navigator.share({files:[file],title:filename});return}catch(e){if(e&&e.name==='AbortError')return}}
 const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
async function exportClockPerson(person,kind){if(!person)return;const d=clockExportPayload(person);
 if(!d){toast(`Keine Stempelzeiten für ${person} in diesem Monat.`);return}
 try{
  if(kind==='xlsx'){await saveExportBlob(exportFileName(person,d.monthKey,'xlsx'),buildClockXlsx(d),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');toast(`Excel für ${person} erstellt`)}
  else{await saveExportBlob(exportFileName(person,d.monthKey,'pdf'),buildClockPdf(d),'application/pdf');toast(`PDF für ${person} erstellt`)}
 }catch(e){console.warn(e);toast('Export fehlgeschlagen')}}
function renderClockExport(){const el=$('#ckExport');if(!el)return;const c=ensureClock();
 el.innerHTML=c.people.map(q=>`<div class="ckexprow"><span class="ckexpname">${esc(q)}</span><button type="button" class="tinted" data-ckexp="xlsx" data-person="${esc(q)}">Excel</button><button type="button" class="tinted" data-ckexp="pdf" data-person="${esc(q)}">PDF</button></div>`).join('')||'<div class="empty">Keine Personen</div>'}
document.addEventListener('click',ev=>{const t=ev.target.closest&&ev.target.closest('[data-ckexp]');if(!t)return;exportClockPerson(t.dataset.person,t.dataset.ckexp)});
window.buildClockXlsx=buildClockXlsx;window.buildClockPdf=buildClockPdf;window.clockExportPayload=clockExportPayload;window.exportClockPerson=exportClockPerson;window.renderClockExport=renderClockExport;
window.GM_export={buildClockXlsx,buildClockPdf,clockExportPayload,exportFileName,zipStore};
renderClockExport();
