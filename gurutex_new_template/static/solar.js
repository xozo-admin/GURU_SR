let solarTimer;
let solarAccount='solar1';
let solarDay;
let solarLastRevision='';
const solarLabels={solar1:'Solar 1',solar2:'Solar 2'};

function previousDate(){
 const d=new Date();d.setDate(d.getDate()-1);
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function renderSolar(){
 clearTimeout(solarTimer);
 solarDay=solarDay||previousDate();
 $('#breadcrumb').textContent='Solar energy';$('#page-title').textContent='Solar energy';
 $('#page-description').textContent='Past-day SolarEdge inverter reports stored in the database.';
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page==='solar'));
 $('#stats').hidden=true;$('#tabs').style.display='none';
 $('#content').innerHTML=`<section class="panel"><div class="panel-heading"><div><h2>Solar reports</h2><p>Completed days only. Saved dates load from the database without contacting SolarEdge.</p></div></div><div class="tabs solar-tabs"><button data-solar-account="solar1" class="${solarAccount==='solar1'?'active':''}">Solar 1</button><button data-solar-account="solar2" class="${solarAccount==='solar2'?'active':''}">Solar 2</button></div><div class="solar-controls"><label>Report date<input type="date" id="solar-date" value="${solarDay}" max="${previousDate()}" required></label><button type="button" class="button primary" data-solar-fetch>${svgIcon('download')} Fetch missing date</button><a id="solar-export" class="button" href="/api/solar/${solarAccount}/report?date=${solarDay}&format=csv">${svgIcon('download')} Export CSV</a><span id="solar-status" role="status">Checking saved report...</span></div><p class="error solar-error" role="alert"></p><div id="solar-report"><div class="empty">Loading report...</div></div></section>`;
 document.querySelectorAll('[data-solar-account]').forEach(b=>b.onclick=()=>{solarAccount=b.dataset.solarAccount;solarLastRevision='';renderSolar();});
 $('#solar-date').onchange=async()=>{solarDay=$('#solar-date').value;solarLastRevision='';updateSolarExport();const report=await loadSolarReport();if(report&&!report.synced_at)queueSolarSync(false);};
 $('[data-solar-fetch]').onclick=()=>queueSolarSync(true);
 updateSolarExport();
 loadSolarReport().then(report=>{if(report&&!report.synced_at)queueSolarSync(false);});
 pollSolar();
}

function updateSolarExport(){
 $('#solar-export').href=`/api/solar/${solarAccount}/report?date=${encodeURIComponent(solarDay)}&format=csv`;
}

async function queueSolarSync(force=false){
 if(page!=='solar'||!$('#solar-date').reportValidity())return;
 try{
  const statusResponse=await fetch('/api/solar/status');
  const statuses=statusResponse.ok?await statusResponse.json():{};
  if(statuses[solarAccount]?.state==='syncing')return;
  const response=await fetch(`/api/solar/${solarAccount}/sync`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:solarDay,force})});
  const result=await response.json();
  if(response.status===200&&!force)return;
  if(!response.ok)throw Error(result.error||'Solar sync could not start.');
  $('.solar-error').textContent='';
  pollSolar();
 }catch(error){if(page==='solar')$('.solar-error').textContent=error.message;}
}

async function loadSolarReport(){
 const requested=solarDay, account=solarAccount;
 try{
  const response=await fetch(`/api/solar/${account}/report?date=${encodeURIComponent(requested)}`);
  if(!response.ok)throw Error('Unable to load the solar report.');
  const report=await response.json();if(page!=='solar'||requested!==solarDay||account!==solarAccount)return report;
  const kwh=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:3,maximumFractionDigits:3});
  $('#solar-report').innerHTML=report.synced_at?`<div class="solar-total"><span>${escapeHtml(report.label||solarLabels[account])}</span><strong>${kwh(report.total_kwh)} kWh</strong><span>${report.rows.length} inverters - ${escapeHtml(report.date)}</span><span>Saved ${escapeHtml(new Date(report.synced_at).toLocaleString('en-IN'))}</span></div><div class="table-wrap"><table><thead><tr><th>Inverter</th><th>Serial number</th><th>Energy - kWh</th><th>Energy - Wh</th><th>Hourly readings</th></tr></thead><tbody>${report.rows.map(r=>`<tr><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.serial)}</td><td>${kwh(r.energy_kwh)}</td><td>${fmt(r.energy_kwh*1000)}</td><td><details><summary>View hours</summary><div class="solar-hours"><table><thead><tr><th>Site time</th><th>kWh</th></tr></thead><tbody>${(r.hourly||[]).map(h=>`<tr><td>${escapeHtml(h.time.slice(11,16))}</td><td>${h.energy_kwh===null?'Not reported':kwh(h.energy_kwh)}</td></tr>`).join('')}</tbody></table></div></details></td></tr>`).join('')}</tbody></table></div><div class="table-bottom">Loaded from database.</div>`:`<div class="empty"><strong>No saved report for ${escapeHtml(requested)}</strong><p>The app will fetch this completed day and store it in the database.</p></div>`;
  return report;
 }catch(error){if(page==='solar')$('.solar-error').textContent=error.message;}
}

async function pollSolar(){
 clearTimeout(solarTimer);if(page!=='solar')return;
 try{
  const response=await fetch('/api/solar/status');if(!response.ok)throw Error('Cannot reach the solar connection.');
  const statuses=await response.json();if(page!=='solar')return;
  const status=statuses[solarAccount]||{};
  $('#solar-status').textContent=status.message||'Ready.';
  const busy=status.state==='syncing';
  $('[data-solar-fetch]').disabled=busy;
  if(status.last_saved===solarDay&&status.revision&&status.revision!==solarLastRevision){
   solarLastRevision=status.revision;
   await loadSolarReport();
  }
 }catch(error){if(page==='solar')$('#solar-status').textContent=error.message;}
 if(page==='solar')solarTimer=setTimeout(pollSolar,3000);
}
