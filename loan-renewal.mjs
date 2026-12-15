// Display metadata only. Never changes schedules, payments, financial status or prior contracts.
function dateBounds(value) {
 if(!value)return null;
 if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
  const [y,m,d]=value.split('-').map(Number),start=new Date(y,m-1,d),end=new Date(y,m-1,d+1);
  if(start.getFullYear()!==y||start.getMonth()!==m-1||start.getDate()!==d)return null;
  return {min:start.getTime(),max:end.getTime()-1,precise:false};
 }
 const date=typeof value.toDate==='function'?value.toDate():Number.isFinite(value.seconds)?new Date(value.seconds*1000+(Number(value.nanoseconds)||0)/1e6):new Date(value);
 if(!Number.isFinite(date.getTime()))return null;
 return {min:date.getTime(),max:date.getTime(),precise:true};
}
function money(value){const n=Number(value);return Number.isFinite(n)?n:0;}
function paidBefore(loan,cutoff){
 const debt=money(loan?.totalLoan);if(debt<=0)return null;
 const priorStart=dateBounds(loan.startDate);if(priorStart&&priorStart.min>cutoff)return null;
 const explicit=loan.status==='finished'?[loan.finishedAt,loan.closedAt,loan.paidOffAt].map(dateBounds).filter(Boolean):[];
 const closed=explicit.find(t=>t.max<cutoff);if(closed)return {source:'dated_closure',closedAt:new Date(closed.max).toISOString()};
 // Stored `paid` or a current `finished` flag alone cannot establish when a historical loan was closed.
 const payments=(Array.isArray(loan.history)?loan.history:[]).filter(p=>!['pending_verification','rejected','postponed','skipped'].includes(p.status)).map(p=>({p,t:dateBounds(p.date)})).filter(({t})=>t&&t.max<cutoff).sort((a,b)=>a.t.max-b.t.max);
 const total=payments.reduce((n,{p})=>n+money(p.amount),0);
 if(total<debt-.1)return null;
 return {source:'dated_payments',closedAt:new Date(payments[payments.length-1].t.max).toISOString()};
}
export function createRenewalInfo(priorLoans,createdAt,calculateLoanDetails){
 const at=dateBounds(createdAt);if(!at)throw Error('Data inválida ao identificar renovação.');
 const loans=Array.isArray(priorLoans)?priorLoans:[];
 let previousLoanIndex=null;
 for(let i=loans.length-1;i>=0;i--){
  const loan=loans[i];if(!loan)continue;
  const start=dateBounds(loan.startDate);if(start&&start.min>at.max)continue;
  // This snapshot is read immediately before appending the new contract. Use the existing calculator unchanged.
  const validDebt=money(loan.totalLoan)>0&&money(loan.originalInstallmentAmount||loan.amount)>0;
  if(loan.status==='finished'||(validDebt&&calculateLoanDetails(loan,new Date(at.max)).status==='finished')){previousLoanIndex=i;break;}
 }
 return {version:1,isRenewal:previousLoanIndex!==null,previousLoanIndex,recordedAt:new Date(at.max).toISOString(),source:'at_creation'};
}
export function getRenewalInfo(client,loanIndex){
 const loans=Array.isArray(client?.loans)?client.loans:[],loan=loans[loanIndex];
 if(!loan||!Number.isInteger(loanIndex)||loanIndex<0)return {isRenewal:false,source:'unknown'};
 const saved=loan.renewalInfo;
 if(saved?.version===1&&typeof saved.isRenewal==='boolean'){
  if(!saved.isRenewal)return {isRenewal:false,source:'at_creation'};
  if(Number.isInteger(saved.previousLoanIndex)&&saved.previousLoanIndex>=0&&saved.previousLoanIndex<loanIndex)return {isRenewal:true,previousLoanIndex:saved.previousLoanIndex,source:'at_creation'};
 }
 const created=dateBounds(loan.startDate);if(!created||loanIndex===0)return {isRenewal:false,source:'unknown'};
 for(let i=loanIndex-1;i>=0;i--){const proof=paidBefore(loans[i],created.min);if(proof)return {isRenewal:true,previousLoanIndex:i,...proof};}
 return {isRenewal:false,source:'unknown'};
}
// Use the existing schedule calculator on an unpaid projection; never change the stored loan.
// Advance payments must not postpone the badge to a later route day.
function badgeDayKey(value, scheduledDate = false) {
 const bounds=dateBounds(value);if(!bounds)return null;
 const date=new Date(bounds.min);
 if(bounds.precise&&!scheduledDate&&date.getHours()<5)date.setDate(date.getDate()-1);
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function firstRouteDayKey(loan,calculateLoanDetails){
 const start=dateBounds(loan?.startDate);if(!start||typeof calculateLoanDetails!=='function')return null;
 const opened=new Date(start.min);if(!start.precise)opened.setHours(12,0,0,0);
 const projection={...loan,status:'active',paid:0,initialMigratedAmount:0,history:[]};
 const details=calculateLoanDetails(projection,opened);
 if(details.status==='finished')return null;
 if(details.amountDueToday>0||details.overdueInstallments>0||details.lateDays>0)return badgeDayKey(opened);
 return badgeDayKey(details.nextDueDate,true);
}
export function renewalBadgeHtml(client,loanIndex,status,lang='pt',calculateLoanDetails,now=new Date()){
 if(status==='finished'||!getRenewalInfo(client,loanIndex).isRenewal)return '';
 const firstDay=firstRouteDayKey(client.loans[loanIndex],calculateLoanDetails);
 if(!firstDay||firstDay!==badgeDayKey(now))return ''; 
 const text={pt:'RENOVADO',es:'RENOVADO',en:'RENEWED'}[lang]||'RENOVADO';
 return `<span class="loan-renewal-badge" style="display:inline-flex;align-items:center;white-space:nowrap;font-size:0.65em;font-weight:700;line-height:1.35;padding:2px 7px;margin:3px 0 0 6px;border:1px solid #d8b4fe;border-radius:10px;background:#f3e8ff;color:#7e22ce;letter-spacing:0.3px;">${text}</span>`;
}
