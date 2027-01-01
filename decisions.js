'use strict';

// Selectors read the saved trip. Automatic decisions are never stored as manual checks.
const courses = ['boClassic', 'boExpress', 'boLab'];
const taskSources = {
  'train-rome-florence': ['roma-firenze'],
  'train-florence-milan': ['firenze-milano'],
  'train-bologna': ['bologna-out', 'bologna-back'],
  'train-pisa': ['pisa-out', 'pisa-back'],
  'train-naples': ['napoli-out', 'napoli-back'],
  'train-verona': ['verona-out', 'verona-back'],
  'train-milan-rome': ['milano-roma'],
  'rome-airport': ['fco-out'],
  coliseu:'a4', vatican:'a13', cenacolo:'m6', pisa:'a20', borghese:'a7',
  'accademia-florenca':'x22', uffizi:'a24', 'duomo-milao':'m1', 'san-siro':'x49'
};
const todoLinks = {
  'hotel-roma':'hotel-roma-1','hotel-florenca':'hotel-florenca','hotel-milao':'hotel-milao',
  'trecho-roma-florenca':'train-rome-florence','trecho-florenca-milao':'train-florence-milan',
  'trecho-bolonha':'train-bologna','trecho-verona':'train-verona','trecho-milao-roma':'train-milan-rome',
  'trem-napoles':'train-naples','trens-pisa':'train-pisa','san-siro-reserva':'san-siro',
  coliseu:'coliseu',vaticano:'vatican','ultima-ceia':'cenacolo'
};
function taskSource(key) {
  if (HOTEL_KEYS.includes(key)) {
    const h=selectedHotel(key);
    return {tab:'reservas', label:'Hospedagem', id:key, done:!!h?.booked,
      known:typeof h?.booked==='boolean'||state.hotelCandidates.some(x=>x.stay===key&&x.bookedAt)};
  }
  const source=taskSources[key];
  if(Array.isArray(source)){
    const rows=transportResearchRoutes().filter(r=>source.includes(r.id));
    const missing=rows.find(r=>transportTx(r).status!=='bought');
    return {tab:'transportes',label:'Transportes',id:(missing||rows[0])?.id,
      done:rows.length===source.length&&!missing,known:rows.some(r=>!!transportTx(r).status)};
  }
  if(typeof source==='string'){
    const r=attractionReview(source);
    return {tab:'passeios',label:'Passeio',id:source,done:!!r.reserved,known:typeof r.reserved==='boolean'};
  }
}
function travelTodos(){
  const saved=normalizeTravelTodos(state.tripTodos);
  const extra=Object.entries(saved).filter(([id,x])=>x.title&&!TRAVEL_TODO_SEEDS.some(s=>s.id===id))
    .map(([id])=>({id,priority:'media',description:''}));
  return [...TRAVEL_TODO_SEEDS,...extra].map(seed=>{
    const item=saved[seed.id]||{}, key=todoLinks[seed.id], source=taskSource(key);
    const manual=item.done??state.tasks[key]??false;
    let description=item.description??seed.description;
    if(!('description' in item)&&source?.tab==='reservas'){
      const i=HOTEL_KEYS.indexOf(key), b=state.lodgingPlan.bounds;
      description=[selectedHotel(key)?.name||'Escolher hospedagem',hotelRange(b[i],b[i+1])].join(' · ');
    }
    return {...seed,...item,description,source,done:source?.known?source.done:manual};
  });
}
function taskDone(key){
  const source=taskSource(key);
  if(source?.known)return source.done;
  const id=Object.keys(todoLinks).find(id=>todoLinks[id]===key);
  return state.tripTodos?.[id]?.done??!!state.tasks[key];
}
function sourceButton(source) {
  if(!source)return '';
  return `<button class="decision-link" type="button" data-open="${source.tab}" data-key="${esc(source.id||'')}">${source.known?'Automático · ':''}${source.label} →</button>`;
}
function taskControls(t){
  const s=taskSource(t.id);
  return `<input type="checkbox" aria-label="${esc(t.name)}" ${taskDone(t.id)?'checked':''} ${s?.known?'disabled':''} onchange="toggleTask('${t.id}',this.checked)">`;
}

