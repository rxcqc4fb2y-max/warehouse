// =====================================================================
//  تحسينات R31 — ملف إضافي يوضع في مشروع Apps Script بجانب Code.gs (لا تعدّل Code.gs).
//  يجب أن يبقى هذا الملف آخر ملف .gs في القائمة اليسرى، لأن الدوال هنا تحلّ محل دوال بنفس الاسم في Code.gs.
//  للتراجع: احذف هذا الملف وملف ImprovementsUI ثم انشر نسخة جديدة.
//
//  1) تذكّر الجهاز: يعمل في الواجهة (ImprovementsUI) + الإعداد APP_ORIGIN للتطبيق المثبّت.
//  2) السرعة: الصرف والإغلاق وفتح الطلب يبحثون عن الطلب مباشرة بدل قراءة الورقة كاملة،
//     والكتابة دفعة واحدة في الصرف وإرسال الاستهلاك وإرسال المبيعات، وقراءة ذيل السجل فقط للتوقع والتقرير الأسبوعي،
//     وتحديث ورقة «تقرير SAP» مرة كل 15 دقيقة كحد أقصى بعد الصرف (وفوراً عند إغلاق SAP).
//  5) انقطاع الإنترنت: كل عملية تُرسل بمعرّف فريد (runOp)، فإعادة إرسالها بعد انقطاع لا تكررها.
//  6) المنطقة الزمنية: من الإعداد TIMEZONE في «إعدادات النظام» (الافتراضي Asia/Amman).
// =====================================================================

NEW_SETTINGS_.push(
 ['TIMEZONE','Asia/Amman','المنطقة الزمنية للنظام (مثل Asia/Amman أو Asia/Riyadh أو Asia/Dubai)'],
 ['APP_ORIGIN','','عنوان صفحة التطبيق المثبّت (مثل https://name.github.io) — ليتذكّر التطبيق الجهاز']
);

// ----- 6) المنطقة الزمنية من الإعدادات -----
let EWX_TZ_=null;
function tz_(){
 if(EWX_TZ_)return EWX_TZ_;
 let v='';try{v=String(setting_('TIMEZONE')||'').trim();}catch(e){}
 EWX_TZ_=(/^[A-Za-z]+(\/[A-Za-z0-9_+\-]+){1,2}$/.test(v)||/^(UTC|GMT)$/.test(v))?v:'Asia/Amman';
 return EWX_TZ_;
}

// إضافة مفاتيح الإعدادات الجديدة مرة واحدة بعد التحديث.
function sysEnsure_(){const v=VIEW_;VIEW_=false;try{ensureSchema_();ensureRoleSetupIfChanged_();ewxEnsureSettings_();}finally{VIEW_=v;}}
function ewxEnsureSettings_(){
 const p=PropertiesService.getScriptProperties();if(p.getProperty('EWX_SET_V')==='31')return;
 locked(()=>{ensureSettingKeys_();});p.setProperty('EWX_SET_V','31');
}

// ----- الصفحة: الواجهة + ملف التحسينات، والسماح بفتحها داخل التطبيق المثبّت -----
function ewxAppOrigin_(){
 let v='';try{v=String(setting_('APP_ORIGIN')||'').trim();}catch(e){}
 const m=/^(https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?)(\/|$)/.exec(v);return m?m[1].toLowerCase():'';
}
function doGet(){
 let html=HtmlService.createHtmlOutputFromFile('Index').getContent();
 let ui='';
 try{ui=HtmlService.createHtmlOutputFromFile('ImprovementsUI').getContent();}
 catch(e){ui='<div style="position:fixed;z-index:99;inset-inline:0;top:0;padding:10px;background:#7A1C16;color:#fff;text-align:center;font:600 14px sans-serif">ملف ImprovementsUI غير موجود في مشروع Apps Script (أو لم يُنشر). النظام يعمل دون التحسينات.</div>';}
 const extra='<script>window.EW_APP_ORIGIN='+JSON.stringify(ewxAppOrigin_())+';</script>'+ui;
 const i=html.lastIndexOf('</body>');html=i>=0?html.slice(0,i)+extra+html.slice(i):html+extra;
 const out=HtmlService.createHtmlOutput(html).setTitle('Experience Warehouse');
 [['viewport','width=device-width,initial-scale=1,viewport-fit=cover'],['mobile-web-app-capable','yes'],['apple-mobile-web-app-capable','yes'],['apple-mobile-web-app-title','المستودع']]
  .forEach(([k,v])=>{try{out.addMetaTag(k,v);}catch(e){}});
 try{out.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);}catch(e){}
 return out;
}

