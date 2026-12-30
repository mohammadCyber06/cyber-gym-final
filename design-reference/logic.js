(function(root){
const DATE='2027-01-10';
const packages=[{id:'p30',name:'Monthly',days:30,price:35},{id:'p60',name:'60 days',days:60,price:60},{id:'p90',name:'90 days',days:90,price:85}];
function utc(s){return Date.parse(s+'T00:00:00Z')}
function plus(s,n){return new Date(utc(s)+n*86400000).toISOString().slice(0,10)}
function diff(a,b){return Math.round((utc(a)-utc(b))/86400000)}
function valid(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(utc(s))&&new Date(utc(s)).toISOString().slice(0,10)===s}
function summarize(member,today){
const ps=[...member.periods].sort((a,b)=>a.start.localeCompare(b.start));
const merged=[];for(const p of ps){const last=merged.at(-1);if(last&&p.start<=plus(last.end,1)){if(p.end>last.end)last.end=p.end}else merged.push({start:p.start,end:p.end})}
const current=merged.find(p=>p.start<=today&&today<=p.end);
const future=merged.find(p=>p.start>today);
const recent=merged.filter(p=>p.end<today).at(-1);
const latest=merged.at(-1);
const remaining=current?diff(current.end,today)+1:0;
return {status:current?(diff(current.end,today)<=7?'soon':'active'):future?'scheduled':'expired',active:!!current,start:current?.start||future?.start||recent?.start||null,end:current?.end||future?.end||recent?.end||null,remaining,latestEnd:latest?.end||null,future};
}
function renewal(member,pkg,receiptDate,proposedStart){
if(!valid(receiptDate))throw Error('Select a valid receipt date.');
const latestEnd=summarize(member,receiptDate).latestEnd;
const early=latestEnd&&latestEnd>=receiptDate;
const start=early?plus(latestEnd,1):(proposedStart||receiptDate);
if(!valid(start)||start<receiptDate)throw Error('Start date must be on or after the receipt date.');
return {early:!!early,start,end:plus(start,pkg.days-1),days:pkg.days,pkg:pkg.id,price:pkg.price};
}
function collected(payments,today){return payments.filter(p=>p.date.slice(0,7)===today.slice(0,7)&&p.date<=today).reduce((a,p)=>a+Math.round(p.amount*100),0)/100}
const api={DATE,packages,plus,diff,valid,summarize,renewal,collected};if(typeof module!=='undefined')module.exports=api;else root.GymLogic=api;
})(globalThis);