function visitEntry(a){
  const r=attractionReview(a.id), p=VISIT_PLAN[a.id]||{};
  // A precise choice overrides legacy checkboxes. Suggested visits stay implicit.
  const selected=!!r.reserved||(r.planStatus ? r.planStatus==='selected'
    : (state.attractions?.[a.id]??['E','R'].includes(p.level)));
  const date=(r.reserved&&r.bookingDate)||r.planDate||r.day||p.date||a.date;
  const time=r.reserved&&r.bookingTime!=null?r.bookingTime:(r.planTime??p.time??'');
  const price=Object.hasOwn(r,'planPrice')?r.planPrice:(p.price!==undefined?p.price:a.price);
  const receipt=state.expenses.find(e=>e.attractionId===a.id||e.id===attractionExpenseId(a.id));
  return {a,r,p,selected,date,time,minutes:r.planMinutes||p.minutes||a.minutes||60,price,receipt,
    paid:Number(receipt?.amount)||0,option:r.planTicket||'',note:r.planNote||'',conditional:p.note||''};
}
function updateVisit(id,patch,at=new Date().toISOString()){
  const r={...attractionReview(id)};
  if('planDate' in patch)patch.day=patch.planDate;
  for(const [key,value] of Object.entries(patch)){r[key]=value;r[key+'At']=at;}
  state.attractionReviews[id]=r;
  if(r.planStatus)state.attractions[id]=r.planStatus==='selected';
}
function chooseCourse(id){
  if(!courses.includes(id))return true;
  const others=ATTRACTIONS.filter(a=>courses.includes(a.id)&&a.id!==id&&visitEntry(a).selected);
  if(others.some(a=>attractionReview(a.id).reserved)){
    alert('Já há uma aula confirmada. Revise a reserva antes de escolher outra.');
    return false;
  }
  if(others.length&&!confirm('Substituir '+others.map(a=>a.name).join(' e ')+' no plano? Os preços e as anotações serão mantidos.'))return false;
  others.forEach(a=>updateVisit(a.id,{planStatus:'excluded'}));
  return true;
}
function scheduleConflicts(selected){
  const rows=selected.filter(x=>visitMins(x.time)!=null).map(x=>({
    date:x.date,start:visitMins(x.time),end:visitMins(x.time)+x.minutes,
    name:x.a.name,id:x.a.id,tab:'passeios'
  }));
  for(const r of transportResearchRoutes()){
    const t=transportTx(r),start=visitMins(t.out),end=visitMins(t.arrive);
    if(t.status==='bought'&&start!=null&&end!=null&&end>start)
      rows.push({date:hotelDate(r.date),start,end,name:r.from+' → '+r.to,id:r.id,tab:'transportes'});
  }
  rows.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
  const pairs=[];
  for(let i=0;i<rows.length;i++){
    const a=rows[i];
    for(let j=i+1;j<rows.length&&rows[j].date===a.date&&rows[j].start<a.end;j++){
      pairs.push([a,rows[j]]);
    }
  }
  return pairs;
}
function dailyVisits(date){
  return ATTRACTIONS.map(visitEntry).filter(x=>x.selected&&x.date===date)
    .sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
}
function dailyAgenda(date){
  const visits=dailyVisits(date);
  if(!visits.length)return '';
  return `<div class="day-agenda"><strong>Meu plano · ${visits.length} ${visits.length===1?'passeio':'passeios'}</strong>
    ${visits.map(x=>`<button type="button" data-open="passeios" data-key="${esc(x.a.id)}">
    <time>${esc(x.time||'Livre')}</time><span>${esc(x.a.name)}${x.r.reserved?' ✓':''}</span>
    <small>${x.receipt?'Pago '+eur(x.paid):x.price===null?'A cotar':x.price?eur(x.price):'Incluído / grátis'}</small></button>`).join('')}</div>`;
}
function dailyTicketEstimate(date){
  const rows=dailyVisits(date).filter(x=>!x.receipt);
  return {amount:roundCents(spent('tickets',date)+sum(rows.map(x=>Number(x.price)||0))),unknown:rows.some(x=>x.price==null)};
}
function tripProjection(){
  const remaining=roundCents(sum(CATS.map(([id])=>remainingProjection(id))));
  const total=roundCents(spent()+remaining);
  return {remaining,total,delta:roundCents(total-estimate())};
}
function hotelRemaining(){
  const m=hotelChoiceProjection();
  // Keep paid amounts at their original exchange rate, and count only the open balance.
  const pending=m.rows.map(r=>{
    if(!r.valid)return hotelCost(r.i);
    const h=r.choice;
    if(h.booked&&h.paymentStatus==='paid'&&state.expenses.some(e=>e.hotelId===h.id))return 0;
    const quote=hotelCandidatePriceBRL(h)/m.fx-r.tax/m.fx;
    const contract=h.booked&&h.confirmedTotalEUR!=null?Number(h.confirmedTotalEUR)-Number(h.localTaxDueEUR||0):quote;
    return Math.max(0,contract-hotelPaid(h));
  });
  const manual=sum(state.expenses.filter(e=>e.category==='hotel'&&!e.hotelId).map(e=>Number(e.amount)||0));
  return Math.max(0,roundCents(sum(pending)-manual));
}
function paymentSource(e){
  if(e.hotelId)return {tab:'reservas',id:state.hotelCandidates.find(h=>h.id===e.hotelId)?.stay,label:'Hospedagem'};
  if(e.attractionId||e.id===attractionExpenseId('x49'))return {tab:'passeios',id:e.attractionId||'x49',label:'Passeio'};
  if(e.id==='italo-milano-roma-20270221'||String(e.id).startsWith('trem-'))
    return {tab:'transportes',id:e.id==='italo-milano-roma-20270221'?'milano-roma':e.id.slice(5).replace(/-\d+$/,''),label:'Transporte'};
}