// ----- 5) تنفيذ آمن عند انقطاع الاتصال -----
// الواجهة ترسل كل عملية مع معرّف فريد. إن انقطع الاتصال وأعاد الموظف المحاولة بالمعرّف نفسه،
// تُعاد النتيجة المحفوظة ولا تُنفَّذ العملية مرة ثانية. المعرّفات تُحفظ يومين ثم تُحذف في الصيانة اليومية.
const EWX_OPS_={
 submitOrder:a=>submitOrder(...a),recordConsumption:a=>recordConsumption(...a),issue:a=>issue(...a),closeTransfers:a=>closeTransfers(...a),
 closeOrder:a=>closeOrder(...a),submitCount:a=>submitCount(...a),reverseMovement:a=>reverseMovement(...a),closeSap:a=>closeSap(...a),
 reopenSap:a=>reopenSap(...a),recordSale:a=>recordSale(...a),closeSalesDay:a=>closeSalesDay(...a),closeConsumptionDay:a=>closeConsumptionDay(...a),
 saveTemplate:a=>saveTemplate(...a),deleteTemplate:a=>deleteTemplate(...a),autoMinMax:a=>autoMinMax(...a)};
function runOp(opId,name,args){
 opId=String(opId||'');
 if(!/^[A-Za-z0-9_-]{16,64}$/.test(opId))throw Error('معرّف العملية غير صالح');
 if(!Object.prototype.hasOwnProperty.call(EWX_OPS_,name))throw Error('عملية غير معروفة: '+name);
 if(!Array.isArray(args)||args.length>10)throw Error('بيانات العملية غير صحيحة');
 const run=EWX_OPS_[name];
 const key='EWXOP_'+opId,props=PropertiesService.getScriptProperties();
 return locked(()=>{
  const prev=props.getProperty(key);
  if(prev){let o=null;try{o=JSON.parse(prev);}catch(e){}return {r:o?o.r:null,rp:true};}
  const r=run(args);
  let j='';try{j=JSON.stringify({t:Date.now(),r:r===undefined?null:r});}catch(e){}
  if(!j||j.length>4000)j=JSON.stringify({t:Date.now(),r:null});
  try{props.setProperty(key,j);}catch(e){console.error(e);}
  return {r:r,rp:false};
 });
}
function ewxCleanOps_(){
 const props=PropertiesService.getScriptProperties(),all=props.getProperties(),cut=Date.now()-2*864e5;
 Object.keys(all).forEach(k=>{if(k.indexOf('EWXOP_')!==0)return;let t=0;try{t=JSON.parse(all[k]).t||0;}catch(e){}if(t<cut)props.deleteProperty(k);});
}

