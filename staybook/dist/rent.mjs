import {due,id,valid as validLegacy} from "./ledger.mjs";

export function localDay(at=new Date()) {
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(at);
  const get=k=>parts.find(p=>p.type===k).value;
  return get("year")+"-"+get("month")+"-"+get("day");
}
export function isDay(day){
  if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<"1900-01-01")return false;
  const date=new Date(day+"T12:00:00Z");
  return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===day;
}
export const pretty=day=>new Date(day+"T12:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
export function shiftMonth(month,count){
  const [y,m]=month.split("-").map(Number);
  return new Date(Date.UTC(y,m-1+count,1,12)).toISOString().slice(0,7);
}
export function anniversary(joined,month){
  const [y,m]=month.split("-").map(Number);
  const last=new Date(Date.UTC(y,m,0)).getUTCDate();
  return month+"-"+String(Math.min(Number(joined.slice(-2)),last)).padStart(2,"0");
}
export function nextDate(t,day=localDay()){
  if(!t.joined||!t.active)return null;
  const m=day.slice(0,7), j=t.joined.slice(0,7);
  if(m<=j)return anniversary(t.joined,shiftMonth(j,1));
  const possible=anniversary(t.joined,m);
  return possible>=day?possible:anniversary(t.joined,shiftMonth(m,1));
}
export const advanceHeld=t=>(t.advances||[]).reduce((n,e)=>n+e.amount,0);
export function recordAdvance(t,amount,date,reason){
  if(!Number.isSafeInteger(amount)||!amount||!isDay(date)||date<t.joined||date>localDay()||advanceHeld(t)+amount<0)throw Error("Check the advance amount and date. A refund cannot exceed the advance held.");
  (t.advances??=[]).push({id:id(),amount,date,reason});
}
export function billFor(s,r,t,date){
  const month=date.slice(0,7);
  const old=s.bills.find(b=>b.tenant===t.id&&b.month===month);
  if(old)return old;
  const b={id:id(),room:r.id,tenant:t.id,name:t.name,phone:t.phone,rent:t.rent,month,kind:"inclusive",dueDate:date,power:0,prev:0,current:0,rate:0};
  s.bills.push(b);return b;
}
export function accrue(s,day=localDay()){
  const through=day.slice(0,7);
  const existing=new Set(s.bills.map(b=>b.tenant+"|"+b.month));
  let changed=false;
  for(const r of s.rooms)for(const t of r.tenants){
    if(!t.active||!t.joined)continue;
    for(let m=t.startMonth||shiftMonth(t.joined.slice(0,7),1);m<=through;m=shiftMonth(m,1)){
      const date=anniversary(t.joined,m),key=t.id+"|"+m;
      if(date<=day&&!existing.has(key)){billFor(s,r,t,date);existing.add(key);changed=true}
    }
  }
  return changed;
}
export function configure(s,t,joined,day=localDay()){
  if(!isDay(joined)||joined>day)throw Error("Enter a valid joining date on or before today.");
  if(t.joined&&t.joined!==joined)throw Error("The joining date is fixed once the stay is saved.");
  if(!t.joined){
    const prior=s.bills.filter(b=>b.tenant===t.id).map(b=>b.month).sort().at(-1);
    t.joined=joined;
    t.startMonth=shiftMonth(prior&&prior>joined.slice(0,7)?prior:joined.slice(0,7),1);
    t.advances=[];
  }
}
export function reminderPlans(s){
  const plans=[];
  for(const r of s.rooms)for(const t of r.tenants){
    if(!t.active||!t.joined)continue;
    const balances={};
    for(const b of s.bills.filter(b=>b.tenant===t.id&&b.dueDate))balances[b.dueDate]=due(s,b);
    plans.push({id:t.id,name:t.name,room:[r.floor,r.number].filter(Boolean).join(" / "),property:s.property||"",joined:t.joined,phone:!t.phone?"":t.phone.length===10?"+91"+t.phone:"+"+t.phone,rent:t.rent,from:t.startMonth+"-01",smsFrom:t.smsFrom||null,balances});
  }
  return plans;
}
export function validRegister(s){
  if(!validLegacy(s))return false;
  if(s.property!==undefined&&(typeof s.property!=="string"||s.property.length>80))return false;
  if(s.rooms.some(r=>r.floor!==undefined&&(typeof r.floor!=="string"||r.floor.length>40)))return false;
  return s.rooms.every(r=>r.tenants.every(t=>{
    if(t.smsFrom&&(!isDay(t.smsFrom)||!t.joined||!/^\d{10,15}$/.test(t.phone)))return false;
    if(!t.joined)return !t.advances?.length;
    if(!isDay(t.joined)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(t.startMonth)||t.startMonth<=t.joined.slice(0,7)||!Array.isArray(t.advances))return false;
    let held=0;
    return t.advances.every(e=>isDay(e.date)&&e.date>=t.joined&&Number.isSafeInteger(e.amount)&&e.amount!==0&&(held+=e.amount)>=0);
  }))&&s.bills.every(b=>!b.kind||(b.kind==="inclusive"&&isDay(b.dueDate)&&b.dueDate.startsWith(b.month+"-")&&b.power===0));
}
export function calendarFile(t){
  const start=nextDate(t),stamp=new Date().toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
  if(!start)throw Error("Set the joining date for an active resident first.");
  const safe=x=>x.replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/[,;]/g,"\\$&");
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Staybook//Rent//EN","BEGIN:VEVENT",
    "UID:"+safe(t.id)+"@staybook.rent","DTSTAMP:"+stamp,"DTSTART:"+start.replaceAll("-","")+"T033000Z","DURATION:PT15M",
    "RRULE:FREQ=MONTHLY;BYMONTHDAY="+Number(t.joined.slice(-2))+",-1;BYSETPOS=1",
    "SUMMARY:"+safe("PG rent due · "+t.name),"DESCRIPTION:"+safe("Monthly resident rent reminder."),
    "BEGIN:VALARM","TRIGGER:PT0M","ACTION:DISPLAY","DESCRIPTION:Monthly PG rent due","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n");
}
