export const id = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
export const money = p => "₹" + (p/100).toLocaleString("en-IN", {maximumFractionDigits:2});
export const blank = () => ({version:1,rooms:[],bills:[],payments:[]});
export function addRoom(s, number, beds, opening, floor="") {
  number=number.trim();
  if (!number || s.rooms.some(r=>(r.floor||"").toLowerCase()===floor.toLowerCase()&&r.number.toLowerCase()===number.toLowerCase())) throw Error("Give this room a unique number.");
  if (!Number.isInteger(beds)||beds<1||beds>9999||!Number.isSafeInteger(opening)||opening<0) throw Error("Check the bed count and opening meter reading.");
  const r={id:id(),number,beds,floor,opening,tenants:[]};s.rooms.push(r);return r;
}
export function addTenant(r,name,phone,rent) {
  if(!name.trim() || !Number.isSafeInteger(rent)||rent<=0) throw Error("Enter the tenant name and a positive rent.");
  if(phone && !/^\d{10,15}$/.test(phone)) throw Error("Use 10–15 digits for the WhatsApp number.");
  if(r.tenants.filter(t=>t.active).length>=r.beds) throw Error("This room has no available beds.");
  const t={id:id(),name:name.trim(),phone,rent,active:true};r.tenants.push(t);return t;
}
export function previous(s,r) {
  const b=s.bills.filter(b=>b.room===r.id).sort((x,y)=>y.month.localeCompare(x.month))[0];
  return b?b.current:r.opening;
}
export function issue(s,r,month,current,rate) {
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error("Choose a valid month.");
  if(s.bills.some(b=>b.room===r.id&&b.month>=month)) throw Error("Generate room bills once, in month order.");
  const active=r.tenants.filter(t=>t.active),prev=previous(s,r);
  if(!active.length) throw Error("Add a tenant to this room first.");
  if(!Number.isSafeInteger(current)||current<prev||!Number.isSafeInteger(rate)||rate<0) throw Error("Check the meter reading and unit rate.");
  const power=(current-prev)*rate;
  if(!Number.isSafeInteger(power)) throw Error("Check the electricity charge.");
  const bills=active.map((t,i)=>({id:id(),room:r.id,tenant:t.id,name:t.name,phone:t.phone,month,prev,current,rate,rent:t.rent,power:Math.floor(power/active.length)+(i<power%active.length?1:0)}));
  s.bills.push(...bills);return bills;
}
export const paid=(s,b)=>s.payments.filter(p=>p.bill===b.id).reduce((a,p)=>a+p.amount,0);
export const due=(s,b)=>b.rent+b.power-paid(s,b);
export function pay(s,b,amount,method,at=new Date().toISOString()){
  if(!b||!Number.isSafeInteger(amount)||amount<=0||amount>due(s,b)) throw Error("Enter an amount between ₹0.01 and the remaining balance.");
  if(!["UPI","Cash","Bank transfer"].includes(method)) throw Error("Choose a payment method.");
  s.payments.push({id:id(),bill:b.id,amount,method,at});
}
export function roomStatus(s,r,m){
  const bs=s.bills.filter(b=>b.room===r.id&&b.month===m);
  if(!bs.length) return r.tenants.some(t=>t.active)?"Unbilled":"Vacant";
  const balance=bs.reduce((v,b)=>v+due(s,b),0);
  return !balance?"Paid":bs.some(b=>paid(s,b)>0)?"Part paid":"Unpaid";
}
export function valid(s){
 try{
  const nonneg=n=>Number.isSafeInteger(n)&&n>=0, str=v=>typeof v==="string", month=v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  const ids=new Set(),unique=x=>str(x)&&x.length>0&&!ids.has(x)&&!!ids.add(x);
  if(!s||s.version!==1||![s.rooms,s.bills,s.payments].every(Array.isArray))return false;
  const nums=new Set();
  for(const r of s.rooms){
   if(!unique(r.id)||!str(r.number)||!r.number.trim()||nums.has(JSON.stringify([(r.floor||"").toLowerCase(),r.number.toLowerCase()]))||!Number.isInteger(r.beds)||r.beds<1||r.beds>9999||!nonneg(r.opening)||!Array.isArray(r.tenants))return false;
   nums.add(JSON.stringify([(r.floor||"").toLowerCase(),r.number.toLowerCase()]));
   if(r.tenants.filter(t=>t.active).length>r.beds)return false;
   for(const t of r.tenants)if(!unique(t.id)||!str(t.name)||!str(t.phone)||typeof t.active!=="boolean"||!nonneg(t.rent)||!t.rent)return false;
  }
  const keys=new Set();
  for(const b of s.bills){
   const r=s.rooms.find(r=>r.id===b.room), k=JSON.stringify([b.tenant,b.month]);
   if(!unique(b.id)||!r?.tenants.some(t=>t.id===b.tenant)||!str(b.name)||!str(b.phone)||!month(b.month)||![b.prev,b.current,b.rate,b.rent,b.power].every(nonneg)||b.current<b.prev||keys.has(k))return false;
   keys.add(k);
  }
  for(const p of s.payments)if(!unique(p.id)||!s.bills.some(b=>b.id===p.bill)||!nonneg(p.amount)||!p.amount||!["UPI","Cash","Bank transfer"].includes(p.method)||!str(p.at)||!Number.isFinite(Date.parse(p.at)))return false;
  return s.bills.every(b=>due(s,b)>=0);
 }catch{return false;}
}
