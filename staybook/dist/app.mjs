import {money,blank,addRoom,addTenant,paid,due,pay,roomStatus} from "./ledger.mjs";
import {localDay,pretty,shiftMonth,anniversary,nextDate,advanceHeld,recordAdvance,billFor,accrue,configure,reminderPlans,validRegister,calendarFile} from "./rent.mjs";
import {icon} from "./icons.mjs";
const $=q=>document.querySelector(q), side=$("#side"), content=$("#content"), top=$("#top"), modal=$("#modal"), body=$("#modalbody");
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const base="staybook.v1.", views={overview:["Overview","grid"],rooms:["Rooms & tenants","room"],bills:["Rent calendar","calendar"],residents:["Residents & advances","users"],payments:["Payments","wallet"],settings:["Settings & backup","settings"]};
let month=localDay().slice(0,7),view="overview",term="",filter="All rooms",selection="", lastFocus,installEvent, raw="",s;
const key=()=>base+"live";
const roomLabel=r=>[r.floor,"Room "+r.number].filter(Boolean).join(" · ");
const labelMonth=m=>new Date(m+"-15T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"});
const residents=()=>s.rooms.flatMap(r=>r.tenants.map(t=>({r,t})));
const findResident=k=>residents().find(x=>x.t.id===k);
function syncSms(){
 if(window.StaybookNative?.syncRentPlans)window.StaybookNative.syncRentPlans(JSON.stringify(reminderPlans(s)));
}
function read(){
 for(const obsolete of ["staybook.rent.demo","staybook.v1.demo","staybook.v1.mode"])localStorage.removeItem(obsolete);
 raw=localStorage.getItem(key());
 s=raw===null?blank():JSON.parse(raw);
 if(!validRegister(s))throw Error("Stored register could not be read.");
 const changed=accrue(s);
 if(raw===null||changed){raw=JSON.stringify(s);localStorage.setItem(key(),raw)}
 syncSms();
}
function toast(t){$("#toast").textContent=t;$("#toast").classList.add("on");clearTimeout(toast.timer);toast.timer=setTimeout(()=>$("#toast").classList.remove("on"),3400)}
const roomBy=i=>s.rooms.find(r=>r.id===i), billBy=i=>s.bills.find(b=>b.id===i), thisMonth=()=>s.bills.filter(b=>b.month===month), tenants=r=>r.tenants.filter(t=>t.active);
const button=(action,t,ic="",cl="btn",data="")=>`<button type="button" class="${cl}" data-a="${action}" ${data}>${ic?icon(ic,17):""}${t}</button>`;
const badge=st=>`<span class="badge ${({"Paid":"green","Part paid":"amber","Unpaid":"rose","Vacant":"grey","Unbilled":"blue"})[st]||"grey"}"><i></i>${esc(st)}</span>`;
const empty=(title,sub)=>`<div class="empty">${icon("book",22)}<strong>${title}</strong><span>${sub}</span></div>`;
function nav(v){view=v in views?v:"overview";term="";filter="All rooms";document.body.classList.remove("navopen");history.replaceState(null,"","#"+view);render();window.scrollTo(0,0)}
function render(){
 side.innerHTML=`<div class="brand">${icon("logo",31)}<span>Staybook</span><button class="sideclose iconbtn" data-a="menu" aria-label="Close menu">${icon("close")}</button></div>
 <div class="sidebody"><div class="navlabel">WORKSPACE</div><nav>${Object.entries(views).map(([v,[title,ic]])=>`<button data-nav="${v}" class="navitem ${view===v?"active":""}" ${view===v?'aria-current="page"':""}>${icon(ic)}${title}</button>`).join("")}</nav></div>
 <div class="sidefoot"><span class="propertyicon">${icon("building",22)}</span><div><b>${esc(s.property||"Owner register")}</b><small>Property management</small></div></div>`;
 top.innerHTML=`<div class="crumb"><button class="hamb iconbtn" data-a="menu" aria-label="Open navigation">${icon("menu")}</button><span class="desk">Workspace</span><span class="slash desk">/</span><b>${views[view][0]}</b></div><div class="topright"><button class="mode" data-nav="settings"><i></i>Owner settings</button></div>`;
 const monthpicker=`<label class="monthpicker">${icon("calendar",17)}<span>${labelMonth(month)}</span>${icon("chev",16)}<input type="month" id="month" aria-label="Billing month" value="${month}" required></label>`;
 if(view==="overview")content.innerHTML=`<div class="pagehead"><div><div class="overline">PROPERTY WORKSPACE</div><h1>Overview</h1></div>${monthpicker}</div>
 <section class="hero"><div class="herotext"><div class="hero-tag">${icon("building",14)} PROPERTY REGISTER</div><h2>${esc(s.property||"Your PG register")}</h2><div class="actions">${button("roomnew",s.rooms.length?"Add room":"Add your first room","plus","btn primary")}${s.property?"":button("property","Set PG name","","textbtn")}</div></div><img src="./property.svg" alt="" class="buildingart"></section>
 ${metrics()}${upNext()}<div class="board"><section class="panel"><div class="panelhead"><div class="kicker">ROOMS</div><div class="headrow"><h2>Room register</h2>${button("allrooms","View all","","textbtn")}</div></div><div class="roommini">${s.rooms.slice(0,6).map(mini).join("")||empty("No rooms yet","Add your first room to start the register.")}</div></section>
 <section class="panel activity"><div class="panelhead"><div class="kicker">LEDGER</div><div class="headrow"><h2>Recent payments</h2>${icon("wallet",18)}</div></div>${activity(4)}<div class="panelfoot">${button("payment","Record payment","plus","btn full")}</div></section></div>`;
 if(view==="rooms")content.innerHTML=heading("PROPERTY REGISTER","Rooms & tenants",button("roomnew","Add room","plus","btn primary"))+`<section class="panel roomy"><div class="filters"><label class="search">${icon("search",17)}<input id="search" placeholder="Search floor, room or resident" value="${esc(term)}"></label><select id="filter" aria-label="Filter rooms">${["All rooms","Paid","Part paid","Unpaid","Unbilled","Vacant"].map(x=>`<option ${x===filter?"selected":""}>${x}</option>`).join("")}</select>${monthpicker}</div><div class="roomsgrid" id="roomslist"></div></section>`;
 if(view==="bills")content.innerHTML=heading("MONTHLY REGISTER","Rent calendar",monthpicker)+calendarView();
 if(view==="residents")content.innerHTML=heading("RESIDENT REGISTER","Residents & advances",button("enrol","Add resident","plus","btn primary"))+residentList();
 if(view==="payments")content.innerHTML=heading("PAYMENT REGISTER","Payments",monthpicker)+`<section class="panel roomy"><div class="sectionrow"><div><h2>Payment history</h2><p>Payments against bills for ${labelMonth(month)}.</p></div>${button("payment","Record payment","plus","btn primary")}</div>${activity(Infinity)}</section>`;
 if(view==="settings")content.innerHTML=heading("WORKSPACE","Settings & backup","")+`<div class="settingsgrid"><section class="panel roomy"><h2>Property</h2><p>${esc(s.property||"Enter your PG name.")}</p>${button("property","Edit PG name","building")}</section>
 <section class="panel roomy"><h2>Owner notifications</h2><p class="statuslines">${window.StaybookNative?.ownerAlertsStatus?esc(window.StaybookNative.ownerAlertsStatus()):"Install the Android app to receive an unpaid-rent alert on the owner’s phone."}</p>${window.StaybookNative?.enableOwnerAlerts?'<div class="actions">'+button("alertson","Enable owner alerts","calendar")+button("alertsoff","Turn off alerts")+'</div>':""}</section>
 <section class="panel roomy"><h2>Backup & restore</h2><p>Export a private JSON copy before clearing app data or changing phones. Restore replaces the selected register.</p><div class="actions">${button("backup","Export backup","download")}${button("import","Restore backup","book")}</div><input type="file" id="file" accept=".json,application/json" hidden></section>
 <section class="panel roomy"><h2>Rent reminders</h2><p class="statuslines">${smsInfo()}</p>${window.StaybookNative?.enableRentSms?'<div class="actions">'+button("smsenable","Enable SMS","phone")+button("smsdisable","Turn off SMS")+'</div>':""}<p>On any device, open a resident to share a monthly calendar reminder or open a bill for a WhatsApp draft.</p></section><section class="panel roomy"><h2>Install on your phone</h2><p>Open this app from your home screen and keep working offline after the first load.</p>${!window.StaybookNative?'<a class="btn primary" href="./downloads/Staybook-Owner.apk" download>Download Android app</a>':""}${button("install","Installation steps","phone")}</section></div>`;
 if(view==="rooms")showRooms();
}
const heading=(k,h,a)=>`<div class="pagehead"><div><div class="overline">${k}</div><h1>${h}</h1></div>${a}</div>`;
function metrics(){
 const bs=thisMonth(), occ=s.rooms.reduce((a,r)=>a+tenants(r).length,0),beds=s.rooms.reduce((a,r)=>a+r.beds,0),balance=bs.reduce((a,b)=>a+due(s,b),0),received=bs.reduce((a,b)=>a+paid(s,b),0);
 return '<div class="metrics">'+[["Advance held",money(residents().reduce((sum,{t})=>sum+advanceHeld(t),0)),"wallet","Refundable deposits","sand"],["Occupied beds",occ+"<small> / "+beds+"</small>","users",beds-occ+" available","lilac"],["Rent received",money(received),"collect","For selected month","mint"],["Billed balance",money(balance),"clock",bs.filter(b=>due(s,b)>0).length+" open bills","apricot"]].map(([t,v,i,f,c])=>`<div class="metric"><div class="metriclabel"><span class="square ${c}">${icon(i,18)}</span>${t}</div><strong>${v}</strong><small>${f}</small></div>`).join("")+'</div>';
}
function mini(r){
 const st=roomStatus(s,r,month),active=tenants(r).length;
 return `<button class="minicard" data-a="detail" data-id="${esc(r.id)}"><span class="roomnum">${icon("room",17)} Room ${esc(r.number)}</span>${badge(st)}<span class="bedlabel">${icon("users",14)} ${active} / ${r.beds} beds</span></button>`;
}
function showRooms(){
 const rows=s.rooms.filter(r=>((r.floor||"")+" "+r.number+" "+tenants(r).map(t=>t.name).join(" ")).toLowerCase().includes(term.toLowerCase())&&(filter==="All rooms"||roomStatus(s,r,month)===filter));
 const floors=[...new Set(rows.map(r=>r.floor||""))];
 $("#roomslist").innerHTML=floors.map(floor=>{const rooms=rows.filter(r=>(r.floor||"")===floor);return `<section class="floorsection"><div class="floorhead"><h3>${esc(floor||"Floor not set")}</h3><small>${rooms.length} room${rooms.length===1?"":"s"}</small></div><div class="floorrooms">${rooms.map(mini).join("")}</div></section>`}).join("")||empty("No matching rooms",s.rooms.length?"Try a different name or filter.":"Add a room to begin.");
}
function activity(limit){
 const entries=s.payments.filter(p=>billBy(p.bill)?.month===month).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,limit);
 return entries.length?'<div class="paylist">'+entries.map(p=>{const b=billBy(p.bill),r=roomBy(b.room);return `<button class="payrow" data-a="invoice" data-id="${esc(b.id)}"><span class="payicon">${icon("collect",18)}</span><span class="payperson"><b>${esc(b.name)}</b><small>${esc(roomLabel(r))} · ${esc(p.method)}</small></span><span class="payamount">+${money(p.amount)}<small>${new Date(p.at).toLocaleDateString("en-IN",{day:"numeric",month:"short"})}</small></span></button>`}).join("")+'</div>':empty("No payments recorded","Payments appear here as you add them.");
}
function billRow(b){const d=due(s,b);return `<button class="billrow" data-a="invoice" data-id="${esc(b.id)}"><span><b>${esc(b.name)}</b><small>${esc(roomLabel(roomBy(b.room)))} · ${b.dueDate?pretty(b.dueDate):esc(b.month)+" · earlier bill"}</small></span>${badge(!d?"Paid":paid(s,b)?"Part paid":"Unpaid")}<span class="amount">${money(d)}<small>due</small></span></button>`}
function dialog(title,html,sub=""){
 if(!modal.open)lastFocus=document.activeElement;
 body.innerHTML=`<div class="dhead"><h2>${esc(title)}</h2><button class="iconbtn" data-a="close" aria-label="Close dialog">${icon("close")}</button></div>${sub?`<p class="subtitle">${esc(sub)}</p>`:""}${html}<p class="error" role="alert"></p>`;
 modal.setAttribute("aria-label",title);if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function close(){modal.close();lastFocus?.focus?.()}
const field=(label,name,type,attrs="")=>`<label class="field">${label}<input name="${name}" type="${type}" ${attrs}></label>`;
const form=(action,fields,text)=>`<form data-f="${action}">${fields}<button class="btn primary full" type="submit">${text}</button></form>`;
const labelSelect=(text,name,options)=>`<label class="field">${text}<select required name="${name}">${options}</select></label>`;
const option=(v,t)=>`<option value="${esc(v)}">${esc(t)}</option>`;
function nextUnpaid(t){
 let d=nextDate(t);
 if(!d)return null;
 if(d.slice(0,7)<t.startMonth)d=anniversary(t.joined,t.startMonth);
 while(s.bills.some(b=>b.tenant===t.id&&b.month===d.slice(0,7)&&!due(s,b)))d=anniversary(t.joined,shiftMonth(d.slice(0,7),1));
 return d;
}
function smsInfo(){
 if(!window.StaybookNative?.rentSmsStatus)return "Use the Android app on the owner’s SIM phone for automatic SMS. Browser reminders are shared manually.";
 return esc(window.StaybookNative.rentSmsStatus()||"Open SMS setup to check permission.");
}
function personButton(r,t){
 const d=nextUnpaid(t);
 return `<button class="billrow" data-a="profile" data-id="${esc(t.id)}"><span><b>${esc(t.name)}</b><small>${esc(roomLabel(r))} · ${t.active?t.joined?"Joined "+pretty(t.joined):"Joining date needed":"Moved out"}</small></span><span class="amount">${money(t.rent)}<small>${d?"Next "+pretty(d):"monthly rent"}</small></span></button>`;
}
function residentList(){
 return `<section class="panel roomy"><div class="sectionrow"><div><h2>Resident register</h2><p>Open a resident for joining details, advance receipts and rent history.</p></div></div>${residents().map(({r,t})=>personButton(r,t)).join("")||empty("No residents yet","Add a room, then enrol its residents.")}</section>`;
}
function upNext(){
 const today=localDay(),pending=s.bills.filter(b=>b.dueDate&&b.dueDate<=today&&due(s,b)>0).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
 const next=residents().map(({t,r})=>({t,r,d:nextUnpaid(t)})).filter(x=>x.d&&x.d>today).sort((a,b)=>a.d.localeCompare(b.d));
 return `<section class="panel rentstrip"><div><div class="kicker">RENT DESK</div><h2>${pending.length?"Rent to collect":"Upcoming rent"}</h2><small>${pending.length?pending.length+" due or overdue bill"+(pending.length===1?"":"s")+" across all months":"Next individual rent dates"}</small></div><div class="rentitems">${pending.length?pending.slice(0,3).map(b=>billRow(b)).join(""):next.slice(0,2).map(({r,t})=>personButton(r,t)).join("")||"<p>Add your first resident to see rent dates.</p>"}</div>${button("dueall","View dues","","textbtn")}</section>`;
}
function calendarView(){
 const issued=thisMonth().slice().sort((a,b)=>(a.dueDate||a.month).localeCompare(b.dueDate||b.month));
 const upcoming=residents().filter(({t})=>t.active&&t.joined&&t.startMonth<=month&&!issued.some(b=>b.tenant===t.id)).sort((a,b)=>anniversary(a.t.joined,month).localeCompare(anniversary(b.t.joined,month)));
 return `<section class="panel roomy"><div class="sectionrow"><div><h2>${labelMonth(month)}</h2><p>Each resident pays their fixed rent on their monthly joining date.</p></div>${button("dueall","All outstanding","clock")}</div>${issued.map(billRow).join("")}${upcoming.map(({r,t})=>`<button class="billrow" data-a="scheduled" data-id="${esc(t.id)}"><span><b>${esc(t.name)}</b><small>${esc(roomLabel(r))} · ${pretty(anniversary(t.joined,month))}</small></span>${badge("Upcoming")}<span class="amount">${money(t.rent)}</span></button>`).join("")}${issued.length+upcoming.length===0?empty("No rent scheduled","Choose another month or add a resident with a joining date."):""}</section>`;
}
function detail(r){
 selection=r.id;const ts=tenants(r),bs=thisMonth().filter(b=>b.room===r.id);
 dialog(roomLabel(r),`<div class="detailmeta">${badge(roomStatus(s,r,month))}<span>${ts.length} / ${r.beds} beds</span></div>${button("roomedit","Edit room","","textbtn",'data-id="'+esc(r.id)+'"')}<h3>Current residents</h3>
 ${ts.map(t=>personButton(r,t)).join("")||"<p>This room is vacant.</p>"}${ts.length<r.beds?button("tenantnew","Add resident","plus"):""}
 <h3>${labelMonth(month)} bills</h3>${bs.map(billRow).join("")||"<p>Rent appears automatically when each resident reaches their due date.</p>"}`);
}
function profile(tid){
 const {t,r}=findResident(tid);selection=r.id;const held=advanceHeld(t),d=nextUnpaid(t);
 const bills=s.bills.filter(b=>b.tenant===tid).sort((a,b)=>b.month.localeCompare(a.month));
 const tag='data-id="'+esc(tid)+'"';
 dialog(t.name,`<div class="detailmeta">${badge(t.active?"Current resident":"Moved out")}<span>${esc(roomLabel(r))} · ${r.beds}-sharing</span></div>
 <div class="receipt"><div class="line"><span>All-inclusive monthly rent</span><b>${money(t.rent)}</b></div><div class="line"><span>Joined</span><b>${t.joined?pretty(t.joined):"Set joining date"}</b></div>
 <div class="line"><span>Next scheduled rent</span><b>${d?pretty(d):"—"}</b></div><div class="line"><span>Outstanding billed rent</span><b>${money(bills.reduce((n,b)=>n+due(s,b),0))}</b></div>
 <div class="line balance"><span>Advance held</span><b>${money(held)}</b></div></div>
 <p class="subnote">Food, water and electricity are included. Rent payments and refundable advances have separate records.</p>
 <div class="actions">${t.active?button("edittenant","Edit resident","settings","btn",tag):""}${t.joined?button("deposit","Advance / refund","wallet","btn",tag):""}
 ${d?button("calendar","Calendar reminder","calendar","btn",tag):""}</div>
 ${t.active&&t.joined?`<p class="subnote">Automatic SMS: ${t.smsFrom?"selected for this resident":"off for this resident"}.</p>`:""}
 <h3>Advance history</h3>${[...(t.advances||[])].reverse().map(e=>`<div class="line"><span>${esc(e.reason)}<small class="block">${pretty(e.date)}</small></span><b>${money(e.amount)}</b></div>`).join("")||"<p>No advance recorded.</p>"}
 <h3>Rent history</h3>${bills.map(billRow).join("")||"<p>The first rent is due one month after joining.</p>"}`);
}
function tenantForm(t){
 const r=roomBy(selection),today=localDay();
 const chooseRoom=!r?labelSelect("Room","room",s.rooms.filter(x=>tenants(x).length<x.beds).map(x=>option(x.id,roomLabel(x)+" · "+x.beds+"-sharing")).join("")):"";
 const sms=window.StaybookNative?.syncRentPlans?`<label class="tick"><input type="checkbox" name="sms" ${t?.smsFrom?"checked":""}> Send this resident a rent SMS on each due date using the owner’s SIM.</label>`:"";
 dialog(t?"Edit resident":"Add resident",form(t?"tenantedit":"tenantnew",chooseRoom+(t?`<input type="hidden" name="tenant" value="${esc(t.id)}">`:"")+
 field("Resident name","name","text",`required maxlength="65" value="${esc(t?.name)}"`)+
 field("Joining date","joined","date",`required min="1900-01-01" max="${today}" value="${esc(t?.joined)}" ${t?.joined?"readonly":""}`)+
 field("Fixed monthly rent (₹)","rent","number",`required min="0.01" max="99999999" step="0.01" value="${t?t.rent/100:""}"`)+
 (!t?.joined?field("Advance already paid (₹)","advance","number",'required min="0" max="99999999" step="0.01"'):"")+
 field("Resident mobile number","phone","tel",`placeholder="10-digit Indian mobile number" maxlength="20" value="${esc(t?.phone)}"`)+sms+
 '<p class="hint" id="joinpreview"></p>',t?"Save changes":"Save resident")+
 (t?button("leave","Mark as moved out","","textbtn danger",'data-id="'+esc(t.id)+'"'):""),(r?"Room "+r.number+" · ":"")+"Food, water and electricity are included in rent.");
 joinPreview();
}
function joinPreview(){
 const f=body.querySelector('form'),j=f?.elements.joined?.value;
 if(!j)return;
 const next=anniversary(j,shiftMonth(j.slice(0,7),1));
 $("#joinpreview").textContent="First monthly rent date: "+pretty(next)+". Shorter months use their last day.";
}
function invoice(b){
 selection=b.room;
 const resident=findResident(b.tenant).t,phone=resident.phone||b.phone,number=phone.length===10?"91"+phone:phone,balance=due(s,b);
 const when=b.dueDate?pretty(b.dueDate):labelMonth(b.month);
 const msg=`Hello ${b.name}, your rent for Room ${roomBy(b.room).number} at ${s.property||"your PG"} is due ${when}. Total ${money(b.rent+b.power)}, received ${money(paid(s,b))}, balance ${money(balance)}. Thank you.`;
 const lines=[["Rent",money(b.rent)],...(b.kind==="inclusive"?[["Food, water & electricity","Included"]]:[["Electricity share",money(b.power)]]),["Received",money(paid(s,b))]];
 dialog("Resident bill",`<div class="receipt"><div class="kicker">DUE ${esc(when.toUpperCase())}</div><h3>${esc(b.name)}</h3><p>${esc(roomLabel(roomBy(b.room)))}</p>${lines.map(([k,v])=>`<div class="line"><span>${k}</span><b>${v}</b></div>`).join("")}<div class="line balance"><b>Balance due</b><strong>${money(balance)}</strong></div></div>
 <p class="subnote">${b.kind==="inclusive"?"The refundable advance is held separately.":"Earlier bill · room meter "+b.prev+" to "+b.current}</p>
 ${balance?`<div class="actions">${button("payment","Record payment","plus","btn primary",'data-id="'+esc(b.id)+'"')}<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${number.replace(/\D/g,"")}?text=${encodeURIComponent(msg)}">WhatsApp reminder</a></div>`:`<div class="detailmeta">${badge("Paid")}</div>`}`);
}
function paymentForm(bid){
 const bs=bid?[billBy(bid)].filter(Boolean):thisMonth().filter(b=>due(s,b)>0);
 if(!bs.length){dialog("Record payment",empty("No outstanding bills","Choose another month or open a scheduled rent for early payment."));return}
 dialog("Record payment",form("payment",labelSelect("Tenant bill","bill",bs.map(b=>option(b.id,`Room ${roomBy(b.room).number} · ${b.name} · ${money(due(s,b))} due`)).join(""))+field("Amount received (₹)","amount","number",`required min="0.01" step="0.01" max="${due(s,bs[0])/100}" value="${due(s,bs[0])/100}"`)+labelSelect("Payment method","method",["UPI","Cash","Bank transfer"].map(x=>option(x,x)).join("")),"Save payment"),"Enter the amount actually received, including partial payments.");
}
async function mutate(fn){
 const activeKey=key(),expected=raw;
 const apply=()=>{
 if(localStorage.getItem(activeKey)!==expected)throw Error("This register changed in another tab. Reopen the form and try again.");
 const next=JSON.parse(expected);accrue(next);fn(next);accrue(next);if(!validRegister(next))throw Error("Could not save these records. Check the values.");
 const json=JSON.stringify(next);localStorage.setItem(activeKey,json);s=next;raw=json;
 };
 if(navigator.locks)await navigator.locks.request(activeKey,apply);else apply();
 syncSms();render();
}
function backup(){
 const text=JSON.stringify({app:"Staybook",register:"live",exported:new Date().toISOString(),data:s},null,2),name="staybook-register-"+new Date().toISOString().slice(0,10)+".json";
 if(window.StaybookNative?.saveBackup){window.StaybookNative.saveBackup(name,text);return}
 const url=URL.createObjectURL(new Blob([text],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function saveCalendar(t){
 const text=calendarFile(t),filename="PG-rent-reminder.ics";
 if(window.StaybookNative?.saveCalendar){window.StaybookNative.saveCalendar(filename,text);return}
 const url=URL.createObjectURL(new Blob([text],{type:"text/calendar;charset=utf-8"})),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
let restoring=null;
async function action(a,el){
 const k=el.dataset.id;
 if(a==="menu"){document.body.classList.toggle("navopen");return}
 if(a==="close"){close();return}
 if(a==="allrooms"){nav("rooms");return}
 if(a==="profile"){profile(k);return}
 if(a==="enrol"){if(!s.rooms.some(r=>tenants(r).length<r.beds)){dialog("Add a room first",button("roomnew","Add room","plus","btn primary"));return}selection="";tenantForm(null);return}
 if(a==="calendar"){saveCalendar(findResident(k).t);return}
 if(a==="smsdisable"){window.StaybookNative?.disableRentSms?.();return}
 if(a==="smsenable"){window.StaybookNative.enableRentSms();return}
 if(a==="dueall"){const open=s.bills.filter(b=>due(s,b)>0&&(!b.dueDate||b.dueDate<=localDay())).sort((x,y)=>x.month.localeCompare(y.month));dialog("Outstanding rent",open.map(billRow).join("")||empty("All caught up","No outstanding rent is due today."));return}
 if(a==="scheduled"){const {r,t}=findResident(k),date=anniversary(t.joined,month);dialog("Scheduled rent",`<p>${esc(t.name)} · Room ${esc(r.number)}</p><div class="receipt"><div class="line"><b>${pretty(date)}</b><strong>${money(t.rent)}</strong></div></div><p>Food, water and electricity included. A bill appears on the due date. You can also record an early payment.</p>`+button("early","Record early payment","plus","btn primary",'data-id="'+esc(k)+'"'));return}
 if(a==="early"){const {t}=findResident(k);dialog("Early rent payment",form("early",'<input type="hidden" name="tenant" value="'+esc(k)+'">'+field("Amount received (₹)","amount","number",`required min="0.01" step="0.01" max="${t.rent/100}" value="${t.rent/100}"`)+labelSelect("Payment method","method",["UPI","Cash","Bank transfer"].map(x=>option(x,x)).join("")),"Save payment"),pretty(anniversary(t.joined,month))+" · "+t.name);return}
 if(a==="deposit"){const {t}=findResident(k);dialog("Advance / refund",form("deposit",'<input type="hidden" name="tenant" value="'+esc(k)+'">'+labelSelect("Transaction","reason",[option("Additional advance","Advance received"),...(advanceHeld(t)>0?[option("Advance refund","Refund paid to resident")]:[])].join(""))+field("Amount (₹)","amount","number",'required min="0.01" max="99999999" step="0.01"')+field("Date paid","date","date",`required min="${t.joined}" max="${localDay()}" value="${localDay()}"`),"Save advance entry"),t.name+" · Advance held "+money(advanceHeld(t)));return}
 if(a==="alertson"){window.StaybookNative.enableOwnerAlerts();return}
 if(a==="alertsoff"){window.StaybookNative.disableOwnerAlerts();return}
 if(a==="property"){dialog("PG name",form("property",field("Property name","property","text",`required maxlength="80" value="${esc(s.property)}"`),"Save name"));return}
 if(a==="roomnew"||a==="roomedit"){
   const r=a==="roomedit"?roomBy(k):null;
   const names=[...new Set(s.rooms.map(room=>room.floor).filter(Boolean))];
   const fields=(r?'<input type="hidden" name="id" value="'+esc(r.id)+'">':"")+field("Floor name or number","floor","text",`required list="floor-options" maxlength="40" value="${esc(r?.floor)}"`)+
    '<datalist id="floor-options">'+names.map(n=>option(n,n)).join("")+'</datalist>'+
    field("Room number","number","text",`required maxlength="16" value="${esc(r?.number)}"`)+field("Number of beds","beds","number",`required min="1" max="9999" step="1" value="${esc(r?.beds)}"`);
   dialog(r?"Edit room":"Add a room",form("room",fields,"Save room"));return
 }
 if(a==="detail")detail(roomBy(k));
 if(a==="tenantnew")tenantForm(null);
 if(a==="edittenant")tenantForm(roomBy(selection).tenants.find(t=>t.id===k));
 if(a==="leave")dialog("Mark tenant as moved out?",`<p>Existing bills and payment history stay in the register. Future bills will exclude this tenant.</p>${button("confirmleave","Confirm move-out","","btn primary",'data-id="'+esc(k)+'"')}`);
 if(a==="confirmleave"){await mutate(next=>next.rooms.find(r=>r.id===selection).tenants.find(t=>t.id===k).active=false);detail(roomBy(selection));toast("Tenant marked as moved out.")}
 if(a==="invoice")invoice(billBy(k));
 if(a==="payment")paymentForm(k);
 if(a==="backup")backup();
 if(a==="import")$("#file").click();
 if(a==="restore"&&restoring){await mutate(next=>Object.assign(next,restoring));restoring=null;close();toast("Register restored.")}
 if(a==="install"){if(window.StaybookNative)dialog("Android app installed","<p>You are using the installed Android app. Use Settings & backup to move records to another phone.</p>");else if(installEvent){await installEvent.prompt();installEvent=null}else dialog("Install Staybook","<p><b>Android Chrome</b><br>Open the browser menu and choose Install app or Add to Home screen.</p><p><b>iPhone Safari</b><br>Tap Share, then Add to Home Screen.</p><p>Open the app once while online to prepare it for offline use.</p>")}
}
function error(e){const m=e.message||"Something went wrong.";if(modal.open)body.querySelector(".error").textContent=m;else toast(m)}
document.addEventListener("click",async e=>{const el=e.target.closest("[data-nav],[data-a]");if(el){try{if(el.dataset.nav)nav(el.dataset.nav);else await action(el.dataset.a,el)}catch(err){error(err)}}else if(document.body.classList.contains("navopen")&&!e.target.closest("#side"))document.body.classList.remove("navopen")});
document.addEventListener("input",e=>{if(e.target.id==="search"){term=e.target.value;showRooms()}if(e.target.name==="joined")joinPreview()});
document.addEventListener("change",async e=>{const el=e.target;try{
 if(el.id==="month"){if(/^\d{4}-(0[1-9]|1[0-2])$/.test(el.value)){month=el.value;render()}}
 if(el.id==="filter"){filter=el.value;showRooms()}
 if(el.name==="bill"&&el.form?.dataset.f==="payment"){const amount=el.form.elements.amount;amount.value=due(s,billBy(el.value))/100;amount.max=amount.value}

 if(el.id==="file"&&el.files.length){const f=el.files[0];el.value="";if(f.size>10000000)throw Error("Choose a backup under 10 MB.");const j=JSON.parse(await f.text());if(j.app!=="Staybook"||!validRegister(j.data))throw Error("This is not a valid Staybook backup.");if(j.register!=="live")throw Error("Choose a backup exported from the personal register.");restoring=j.data;for(const room of restoring.rooms)for(const t of room.tenants)delete t.smsFrom;dialog("Replace this register?",`<p>This backup contains ${j.data.rooms.length} rooms, ${j.data.bills.length} bills and ${j.data.payments.length} payments. Review automatic SMS settings again after restoring. Restore will replace your current personal register.</p>${button("restore","Restore these records","","btn primary")}`)}
 }catch(err){error(err)}});
document.addEventListener("submit",async e=>{
 const f=e.target;if(!f.dataset.f)return;e.preventDefault();
 const fd=new FormData(f),get=k=>String(fd.get(k)??""),num=k=>Number(get(k)),paise=k=>Math.round(num(k)*100);let rid=selection,bid="",tid="";
 const submit=f.querySelector('button[type="submit"]');submit.disabled=true;
 try{await mutate(next=>{
 const r=next.rooms.find(r=>r.id===selection);
 switch(f.dataset.f){
 case "property":{const name=get("property").trim();if(!name)throw Error("Enter your PG name.");next.property=name;break}
 case "room":{
   const floor=get("floor").trim(),number=get("number").trim(),beds=num("beds"),room=next.rooms.find(x=>x.id===get("id"));
   if(!floor||!number)throw Error("Enter the floor and room number.");
   const sameFloor=next.rooms.find(x=>x.floor?.toLowerCase()===floor.toLowerCase())?.floor||floor;
   if(room){
     if(next.rooms.some(x=>x!==room&&x.floor?.toLowerCase()===sameFloor.toLowerCase()&&x.number.toLowerCase()===number.toLowerCase()))throw Error("This room already exists on this floor.");
     if(beds<room.tenants.filter(t=>t.active).length)throw Error("The bed count must accommodate the current residents.");
     Object.assign(room,{floor:sameFloor,number,beds});rid=room.id;
   }else rid=addRoom(next,number,beds,0,sameFloor).id;
   break}
 case "tenantnew":
 case "tenantedit":{
   const room=r||next.rooms.find(x=>x.id===get("room")),phone=get("phone").replace(/[+\s()-]/g,""),name=get("name").trim(),rent=paise("rent");
   if(!name||phone&&!/^\d{10,15}$/.test(phone)||!Number.isSafeInteger(rent)||rent<=0)throw Error("Check the resident’s name, mobile number and rent.");
   const t=f.dataset.f==="tenantnew"?addTenant(room,name,phone,rent):room.tenants.find(x=>x.id===get("tenant"));
   const oldPhone=t.phone;Object.assign(t,{name,phone,rent});configure(next,t,get("joined"));
   if(fd.has("advance")&&paise("advance")>0)recordAdvance(t,paise("advance"),t.joined,"Joining advance");
   if(fd.has("sms")){if(!phone)throw Error("Add the resident’s mobile number for SMS.");t.smsFrom=oldPhone===phone&&t.smsFrom?t.smsFrom:localDay()}
   else if(window.StaybookNative?.syncRentPlans||oldPhone!==phone)delete t.smsFrom;
   rid=room.id;tid=t.id;break}
 case "deposit":{tid=get("tenant");const t=next.rooms.flatMap(x=>x.tenants).find(x=>x.id===tid);recordAdvance(t,paise("amount")*(get("reason")==="Advance refund"?-1:1),get("date"),get("reason"));break}
 case "early":{const tenantId=get("tenant"),room=next.rooms.find(x=>x.tenants.some(t=>t.id===tenantId)),t=room.tenants.find(t=>t.id===tenantId);const b=billFor(next,room,t,anniversary(t.joined,month));pay(next,b,paise("amount"),get("method"));bid=b.id;break}
 case "payment":{bid=get("bill");pay(next,next.bills.find(b=>b.id===bid),paise("amount"),get("method"));break}
 }
 });if(f.dataset.f==="property")close();else if(bid)invoice(billBy(bid));else if(tid)profile(tid);else detail(roomBy(rid));toast(f.dataset.f==="payment"?"Payment recorded.":"Register updated.");
 }catch(err){error(err);submit.disabled=false}
});
window.addEventListener("storage",e=>{if(e.key===key()){if(modal.open)close();read();render();toast("Register updated from another tab.")}});
function refreshDay(){if(!modal.open){read();render()}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshDay()});
window.addEventListener("focus",refreshDay);
let lastDay=localDay();setInterval(()=>{const now=localDay();if(now!==lastDay&&!modal.open){lastDay=now;refreshDay()}},30000);
for(const event of ["staybook-sms-status","staybook-owner-status"])window.addEventListener(event,()=>{if(view==="settings"&&!modal.open)render()});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e});
if("serviceWorker" in navigator&&!window.StaybookNative)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
try{read();nav(location.hash.slice(1)||"overview")}catch(e){content.textContent="Could not open the register. Check that browser storage is available. The existing data has been preserved."}