function renderDecisions(){
  const {selected,unknown}=visitPending(), projection=tripProjection();
  const fx=fxCalculate(state.estimates,fxPlan(),state.exchangeRate);
  const conflicts=scheduleConflicts(selected);
  const tasks=travelTodos().filter(t=>!t.done);
  const high=tasks.filter(t=>t.priority==='alta');
  const priority=selected.filter(x=>!x.r.reserved&&PRIORITY_RESERVATION[x.a.id])
    .sort((a,b)=>PRIORITY_RESERVATION[a.a.id].rank-PRIORITY_RESERVATION[b.a.id].rank||a.date.localeCompare(b.date));
  const missing=selected.filter(x=>!x.receipt&&(x.price==null||x.r.reserved&&x.price>0))
    .map(x=>({tab:'passeios',id:x.a.id,name:x.a.name,detail:x.price==null?'Sem preço':'Reserva sem pagamento'}));
  for(const r of transportResearchRoutes()){
    const t=transportTx(r);
    if(t.status==='bought'&&(t.price==null||t.price===''))missing.push({tab:'transportes',id:r.id,name:r.from+' → '+r.to,detail:'Compra sem valor'});
  }
  for(const key of HOTEL_KEYS){
    const h=selectedHotel(key);
    if(h?.booked&&!state.expenses.some(e=>e.hotelId===h.id))
      missing.push({tab:'reservas',id:key,name:h.name,detail:'Reserva sem pagamento'});
  }
  const link=(x,label)=>`<button type="button" class="decision-link" data-open="${x.tab}" data-key="${esc(x.id)}">${esc(label)} →</button>`;
  const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const metric=(tab,title,value,hint,key='')=>`<button type="button" data-open="${tab}" data-key="${key}"><span>${title} →</span><strong>${value}</strong><small>${hint}</small></button>`;
  document.getElementById('decisions').innerHTML=`
    <div class="head-row"><div><h2>Central de decisões</h2><p class="sub">08 e 12–21/02 · gastos pessoais para dois, sem voos internacionais</p></div>
    <button type="button" class="btn secondary" data-open="roteiro">Ver roteiro ativo →</button></div>
    <div class="decision-stats">
    ${metric('financeiro','Projeção total',eur(projection.total),eur(Math.abs(projection.delta))+(projection.delta>0?' acima do orçamento':' de margem'))}
    ${metric('financeiro','Ainda a pagar',eur(projection.remaining),'Já registrado · '+eur(spent()))}
    ${metric('cambio','Euros a comprar',eur(fx.cashLeft+fx.walletLeft),'Espécie e carteira digital')}
    ${metric('tarefas','Tarefas pendentes',tasks.length,high.length+' de alta prioridade','pending')}
    </div>
    <p class="note">Orçamento de referência · ${eur(estimate())}. Projeção com hospedagens, trens e passeios escolhidos. As outras categorias usam o orçamento disponível.${unknown?' Ainda faltam preços de '+unknown+' passeio(s).':''}</p>
    <div class="decision-grid">
    <div><h3>Reservas por prioridade</h3>
    ${priority.slice(0,4).map(x=>{
      const cfg=PRIORITY_RESERVATION[x.a.id], open=priorityOpenDate(x.date,cfg.days);
      return `<div class="decision-row"><time>${attractionDayLabel(x.date)}</time><div>${link({tab:'passeios',id:x.a.id},x.a.name)}<small>${cfg.label}${open?' · Abertura prevista em '+open.slice(8,10)+'/'+open.slice(5,7):''}</small></div></div>`;
    }).join('')||'<p>Sem reservas prioritárias pendentes.</p>'}
    <button type="button" class="decision-link" data-open="passeios" data-key="priority">Ver todas as prioridades →</button></div>
    <div><h3>O que revisar</h3>
    <details ${conflicts.length?'open':''}><summary>${conflicts.length} conflitos de horário</summary>
    ${conflicts.map(([a,b])=>`<div class="decision-row"><time>${attractionDayLabel(a.date)}</time><div>${[a,b].map(x=>link(x,clock(x.start)+'–'+clock(x.end)+' · '+x.name)).join('<br>')}</div></div>`).join('')||'<p>Sem sobreposição nos horários informados.</p>'}
    </details>
    <details><summary>${missing.length} valores a conferir</summary>
    ${missing.map(x=>`<div class="decision-row"><div>${link(x,x.name)}<small>${x.detail}</small></div></div>`).join('')||'<p>Nenhum valor pendente de conferência.</p>'}</details>
    <button type="button" class="decision-link" data-open="passeios" data-key="alerts">Ver alertas de agenda e ingressos →</button></div></div>`;
}
function focusDestination(el){
  if(!el)return;
  el.setAttribute('tabindex','-1');
  el.focus({preventScroll:true});
  el.scrollIntoView({block:'start',behavior:'instant'});
}
function openDecision(tab,key=''){
  if(tab==='tarefas'){
    document.getElementById('todoStatus').value=key==='pending'?'pending':'all';
    document.getElementById('todoPriority').value='all';
  }
  if(tab==='roteiro')routeSelected='italia_completa';
  showTab(tab);
  const byId=id=>document.getElementById(id);
  if(tab==='passeios'){
    setVisitView(key==='priority'?'priority':'plan');
    if(key==='priority'){
      byId('priorityFilter').value='all';renderVisitPriority();
      return focusDestination(byId('visitPriorityView'));
    }
    if(key==='alerts'){
      const details=byId('visitWarnings').querySelector('details');
      if(details)details.open=true;
      return focusDestination(byId('visitWarnings'));
    }
    if(ROUTE_DATES.includes(key)){
      byId('visitDay').value=key;byId('visitStatus').value='planned';byId('visitCity').value='all';
      byId('visitSearch').value='';renderVisitBookings();return focusDestination(byId('visitList'));
    }
    priorityGoCard(key);
    return;
  }
  if(tab==='previsao'&&ROUTE_DATES.includes(key)){
    byId('budgetCity').value='all';byId('budgetStart').value=key;byId('budgetEnd').value=key;
    renderDailyBudget();
    return focusDestination(byId('arrivalBudgetActions'));
  }
  if(tab==='transportes')return focusDestination(byId('rail-'+key)||byId('transportLegs'));
  if(tab==='reservas')return focusDestination(byId('stay-'+key)||byId('hotelChoices'));
  if(tab==='logistica'){selectLogisticsDay(Number(key));return focusDestination(byId('logisticsDetail'));}
  if(tab==='tarefas')return focusDestination(byId('todo-'+key)||byId('todoList'));
  if(tab==='financeiro')return focusDestination(byId('budgetExecution'));
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-open]');
  if(button)openDecision(button.dataset.open,button.dataset.key);
});
function initTripNavigation(){
  const menu=document.getElementById('tripMenu');
  const nav=document.querySelector(".nav");
  new ResizeObserver(()=>document.documentElement.style.setProperty("--trip-nav-height",(nav.offsetHeight+12)+"px")).observe(nav);
  document.querySelectorAll('.nav .tab').forEach(b=>{
    menu.add(new Option(b.textContent,b.dataset.tab));
    b.addEventListener('click',()=>showTab(b.dataset.tab));
  });
  menu.onchange=()=>showTab(menu.value);
  window.addEventListener('popstate',()=>showTab(location.hash.slice(1)||'visao',false));
}
function showTab(name,push=true){
  const panel=document.getElementById(name);
  if(!panel?.classList.contains('panel'))return;
  const previous=document.querySelector('.panel:not(.hidden)')?.id;
  if(push&&previous!==name)history.pushState(null,'','#'+name);
  document.querySelectorAll('.panel').forEach(el=>el.classList.toggle('hidden',el!==panel));
  document.querySelectorAll('.nav .tab').forEach(el=>{
    el.classList.toggle('active',el.dataset.tab===name);
    if(el.dataset.tab===name)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
  });
  document.getElementById('tripMenu').value=name;
  renderActiveTab();
  if(push||location.hash)focusDestination(panel);
  scheduleEuroConversions();
}
function renderActiveTab(){
  const name=document.querySelector('.panel:not(.hidden)')?.id;
  const render={visao:renderOverview,tarefas:renderTravelTodos,roteiro:renderRouteOptions,voos:renderFlightChecklist,
    atracoes:renderAttractions,passeios:renderVisitBookings,logistica:renderLogistics,mapa:initTravelMap,
    reservas:renderReservations,transportes:renderTransports,futebol:renderFootball,previsao:renderDailyBudget,
    financeiro:()=>{renderBudgetScenarios();renderFinance();},cambio:renderCurrencyPlan};
  render[name]?.();
}
function renderAll(){
  document.getElementById("rateLabel").textContent=brlFormatter.format(state.exchangeRate)+" por euro";
  renderGlobalScenarioPanels();
  renderActiveTab();
  scheduleEuroConversions();
  document.getElementById('eurRate').value=Number(state.exchangeRate||6.20).toFixed(2);
  document.getElementById('exchangeRateStatus').textContent='Cotação de planejamento · '+brlFormatter.format(state.exchangeRate)+' por euro';
}
function ticketDayLink(date){
  const x=dailyTicketEstimate(date);
  return `<button type="button" class="decision-link" data-open="passeios" data-key="${date}">Plano · ${eur(x.amount)}${x.unknown?' + a cotar':''} →</button>`;
}
function projectionSummary(){
  const p=tripProjection();
  return `<div class="info"><strong>Projeção atual · ${eur(p.total)}</strong> · ${eur(p.remaining)} ainda a pagar · ${eur(Math.abs(p.delta))} ${p.delta>0?'acima do orçamento':'de margem'}.
    <br>O total soma os pagamentos e a projeção pendente. Valores sem estimativa ficam de fora.</div>`;
}
function confirmAttraction(id){
  const a=ATTRACTIONS.find(a=>a.id===id);
  if(!a)return;
  const x=visitEntry(a), r=x.r;
  const dialog=document.createElement('dialog');
  dialog.className='trip-dialog';
  dialog.setAttribute('aria-labelledby','bookingTitle');
  dialog.innerHTML=`<form>
    <h2 id="bookingTitle">${esc(a.name)}</h2>
    <p>${esc(a.city)} · Reserva para duas pessoas</p>
    <label>Data da visita<input name="date" type="date" required min="2027-02-08" max="2027-02-21" value="${esc(x.date)}"></label>
    <label>Horário, se marcado<input name="time" type="time" value="${esc(x.time)}"></label>
    <label>Valor pago pelo casal<input name="amount" type="number" min="0" step="0.01" inputmode="decimal"
      value="${esc(r.reserved?r.bookingAmount??x.receipt?.originalAmount??x.receipt?.amount??'':x.price??'')}"></label>
    <label>Moeda<select name="currency"><option>EUR</option><option ${r.reserved&&r.bookingCurrency==='BRL'?'selected':''}>BRL</option></select></label>
    <p class="note">Deixe o valor vazio se o pagamento estiver pendente. Informe zero para uma visita gratuita.</p>
    <label>Observações<textarea rows="3" name="note" maxlength="1000">${esc(r.bookingNote||'')}</textarea></label>
    <div class="button-row"><button class="btn" type="submit">Salvar confirmação</button><button type="button" class="btn secondary">Cancelar</button></div>
    </form>`;
  document.body.append(dialog);
  dialog.querySelector('button[type=button]').onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();renderAll();};
  dialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(event.target);
    const date=data.get('date'), time=data.get('time'), currency=data.get('currency');
    const amount=data.get('amount')===''?null:roundCents(data.get('amount'));
    if(!ROUTE_DATES.includes(date)||!['EUR','BRL'].includes(currency))return;
    if(x.receipt&&amount==null&&!confirm('Remover o pagamento anterior e manter a reserva?'))return;
    if(!chooseCourse(id))return;
    const rate=currency==='BRL'?(r.bookingCurrency===currency&&r.bookingAmount===amount?r.bookingRate||state.exchangeRate:state.exchangeRate):1;
    updateVisit(id,{reserved:true,planStatus:'selected',planDate:date,planTime:time,
      bookingDate:date,bookingTime:time,bookingAmount:amount,bookingCurrency:currency,bookingRate:rate,
      bookingNote:data.get('note').slice(0,1000)});
    save();dialog.close();
  };
  dialog.showModal();
}