// ----- 2) السرعة -----
// البحث عن صف الطلب مباشرة (بدل قراءة ورقة الطلبات كاملة).
function findOrderRow_(id){
 const s=sh(C.orders),last=s?s.getLastRow():0;if(last<2||!id)return null;
 const f=s.getRange(2,1,last-1,1).createTextFinder(String(id)).matchEntireCell(true).matchCase(true).findNext();
 if(!f)return null;const row=f.getRow();
 return {sheet:s,row,vals:s.getRange(row,1,1,ORDERS_HEADER.length).getValues()[0]};
}
// مراجع الحركات بالبحث المباشر بدل قراءة عمودين من السجل كاملاً.
function ledgerRefs_(prefix){
 const s=sh(LEDGER),last=s.getLastRow(),m=new Map();if(last<2)return m;
 if(!prefix){const refs=s.getRange(2,1,last-1,1).getValues(),st=s.getRange(2,L.state+1,last-1,1).getValues();refs.forEach((r,i)=>{if(r[0]!=='')m.set(String(r[0]),String(st[i][0]||'نشطة'));});return m;}
 const hits=s.getRange(2,1,last-1,1).createTextFinder(prefix).matchCase(true).findAll();if(!hits.length)return m;
 let a=Infinity,b=0;hits.forEach(h=>{const r=h.getRow();if(r<a)a=r;if(r>b)b=r;});
 s.getRange(a,1,b-a+1,L.state+1).getValues().forEach(r=>{const ref=String(r[0]);if(ref.indexOf(prefix)===0)m.set(ref,String(r[L.state]||'نشطة'));});
 return m;
}
// ذيل السجل الموحد الذي يغطي آخر days يوماً (بدل قراءة السجل كله).
function ewxLedgerTail_(days){
 const s=sh(LEDGER),last=s?s.getLastRow():0;if(last<2)return [];
 const tot=last-1,margin=Date.now()-(days+3)*864e5;let k=Math.min(tot,2000);
 for(;;){
  const d=s.getRange(last-k+1,L.date+1,k,1).getValues(),f=d.find(r=>r[0]!==''&&!isNaN(toDate_(r[0]).getTime()));
  if(k>=tot||(f&&toDate_(f[0]).getTime()<margin))break;k=Math.min(tot,k*4);
 }
 return s.getRange(last-k+1,1,k,LEDGER_HEADER.length).getValues();
}
function ledgerSince_(days){const cut=Date.now()-days*864e5;return ewxLedgerTail_(days).filter(r=>r[L.ref]!==''&&toDate_(r[L.date]).getTime()>=cut);}
function usageAvg_(role,days){
 const m=new Map(),cut=Date.now()-days*864e5;
 ewxLedgerTail_(days).forEach(r=>{const t=String(r[L.type]);
  if(String(r[L.from])!==role||!(t.indexOf('استهلاك')===0||t==='مبيعات')||t==='استهلاك - فرق جرد')return;
  if(toDate_(r[L.date]).getTime()<cut)return;const c=String(r[L.code]);m.set(c,round_((m.get(c)||0)+Number(r[L.qty])));});
 const out=new Map();m.forEach((q,c)=>{if(q>0)out.set(c,q/days);});return out;
}
// تقرير SAP: إعادة البناء الكاملة مرة كل 15 دقيقة كحد أقصى بعد الصرف؛ «مطلوب ترحيله في SAP» تبقى فورية.
function refreshReports_(){
 const ms=sh(C.moves),ml=ms.getLastRow(),moves=ml>1?ms.getRange(2,1,ml-1,9).getValues():[],agg=new Map(),hist=[];
 moves.forEach(r=>{if(r[6]==='معلق'){const key=[r[2],r[3]].join('|'),v=agg.get(key)||{to:r[2],code:r[3],name:r[4],qty:0};v.qty=round_(v.qty+(Number(r[5])||0));agg.set(key,v);}
  if(r[6]==='تم التحويل')hist.push([r[7],r[0],r[1],r[2],r[3],r[4],r[5],r[8]]);});
 const report=sh(C.report),history=sh(C.history);if(report.getLastRow()>1)report.getRange(2,1,report.getLastRow()-1,5).clearContent();
 const rows=[...agg.values()].filter(x=>Math.abs(x.qty)>1e-9).map(x=>[x.to,x.code,x.name,x.qty,x.qty<0?'تحويل عكسي (إرجاع) لم يتم':'لم يتم التحويل']);
 if(rows.length)report.getRange(2,1,rows.length,5).setValues(rows);
 histWrite_(history,hist);
 try{const p=PropertiesService.getScriptProperties();p.deleteProperty('EWX_REP_DIRTY');p.setProperty('EWX_REP_AT',String(Date.now()));}catch(e){}
}
function ewxReportsSoon_(){
 const p=PropertiesService.getScriptProperties(),at=Number(p.getProperty('EWX_REP_AT')||0);
 if(Date.now()-at>15*60e3)refreshReports_();else p.setProperty('EWX_REP_DIRTY','1');
}

// فتح الطلب
function orderDetail(token,id){const u=config(token),fo=findOrderRow_(id),o=fo?fo.vals:null;
 if(!o||!(u.real==='MAIN'||u.role==='MAIN'||u.role==='EXP'&&(internal_().includes(o[2])||internal_().includes(o[3]))||u.role===o[3]||u.role===o[2]))throw Error('لا صلاحية لهذا الطلب');
 let src=null;if(!MGR_&&!VIEW_&&(u.real==='MAIN'||u.role===o[3])&&!FINAL_STATUS.includes(o[4])){try{src=inventory(String(o[3]));}catch(e){src=null;}}
 const lines=orderLines_(sh(C.lines),id).rows.filter(r=>r[0]===id).map(r=>{const code=String(r[1]),uom=(itemInfo_(code.trim())||{}).uom||'',g=groupOf_(r[1],[o[2],o[3]]),e=src?src.map.get(code.trim()):null,x={code,name:r[2],uom,group:g,con:isCon_(g),requested:Number(r[3]),issued:Number(r[4])||0};if(src){x.avail=e?e.qty:0;x.int=isIntUom_(uom);}return x;});
 return {id,from:o[2],to:o[3],status:o[4],lines};}

// إلغاء/رفض/إغلاق المتبقي
function closeOrder(token,id,action,note,employee){return locked(()=>{
 const u=config(token);denyMgr_();const emp=reqEmp_(employee),fo=findOrderRow_(id);
 if(!fo)throw Error('الطلب غير موجود');
 const o=fo.vals,requester=String(o[2]),supplier=String(o[3]),status=String(o[4]);
 if(FINAL_STATUS.includes(status))throw Error('الطلب مغلق بالفعل ('+status+')');
 const lines=orderLines_(sh(C.lines),id).rows.filter(r=>r[0]===id),any=lines.some(r=>Number(r[4])>0);
 let next;
 if(action==='cancel'){if(u.role!==requester&&u.real!=='MAIN')throw Error('الإلغاء من صلاحية الجهة الطالبة');if(any)throw Error('بدأ صرف هذا الطلب؛ اطلب من المورّد إغلاق المتبقي');next='ملغي';}
 else if(action==='reject'){if(u.role!==supplier&&u.real!=='MAIN')throw Error('الرفض من صلاحية الجهة الموردة');if(any)throw Error('بدأ الصرف؛ استخدم إغلاق المتبقي');next='مرفوض';}
 else if(action==='closeRemaining'){if(u.role!==supplier&&u.real!=='MAIN')throw Error('إغلاق المتبقي من صلاحية الجهة الموردة');if(!any)throw Error('لم يُصرف شيء بعد؛ استخدم رفض الطلب');next='مغلق جزئياً';}
 else throw Error('إجراء غير معروف');
 const n=String(note||'').trim().slice(0,200);
 fo.sheet.getRange(fo.row,5).setValue(next);
 if(n)fo.sheet.getRange(fo.row,6).setValue((o[5]?o[5]+' | ':'')+next+': '+n);
 try{notifyEvent_('الطلب '+next,id,requester,supplier,lines.map(r=>({code:String(r[1]),name:r[2],qty:round_(Number(r[3])-Number(r[4]||0))})),n,{notify:[requester,supplier],user:emp});}catch(e){console.error(e);}
 audit_('طلب: '+action,id+' → '+next);
 return {status:next};
});}