// Local backups and cloud payloads may predate the change of excursion dates.
function migrateItinerary(data){
  const plan=data.routePlans?.italia_completa;
  if(!plan?.items)return;
  for(const item of plan.items){
    if(item.edited)continue;
    const seed=ROUTE_SEEDS.italia_completa.items.find(a=>a.id===item.id);
    if(!seed||seed.title!==item.title||seed.notes!==item.notes||seed.slot!==item.slot)continue;
    if(/^italia-completa-[0-5]$/.test(item.id)&&['2027-02-16','2027-02-17'].includes(item.date))item.date=seed.date;
  }
}
function resolveHotelSelection(hotels){
  // A later explicit selection also deselects older candidates from another browser.
  for(const key of HOTEL_KEYS){
    const rows=hotels.filter(h=>h.stay===key);
    const selected=rows.filter(h=>h.status==='selected');
    const booked=selected.filter(h=>h.booked);
    if(booked.length>1)continue; // Never silently discard conflicting reservations.
    const latest=rows.map(h=>h.selectionAt||'').sort().at(-1);
    for(const h of selected){
      if(!h.booked&&(booked.length||latest&&(h.selectionAt||'')<latest))h.status='comparing';
    }
  }
}

function hotelPayment(index){
  const hotel=selectedHotel(HOTEL_KEYS[index]);
  if(!hotel?.booked)return;
  const payments=state.expenses.filter(e=>e.hotelId===hotel.id);
  if(payments.length>1){showTab('financeiro');focusDestination(document.getElementById('expensesList'));return;}
  editHotelPayment(payments[0],hotel);
}
function editHotelPayment(expense,hotel=state.hotelCandidates.find(h=>h.id===expense?.hotelId)){
  if(!hotel)return;
  const dialog=document.createElement('dialog');
  dialog.className='trip-dialog';
  dialog.setAttribute('aria-labelledby','hotelPaymentTitle');
  dialog.innerHTML=`<form><h2 id="hotelPaymentTitle">${esc(hotel.name)}</h2>
    <p>Pagamento da hospedagem · ${hotelRange(hotel.start,hotel.end)}</p>
    <label>Valor pago<input name="amount" type="number" min="0" step="0.01" required
      value="${esc(expense?.originalAmount??expense?.amount??'')}"></label>
    <label>Moeda<select name="currency"><option>EUR</option><option ${expense?.originalCurrency==='BRL'||!expense&&hotel.currency==='BRL'?'selected':''}>BRL</option></select></label>
    <label>Data do pagamento<input type="date" name="date" required value="${esc(expense?.date||fxDateToday())}"></label>
    <label>Situação<select name="status"><option value="partial">Pagamento parcial</option><option value="paid" ${hotel.paymentStatus==='paid'?'selected':''}>Quitada</option></select></label>
    <p class="note">Para valores em reais, a conversão usa a cotação do lançamento original ou a cotação atual no primeiro registro.</p>
    <div class="button-row"><button class="btn" type="submit">Salvar pagamento</button><button type="button" class="btn secondary">Cancelar</button></div></form>`;
  document.body.append(dialog);
  dialog.querySelector('button[type=button]').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(event.target), currency=data.get('currency'),amount=roundCents(data.get('amount'));
    const h=hotelItem(hotel.id,true);
    if(!h)return;
    const rate=currency==='BRL'?(expense?.originalCurrency==='BRL'&&expense.conversionRate||state.exchangeRate):1;
    const payment=expense||{id:'hotel-'+h.id,hotelId:h.id,name:'Hospedagem '+h.name,category:'hotel'};
    const now=new Date().toISOString();
    Object.assign(payment,{originalAmount:amount,originalCurrency:currency,conversionRate:rate,
      amount:roundCents(amount/rate),date:data.get('date'),updatedAt:now});
    if(!expense)state.expenses.push(payment);
    h.paymentStatus=data.get('status');h.paymentAt=now;
    save();dialog.close();renderAll();
  };
  dialog.showModal();
}
function routeRows(entries){
  if(!entries.length)return '<p class="muted">Sem atividades. Adicione uma ideia para este dia.</p>';
  const row=a=>`<div class="route-entry ${a.fixed?'confirmed-row':''}"><time>${esc(a.slot)}</time>
    <div><strong>${esc(a.title)}</strong>${a.fixed?' <span class="confirmed-tag">✓ Confirmado</span>':''}
    <p>${esc(a.notes||'')}</p></div><div class="route-entry-actions">${a.source?sourceButton(a.source):a.fixed?'':`
      <button type="button" data-route-edit="${esc(a.id)}">Editar</button>
      <button type="button" data-route-remove="${esc(a.id)}">Excluir</button>`}</div></div>`;
  const ideas=entries.filter(a=>a.idea);
  const active=entries.filter(a=>!a.idea&&!a.visitId).map(row).join('');
  return active+(ideas.length?`<details><summary>Ideias do roteiro original · ${ideas.length}</summary>${ideas.map(row).join('')}</details>`:'');
}
document.addEventListener('click',event=>{
  const button=event.target.closest('#routeDays button');
  if(button?.dataset.routeEdit)editRouteActivity(button.dataset.routeEdit);
  if(button?.dataset.routeRemove)removeRouteActivity(button.dataset.routeRemove);
});