// الصرف: بحث مباشر عن الطلب، وكتابة البنود وحركات الصرف دفعة واحدة.
function issue(token,id,quantities,employee){return locked(()=>{
 const u=config(token);denyMgr_();const emp=reqEmp_(employee),fo=findOrderRow_(id);
 if(!fo||(fo.vals[3]!==u.role&&u.real!=='MAIN'))throw Error('الصرف من صلاحية الجهة الموردة فقط');
 const ov=fo.vals;if(FINAL_STATUS.includes(ov[4]))throw Error('الطلب '+ov[4]+' ولا يقبل صرفاً');
 const from=String(ov[3]),to=String(ov[2]),source=inventory(from),ls=sh(C.lines),ol_=orderLines_(ls,id);
 const picks=[];
 ol_.rows.forEach((r,k)=>{if(r[0]!==id)return;const code=String(r[1]).trim(),q=Number((quantities||{})[code]||0),remain=round_(Number(r[3])-Number(r[4]||0));
  if(!Number.isFinite(q)||q<0||q>remain)throw Error('كمية صرف غير صحيحة: '+code);
  if(q){checkQty_(code,q);if(((from==='GRIND'&&to==='EXP')||(from==='EXP'&&to==='GRIND'))&&isCoffee_(code))throw Error('لا يمكن نقل القهوة بين Grand وExperience لأنها رصيد مشترك');
   if(!source.map.get(code))throw Error('الصنف غير موجود في مخزون المورّد: '+code);
   picks.push({code,name:r[2],q,s:stockCell_(from,code),d:stockCell_(to,code),k,issued:Number(r[4]||0)});}
 });
 if(!picks.length)throw Error('لم تحدد كميات للصرف');
 picks.forEach(p=>{if(round_(p.s.qty-p.q)<0)throw Error('الرصيد غير كاف: '+p.code);});
 const refs=ledgerRefs_(id+'-'),now=new Date(),per=period_(now),sap=from==='MAIN'?'معلق':'داخلي';
 picks.forEach(p=>{let ref=id+'-'+p.code+'-'+round_(p.issued+p.q);const st=refs.get(ref);
  if(st!==undefined){if(st==='معكوسة'){let n=2;while(refs.has(ref+'-R'+n))n++;ref=ref+'-R'+n;}else throw Error('حركة مسجلة مسبقاً؛ راجع السجل قبل الإعادة: '+ref);}
  refs.set(ref,'قيد التطبيق');p.ref=ref;});
 const start=ledgerAppend_(picks.map(p=>lrow_({ref:p.ref,date:now,type:'تحويل',from,to,code:p.code,name:p.name,qty:p.q,sap,period:per,user:emp,state:'قيد التطبيق'})));
 picks.forEach(p=>{
  p.s.sheet.getRange(p.s.row,p.s.col).setValue(round_(p.s.qty-p.q));
  p.d.sheet.getRange(p.d.row,p.d.col).setValue(round_(p.d.qty+p.q));
 });
 const col=ol_.rows.map(r=>[r[4]]);picks.forEach(p=>{col[p.k][0]=round_(p.issued+p.q);});
 ls.getRange(ol_.first,5,col.length,1).setValues(col);
 const mv=sh(C.moves);
 mv.getRange(mv.getLastRow()+1,1,picks.length,MOVES_HEADER.length).setValues(picks.map(p=>[now,id,to,p.code,p.name,p.q,from==='MAIN'?'معلق':'صرف داخلي','','',p.ref]));
 ledgerState_(start,picks.length,'نشطة');
 const mine=ol_.rows.map((r,k)=>({id:r[0],req:Number(r[3]),iss:Number(col[k][0])||0})).filter(x=>x.id===id);
 fo.sheet.getRange(fo.row,5).setValue(mine.every(x=>x.iss>=x.req-1e-9)?'مكتمل':'صرف جزئي');
 try{ewxReportsSoon_();}catch(e){console.error(e);}
 try{refreshSapWorklist_();}catch(e){console.error(e);}
 try{notifyEvent_('تأكيد صرف',id,to,from,picks.map(p=>({code:p.code,name:p.name,qty:p.q})),'',{notify:[to],user:emp});}catch(e){console.error(e);}
 audit_('صرف طلب',id+' ('+picks.length+' صنف)');
 return {issued:picks.length};
});}

// إرسال الاستهلاك: تحديث حالة SAP والملاحظة دفعة واحدة.
function releaseConsumption_(role,batch){
 const l=sh(LEDGER),last=l.getLastRow();if(last<2)return {n:0};
 const first=Math.max(2,last-4999),rows=l.getRange(first,1,last-first+1,LEDGER_HEADER.length).getValues(),refs=new Set(),agg=new Map();
 let a=-1,b=-1;
 rows.forEach((r,i)=>{if(String(r[L.sap])!=='غير مُرسل'||!String(r[L.type]).startsWith('استهلاك')||(role&&String(r[L.from])!==role))return;
  r[L.sap]='لم يرحل';if(batch)r[L.note]='دفعة '+batch;if(a<0)a=i;b=i;refs.add(String(r[L.ref]));
  const q=Number(r[L.qty])||0,t=agg.get(String(r[L.code]).trim())||{name:String(r[L.name]),q:0,from:String(r[L.from])};t.q=round_(t.q+q);agg.set(String(r[L.code]).trim(),t);});
 if(a>=0){
  const part=rows.slice(a,b+1);
  l.getRange(first+a,L.sap+1,part.length,1).setValues(part.map(r=>[r[L.sap]]));
  if(batch)l.getRange(first+a,L.note+1,part.length,1).setValues(part.map(r=>[r[L.note]]));
 }
 if(refs.size){try{syncLog_(USE_LOG,{ref:12,stat:11,sapRef:13,w:USE_HEADER.length},refs,'لم يرحل','');}catch(e){console.error(e);}}
 return {n:refs.size,agg};
}

// إرسال مبيعات اليوم: كتابة عمود «طلب التزويد» دفعة واحدة.
function sendSalesDay_(role,emp){
 const s=sh(SALES_LOG);if(!s||s.getLastRow()<2)return null;
 const last=s.getLastRow(),first=Math.max(2,last-1999);
 const data=s.getRange(first,1,last-first+1,salesW_(s)).getValues(),idx=[];
 data.forEach((r,i)=>{if(String(r[3])===role&&!String(r[10]||'').trim())idx.push(i);});
 if(!idx.length)return null;
 const tot=new Map();let amount=0;idx.forEach(i=>{const r=data[i],c=String(r[4]).trim(),t=tot.get(c)||{name:String(r[5]),q:0};t.q=round_(t.q+(Number(r[6])||0));tot.set(c,t);amount=round_(amount+(Number(r[9])||0));});
 let orderId='',skipped=[];const sup=defaultSource_(role);
 if(sup){const cat=new Set(itemCatalog(role,sup).map(x=>x.code)),ok=[...tot.entries()].filter(([c])=>cat.has(c));skipped=[...tot.entries()].filter(([c])=>!cat.has(c)).map(([c,t])=>t.name);
  if(ok.length){orderId='REQ-'+Utilities.getUuid().slice(0,8).toUpperCase();const os=sh(C.orders),ls=sh(C.lines);
   os.appendRow([orderId,new Date(),role,sup,'جديد','طلب تزويد من مبيعات يوم '+bizDay_(),emp]);try{os.getRange(os.getLastRow(),2).setNumberFormat('yyyy-mm-dd hh:mm');}catch(e){}
   ls.getRange(ls.getLastRow()+1,1,ok.length,5).setValues(ok.map(([c,t])=>[orderId,c,t.name,t.q,0]));
   try{notifyEvent_('طلب تزويد من مبيعات اليوم',orderId,role,sup,ok.map(([c,t])=>({code:c,name:t.name,qty:t.q})),'',{notify:[sup],user:emp});}catch(e){console.error(e);}}}
 const mark=orderId||'أُرسل',a=idx[0],b=idx[idx.length-1],set=new Set(idx);
 s.getRange(first+a,11,b-a+1,1).setValues(data.slice(a,b+1).map((r,j)=>[set.has(a+j)?mark:r[10]]));
 return {orderId,count:idx.length,amount,items:tot.size,skipped};
}

// الصيانة اليومية: كما هي + تحديث تقرير SAP إن تأخر، وحذف معرّفات العمليات القديمة.
function dailyMaintenance_(){
 const errs=[];resetMemo_();roleMap_();try{ensureRoleSetup_();}catch(e){errs.push('تهيئة الأقسام: '+(e.message||e));}
 [['نسخة احتياطية',backupSpreadsheet_],['مزامنة الأصناف',syncItems_],['فحص المطابقة',()=>reconcile_(true)],['تنبيه الحد الأدنى',lowStockAlert_],['الطلبات المتأخرة',overdueAlert_],
  ['الأرشفة التلقائية',()=>{const m=Number(setting_('AUTO_ARCHIVE_MONTHS'));if(m>=1)archiveLedger_(m);}],
  ['تقرير SAP',()=>{if(PropertiesService.getScriptProperties().getProperty('EWX_REP_DIRTY'))locked(refreshReports_);}],
  ['تنظيف معرّفات العمليات',ewxCleanOps_]]
 .forEach(([n,f])=>{try{f();}catch(e){errs.push(n+': '+(e.message||e));}});
 if(errs.length)try{notifyAdmin_('أخطاء في الصيانة اليومية',errs.join('\n'));}catch(e){}
}