// Arrival has personal sightseeing but no private hotel night.
// Derive the displayed walk from the same choices as the guide and tickets.
function arrivalWalk(){
  const visits=dailyVisits(ARRIVAL_DATE).filter(x=>x.a.city==='Roma');
  const names={a8:'Villa Borghese e Terrazza del Pincio',vp08:'Fontana di Trevi',a9:'Piazza di Spagna',a2:'Piazza Navona',x03:'Campo de’ Fiori'};
  const stops=visits.map(x=>({...x,place:names[x.a.id]||x.a.name}));
  const morning=stops.filter(x=>x.time&&x.time<ARRIVAL_WINDOWS.lunch.s);
  const afternoon=stops.filter(x=>x.time&&x.time>=ARRIVAL_WINDOWS.lunch.e);
  const exterior=afternoon.some(x=>x.a.id==='a2')&&!stops.some(x=>x.a.id==='a1');
  const directions=rows=>rows.flatMap(x=>[
    ...(exterior&&x.a.id==='a2'?['Pantheon, Roma, Italia']:[]),x.a.id==='a8'?'Terrazza del Pincio, Villa Borghese, Roma, Italia':x.place+', Roma, Italia'
  ]);
  return {morning,afternoon,path:directions(stops),directions,exterior};
}
function arrivalLogistics(base){
  const {morning,afternoon,directions,exterior}=arrivalWalk();
  const blocks=base.blocks.map(b=>{
    const visits=b===ARRIVAL_WINDOWS.morning?morning:b===ARRIVAL_WINDOWS.afternoon?afternoon:null;
    if(!visits)return b;
    const path=directions(visits);
    const groups=visits.map(x=>({ids:[x.a.id],min:x.minutes}));
    const trevi=visits.some(x=>x.a.id==='vp08');
    const detail=b===ARRIVAL_WINDOWS.morning
      ? 'Ajuste o início ao horário em que conseguirem deixar as malas.'+(trevi?' Se houver atraso, comecem direto por Trevi.':'')
      : (exterior?'Passe pela fachada do Pantheon a caminho de Navona. ':'')+'Reserve a última parte da tarde para um café ou antecipe a volta ao hotel.';
    return {...b,path,groups,detail,title:visits.length?visits.map(x=>x.place).join(' → '):b.title};
  });
  return {...base,blocks};
}
function isOriginalArrival(item,baseline){
  if(item.date!==ARRIVAL_DATE||item.edited||!['italia-completa-base-0','italia-completa-base-1'].includes(item.id))return false;
  const seed=baseline.find(x=>x.id===item.id);
  return seed&&['date','city','slot','title','notes'].every(k=>seed[k]===item[k]);
}
function arrivalRouteEntries(){
  const day=arrivalLogistics(LOGISTICS_DAYS[0]);
  return day.blocks.flatMap((b,i)=>b.rail?[]:[{
    id:'arrival-'+i,date:ARRIVAL_DATE,city:'Roma',slot:b.s+'–'+b.e,title:b.title,
    notes:b.detail,source:{tab:'logistica',id:'8',label:'Logística'}
  }]);
}
function arrivalCard(){
  const {morning,afternoon,path,exterior}=arrivalWalk();
  const morningWindow=ARRIVAL_WINDOWS.morning, afternoonWindow=ARRIVAL_WINDOWS.afternoon;
  const period=(label,b,rows)=>`<div><small>${label} · ${b.s}–${b.e}</small>
    <strong>${rows.map(x=>esc(x.place)).join(' → ')||'Tempo livre'}</strong></div>`;
  const link=logMapUrl({path});
  return `<article class="arrival-card card pad section">
    <div class="head-row"><div><span class="date">Segunda · 08/02</span><h3>Roma · Centro histórico</h3></div>
    <button class="btn secondary" data-open="logistica" data-key="8">Logística de 08/02 →</button></div>
    <div class="arrival-periods">
      ${period('Manhã',morningWindow,morning)}
      ${period('Tarde',afternoonWindow,afternoon)}
    </div>
    <p>Chegada a Fiumicino às 07h05. Primeiro, imigração, malas e hotel do evento. Almoço das ${ARRIVAL_WINDOWS.lunch.s} às ${ARRIVAL_WINDOWS.lunch.e}. ${exterior?'À tarde, passagem pela fachada do Pantheon antes de Navona. ':''}Volta ao hotel a partir das ${afternoonWindow.e}.</p>
    <div class="button-row">
      <button class="decision-link" data-open="passeios" data-key="${ARRIVAL_DATE}">Editar passeios →</button>
      <button class="decision-link" data-open="previsao" data-key="${ARRIVAL_DATE}">Ver orçamento do dia →</button>
      ${link?`<a class="decision-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Caminhada no Google Maps</a>`:''}
    </div></article>`;
}
