// Native dialog supplies focus trapping, keyboard support and modal semantics.
function showAlert(message, {confirm = false} = {}) {
  return new Promise(resolve => {
    const previousFocus = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.className = 'app-alert';
    dialog.setAttribute('aria-labelledby', 'app-alert-title');
    dialog.setAttribute('aria-describedby', 'app-alert-message');
    dialog.innerHTML = `<div class="alert-symbol" aria-hidden="true">${confirm ? '!' : '×'}</div><h2 id="app-alert-title">${confirm ? 'Delete this entry?' : 'Unable to complete action'}</h2><p id="app-alert-message"></p><div class="alert-actions">${confirm ? '<button class="button alert-cancel" autofocus>Cancel</button>' : ''}<button class="button alert-accept ${confirm ? 'danger' : 'primary'}">${confirm ? 'Delete entry' : 'Got it'}</button></div>`;
    dialog.querySelector('p').textContent = message;
    document.body.append(dialog);
    dialog.querySelector('.alert-accept').onclick = () => dialog.close('accept');
    const cancel = dialog.querySelector('.alert-cancel');
    if (cancel) cancel.onclick = () => dialog.close('cancel');
    dialog.addEventListener('close', () => {
      const accepted = dialog.returnValue === 'accept';
      dialog.remove();
      if (previousFocus?.isConnected) previousFocus.focus();
      resolve(accepted);
    }, {once: true});
    dialog.showModal();
  });
}

function structuredMisReportView(){
 const day=misReportDate||localDate();
 const production=data.mis_production.filter(r=>r.date===day);
 const rg1=data.rg1_production_details.filter(r=>r.date===day);
 const waste=data.waste_details.filter(r=>r.date===day).at(-1);
 const van=data.van_reports.filter(r=>r.date===day).at(-1);
 const compressor=data.compressor_details.filter(r=>r.date===day).at(-1);
 const water=data.water_stock.filter(r=>r.date===day).at(-1);
 const consumption=data.water_consumption.filter(r=>r.date===day).at(-1);
 const strength=data.strength_reports.filter(r=>r.date===day).reduce((merged,row)=>({date:day,values:{...(merged?.values||{}),...(row.values||{})}}),null);
 const genset=data.genset_details.filter(r=>r.date===day).at(-1);
 const ro=data.ro_water_consumption.filter(r=>r.date===day).at(-1);
 const eb=data.eb_details.filter(r=>r.date===day).at(-1);
 const num=value=>value===undefined||value===null||value===''?'—':Number(value).toLocaleString('en-IN',{maximumFractionDigits:2});
 const text=value=>value===undefined||value===null||value===''?'—':escapeHtml(value);
 const section=(title,body,cls='')=>`<section class="mis-sheet-section ${cls}"><div class="mis-sheet-section-title">${title}</div>${body}</section>`;
 const table=(heads,rows,empty='No data')=>heads[0]==='MILL'&&heads[1]==='COUNT'?productionSummaryTableFixed():heads[0]==='SECTION'?wasteDetailTable:`<div class="mis-sheet-table-wrap"><table class="mis-sheet-table"><thead><tr>${heads.map(head=>`<th>${head}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.join(''):`<tr><td colspan="${heads.length}" class="mis-sheet-empty">${empty}</td></tr>`}</tbody></table></div>`;
 const productionSummaryTableGrouped=()=>{const groupKey=row=>{const mill=String(row.mill||'').toUpperCase();const count=String(row.count||'').toUpperCase();if(['A MILL','B MILL'].includes(mill)||mill.includes('PRM')||count.includes('PRM'))return 'A MILL + B MILL + PRM';if(['VVP','NEW MILL'].includes(mill))return 'VVP + NEW MILL';if(mill==='NN')return 'NN';if(mill==='SVP')return 'SVP';return mill||'—';};const grouped=new Map();production.forEach(row=>{const key=groupKey(row);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(row);});if(!grouped.size)grouped.set('—',[{}]);const energy=[['1223','—'],['598','—'],['599','—'],['336','—'],['TOTAL','—'],['SOLAR ROOF','—'],['THENI 5MW','—'],['THENI YELLOW','—'],['THENI PUNNIYA','—'],['PADMARAM','—'],['IEX','—'],['TOTAL','—'],['SOLAR & WIND','—'],['LOOM UNITS','—'],['UNIT CONSUM','—']];const body=[];let energyIndex=0,grandTotal=0;for(const [group,items] of grouped){const groupTotal=items.reduce((sum,item)=>sum+Number(item.production||0),0);grandTotal+=groupTotal;items.forEach((row,index)=>{const right=energy[energyIndex++]||['',''];const bold=['TOTAL','SOLAR ROOF','THENI 5MW','THENI YELLOW','THENI PUNNIYA','PADMARAM','IEX','SOLAR & WIND','LOOM UNITS','UNIT CONSUM'].includes(right[0]);body.push(`<tr>${index===0?`<td rowspan="${items.length}"><b>${text(group)}</b></td>`:''}<td>${text(row.mill)}${row.count?` · ${text(row.count)}`:''}</td><td>${num(row.production)}</td>${index===0?`<td rowspan="${items.length}">${num(groupTotal)}</td><td rowspan="${items.length}">${num(grandTotal)}</td><td rowspan="${items.length}">—</td><td rowspan="${items.length}">—</td>`:''}<td>${bold?`<b>${right[0]}</b>`:right[0]}</td><td>${right[1]}</td></tr>`);});}body.push(`<tr class="mis-sheet-total"><td colspan="2"><b>TOTAL</b></td><td><b>${num(grandTotal)}</b></td><td><b>${num(grandTotal)}</b></td><td><b>${num(grandTotal)}</b></td><td>—</td><td>—</td><td><b>UNIT CONSUM</b></td><td>—</td></tr>`);return `<div class="mis-sheet-table-wrap"><table class="mis-sheet-table production-summary-table"><thead><tr><th>MILL GROUP</th><th>COUNT / MILL</th><th>PRDN</th><th>TOTAL</th><th>G.TOTAL</th><th>DEP.EB</th><th>UKG</th><th>WIND GEN</th><th>VALUE</th></tr></thead><tbody>${body.join('')}</tbody></table></div>`;};
 const productionSummaryTableFixed=()=>{const grouped=new Map();production.forEach(row=>{const mill=String(row.mill||'—');if(!grouped.has(mill))grouped.set(mill,[]);grouped.get(mill).push(row);});if(!grouped.size)grouped.set('—',[{}]);const energy=[['1223','—'],['598','—'],['599','—'],['336','—'],['TOTAL','—'],['SOLAR ROOF','—'],['THENI 5MW','—'],['THENI YELLOW','—'],['THENI PUNNIYA','—'],['PADMARAM','—'],['IEX','—'],['TOTAL','—'],['SOLAR & WIND','—'],['LOOM UNITS','—'],['UNIT CONSUM','—']];const body=[];let energyIndex=0,grandTotal=0;for(const [mill,items] of grouped){const groupTotal=items.reduce((sum,item)=>sum+Number(item.production||0),0);grandTotal+=groupTotal;items.forEach((row,index)=>{const right=energy[energyIndex++]||['',''];const bold=['TOTAL','SOLAR ROOF','THENI 5MW','THENI YELLOW','THENI PUNNIYA','PADMARAM','IEX','SOLAR & WIND','LOOM UNITS','UNIT CONSUM'].includes(right[0]);body.push(`<tr>${index===0?`<td rowspan="${items.length}"><b>${text(mill)}</b></td>`:''}<td>${text(row.count)}</td><td>${num(row.production)}</td>${index===0?`<td rowspan="${items.length}">${num(groupTotal)}</td><td rowspan="${items.length}">${num(grandTotal)}</td><td rowspan="${items.length}">—</td><td rowspan="${items.length}">—</td>`:''}<td>${bold?`<b>${right[0]}</b>`:right[0]}</td><td>${right[1]}</td></tr>`);});}body.push(`<tr class="mis-sheet-total"><td colspan="2"><b>TOTAL</b></td><td><b>${num(grandTotal)}</b></td><td><b>${num(grandTotal)}</b></td><td><b>${num(grandTotal)}</b></td><td>—</td><td>—</td><td><b>UNIT CONSUM</b></td><td>—</td></tr>`);return `<div class="mis-sheet-table-wrap"><table class="mis-sheet-table production-summary-table"><thead><tr><th>MILL</th><th>COUNT</th><th>PRDN</th><th>TOTAL</th><th>G.TOTAL</th><th>DEP.EB</th><th>UKG</th><th>WIND GEN</th><th>VALUE</th></tr></thead><tbody>${body.join('')}</tbody></table></div>`;};
 const productionRows=production.map(row=>`<tr><td>${text(row.mill)}</td><td>${text(row.count)}</td><td>${num(row.production)}</td><td>${num(row.production)}</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>`);
 const productionSummaryTable=()=>{const grouped=new Map();production.forEach(row=>{const mill=String(row.mill||'—');if(!grouped.has(mill))grouped.set(mill,[]);grouped.get(mill).push(row);});if(!grouped.size)grouped.set('—',[{}]);const wind=[['1223','—'],['598','—'],['599','—'],['336','—'],['TOTAL','—']];const energy=[...wind,['SOLAR ROOF','—'],['THENI 5MW','—'],['THENI YELLOW','—'],['THENI PUNNIYA','—'],['PADMARAM','—'],['IEX','—'],['TOTAL','—'],['SOLAR & WIND','—'],['LOOM UNITS','—'],['UNIT CONSUM','—']];const body=[];let energyIndex=0;for(const [mill,items] of grouped){items.forEach((row,index)=>{const right=energy[energyIndex++]||['',''];const left=`${index===0?`<td rowspan="${items.length}"><b>${text(mill)}</b></td>`:''}<td>${text(row.count)}</td><td>${num(row.production)}</td>${index===0?`<td rowspan="${items.length}">${num(items.reduce((sum,item)=>sum+Number(item.production||0),0))}</td><td rowspan="${items.length}">—</td><td rowspan="${items.length}">—</td><td rowspan="${items.length}">—</td>`:''}`;body.push(`<tr>${left}<td>${right[0]==='TOTAL'||right[0].includes('SOLAR')||right[0].includes('THENI')||right[0].includes('IEX')||right[0].includes('PADMARAM')||right[0].includes('LOOM')||right[0].includes('UNIT')?'<b>':''}${right[0]}${right[0]==='TOTAL'||right[0].includes('SOLAR')||right[0].includes('THENI')||right[0].includes('IEX')||right[0].includes('PADMARAM')||right[0].includes('LOOM')||right[0].includes('UNIT')?'</b>':''}</td><td>${right[1]}</td></tr>`);});}const total=production.reduce((sum,row)=>sum+Number(row.production||0),0);body.push(`<tr class="mis-sheet-total"><td colspan="2"><b>TOTAL</b></td><td><b>${num(total)}</b></td><td><b>${num(total)}</b></td><td>—</td><td>—</td><td>—</td><td><b>UNIT CONSUM</b></td><td>—</td></tr>`);return `<div class="mis-sheet-table-wrap"><table class="mis-sheet-table production-summary-table"><thead><tr><th>MILL</th><th>COUNT</th><th>PRDN</th><th>TOTAL</th><th>G.TOTAL</th><th>DEP.EB</th><th>UKG</th><th>WIND GEN</th><th>VALUE</th></tr></thead><tbody>${body.join('')}</tbody></table></div>`;};
 const rg1Rows=rg1.map(row=>`<tr><td>${text(row.mill)}</td><td>${text(row.count)}</td><td>${num(row.opening_stock)}</td><td>${num(row.production)}</td><td>${num(row.despatch)}</td><td>${num(row.closing_stock)}</td><td>${num(row.physical)}</td><td>${num(row.difference)}</td></tr>`);
 const wasteRows=waste?Object.entries(waste.values||{}).slice(0,12).map(([key,value])=>`<tr><td>${text(key)}</td><td>${num(value)}</td><td>—</td><td>—</td></tr>`):[];
 const wasteColumns={
  'AB MILL':['FS','SWEEP','LF','COT.DROP','SAND','SLIVER','ROV','BONDAS','BLWR','HW'],
  'NEW VVP':['FS','SWEEP','LF','COT.DROP','SAND','SLIVER','ROV','BONDAS','BLWR','HW'],
  'NN':['FS','SWEEP','LF','COT.DROP','SAND','SLIVER','ROV','BONDAS','BLWR','HW'],
  'SVP':['FS','CUTTER','SOFT','HW','SLIVER']
 };
 const wasteSectionKey={'AB MILL':'ab_mill_prm','NEW VVP':'new_vvp','NN':'nn','SVP':'svp'};
 const wasteDetailTable=Object.entries(wasteColumns).map(([label,columns])=>{
  const key=wasteSectionKey[label];
  const value=(column,type)=>waste?num(waste.values?.[`${key}|${column}|${type}`]):'—';
  return `<table class="mis-sheet-table waste-detail-table"><thead><tr><th rowspan="2">${label}</th><th></th>${columns.map(column=>`<th>${column}</th>`).join('')}</tr></thead><tbody><tr><th>WASTE</th>${columns.map(column=>`<td>${value(column,'waste')}</td>`).join('')}</tr><tr><th>%</th>${columns.map(column=>`<td>${value(column,'percent')}</td>`).join('')}</tr></tbody></table>`;
 }).join('');
 const vanRows=van?.rows?.map(row=>`<tr><td>${text(row.vehicle)}</td><td>${num(row.strength)}</td><td>${num(row.cost_per_lab)}</td><td>${num(row.amount)}</td><td>${num(row.absent)}</td><td>${num(row.km)}</td></tr>`)||[];
 const compressorValues=compressor?.values||{};const waterValues=water?.values||{};const roValues=ro?.values||{};const gensetValues=genset?.values||{};
 const kvRows=(items)=>items.map(([label,value])=>`<tr><td>${label}</td><td>${text(value)}</td></tr>`);
 const savedRaw=data.raw_material_stock.filter(r=>r.date===day).at(-1);
 const rawRows=savedRaw?.rows?.map(row=>`<tr><td>${text(row.name)}</td><td>${num(row.bales)}</td><td>${num(row.weight)}</td></tr>`)||data.raw_stock.slice(0,12).map(row=>`<tr><td>${text(row.name)}</td><td>${num(row.balance)}</td><td>${num(Number(row.balance||0)*Number(row.average_weight||0))}</td></tr>`);
 if(savedRaw)rawRows.push(`<tr class="mis-sheet-total"><th>TOTAL</th><th>${num(savedRaw.total_bales)}</th><th>${num(savedRaw.total_weight)}</th></tr>`);
 const roRows=Object.entries(roValues).map(([key,value])=>`<tr><td>${text(key)}</td><td>${num(value)}</td></tr>`);
 const consumptionRows=Object.entries(consumption?.values||{}).map(([key,value])=>`<tr><td>${text(key)}</td><td>${num(value)}</td></tr>`);
 const strengthRows=Object.entries(strength?.values||{}).filter(([key])=>!['contract_nn','back_wash','ro_plant','feed_water','good_water','rejection'].includes(key)).slice(0,12).map(([key,value])=>`<tr><td>${text(key)}</td><td>${num(value)}</td></tr>`);
 return `<section class="mis-sheet"><div class="mis-sheet-toolbar"><div><h2>MIS REPORT</h2><p>Daily management information report</p></div><label>Report date<input id="mis-report-date" type="date" value="${escapeHtml(day)}"></label></div><div class="mis-sheet-yellow"></div><div class="mis-sheet-top"><div>${section('PRODUCTION SUMMARY',table(['MILL','COUNT','PRDN','TOTAL','G.TOTAL','DEP.EB','UKG','WIND GEN'],productionRows),'production-summary')}${section('RG 1',table(['MILL','COUNT','OP.STOCK','PRDN','DESPATCH','CL.STOCK','PHYSICAL','DIFF'],rg1Rows),'rg1-summary')}</div><div>${section('AVERAGE PRODUCTION',table(['AVG PRDN','VALUE'],[[`<tr><td>AVG PRDN</td><td>—</td></tr>`]],'No average production'),'metric-box')}${section('UP TO DATE',table(['UP TO DATE','VALUE'],[[`<tr><td>${escapeHtml(day)}</td><td>—</td></tr>`]],'No summary'),'metric-box')}${section('COMPRESSOR',table(['ITEM','VALUE'],kvRows([['18.5 KW',compressorValues['18_5_kw']],['FS CURTS',compressorValues.fs_curts],['30 KW',compressorValues['30_kw']],['55 KW',compressorValues['55_kw']],['TOTAL',compressor?.total],['VORTEX COMP',compressorValues.vortex_comp]])),'compact-box')}${section('EB DETAILS',table(['ITEM','VALUE'],kvRows([['SANCTIONED DEMAND',eb?.values?.sanctioned_demand],['REACHED',eb?.values?.reached],['DEMAND %',eb?.values?.demand_percent],['DAILY PF',eb?.values?.daily_pf],['TOTAL SOLAR',undefined],['TOTAL WIND',undefined],['IEX',undefined],['TOTAL EB UNIT',undefined],['OVER ALL UNIT',undefined]])),'compact-box')}</div><div>${section('GENSET',table(['ITEM','VALUE'],kvRows([['UNITS',gensetValues.units],['DISEL CONS',gensetValues.disel_cons],['DISEL STOCK',gensetValues.disel_stock]])),'compact-box')}${section('STOCK DETAILS',table(['MILL / COUNT','MILL','GODOWN','TOTAL'],[]),'stock-details')}${section('RAW MATERIAL STOCK',table(['MATERIAL','NO. OF BALES','WEIGHT'],rawRows),'compact-box')}${section('RO WATER CONSUMPTION',table(['AREA','VALUE'],roRows),'compact-box')}</div></div><div class="mis-sheet-wide">${section('PRODUCTION DETAILS',table(['MILL','COUNT','OP.STOCK','PRDN','DESPATCH','CL.STOCK','PHYSICAL','DIFF'],rg1Rows),'production-details')}${section('WASTE DETAILS',table(['SECTION','WASTE','%','REMARKS'],wasteRows),'waste-details')}${section('VAN REPORT',table(['VAN','STRENGTH','COST/LAB','AMOUNT','ABSENT','KM'],vanRows),'van-report')}${section('WATER CONSUMPTION',table(['AREA','VALUE'],consumptionRows),'water-consumption')}${section('WATER STOCK',table(['ITEM','VALUE'],kvRows([['TOTAL WATER OP.STOCK',waterValues.op_stock],['LORRY WATER',waterValues.lorry_water],['BORE SUPPLY',waterValues.bore_supply],['TOTAL',water?.total],['CONSUMP',waterValues.consump],['CLOSING STOCK',water?.closing_stock]])),'water-stock')}${section('SOLAR',table(['UNIT','GEN','MAX GEN','%'],[]),'energy-skeleton')}${section('WIND ENERGY',table(['SITE','TURBINE','DAILY GENERATION'],[]),'energy-skeleton')}${section('STRENGTH REPORT',table(['ITEM','VALUE'],strengthRows),'strength-report')}${section('CUTROLL / RO PLANT',table(['ITEM','VALUE'],[]),'compact-box')}${section('CONTRACT WORKERS',table(['CATEGORY','VALUE'],[]),'compact-box')}</div></section>`;
}
const svgIcon = name => `<svg class="icon" aria-hidden="true" focusable="false"><use href="/static/icons.svg#${name}"></use></svg>`;
const rptViews = new Set(['rpt-dashboard', 'rpt-feeders', 'rpt-readings', 'rpt-powerhouses']);
const reportView = () => rptViews.has(location.hash.slice(1)) ? location.hash.slice(1) : 'rpt-dashboard';
let data, page = rptViews.has(location.hash.slice(1)) ? 'rpt' : 'overview', tab = 'stock-sheet';
const misPages=new Set(['mis_report','mis_production','rg1_production_details','waste_details','compressor_details','strength_reports','strength_labour','strength_cleaning','van_reports','water_stock','water_consumption','genset_details','ro_water_consumption','raw_material_stock','eb_details']);
let misTab='mis_production';
let misReportDate='';
let selectedStockDate = '';
const reportFilters = {};
const $ = s => document.querySelector(s);
const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Number(n || 0).toLocaleString('en-IN', {maximumFractionDigits: 4});
const fmtChart = n => Number(n || 0).toLocaleString('en-IN', {maximumFractionDigits: 0});
const localDate = () => {const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const titles = {db:['DB','A clear view of the records and stock currently saved in the database.'],materials:['Raw materials','Manage your materials, purchases, and daily consumption.'],products:['Product master','Define your yarn, counts, lots, and packing specifications.'],production_masters:['Production master','Define your mill and count combinations used for production.'],mis_production:['Unit wise production','Record production against a saved mill and count.'],rg1_production_details:['RG 1 Production Detail','Track opening stock, production, despatch, closing stock, physical stock, and difference.'],waste_details:['Waste details','Record dated waste and percentage details by section.'],compressor_details:['Compressor','Record compressor running details.'],strength_reports:['Shift strength','Record shift strength values.'],strength_labour:['Labour / machines','Record labour and machine counts.'],strength_cleaning:['Full / semi cleaning & mixing','Record cleaning, mixing, and packing values.'],water_stock:['Water stock','Record opening stock, supply, consumption, and closing stock.'],water_consumption:['Water consumption','Record water usage by area.'],genset_details:['Genset','Record genset units, diesel consumption, and stock.'],raw_material_stock:['Raw material stock','Enter the daily raw-material bale and weight snapshot.'],production:['Production','Record finished production, one bag and cone at a time.'],movements:['Godown stock','Transfer yarn into or out of the godown and view its movement history.'],overview:['Stock overview','Daily opening yarn and raw-material stock in the workbook format.'],rpt:['RPT','Power consumption from Daily Report Excel files.']};
const productLabel = p => `${p.name} · ${p.count} · ${p.variety} · ${p.unit} · Lot ${p.lot}`;
titles.eb_details=['EB details','Record sanctioned demand, reached demand, demand percentage, and daily PF.'];
function input(label, name, type='text', placeholder='', value='', extra='') {return `<label>${label}<b>*</b><input name="${name}" type="${type}" placeholder="${placeholder}" value="${escapeHtml(value)}" ${extra} required></label>`;}
function select(label,name,options){return `<label>${label}<b>*</b><select name="${name}" required>${options}</select></label>`;}
const option = (v,label=v) => `<option value="${escapeHtml(v)}">${escapeHtml(label)}</option>`;
const numeric = (label,name,placeholder='0',value='',step='1',min='0') => input(label,name,'number',placeholder,value,`min="${min}" max="10000000000" step="${step}"`);
function form(title,desc,kind,fields,calc='') {return `<div class="panel"><div class="panel-heading"><div><h2>${title}</h2><p>${desc}</p></div><span class="tag">${kind.includes('materials') || kind==='products' || kind==='production_masters' ? 'MASTER DATA' : 'NEW ENTRY'}</span></div><form data-kind="${kind}"><div class="form-body"><div class="form-grid">${fields}</div>${calc}<p class="error" role="alert"></p></div><div class="form-actions"><span></span><div><button type="reset" class="button">${svgIcon('rotate-ccw')} Clear form</button><button type="submit" class="button primary">${svgIcon('save')} Save ${kind==='materials'?'material':kind==='products'?'product':kind==='production_masters'?'production master':'entry'}</button></div></div></form></div>`;}
 const misRegisterKinds=new Set(['mis_production','rg1_production_details','waste_details','compressor_details','strength_reports','van_reports','water_stock','water_consumption','genset_details','ro_water_consumption','raw_material_stock','eb_details']);
 const filteredReportEntries=(kind,entries)=>{if(!misRegisterKinds.has(kind))return entries.map((entry,index)=>({entry,index}));const filters=reportFilters[kind]||{};return entries.map((entry,index)=>({entry,index})).filter(({entry})=>(!filters.from||String(entry.date||'')>=filters.from)&&(!filters.to||String(entry.date||'')<=filters.to));};
 function table(title,desc,heads,rows,empty,exportKind='',deleteKind='',entries=[]) {const visible=filteredReportEntries(deleteKind,entries);const visibleRows=deleteKind?visible.map(({index})=>rows[index]):rows;const filters=reportFilters[deleteKind]||{};const controls=`<input class="search" aria-label="Search ${title}" placeholder="Search ${title.toLowerCase()}…">${misRegisterKinds.has(deleteKind)?`<label>From<input type="date" data-date-filter="from" value="${escapeHtml(filters.from||'')}"></label><label>To<input type="date" data-date-filter="to" value="${escapeHtml(filters.to||'')}"></label>`:''}${exportKind?`<a class="button" href="/api/export/${exportKind}">${svgIcon('download')} Export</a>`:''}`;return `<div class="panel"><div class="panel-heading"><div><h2>${title} <span class="pill">${visibleRows.length}</span></h2><p>${desc}</p></div><div class="table-controls"${misRegisterKinds.has(deleteKind)?` data-report-filter="${deleteKind}"`:''}>${controls}</div></div><div class="table-wrap"><table><thead><tr>${(deleteKind?[...heads,'Action']:heads).map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${visibleRows.map((r,index)=>{const entry=deleteKind?visible[index].entry:entries[index];return `<tr>${r.map(c=>`<td>${escapeHtml(c)}</td>`).join('')}${deleteKind?`<td><button class="button edit-entry" data-kind="${deleteKind}" data-id="${entry.id}">Edit</button> ${deleteKind==='materials'?`<button class="button archive-entry" data-id="${entry.id}" data-archived="${!!entry.archived}">${svgIcon(entry.archived?'rotate-ccw':'inbox')} ${entry.archived?'Restore':'Archive'}</button> `:''}<button class="button delete-entry" data-kind="${deleteKind}" data-id="${entry.id}">${svgIcon('trash-2')} Delete</button></td>`:''}</tr>`;}).join('')}</tbody></table><div class="empty" ${visibleRows.length?'hidden':''}><span class="empty-icon">${svgIcon('inbox')}</span><strong>${empty}</strong><p>${misRegisterKinds.has(deleteKind)&& (filters.from||filters.to)?'Try a different date range.':'Your saved entries will appear here.'}</p></div></div><div class="table-bottom">${visibleRows.length} record${visibleRows.length===1?'':'s'} · All entries saved locally</div></div>`;}
function stats(){
 $('#stats').hidden=true;
 $('#stats').innerHTML='';
}
function materialFields(){return select('Material name','material_name',option('','Select material')+[...new Set(data.materials.filter(m=>!m.archived).map(m=>m.name))].map(n=>option(n)).join(''))+select('Material brand','material_brand',option('','Select brand'))+select('Material variety','material_id',option('','Select variety'));}
function productSelect(){return select('Product · count, unit & lot','product_id',option('','Select product')+data.products.map(p=>option(p.id,productLabel(p))).join(''));}
function rawTable(){return table('Material stock','Opening + purchases − consumption = available stock',['Material','Brand','Variety','Opening','Purchase','Consumption','Balance'],data.raw_stock.map(r=>[r.name,r.brand,r.variety,fmt(r.opening),fmt(r.purchase),fmt(r.consumption),fmt(r.balance)]),'No material stock yet','raw');}
function productTable(){return table('Stock by location','Loose cones are normalized into bags using each product’s packing specification.',['Product / Count','Variety','Lot','Location','Bags','Loose cones','Bag equivalent','Weight · kg'],data.product_stock.map(r=>[`${r.name} / ${r.count}`,r.variety,r.lot,r.location,fmt(r.bags),fmt(r.cones),fmt(r.equivalent),fmt(r.weight)]),'No finished stock yet','product');}
function stockLot(row){
 const lot=String(row.lot??'').trim();
 if(lot && !['—','-'].includes(lot))return lot.toUpperCase();
 // Older workbook samples stored the lot in the mill description.
 const match=String(row.unit||'').match(/\bLOT\s*(?:NO\.?\s*)?[:.\s]*((?!NO\b)[A-Z0-9]+(?:[-/][A-Z0-9]+)*)/i);
 return match?match[1].toUpperCase():null;
}
function groupStockLots(rows){
 const lots=new Map();
 for(const row of rows){const lot=stockLot(row);const key=lot===null?`product:${row.id}`:`lot:${lot}`;
  if(!lots.has(key))lots.set(key,[]);lots.get(key).push(row);
 }
 return [...lots.values()];
}
function workbookStock(){
 const yarn=data.product_stock.filter(row=>row.name==='Yarn').sort((a,b)=>a.id-b.id);
 const groups=new Map();
 for(const row of yarn){const key=row.count.replace(/\s+/g,'').toUpperCase();if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
 const money=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const description=row=>(row.location===row.unit?row.unit:`${row.location} · ${row.unit}`)+(row.variety?` · ${row.variety}`:'')+(row.lot&&row.lot!=='—'?` · Lot ${row.lot}`:'');
 let serial=0;
 const yarnRows=[...groups.values()].flatMap(group=>{
  serial++;
  return groupStockLots(group).flatMap((lotRows,lotIndex)=>{
   const totals=lotRows.reduce((sum,row)=>({bags:sum.bags+Number(row.workbook_bags??row.bags),cones:sum.cones+Number(row.workbook_cones??row.cones),equivalent:sum.equivalent+Number(row.equivalent)}),{bags:0,cones:0,equivalent:0});
   return lotRows.map((row,index)=>{const firstCount=lotIndex===0&&index===0;
    return `<tr class="${index===0?'count-start':''}"><td>${firstCount?serial:''}</td><td class="yarn-count">${firstCount?escapeHtml(row.count):''}</td><td><strong>${escapeHtml(description(row))}</strong></td><td class="number">${fmt(row.workbook_bags??row.bags)}</td><td class="number total-cell">${index===0?fmt(totals.bags):''}</td><td class="number">${fmt(row.workbook_cones??row.cones)}</td><td class="number total-cell">${index===0?fmt(totals.cones):''}</td><td class="number equivalent">${Math.round(row.equivalent).toLocaleString('en-IN')}</td><td class="number total-cell">${index===0?Math.round(totals.equivalent).toLocaleString('en-IN'):''}</td><td class="number">${fmt(row.cones_per_bag)}</td></tr>`;
   });
  });
 });
 const yarnTotals=yarn.reduce((sum,row)=>({bags:sum.bags+Number(row.workbook_bags??row.bags),cones:sum.cones+Number(row.workbook_cones??row.cones),equivalent:sum.equivalent+Number(row.equivalent),weight:sum.weight+Number(row.weight),value:sum.value+Number(row.weight)*Number(row.price)}),{bags:0,cones:0,equivalent:0,weight:0,value:0});
 const raw=data.raw_stock.filter(row=>Number(row.balance)!==0);
 const rawTotals=raw.reduce((sum,row)=>({nos:sum.nos+Number(row.balance),weight:sum.weight+Number(row.balance)*Number(row.average_weight||0),value:sum.value+Number(row.balance)*Number(row.average_weight||0)*Number(row.price)}),{nos:0,weight:0,value:0});
 const countValues=[...groups.values()].map(group=>({count:group[0].count,bags:group.reduce((n,row)=>n+Number(row.equivalent),0),value:group.reduce((n,row)=>n+Number(row.weight)*Number(row.price),0)}));
 const summarySize=Math.ceil(countValues.length/3);
 const summaryColumns=Array.from({length:3},(_,i)=>countValues.slice(i*summarySize,(i+1)*summarySize));
 const categoryRows=['COTTON','POLYESTER','VISCOSE'].map(category=>{const rows=raw.filter(row=>String(row.variety).toUpperCase()===category);return {category,weight:rows.reduce((n,row)=>n+row.balance*row.average_weight,0),value:rows.reduce((n,row)=>n+row.balance*row.average_weight*row.price,0)}}).filter(row=>row.weight);
 const godownPriority=['30PSF','40PSF','67PC','58PC','49PC'];
 const godown=yarn.filter(row=>/^(GUPTA|GODOWN)\b/i.test(row.location)||/^GUPTA\b/i.test(row.unit)).sort((a,b)=>godownPriority.indexOf(a.count.replace(/\s+/g,'').toUpperCase())-godownPriority.indexOf(b.count.replace(/\s+/g,'').toUpperCase())||a.id-b.id);
 const godownUnit=row=>/^30PSF|^40PSF/i.test(row.count)?'SVP':/^67\s*PC/i.test(row.count)?'BMILL':/VVP/i.test(row.location)?'VVP':/NEW MILL/i.test(row.location)?'NMILL':/^49\s*PC/i.test(row.count)?'AMILL':'GODOWN';
 const godownTotals=godown.reduce((sum,row)=>({bags:sum.bags+Number(row.workbook_bags??row.bags),cones:sum.cones+Number(row.workbook_cones??row.cones),total:sum.total+Number(row.equivalent)}),{bags:0,cones:0,total:0});
 const allDates=[...data.raw,...data.production,...data.movements].map(row=>row.date).filter(Boolean).sort();
 const reportDate=data.as_of?new Date(`${data.as_of}T00:00:00`):(allDates.length?new Date(`${allDates.at(-1)}T00:00:00`):new Date());
 const empty=!yarn.length&&!raw.length;
 return `<div class="stock-sheet-toolbar"><div><span class="live-dot"></span> Calculated from saved forms <small>Snapshot includes entries up to the selected date</small></div><div class="stock-sheet-actions"><label>Stock date<input id="stock-date-filter" type="date" value="${escapeHtml(data.as_of||selectedStockDate||localDate())}" max="${localDate()}"></label><button type="button" class="button" id="export-stock-sheet">${svgIcon('download')} Export Excel</button></div></div>
 <section class="workbook-sheet">
  <div class="sheet-title"><span>DAILY OPENING YARN STOCK</span><strong>${reportDate.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'})}</strong></div>
  ${empty?`<div class="sample-callout"><div><strong>Your stock sheet is ready.</strong><p>Load a small example based on the supplied workbook, or enter your own masters and opening stock.</p></div><button class="button primary" id="load-sample">${svgIcon('plus')} Load sample stock</button></div>`:''}
  <div class="excel-wrap"><table class="excel-table"><thead><tr><th rowspan="2">S.No</th><th rowspan="2">Yarn</th><th rowspan="2">Mill</th><th colspan="2">Bags</th><th colspan="2">L.Cone</th><th colspan="2">L.Cone + Bag</th><th rowspan="2">Cones<br>/ bag</th></tr><tr><th>Each unit</th><th>Total</th><th>Each unit</th><th>Total</th><th>Each unit</th><th>Total</th></tr></thead><tbody>${yarnRows.join('')||'<tr><td colspan="10" class="sheet-empty">No yarn stock yet</td></tr>'}<tr class="grand-total"><td colspan="3">TOTAL</td><td>${fmt(yarnTotals.bags)}</td><td>${fmt(yarnTotals.bags)}</td><td>${fmt(yarnTotals.cones)}</td><td>${fmt(yarnTotals.cones)}</td><td>${Math.round(yarnTotals.equivalent).toLocaleString('en-IN')}</td><td>${Math.round(yarnTotals.equivalent).toLocaleString('en-IN')}</td><td></td></tr></tbody></table></div>
  <div class="value-summary"><div class="value-grid">${summaryColumns.map(column=>`<table><tbody>${column.map(row=>`<tr><th>${escapeHtml(row.count)}</th><td>${Math.round(row.bags).toLocaleString('en-IN')}</td><td>₹ ${money(row.value)}</td></tr>`).join('')}</tbody></table>`).join('')}</div><div class="value-total"><span>Yarn stock value</span><strong>₹ ${money(yarnTotals.value)}</strong></div></div>
  <div class="raw-sheet-title"><span>RAW MATERIAL STOCK</span><small>Opening + purchases − consumption</small></div>
  <div class="excel-wrap"><table class="excel-table raw-excel"><thead><tr><th>S.No</th><th>Mill</th><th>Description</th><th>No. of bales</th><th>Weight · kg</th><th>Average weight</th></tr></thead><tbody>${raw.map((row,index)=>`<tr><td>${index+1}</td><td>${escapeHtml(row.brand)}</td><td><strong>${escapeHtml(row.name)}</strong></td><td class="number">${fmt(row.balance)}</td><td class="number">${fmt(row.balance*row.average_weight)}</td><td class="number">${fmt(row.average_weight)}</td></tr>`).join('')||'<tr><td colspan="6" class="sheet-empty">No raw-material stock yet</td></tr>'}<tr class="grand-total"><td colspan="3">TOTAL</td><td>${fmt(rawTotals.nos)}</td><td>${fmt(rawTotals.weight)}</td><td></td></tr></tbody></table></div>
  <div class="material-values">${categoryRows.map(row=>`<div><span>${row.category}</span><strong>${fmt(row.weight)} kg</strong><b>₹ ${money(row.value)}</b></div>`).join('')}<div class="material-total"><span>RAW M. TOTAL</span><b>₹ ${money(rawTotals.value)}</b></div><div class="combined-total"><span>GRAND TOTAL <small>Raw material + finished goods</small></span><b>₹ ${money(rawTotals.value+yarnTotals.value)}</b></div></div>
  <div class="raw-sheet-title godown-title"><span>GODOWN STOCK</span><small>${reportDate.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'})}</small></div>
  <div class="excel-wrap"><table class="excel-table godown-table"><thead><tr><th>S.No</th><th>Count</th><th>Unit</th><th>Description</th><th>Bag</th><th>Cone</th><th>Total</th></tr></thead><tbody>${godown.map((row,index)=>`<tr><td>${index+1}</td><td>${escapeHtml(row.count)}</td><td>${godownUnit(row)}</td><td>${escapeHtml(row.location)}</td><td class="number">${fmt(row.workbook_bags??row.bags)}</td><td class="number">${fmt(row.workbook_cones??row.cones)}</td><td class="number equivalent">${Math.round(row.equivalent).toLocaleString('en-IN')}</td></tr>`).join('')||'<tr><td colspan="7" class="sheet-empty">No godown stock yet</td></tr>'}<tr class="grand-total"><td colspan="4">TOTAL</td><td>${fmt(godownTotals.bags)}</td><td>${fmt(godownTotals.cones)}</td><td>${Math.round(godownTotals.total).toLocaleString('en-IN')}</td></tr></tbody></table></div>
 </section>`;
}
function countSummary(){
 const counts=new Map();
 const key=count=>count.replace(/\s+/g,'').toUpperCase();
 for(const p of data.products){
  if(p.name!=='Yarn')continue;
  if(!counts.has(key(p.count)))counts.set(key(p.count),{count:p.count,bags:0,value:0});
 }
 for(const stock of data.product_stock){
  if(stock.name!=='Yarn')continue;
  const row=counts.get(key(stock.count));
  row.bags+=Number(stock.equivalent);
  row.value+=Number(stock.weight)*Number(stock.price);
 }
 const rows=[...counts.values()];
 const money=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const total=rows.reduce((sum,row)=>sum+row.value,0);
 const size=Math.max(1,Math.ceil(rows.length/3));
 const groups=Array.from({length:Math.min(3,Math.ceil(rows.length/size))},(_,i)=>rows.slice(i*size,(i+1)*size));
 return `<section class="panel count-summary"><div class="panel-heading"><div><h2>Yarn stock by count</h2><p>All units and lots · Bag equivalents include loose cones · Value = net weight × average price / kg</p></div></div><div class="count-summary-body">${groups.length?groups.map(group=>`<div class="table-wrap"><table><thead><tr><th>Count</th><th>Total bags</th><th>Stock value · ₹</th></tr></thead><tbody>${group.map(row=>`<tr><td>${escapeHtml(row.count)}</td><td>${fmt(row.bags)}</td><td>${money(row.value)}</td></tr>`).join('')}</tbody></table></div>`).join(''):'<div class="empty">Create a yarn product to see stock by count.</div>'}<div class="yarn-total"><span>Yarn stock value</span><strong>₹ ${money(total)}</strong></div></div></section>`;
}
function showMisEnergyTabs(active){
 const tabs=[['mis_report','MIS report'],['mis_production','Unit wise production'],['rg1_production_details','RG 1 Production Detail'],['waste_details','Waste details'],['compressor_details','Compressor'],['strength_reports','Shift strength'],['strength_labour','Labour / machines'],['strength_cleaning','Cleaning & mixing'],['water_stock','Water stock'],['van_reports','Van report'],['water_consumption','Water consumption'],['genset_details','Genset'],['ro_water_consumption','RO water consumption'],['raw_material_stock','Raw material stock'],['eb_details','EB details'],['solar','Solar energy'],['wind','Wind energy']];
 $('#tabs').innerHTML=tabs.map(([id,label])=>`<button class="${active===id?'active':''}" data-energy-tab="${id}">${label}</button>`).join('');
 $('#tabs').style.display='flex';
 document.querySelectorAll('[data-energy-tab]').forEach(button=>button.onclick=()=>{page=button.dataset.energyTab;if(misPages.has(page)){misTab=page;tab=page;}render();});
 document.querySelectorAll('nav button').forEach(button=>button.classList.toggle('active',button.dataset.page==='mis'));
}
function render(){
 if(page==='solar'){renderSolar();showMisEnergyTabs('solar');return;}
 if(page==='wind'){renderWind();showMisEnergyTabs('wind');return;}
 if(page==='wind-config'){renderWindConfig();return;}
 if(page==='rpt'){renderRpt();return;}
 if(page==='db'){renderDb();return;}
 clearTimeout(solarTimer);
 const isMisPage=misPages.has(page);
 document.body.classList.toggle('mis-workspace',isMisPage);
 $('#breadcrumb').textContent=isMisPage?'MIS':(titles[page]?.[0]||page); $('#page-title').textContent=titles[page]?.[0]||page;$('#page-description').textContent=titles[page]?.[1]||'';$('.page-heading').style.display=isMisPage?'none':'';
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page||(b.dataset.page==='mis'&&isMisPage)));stats();
 const tabs=page==='materials'?[['master','Material master'],['purchase','Purchase'],['consumption','Consumption']]:page==='production_masters'?[['mill','MILL'],['count','COUNT']]:isMisPage?[['mis_production','Unit wise production'],['rg1_production_details','RG 1 Production Detail'],['waste_details','Waste details'],['compressor_details','Compressor'],['strength_reports','Shift strength'],['strength_labour','Labour / machines'],['strength_cleaning','Cleaning & mixing'],['water_stock','Water stock'],['water_consumption','Water consumption'],['genset_details','Genset'],['ro_water_consumption','RO water consumption'],['raw_material_stock','Raw material stock'],['eb_details','EB details'],['solar','Solar energy'],['wind','Wind energy']]:page==='overview'?[['stock-sheet','Daily stock sheet'],['purchase','Purchases'],['consumption','Consumption'],['opening','Opening adjustments'],['production','Production'],['movements','Movements'],['material-directory','Materials'],['product-directory','Products'],['reference','Workbook reference']]:[];
 if(isMisPage){tabs.splice(0,0,['mis_report','MIS report']);if(!tabs.some(([id])=>id==='van_reports'))tabs.splice(7,0,['van_reports','Van report']);}
 $('#tabs').innerHTML=tabs.map(([id,label])=>`<button class="${tab===id?'active':''}" data-tab="${id}">${label}</button>`).join('');$('#tabs').style.display=tabs.length?'flex':'none';
 let html='';
 if(page==='materials' && tab==='master'){
  html=form('Create a raw material','Add a material and set its standard average price and weight.','materials',input('Material name','name','text','e.g. POLYESTER')+input('Material brand','brand','text','e.g. RELIANCE')+input('Material variety','variety','text','e.g. 1.0D x 40MM')+numeric('Average price · ₹ / kg','price','0.00','','0.01')+numeric('Average weight','average_weight','0.000','','0.001'));
 } else if(page==='materials'){
  html=form(tab==='purchase'?'Record a purchase':'Record consumption','Select a material to load its master price and available stock.','raw',`<input type="hidden" name="type" value="${tab}">`+input('Entry date','date','date','',localDate())+materialFields()+input('Average price · ₹ / kg','price','number','','','readonly')+(tab==='consumption'?input('Opening stock / nos','daily_opening','number','','','readonly')+input('Purchases / nos','purchase_stock','number','','','readonly')+numeric('Consumption / nos','nos','0','','1','1'):numeric('No. of bales','nos','0','','1','1')+input('Average weight','average_weight','number','','','readonly')), '<div class="calculation"><span id="raw-available">Select a material to view available stock.</span><strong id="raw-total">—</strong></div>');
  if(tab==='purchase')html=purchaseForm();
 } else if(page==='products'){
  html=form('Create a product','Keep each count, unit, variety, and lot as a separate product card.','products',select('Product name','name',option('','Select product')+option('Yarn')+option('Fabric'))+input('Product count','count','text','e.g. 56 PC')+'<label>Variety (optional)<input name="variety" type="text" placeholder="e.g. PC / Compact" maxlength="120"></label>'+input('Unit name','unit','text','e.g. B Mill','','list="units"')+input('Lot number','lot','text','e.g. 390')+numeric('Cones per bag','cones_per_bag','32','','1','1')+numeric('Average cone weight · kg','cone_weight','1.875','','0.001','0.001')+numeric('Average price · ₹ / kg','price','0.00','','0.01'),'<div class="calculation"><span>Net bag weight = cones per bag × average cone weight</span><strong id="bag-weight">0 kg</strong></div>');
 } else if(page==='production'){
  html=form('Record production','Bags and loose cones are optional. Blank quantities are saved as 0. The entry date applies to every row.','production',input('Date','date','date','',localDate())+productSelect()+numeric('Number of cones (loose) · optional','cones','0','').replace('<b>*</b>','').replace(' required','')+numeric('Number of bags (full) · optional','bags','0','').replace('<b>*</b>','').replace(' required','')+'<label>Total bags<input name="total_bags" type="number" step="any" readonly placeholder="0"></label><input type="hidden" name="type" value="production">','<div class="calculation" aria-live="polite"><span id="packing">Select a product to calculate the total.</span></div>');
 } else if(page==='movements'){
  const locations=[...new Set(['Godown','Gupta',...data.products.map(p=>p.unit),...data.movements.map(m=>m.to_unit)])];
  html=form('Update godown stock','Transfer bags and loose cones between a mill/unit and the godown. Total company stock stays the same.','movements',input('Transfer date','date','date','',localDate())+productSelect()+select('From · unit / godown','from_unit',option('','Select source')+locations.map(n=>option(n)).join(''))+input('To · unit / godown','to_unit','text','Select or enter location','','list="units"')+numeric('Number of bags','bags','0','0')+numeric('Number of loose cones','cones','0','0'),'<div class="calculation"><span id="packing">Select a product and source location.</span><strong id="equivalent">0 bags</strong></div>');
 } else if(page==='overview'){
  if(tab==='purchase'||tab==='consumption')html=rawReport(tab);else if(tab==='opening')html=openingReport();else if(tab==='production')html=productionReport();else if(tab==='movements')html=movementReport();else if(tab==='material-directory')html=materialDirectory();else if(tab==='product-directory')html=productDirectory();else if(tab==='reference')html='<div class="panel"><div class="panel-heading"><div><h2>YARN STOCK 2025-2026.xlsx</h2><p>Workbook structure used as the reference for this workspace.</p></div><span class="tag">REFERENCE</span></div><div class="reference">The workbook contains 875 daily sheets. The overview follows its yarn count, mill / lot, bags, loose cones, bag equivalent, and raw-material sections.<br><br><code>Total bags = full bags + (loose cones ÷ cones per bag)</code></div></div>';else html=workbookStock();
 }
 else if(page==='production_masters'){
  html=tab==='count'?productionCountForm():productionMillForm();
 } else if(page==='mis_report'){
  html=structuredMisReportView();
 } else if(page==='mis_production'){
  html=misProductionForm();
 } else if(page==='rg1_production_details'){
  html=rg1ProductionForm();
 } else if(page==='waste_details'){
  html=wasteDetailsForm();
 } else if(page==='compressor_details'){
  html=compressorDetailsForm();
 } else if(page==='van_reports'){
  html=vanReportForm();
 } else if(page==='strength_reports'){
  html=strengthReportForm();
 } else if(page==='strength_labour'){
  html=strengthLabourForm();
 } else if(page==='strength_cleaning'){
  html=strengthCleaningForm();
 } else if(page==='water_stock'){
  html=waterStockForm();
 } else if(page==='water_consumption'){
  html=waterConsumptionForm();
 } else if(page==='genset_details'){
  html=gensetDetailsForm();
 } else if(page==='ro_water_consumption'){
  html=roWaterConsumptionForm();
 } else if(page==='raw_material_stock'){
  html=rawMaterialStockForm();
 } else if(page==='eb_details'){
  html=ebDetailsForm();
 }
 if(page==='materials'){
  html+=tab==='master'?materialDirectory():rawReport(tab);
 }else if(page==='products')html+=productDirectory();
 else if(page==='production_masters')html+=tab==='count'?table('COUNT directory','Counts saved for each mill.',['MILL','COUNT'],data.production_masters.map(r=>[r.mill,r.count]),'Create your first COUNT','','production_masters',data.production_masters):table('MILL directory','Saved production mills.',['MILL'],data.production_mills.map(r=>[r.mill]),'Create your first MILL','','production_mills',data.production_mills);
 else if(page==='mis_production')html+=table('Unit wise production register','Saved production records by date, mill, and count.',['DATE','MILL','COUNT','PRODUCTION'],data.mis_production.slice().reverse().map(r=>[r.date||'',r.mill,r.count,fmt(r.production)]),'No unit wise production recorded','','mis_production',data.mis_production.slice().reverse());
 else if(page==='rg1_production_details')html+=rg1ProductionTable();
  else if(page==='waste_details')html+=wasteDetailsTable();
 else if(page==='compressor_details')html+=compressorDetailsTable();
 else if(page==='strength_reports')html+=table('Strength report register','Saved dated strength reports.',['DATE','VALUES ENTERED'],data.strength_reports.slice().reverse().map(r=>[r.date,Object.keys(r.values||{}).length]),'No strength reports recorded','','strength_reports',data.strength_reports.slice().reverse());
 else if(page==='van_reports')html+=table('Van report register','Saved manual M1 to M5 van reports.',['DATE','STRENGTH','AMOUNT','ABSENT','KM'],data.van_reports.slice().reverse().map(r=>[r.date,fmt(r.totals?.strength),fmt(r.totals?.amount),fmt(r.totals?.absent),fmt(r.totals?.km)]),'No van reports recorded','','van_reports',data.van_reports.slice().reverse());
 else if(page==='water_consumption')html+=table('Water consumption register','Saved dated water consumption records.',['DATE','VALUES ENTERED'],data.water_consumption.slice().reverse().map(r=>[r.date,Object.keys(r.values||{}).length]),'No water consumption recorded','','water_consumption',data.water_consumption.slice().reverse());
 else if(page==='genset_details')html+=table('Genset register','Saved dated genset records.',['DATE','UNITS','DISEL CONS','DISEL STOCK'],data.genset_details.slice().reverse().map(r=>[r.date,r.values?.units||'',r.values?.disel_cons||'',r.values?.disel_stock||'']),'No genset details recorded','','genset_details',data.genset_details.slice().reverse());
 else if(page==='ro_water_consumption')html+=table('RO water consumption register','Saved dated RO water consumption records.',['DATE','TOTAL'],data.ro_water_consumption.slice().reverse().map(r=>[r.date,fmt(r.total)]),'No RO water consumption recorded','','ro_water_consumption',data.ro_water_consumption.slice().reverse());
 else if(page==='raw_material_stock')html+=rawMaterialStockTable();
 else if(page==='eb_details')html+=table('EB details register','Saved dated EB details.',['DATE','SANCTIONED DEMAND','REACHED','DEMAND %','DAILY PF'],data.eb_details.slice().reverse().map(r=>{const v=r.values||{};return [r.date,fmt(v.sanctioned_demand),fmt(v.reached),fmt(v.demand_percent),fmt(v.daily_pf)];}),'No EB details recorded','','eb_details',data.eb_details.slice().reverse());
 else if(page==='water_stock')html+=table('Water stock register','Saved dated water stock records.',['DATE','OPENING','LORRY','BORE','TOTAL','CONSUMP','CLOSING'],data.water_stock.slice().reverse().map(r=>{const v=r.values||{};return [r.date,fmt(v.op_stock),fmt(v.lorry_water),fmt(v.bore_supply),fmt(r.total),fmt(v.consump),fmt(r.closing_stock??r.total-v.consump)];}),'No water stock recorded','','water_stock',data.water_stock.slice().reverse());
 else if(page==='production')html+=productionReport()+countSummary();
 else if(page==='movements')html+=movementReport();
 if(page==='water_stock')html=waterStockTable();
 html=html.replace(/<section class="mis-sheet-section compact-box"><div class="mis-sheet-section-title">CONTRACT WORKERS<\/div>[\s\S]*?<\/section>/,'');
 $('#content').innerHTML=html+`<datalist id="units">${[...new Set(['A Mill','B Mill','New Mill','VVP','Godown','Gupta',...data.products.map(p=>p.unit),...data.movements.map(m=>m.to_unit)])].map(n=>option(n)).join('')}</datalist>`;
 bind();
}
function vanReportForm(){
 const rows=['M1','M2','M3','M4','M5'];
 const fields=rows.map((label,index)=>`<tr><th>${label}</th><td>${numeric('', 'm'+(index+1)+'_strength','0','','1','0').replace('<label><b>*</b>','<label>')}</td><td>${numeric('', 'm'+(index+1)+'_cost_per_lab','0','','0.01','0').replace('<label><b>*</b>','<label>')}</td><td>${numeric('', 'm'+(index+1)+'_amount','0','','0.01','0').replace('<label><b>*</b>','<label>')}</td><td>${numeric('', 'm'+(index+1)+'_absent','0','','1','0').replace('<label><b>*</b>','<label>')}</td><td>${numeric('', 'm'+(index+1)+'_km','0','','0.01','0').replace('<label><b>*</b>','<label>')}</td></tr>`).join('');
 return `<div class="panel"><div class="panel-heading"><div><h2>VAN REPORT</h2><p>Enter the five van values manually. Totals are calculated automatically.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="van_reports"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="table-wrap"><table class="strength-sheet van-sheet"><thead><tr><th>VAN</th><th>STRENGTH</th><th>COST/LAB</th><th>AMOUNT</th><th>ABSENT</th><th>KM</th></tr></thead><tbody>${fields}<tr class="grand-total"><th>TOTAL</th><th><output data-van-total="strength">0</output></th><th>—</th><th><output data-van-total="amount">0</output></th><th><output data-van-total="absent">0</output></th><th><output data-van-total="km">0</output></th></tr></tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save van report</button></div></form></div>`;
}
function misReportView(){
 const day=misReportDate||localDate();
 const production=data.mis_production.filter(r=>r.date===day);
 const rg1=data.rg1_production_details.filter(r=>r.date===day);
 const waste=data.waste_details.filter(r=>r.date===day).at(-1);
 const van=data.van_reports.filter(r=>r.date===day).at(-1);
 const compressor=data.compressor_details.filter(r=>r.date===day).at(-1);
 const water=data.water_stock.filter(r=>r.date===day).at(-1);
 const strength=data.strength_reports.filter(r=>r.date===day).at(-1);
 const num=value=>Number(value||0).toLocaleString('en-IN',{maximumFractionDigits:2});
 const total=rows=>rows.reduce((sum,row)=>sum+Number(row.production||0),0);
 const productionRows=production.map(r=>`<tr><td>${escapeHtml(r.mill)}</td><td>${escapeHtml(r.count)}</td><td class="number">${num(r.production)}</td></tr>`).join('')||'<tr><td colspan="3" class="empty">No production saved for this date.</td></tr>';
 const rg1Rows=rg1.map(r=>`<tr><td>${escapeHtml(r.mill)}</td><td>${escapeHtml(r.count)}</td><td class="number">${num(r.opening_stock)}</td><td class="number">${num(r.production)}</td><td class="number">${num(r.despatch)}</td><td class="number">${num(r.closing_stock)}</td><td class="number">${num(r.physical)}</td><td class="number">${num(r.difference)}</td></tr>`).join('')||'<tr><td colspan="8" class="empty">No RG1 details saved for this date.</td></tr>';
 const wasteRows=waste?['ab_mill_prm','new_vvp','nn','svp'].map(section=>{const values=waste.values||{};const wasteTotal=Object.entries(values).filter(([key])=>key.startsWith(section+'|')&&key.endsWith('|waste')).reduce((n,[,v])=>n+Number(v||0),0);return `<tr><td>${section==='ab_mill_prm'?'AB MILL, PRM':section==='new_vvp'?'NEW VVP':section.toUpperCase()}</td><td class="number">${num(wasteTotal)}</td></tr>`;}).join(''):'<tr><td colspan="2" class="empty">No waste details saved for this date.</td></tr>';
 const vanRows=van?.rows?.map(r=>`<tr><td>${escapeHtml(r.vehicle)}</td><td class="number">${num(r.strength)}</td><td class="number">${num(r.cost_per_lab)}</td><td class="number">${num(r.amount)}</td><td class="number">${num(r.absent)}</td><td class="number">${num(r.km)}</td></tr>`).join('')||'<tr><td colspan="6" class="empty">No van report saved for this date.</td></tr>';
 const compressorValues=compressor?.values||{};const waterValues=water?.values||{};const strengthValues=strength?.values||{};
 const kv=(label,value)=>`<tr><th>${label}</th><td class="number">${value===undefined||value===''?'—':num(value)}</td></tr>`;
 return `<section class="mis-report"><div class="panel mis-report-toolbar"><div><h2>MIS REPORT AS ON ${escapeHtml(day)}</h2><p>Combined view of the saved MIS entries for the selected date.</p></div><label>Report date<input id="mis-report-date" type="date" value="${escapeHtml(day)}"></label></div><div class="mis-report-grid"><section class="panel"><div class="panel-heading"><div><h2>MILL / COUNT PRODUCTION</h2><p>Production entered in Unit wise production.</p></div></div><div class="table-wrap"><table><thead><tr><th>MILL</th><th>COUNT</th><th>PRDN</th></tr></thead><tbody>${productionRows}<tr class="grand-total"><th colspan="2">TOTAL</th><th class="number">${num(total(production))}</th></tr></tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>RG 1 PRODUCTION DETAILS</h2><p>Opening + production − despatch = closing stock.</p></div></div><div class="table-wrap"><table><thead><tr><th>MILL</th><th>COUNT</th><th>OP.STOCK</th><th>PRDN</th><th>DESPATCH</th><th>CL.STOCK</th><th>PHYSICAL</th><th>DIFF</th></tr></thead><tbody>${rg1Rows}</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>WASTE DETAILS</h2></div></div><div class="table-wrap"><table><thead><tr><th>SECTION</th><th>WASTE TOTAL</th></tr></thead><tbody>${wasteRows}</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>VAN REPORT</h2></div></div><div class="table-wrap"><table><thead><tr><th>VAN</th><th>STRENGTH</th><th>COST/LAB</th><th>AMOUNT</th><th>ABSENT</th><th>KM</th></tr></thead><tbody>${vanRows}</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>COMPRESSOR</h2></div></div><div class="table-wrap"><table><tbody>${kv('18.5 KW',compressorValues['18_5_kw'])}${kv('FS CURTS',compressorValues.fs_curts)}${kv('30 KW',compressorValues['30_kw'])}${kv('55 KW',compressorValues['55_kw'])}${kv('TOTAL',compressor?.total)}${kv('VORTEX COMP',compressorValues.vortex_comp)}</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>WATER STOCK</h2></div></div><div class="table-wrap"><table><tbody>${kv('TOTAL WATER OP.STOCK',waterValues.op_stock)}${kv('LORRY WATER',waterValues.lorry_water)}${kv('BORE SUPPLY',waterValues.bore_supply)}${kv('TOTAL',water?.total)}${kv('CONSUMP',waterValues.consump)}${kv('CLOSING STOCK',water?.closing_stock)}</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>STRENGTH REPORT</h2></div></div><div class="table-wrap"><table><tbody>${kv('SHIFT VALUES ENTERED',Object.keys(strengthValues).length)}</tbody></table></div></section></div></section>`;
}
function bind(){
 if(page==='mis_report'){
  const dateInput=$('#mis-report-date');
  if(dateInput)dateInput.onchange=()=>{misReportDate=dateInput.value;render();};
  return;
 }
 const exportButton=$('#export-stock-sheet');if(exportButton)exportButton.onclick=async()=>{
  exportButton.disabled=true;
  try{
   const sheet=$('.workbook-sheet');
   const sections=[];
   const tableRows=table=>{
    const grid=[];
    [...table.rows].forEach((row,r)=>{grid[r]??=[];let c=0;
     [...row.cells].forEach(cell=>{while(grid[r][c]!==undefined)c++;const value=cell.innerText.trim();
      for(let y=0;y<cell.rowSpan;y++){grid[r+y]??=[];for(let x=0;x<cell.colSpan;x++)grid[r+y][c+x]=(x===0&&y===0)?value:'';}
      c+=cell.colSpan;
     });
    });return grid.map(row=>Array.from(row,value=>value??''));
   };
   sections.push({title:'DAILY OPENING YARN STOCK',rows:tableRows(sheet.querySelector('.excel-table'))});
   sheet.querySelectorAll('.value-grid table').forEach((table,i)=>sections.push({title:`Yarn stock value summary ${i+1}`,rows:tableRows(table)}));
   sections.push({title:'Yarn stock value',rows:[[sheet.querySelector('.value-total strong').textContent.trim()]]});
   sections.push({title:'RAW MATERIAL STOCK',rows:tableRows(sheet.querySelector('.raw-excel'))});
   sections.push({title:'Raw material values and grand total',rows:[...sheet.querySelectorAll('.material-values>div')].map(row=>[...row.children].map(cell=>cell.innerText.trim()))});
   sections.push({title:'GODOWN STOCK',rows:tableRows(sheet.querySelector('.godown-table'))});
   const reportDate=data.as_of||selectedStockDate||localDate();
   const response=await fetch('/api/export/stock-sheet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:reportDate,sections})});
   if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'Unable to export the stock sheet. Please restart the app and try again.');}
   const url=URL.createObjectURL(await response.blob());const link=document.createElement('a');link.href=url;link.download=`daily-stock-sheet-${reportDate}.xlsx`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(error){showAlert(error.message);}finally{exportButton.disabled=false;}
 };
 const stockDate=$('#stock-date-filter');if(stockDate)stockDate.onchange=()=>load(stockDate.value);
 const sampleButton=$('#load-sample');if(sampleButton)sampleButton.onclick=async()=>{sampleButton.disabled=true;try{const response=await fetch('/api/sample-data',{method:'POST'});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to load sample data.');await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);}catch(error){showAlert(error.message);}finally{sampleButton.disabled=false;}};
 document.querySelectorAll('.edit-entry').forEach(button=>button.onclick=()=>openEdit(button.dataset.kind,button.dataset.id));
 document.querySelectorAll('.archive-entry').forEach(button=>button.onclick=async()=>{
  button.disabled=true;
  try{
   const response=await fetch(`/api/materials/${button.dataset.id}/archive`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({archived:button.dataset.archived!=='true'})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to update material.');
   await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);
  }catch(error){showAlert(error.message);}finally{button.disabled=false;}
 });
 document.querySelectorAll('.delete-entry').forEach(button=>button.onclick=async()=>{
  const row=button.closest('tr');
  const details=Array.from(row.cells).slice(0,-1).map(cell=>cell.textContent).join(' / ');
  if(!await showAlert(`Delete this entry?\n${details}\n\nThis cannot be undone. Stock balances will be recalculated.`, {confirm:true}))return;
  button.disabled=true;
  try{
   const response=await fetch(`/api/${button.dataset.kind}/${button.dataset.id}`,{method:'DELETE'});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Unable to delete entry.');
   await load();
   $('#toast').textContent=result.message;$('#toast').style.display='block';
   setTimeout(()=>$('#toast').style.display='none',3500);
  }catch(error){showAlert(error.message);}finally{button.disabled=false;}
 });
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{if(b.dataset.tab==='solar'||b.dataset.tab==='wind'){page=b.dataset.tab;render();return;}if(misPages.has(b.dataset.tab)){misTab=b.dataset.tab;page=misTab;tab=b.dataset.tab;}else tab=b.dataset.tab;render();});
 document.querySelectorAll('[data-report-filter]').forEach(group=>group.onchange=e=>{if(!e.target.matches('[data-date-filter]'))return;const key=group.dataset.reportFilter;reportFilters[key]=reportFilters[key]||{};reportFilters[key][e.target.dataset.dateFilter]=e.target.value;render();});
 document.querySelectorAll('.search').forEach(s=>s.oninput=()=>{const panel=s.closest('.panel');let shown=0;panel.querySelectorAll('tbody tr').forEach(r=>{r.hidden=!r.textContent.toLowerCase().includes(s.value.toLowerCase());if(!r.hidden)shown++;});const empty=panel.querySelector('.empty');empty.hidden=shown>0;if(!shown && panel.querySelector('tbody tr'))empty.innerHTML='<strong>No matching entries</strong><p>Try a different search.</p>';});
 const f=$('form');if(!f)return;
 if(f.dataset.kind==='purchase-batch'){bindPurchase(f);return;}
 if(f.dataset.kind==='production_mills'){bindSingle(f);return;}
 if(f.dataset.kind==='production_masters'){bindProductionCounts(f);return;}
 if(f.dataset.kind==='mis_production'){bindMisProductionRows(f);return;}
 if(f.dataset.kind==='rg1_production_details'){bindRg1ProductionRows(f);return;}
 if(f.dataset.kind==='waste_details'){bindSingle(f);return;}
 if(f.dataset.kind==='compressor_details'){bindCompressor(f);return;}
 if(f.dataset.kind==='strength_reports'){bindSingle(f);bindStrengthTabs(f);return;}
 if(f.dataset.kind==='van_reports'){bindSingle(f);return;}
 if(f.dataset.kind==='water_stock'){bindWaterStock(f);return;}
 if(f.dataset.kind==='water_consumption'){bindSingle(f);return;}
 if(f.dataset.kind==='genset_details'){bindSingle(f);return;}
 if(f.dataset.kind==='ro_water_consumption'){bindRoWaterConsumption(f);return;}
 if(f.dataset.kind==='raw_material_stock'){bindRawMaterialStock(f);return;}
 bindMulti(f);
}
function bindProductionMaster(f){
 const mill=f.elements.mill;
 const newMill=f.elements.new_mill;
 f.querySelector('#add-production-mill').onclick=()=>{
  const value=newMill.value.trim();
  if(!value){newMill.focus();return;}
  const exists=[...mill.options].some(option=>option.value.toLowerCase()===value.toLowerCase());
  if(!exists)mill.add(new Option(value,value));
  mill.value=[...mill.options].find(option=>option.value.toLowerCase()===value.toLowerCase()).value;
  newMill.value='';
 };
 f.onreset=()=>setTimeout(()=>{mill.value='';newMill.value='';},0);
 f.onsubmit=async e=>{
  e.preventDefault();
  if(!mill.value){f.querySelector('.error').textContent='Select or add a MILL first.';return;}
  const button=f.querySelector('[type=submit]');button.disabled=true;f.querySelector('.error').textContent='';
  try{
   const response=await fetch('/api/production_masters',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mill:mill.value,count:f.elements.count.value})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save production master.');
   await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);
  }catch(error){f.querySelector('.error').textContent=error.message;}finally{button.disabled=false;}
 };
}
function bindProductionCounts(f){
 const rows=f.querySelector('#production-count-rows');
 const mills=[...f.querySelectorAll('select[name="mill"]')][0]?.innerHTML||'';
 const addRow=()=>{
  const row=document.createElement('div');row.className='production-count-row';
  row.innerHTML=`<div class="purchase-row-heading"><strong>COUNT</strong><button type="button" class="button remove-count-row">${svgIcon('trash-2')} Remove row</button></div><div class="form-grid"><label>MILL<b>*</b><select name="mill" required>${mills}</select></label><label>COUNT<b>*</b><input name="count" type="text" placeholder="e.g. 56S PC" required></label></div>`;
  rows.append(row);renumber();
  row.querySelector('.remove-count-row').onclick=()=>{if(rows.children.length>1){row.remove();renumber();}};
 };
 const renumber=()=>{[...rows.children].forEach((row,index)=>row.querySelector('strong').textContent=`COUNT ${index+1}`);};
 f.querySelector('#add-count-row').onclick=addRow;
 f.querySelector('#clear-count-rows').onclick=()=>{rows.innerHTML='';addRow();};
 f.onsubmit=async e=>{
  e.preventDefault();
  const entries=[...rows.children].map(row=>({mill:row.querySelector('[name="mill"]').value,count:row.querySelector('[name="count"]').value}));
  if(entries.some(entry=>!entry.mill||!entry.count.trim())){f.querySelector('.error').textContent='Select a MILL and enter a COUNT for every row.';return;}
  const button=f.querySelector('[type=submit]');button.disabled=true;f.querySelector('.error').textContent='';
  try{
   const response=await fetch('/api/production_masters/batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:entries})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save counts.');
   await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);
  }catch(error){f.querySelector('.error').textContent=error.message;}finally{button.disabled=false;}
 };
 f.querySelector('#add-count-row').onclick=addRow;
 renumber();
}
function bindMisProductionRows(f){
 const rows=f.querySelector('#mis-production-rows');
 const date=f.elements.shared_date;
 const mills=[...new Set([...data.production_mills.map(r=>r.mill),...data.production_masters.map(r=>r.mill)])].sort((a,b)=>a.localeCompare(b));
 const millOptions=option('','Select MILL')+mills.map(m=>option(m)).join('');
 const addRow=()=>{
  const row=document.createElement('div');row.className='mis-production-row';
  row.innerHTML=`<div class="purchase-row-heading"><strong></strong><button type="button" class="button remove-mis-row">${svgIcon('trash-2')} Remove row</button></div><div class="form-grid"><label>MILL<b>*</b><select name="mill" required>${millOptions}</select></label><label>COUNT<b>*</b><select name="count" required disabled><option value="">Select MILL first</option></select></label>${numeric('PRODUCTION','production','0','','0.01','0')}</div>`;
  rows.append(row);
  const mill=row.querySelector('[name="mill"]'),count=row.querySelector('[name="count"]');
  mill.onchange=()=>{const values=[...new Set(data.production_masters.filter(item=>item.mill.toLowerCase()===mill.value.toLowerCase()).map(item=>item.count))];count.innerHTML=option('','Select COUNT')+values.map(value=>option(value)).join('');count.disabled=!values.length;};
  row.querySelector('.remove-mis-row').onclick=()=>{if(rows.children.length>1){row.remove();renumber();}};
  renumber();
 };
 const renumber=()=>[...rows.children].forEach((row,index)=>row.querySelector('strong').textContent=`Row ${index+1}`);
 f.querySelector('#add-mis-row').onclick=addRow;
 f.querySelector('#clear-mis-rows').onclick=()=>{rows.innerHTML='';addRow();};
 f.onsubmit=async e=>{
  e.preventDefault();
  const entries=[...rows.children].map(row=>({date:date.value,mill:row.querySelector('[name="mill"]').value,count:row.querySelector('[name="count"]').value,production:row.querySelector('[name="production"]').value}));
  if(!date.value||entries.some(entry=>!entry.mill||!entry.count||!entry.production.trim())){f.querySelector('.error').textContent='Enter a common DATE and complete every row.';return;}
  const button=f.querySelector('[type=submit]');button.disabled=true;f.querySelector('.error').textContent='';
  try{const response=await fetch('/api/mis_production/batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:entries})});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save unit wise production.');await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);}catch(error){f.querySelector('.error').textContent=error.message;}finally{button.disabled=false;}
 };
 addRow();
}
function bindRg1ProductionRows(f){
 const rows=f.querySelector('#rg1-production-rows');
 const date=f.elements.shared_date;
 const mills=[...new Set([...data.production_mills.map(r=>r.mill),...data.production_masters.map(r=>r.mill)])].sort((a,b)=>a.localeCompare(b));
 const millOptions=option('','Select MILL')+mills.map(m=>option(m)).join('');
 const update=row=>{
  const mill=row.querySelector('[name="mill"]').value;
  const count=row.querySelector('[name="count"]').value;
  const production=data.mis_production.filter(entry=>entry.date===date.value&&entry.mill.toLowerCase()===mill.toLowerCase()&&entry.count.toLowerCase()===count.toLowerCase()).reduce((sum,entry)=>sum+Number(entry.production||0),0);
  const opening=Number(row.querySelector('[name="opening_stock"]').value||0);
  const despatch=Number(row.querySelector('[name="despatch"]').value||0);
  const physical=Number(row.querySelector('[name="physical"]').value||0);
  row.querySelector('[name="production"]').value=mill&&count?production:'';
  row.querySelector('[name="closing_stock"]').value=mill&&count?opening+production-despatch:'';
  row.querySelector('[name="difference"]').value=mill&&count?physical-(opening+production-despatch):'';
 };
 const renumber=()=>[...rows.children].forEach((row,index)=>row.querySelector('strong').textContent=`Row ${index+1}`);
 const addRow=()=>{
  const row=document.createElement('div');row.className='rg1-production-row';
  row.innerHTML=`<div class="purchase-row-heading"><strong></strong><button type="button" class="button remove-rg1-row">${svgIcon('trash-2')} Remove row</button></div><div class="form-grid rg1-fields"><label>MILL<b>*</b><select name="mill" required>${millOptions}</select></label><label>COUNT<b>*</b><select name="count" required disabled><option value="">Select MILL first</option></select></label>${numeric('OP.STOCK','opening_stock','0','','0.01','0')}${numeric('PRDN','production','0','','0.01','0').replace(' required',' readonly')}${numeric('DESPATCH','despatch','0','','0.01','0')}${numeric('CL.STOCK','closing_stock','0','','0.01','0').replace(' required',' readonly')}${numeric('PHYSICAL','physical','0','','0.01','0')}${numeric('DIFF','difference','0','','0.01').replace(' required',' readonly')}</div>`;
  rows.append(row);
  const mill=row.querySelector('[name="mill"]'),count=row.querySelector('[name="count"]');
  mill.onchange=()=>{const values=[...new Set(data.production_masters.filter(item=>item.mill.toLowerCase()===mill.value.toLowerCase()).map(item=>item.count))];count.innerHTML=option('','Select COUNT')+values.map(value=>option(value)).join('');count.disabled=!values.length;update(row);};
  row.addEventListener('input',()=>update(row));
  row.querySelector('.remove-rg1-row').onclick=()=>{if(rows.children.length>1){row.remove();renumber();}};
  renumber();update(row);
 };
 f.querySelector('#add-rg1-row').onclick=addRow;
 f.querySelector('#clear-rg1-rows').onclick=()=>{rows.innerHTML='';addRow();};
 date.onchange=()=>rows.querySelectorAll('.rg1-production-row').forEach(update);
 f.onsubmit=async e=>{
  e.preventDefault();
  const entries=[...rows.children].map(row=>({date:date.value,mill:row.querySelector('[name="mill"]').value,count:row.querySelector('[name="count"]').value,opening_stock:row.querySelector('[name="opening_stock"]').value,despatch:row.querySelector('[name="despatch"]').value,physical:row.querySelector('[name="physical"]').value}));
  if(!date.value||entries.some(entry=>!entry.mill||!entry.count||!entry.opening_stock.trim()||!entry.despatch.trim()||!entry.physical.trim())){f.querySelector('.error').textContent='Enter a date and complete every RG 1 row.';return;}
  const button=f.querySelector('[type=submit]');button.disabled=true;f.querySelector('.error').textContent='';
  try{const response=await fetch('/api/rg1_production_details/batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:entries})});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save RG 1 production details.');await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);}catch(error){f.querySelector('.error').textContent=error.message;}finally{button.disabled=false;}
 };
 addRow();
}
function bindSingle(f){
 const calculate=()=>calculateRow(f);
 const names=f.elements;
 if(names.material_name)names.material_name.onchange=()=>{const brands=[...new Set(data.materials.filter(m=>!m.archived&&m.name===names.material_name.value).map(m=>m.brand))];names.material_brand.innerHTML=option('','Select brand')+brands.map(n=>option(n)).join('');names.material_id.innerHTML=option('','Select variety');calculate();};
 if(names.material_brand)names.material_brand.onchange=()=>{names.material_id.innerHTML=option('','Select variety')+data.materials.filter(m=>!m.archived&&m.name===names.material_name.value&&m.brand===names.material_brand.value).map(m=>option(m.id,m.variety)).join('');calculate();};
 f.addEventListener('input',calculate);f.addEventListener('change',calculate);
 f.onreset=()=>setTimeout(()=>{if(names.opening_stock)delete names.opening_stock.dataset.selection;if(names.material_brand){names.material_brand.innerHTML=option('','Select brand');names.material_id.innerHTML=option('','Select variety');}calculate();},0);
 f.onsubmit=async e=>{e.preventDefault();const button=f.querySelector('[type=submit]');button.disabled=true;f.querySelector('.error').textContent='';try{const response=await fetch(`/api/${f.dataset.kind}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save entry.');await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);}catch(err){f.querySelector('.error').textContent=err.message;}finally{button.disabled=false;}};
 calculate();
}
function calculateRow(f){if(!f)return;const values=Object.fromEntries(new FormData(f));
 if(f.dataset.kind==='raw'){
  const m=data.materials.find(m=>String(m.id)===values.material_id);
  f.elements.price.value=m?m.price:'';
  if(values.type==='purchase')f.elements.average_weight.value=m?(m.average_weight??0):'';
  const totals={opening:0,purchase:0,consumption:0};
  for(const entry of data.raw){
   if(String(entry.material_id)!==values.material_id || entry.date>values.date)continue;
   if(entry.date<values.date){
    totals.opening+=Number(entry.nos)*(entry.type==='consumption'?-1:1);
   }else{
    totals[entry.type]+=Number(entry.nos);
   }
  }
  if(values.type==='consumption'){
   f.elements.daily_opening.value=m?totals.opening:'';
   f.elements.purchase_stock.value=m?totals.purchase:'';
  }
  const balance=totals.opening+totals.purchase-totals.consumption;
  f.querySelector('[data-output="raw-available"]').textContent=m?`On ${values.date}: ${fmt(totals.opening)} opening + ${fmt(totals.purchase)} purchased - ${fmt(totals.consumption)} consumed = ${fmt(balance)} nos available`:'Select a material to view available stock.';
  f.querySelector('[data-output="raw-total"]').textContent=!m?'—':values.type==='consumption'?`${fmt(balance-Number(values.nos||0))} nos after this entry`:`Average weight: ${fmt(m.average_weight)}`;
 }
 if(f.dataset.kind==='products')f.querySelector('[data-output="bag-weight"]').textContent=`${fmt(Number(values.cones_per_bag||0)*Number(values.cone_weight||0))} kg`;
 if(f.dataset.kind==='van_reports'){
  for(const key of ['strength','amount','absent','km']){
   const total=[1,2,3,4,5].reduce((sum,i)=>sum+Number(values[`m${i}_${key}`]||0),0);
   f.querySelector(`[data-van-total="${key}"]`).textContent=fmt(total);
  }
 }
 if(['production','movements'].includes(f.dataset.kind)){
  const p=data.products.find(p=>String(p.id)===values.product_id);
  const total=p?Number(values.bags||0)+Number(values.cones||0)/p.cones_per_bag:0;
  const packing=f.querySelector('[data-output="packing"]');
  if(f.dataset.kind==='production'){
   f.elements.total_bags.value=p?Number(total.toFixed(6)):'';
   packing.textContent=p?`(${fmt(values.cones)} cones / ${fmt(p.cones_per_bag)} cones per bag) + ${fmt(values.bags)} bags`:'Select a product to calculate the total.';
  }else{
   f.querySelector('[data-output="equivalent"]').textContent=`${fmt(total)} bags`;
   const available=data.product_stock.find(s=>s.id===p?.id&&s.location===values.from_unit);
   packing.textContent=p?`${p.cones_per_bag} cones / bag | ${fmt(p.cone_weight*p.cones_per_bag)} kg / bag | Available: ${fmt(available?.equivalent||0)} bags`:'Select a product to calculate the total.';
  }
 }
}

async function load(asOf=selectedStockDate){selectedStockDate=asOf||'';const query=selectedStockDate?`?date=${encodeURIComponent(selectedStockDate)}`:'';const response=await fetch('/api/data'+query);if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'Cannot load stock. Check the database connection and refresh.');}data=await response.json();render();}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{if(b.dataset.page==='mis'){page=misTab;tab=misTab;}else{page=b.dataset.page;tab=page==='overview'?'stock-sheet':page==='production_masters'?'mill':'master';}if(page==='rpt')window.rptFile='';if(data||page==='rpt'||page==='wind-config')render();});
window.addEventListener('hashchange',()=>{if(rptViews.has(location.hash.slice(1))){page='rpt';render();}});
// Remove the old date badge if the running server still has a cached template.
$('#today')?.remove();
load(localDate()).catch(err=>{$('#content').innerHTML=`<div class="panel reference">${escapeHtml(err.message)} <button class="button" onclick="location.reload()">Retry</button></div>`;});

function purchaseForm(){
 return `<div class="panel"><div class="panel-heading"><div><h2>Record purchases</h2><p>Add material rows and save all purchases together.</p></div></div><form data-kind="purchase-batch"><div class="form-body"><div style="max-width:230px">${input('Entry date','date','date','',localDate())}</div><div id="purchase-rows"></div><button type="button" class="button" id="add-purchase">+ Add row</button><p class="error" role="alert"></p></div><div class="form-actions"><span>Up to 100 rows per save</span><div><button type="reset" class="button">${svgIcon('rotate-ccw')} Clear form</button><button type="submit" class="button primary">${svgIcon('save')} Save all entries</button></div></div></form></div>`;
}
function bindPurchase(f){
 const container=f.querySelector('#purchase-rows');
 function update(row){
  const field=n=>row.querySelector(`[name="${n}"]`);
  const material=data.materials.find(m=>String(m.id)===field('material_id').value);
  field('price').value=material?material.price:'';
  field('average_weight').value=material?(material.average_weight??0):'';
  const balance=data.raw.filter(r=>r.material_id===material?.id&&r.date<=f.elements.date.value).reduce((n,r)=>n+r.nos*(r.type==='consumption'?-1:1),0);
  row.querySelector('.hint').textContent=material?`Available stock: ${fmt(balance)} nos`:'Select a material to view available stock.';
 }
 function renumber(){container.querySelectorAll('.purchase-row').forEach((r,i)=>{r.querySelector('strong').textContent=`Row ${i+1}`;r.querySelector('.remove-row').disabled=container.children.length===1;});f.querySelector('#add-purchase').disabled=container.children.length>=100;}
 function add(){
  const row=document.createElement('div');row.className='purchase-row';
  row.innerHTML=`<div class="purchase-row-heading"><strong></strong><button type="button" class="button remove-row">${svgIcon('trash-2')} Remove row</button></div><div class="form-grid">${materialFields()+input('Average price / kg','price','number','','','readonly')+numeric('No. of bales','nos','0','','1','1')+input('Average weight','average_weight','number','','','readonly')}</div><p class="hint"></p>`;
  container.append(row);
  const field=n=>row.querySelector(`[name="${n}"]`);
  field('material_name').onchange=()=>{field('material_brand').innerHTML=option('','Select brand')+[...new Set(data.materials.filter(m=>!m.archived&&m.name===field('material_name').value).map(m=>m.brand))].map(n=>option(n)).join('');field('material_id').innerHTML=option('','Select variety');update(row);};
  field('material_brand').onchange=()=>{field('material_id').innerHTML=option('','Select variety')+data.materials.filter(m=>!m.archived&&m.name===field('material_name').value&&m.brand===field('material_brand').value).map(m=>option(m.id,m.variety)).join('');update(row);};
  row.addEventListener('input',()=>update(row));row.addEventListener('change',()=>update(row));
  row.querySelector('.remove-row').onclick=()=>{row.remove();renumber();};update(row);renumber();
 }
 f.querySelector('#add-purchase').onclick=add;
 f.elements.date.onchange=()=>container.querySelectorAll('.purchase-row').forEach(update);
 f.onreset=()=>setTimeout(()=>{container.innerHTML='';add();},0);
 f.onsubmit=async e=>{
  e.preventDefault();
  const payload={date:f.elements.date.value,rows:[...container.children].map(row=>({material_id:row.querySelector('[name="material_id"]').value,nos:row.querySelector('[name="nos"]').value}))};
  const buttons=[...f.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);f.querySelector('.error').textContent='';
  try{
   const response=await fetch('/api/purchases/batch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save purchases.');
   await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);
  }catch(error){f.querySelector('.error').textContent=error.message;}
  finally{buttons.forEach(b=>b.disabled=false);renumber();}
 };
 add();
}

function bindMulti(first){
 const panel=first.closest('.panel');
 const template=first.cloneNode(true);
 const rows=document.createElement('div');rows.className='batch-forms';first.replaceWith(rows);
 const sharedDate=template.dataset.kind==='production'||(template.dataset.kind==='raw'&&template.querySelector('[name="type"]')?.value==='consumption');
 let sharedDateInput=null;
 if(sharedDate){
  const dateField=template.querySelector('[name="date"]');
  const dateLabel=dateField.closest('label');
  const dateValue=dateField.value||localDate();
  dateLabel.outerHTML=`<input type="hidden" name="date" value="${escapeHtml(dateValue)}">`;
  const holder=document.createElement('div');
  holder.className='form-body';
  holder.innerHTML=`<div style="max-width:230px">${input('Entry date','shared_date','date','',dateValue)}</div>`;
  rows.before(holder);
  sharedDateInput=holder.querySelector('[name="shared_date"]');
  sharedDateInput.onchange=()=>rows.querySelectorAll('form').forEach(f=>{f.elements.date.value=sharedDateInput.value;calculateRow(f);});
 }
 const controls=document.createElement('div');controls.className='form-actions';
 controls.innerHTML=`<button type="button" class="button add-batch">+ Add row</button><div><button type="button" class="button clear-batch">${svgIcon('rotate-ccw')} Clear all</button><button type="button" class="button primary save-batch">${svgIcon('save')} Save all entries</button></div>`;
 const error=document.createElement('p');error.className='error batch-error';error.setAttribute('role','alert');
 panel.append(error,controls);
 function renumber(){[...rows.children].forEach((f,i)=>{f.querySelector('.row-number').textContent=`Row ${i+1}`;f.querySelector('.remove-batch').disabled=rows.children.length===1;});controls.querySelector('.add-batch').disabled=rows.children.length>=100;}
 function add(){
  const f=template.cloneNode(true);
  f.querySelectorAll('[id]').forEach(e=>{e.dataset.output=e.id;e.removeAttribute('id');});
  f.querySelector('.form-actions').remove();
  const heading=document.createElement('div');heading.className='purchase-row-heading';
  heading.innerHTML=`<strong class="row-number"></strong><button type="button" class="button remove-batch">${svgIcon('trash-2')} Remove row</button>`;
  f.prepend(heading);rows.append(f);bindSingle(f);
  if(sharedDate){f.elements.date.value=sharedDateInput.value;calculateRow(f);}
  f.onsubmit=e=>{e.preventDefault();controls.querySelector('.save-batch').click();};
  heading.querySelector('button').onclick=()=>{f.remove();renumber();};renumber();
 }
 controls.querySelector('.add-batch').onclick=add;
 controls.querySelector('.clear-batch').onclick=()=>{rows.innerHTML='';error.textContent='';add();};
 controls.querySelector('.save-batch').onclick=async()=>{
  if(sharedDateInput&&!sharedDateInput.reportValidity())return;
  const forms=[...rows.children];
  for(const f of forms)if(!f.reportValidity())return;
  const payload={rows:forms.map(f=>Object.fromEntries(new FormData(f)))};
  const buttons=[...panel.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);error.textContent='';
  try{
   const response=await fetch(`/api/${template.dataset.kind}/batch`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save entries.');
   await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);
  }catch(e){error.textContent=e.message;}
  finally{buttons.forEach(b=>b.disabled=false);renumber();}
 };
 add();
}

function materialDirectory(){return table('Material directory','Your raw materials, ready for the next entry.',['Material name','Brand','Variety','Average price / kg','Average weight','Status'],data.materials.map(m=>[m.name,m.brand,m.variety,`₹ ${fmt(m.price)}`,fmt(m.average_weight),m.archived?'Archived':'Active']),'Create your first raw material','','materials',data.materials);}
function productDirectory(){return table('Product directory','Packing specifications for production and godown stock transfers.',['Product / Count','Variety','Unit','Lot','Cones / bag','Cone kg','Net bag kg','Price / kg'],data.products.map(p=>[`${p.name} / ${p.count}`,p.variety,p.unit,p.lot,p.cones_per_bag,fmt(p.cone_weight),fmt(p.cones_per_bag*p.cone_weight),`₹ ${fmt(p.price)}`]),'Create your first product','','products',data.products);}
function productionMasterDirectory(){return table('Production master directory','Saved mill and count combinations.',['Mill','Count'],data.production_masters.map(r=>[r.mill,r.count]),'Create your first production master','','production_masters',data.production_masters);}
function productionMillForm(){return form('Add MILL','Save a production mill first. It will then be available in the COUNT dropdown.','production_mills',input('MILL','mill','text','e.g. A Mill'));}
function productionCountForm(){
 const mills=[...new Set([...data.production_mills.map(r=>r.mill),...data.production_masters.map(r=>r.mill)])].sort((a,b)=>a.localeCompare(b));
 const millOptions=option('','Select MILL')+mills.map(m=>option(m)).join('');
 return `<div class="panel"><div class="panel-heading"><div><h2>Add COUNT</h2><p>Select a saved MILL, then enter a COUNT for that mill.</p></div><span class="tag">MASTER DATA</span></div><form data-kind="production_masters"><div class="form-body"><div id="production-count-rows"><div class="production-count-row"><div class="purchase-row-heading"><strong>COUNT 1</strong></div><div class="form-grid"><label>MILL<b>*</b><select name="mill" required>${millOptions}</select></label><label>COUNT<b>*</b><input name="count" type="text" placeholder="e.g. 56S PC" required></label></div></div></div><p class="error" role="alert"></p></div><div class="form-actions"><div><button type="button" class="button" id="add-count-row">+ Add row</button><button type="button" class="button" id="clear-count-rows">${svgIcon('rotate-ccw')} Clear all</button></div><button type="submit" class="button primary">${svgIcon('save')} Save all COUNTs</button></div></form></div>`;
}
function misProductionForm(){
 return `<div class="panel"><div class="panel-heading"><div><h2>Unit wise production</h2><p>Use one common DATE, then enter production for multiple MILL and COUNT rows.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="mis_production"><div class="form-body"><div style="max-width:230px">${input('DATE','shared_date','date','',localDate())}</div><div id="mis-production-rows"></div><p class="error" role="alert"></p></div><div class="form-actions"><div><button type="button" class="button" id="add-mis-row">+ Add row</button><button type="button" class="button" id="clear-mis-rows">${svgIcon('rotate-ccw')} Clear all</button></div><button type="submit" class="button primary">${svgIcon('save')} Save all rows</button></div></form></div>`;
}
function rg1ProductionForm(){
 return `<div class="panel"><div class="panel-heading"><div><h2>RG 1 Production Detail</h2><p>Production is filled from Unit wise production. Closing stock = opening stock + production - despatch; difference = physical - closing stock.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="rg1_production_details"><div class="form-body"><div style="max-width:230px">${input('DATE','shared_date','date','',localDate())}</div><div id="rg1-production-rows"></div><p class="error" role="alert"></p></div><div class="form-actions"><div><button type="button" class="button" id="add-rg1-row">+ Add row</button><button type="button" class="button" id="clear-rg1-rows">${svgIcon('rotate-ccw')} Clear all</button></div><button type="submit" class="button primary">${svgIcon('save')} Save all rows</button></div></form></div>`;
}
function rg1ProductionTable(){
  const allEntries=data.rg1_production_details.slice().reverse();
  const visible=filteredReportEntries('rg1_production_details',allEntries);
  const entries=visible.map(({entry})=>entry);
  const filters=reportFilters.rg1_production_details||{};
 const heads=['DATE','MILL','COUNT','OP.STOCK','PRDN','DESPATCH','CL.STOCK','PHYSICAL','DIFF'];
 const totals=['TOTAL','',...['opening_stock','production','despatch','closing_stock','physical','difference'].map(field=>fmt(entries.reduce((sum,row)=>sum+Number(row[field]||0),0)))];
 const body=entries.map(entry=>`<tr>${[entry.date||'',entry.mill,entry.count,fmt(entry.opening_stock),fmt(entry.production),fmt(entry.despatch),fmt(entry.closing_stock),fmt(entry.physical),fmt(entry.difference)].map(value=>`<td>${escapeHtml(value)}</td>`).join('')}<td><button class="button edit-entry" data-kind="rg1_production_details" data-id="${entry.id}">Edit</button> <button class="button delete-entry" data-kind="rg1_production_details" data-id="${entry.id}">${svgIcon('trash-2')} Delete</button></td></tr>`).join('');
  return `<div class="panel"><div class="panel-heading"><div><h2>RG 1 production detail register <span class="pill">${entries.length}</span></h2><p>Saved RG 1 production detail rows.</p></div><div class="table-controls" data-report-filter="rg1_production_details"><input class="search" aria-label="Search RG 1 production detail register" placeholder="Search rg 1 production detail register…"><label>From<input type="date" data-date-filter="from" value="${escapeHtml(filters.from||'')}"></label><label>To<input type="date" data-date-filter="to" value="${escapeHtml(filters.to||'')}"></label></div></div><div class="table-wrap"><table><thead><tr>${[...heads,'Action'].map(head=>`<th>${head}</th>`).join('')}</tr></thead><tbody>${body}<tr><th colspan="3">${totals[0]}</th>${totals.slice(2).map(value=>`<th>${value}</th>`).join('')}<th></th></tr></tbody></table><div class="empty" ${entries.length?'hidden':''}><strong>No RG 1 production details recorded</strong><p>${filters.from||filters.to?'Try a different date range.':'Your saved entries will appear here.'}</p></div></div><div class="table-bottom">${entries.length} record${entries.length===1?'':'s'} · All entries saved locally</div></div>`;
}
function wasteDetailsTable(){
  const allEntries=data.waste_details.slice().reverse();
  const visible=filteredReportEntries('waste_details',allEntries);
  const entries=visible.map(({entry})=>entry);
  const filters=reportFilters.waste_details||{};
  const order=['ab_mill_prm','new_vvp','nn','svp'];
  const labels={ab_mill_prm:'AB MILL, PRM',new_vvp:'NEW VVP',nn:'NN',svp:'SVP'};
  const rows=[];
  entries.forEach(entry=>{
    const grouped=new Map();
    Object.entries(entry.values||{}).forEach(([key,value])=>{
      const [section,column,type]=key.split('|');
      if(!grouped.has(section))grouped.set(section,new Map());
      if(!grouped.get(section).has(column))grouped.get(section).set(column,{});
      grouped.get(section).get(column)[type]=value;
    });
    order.forEach(section=>[...(grouped.get(section)||new Map())].forEach(([column,values])=>rows.push(`<tr><td>${escapeHtml(entry.date||'')}</td><td>${labels[section]}</td><td>${escapeHtml(column)}</td><td class="number">${escapeHtml(values.waste??'')}</td><td class="number">${escapeHtml(values.percent??'')}</td><td><button class="button edit-entry" data-kind="waste_details" data-id="${entry.id}">Edit</button> <button class="button delete-entry" data-kind="waste_details" data-id="${entry.id}">${svgIcon('trash-2')} Delete</button></td></tr>`)));
  });
  return `<div class="panel"><div class="panel-heading"><div><h2>Waste details register <span class="pill">${entries.length}</span></h2><p>Saved waste values by date, section, and field.</p></div><div class="table-controls" data-report-filter="waste_details"><input class="search" aria-label="Search waste details register" placeholder="Search waste details register…"><label>From<input type="date" data-date-filter="from" value="${escapeHtml(filters.from||'')}"></label><label>To<input type="date" data-date-filter="to" value="${escapeHtml(filters.to||'')}"></label></div></div><div class="table-wrap"><table><thead><tr><th>DATE</th><th>SECTION</th><th>FIELD</th><th>WASTE</th><th>%</th><th>Action</th></tr></thead><tbody>${rows.join('')}</tbody></table><div class="empty" ${entries.length?'hidden':''}><strong>No waste details recorded</strong><p>${filters.from||filters.to?'Try a different date range.':'Your saved entries will appear here.'}</p></div></div><div class="table-bottom">${entries.length} record${entries.length===1?'':'s'} · All entries saved locally</div></div>`;
}
function compressorDetailsTable(){
  const allEntries=data.compressor_details.slice().reverse();
  const visible=filteredReportEntries('compressor_details',allEntries);
  const entries=visible.map(({entry})=>entry);
  const filters=reportFilters.compressor_details||{};
  const items=[['18_5_kw','18.5 KW'],['fs_curts','FS CURTS'],['30_kw','30 KW'],['55_kw','55 KW'],['total','TOTAL'],['vortex_comp','VORTEX COMP']];
  const body=entries.map(entry=>items.map(([key,label])=>`<tr><td>${escapeHtml(entry.date||'')}</td><td>${label}</td><td class="number">${escapeHtml(key==='total'?fmt(entry.total):fmt(entry.values?.[key]))}</td><td><button class="button edit-entry" data-kind="compressor_details" data-id="${entry.id}">Edit</button> <button class="button delete-entry" data-kind="compressor_details" data-id="${entry.id}">${svgIcon('trash-2')} Delete</button></td></tr>`).join('')).join('');
  return `<div class="panel"><div class="panel-heading"><div><h2>Compressor register <span class="pill">${entries.length}</span></h2><p>Saved compressor values by date and item.</p></div><div class="table-controls" data-report-filter="compressor_details"><input class="search" aria-label="Search compressor register" placeholder="Search compressor register…"><label>From<input type="date" data-date-filter="from" value="${escapeHtml(filters.from||'')}"></label><label>To<input type="date" data-date-filter="to" value="${escapeHtml(filters.to||'')}"></label></div></div><div class="table-wrap"><table><thead><tr><th>DATE</th><th>COMPRESSOR</th><th>VALUE</th><th>Action</th></tr></thead><tbody>${body}</tbody></table><div class="empty" ${entries.length?'hidden':''}><strong>No compressor details recorded</strong><p>${filters.from||filters.to?'Try a different date range.':'Your saved entries will appear here.'}</p></div></div><div class="table-bottom">${entries.length} record${entries.length===1?'':'s'} · All entries saved locally</div></div>`;
}
function waterStockTable(){
  const allEntries=data.water_stock.slice().reverse();
  const visible=filteredReportEntries('water_stock',allEntries);
  const entries=visible.map(({entry})=>entry);
  const filters=reportFilters.water_stock||{};
  const items=[['op_stock','OPENING STOCK'],['lorry_water','LORRY WATER'],['bore_supply','BORE SUPPLY'],['total','TOTAL'],['consump','CONSUMPTION'],['closing_stock','CLOSING STOCK']];
  const body=entries.map(entry=>items.map(([key,label])=>{const value=key==='total'?entry.total:key==='closing_stock'?(entry.closing_stock??Number(entry.total||0)-Number(entry.values?.consump||0)):entry.values?.[key];return `<tr><td>${escapeHtml(entry.date||'')}</td><td>${label}</td><td class="number">${escapeHtml(fmt(value))}</td><td><button class="button edit-entry" data-kind="water_stock" data-id="${entry.id}">Edit</button> <button class="button delete-entry" data-kind="water_stock" data-id="${entry.id}">${svgIcon('trash-2')} Delete</button></td></tr>`;}).join('')).join('');
  return `<div class="panel"><div class="panel-heading"><div><h2>Water stock register <span class="pill">${entries.length}</span></h2><p>Saved water stock values by date and item.</p></div><div class="table-controls" data-report-filter="water_stock"><input class="search" aria-label="Search water stock register" placeholder="Search water stock register…"><label>From<input type="date" data-date-filter="from" value="${escapeHtml(filters.from||'')}"></label><label>To<input type="date" data-date-filter="to" value="${escapeHtml(filters.to||'')}"></label></div></div><div class="table-wrap"><table><thead><tr><th>DATE</th><th>WATER STOCK ITEM</th><th>VALUE</th><th>Action</th></tr></thead><tbody>${body}</tbody></table><div class="empty" ${entries.length?'hidden':''}><strong>No water stock recorded</strong><p>${filters.from||filters.to?'Try a different date range.':'Your saved entries will appear here.'}</p></div></div><div class="table-bottom">${entries.length} record${entries.length===1?'':'s'} · All entries saved locally</div></div>`;
}
function wasteDetailsForm(){
 const top=['FS','SWEEP','LF','COT.DROP','SAND','SLIVER','ROV','BONDAS','BLWR','HW'];
 const svp=['FS','CUTTER','SOFT','HW','SLIVER'];
 const cell=(section,column,type)=>`<td><input name="value|${section}|${column}|${type}" type="number" min="0" max="10000000000" step="0.01"></td>`;
 const pair=(label,section,columns)=>`<tr><th rowspan="2" class="waste-group">${label}</th><th>WASTE</th>${columns.map(c=>cell(section,c,'waste')).join('')}</tr><tr><th>%</th>${columns.map(c=>cell(section,c,'percent')).join('')}</tr>`;
 const table=`<div class="waste-sheet-wrap"><table class="waste-sheet"><thead><tr><th colspan="12">WASTE DETAILS</th></tr><tr><th></th><th></th>${top.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${pair('AB MILL,PRM','ab_mill_prm',top)}<tr class="waste-gap"><td colspan="12"></td></tr>${pair('NEW VVP','new_vvp',top)}<tr class="waste-gap"><td colspan="12"></td></tr>${pair('NN','nn',top)}<tr class="waste-gap"><td colspan="12"></td></tr><tr><th colspan="2"></th>${svp.map(c=>`<th>${c}</th>`).join('')}</tr>${pair('SVP','svp',svp)}</tbody></table></div>`;
 return `<div class="panel"><div class="panel-heading"><div><h2>WASTE DETAILS</h2><p>Enter waste quantities and percentages for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="waste_details"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div>${table}<p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save waste details</button></div></form></div>`;
}
function compressorDetailsForm(){
 const rows=[['18.5 KW','18_5_kw'],['FS CURTS','fs_curts'],['30 KW','30_kw'],['55 KW','55_kw'],['TOTAL','total'],['VORTEX COMP','vortex_comp']];
 return `<div class="panel"><div class="panel-heading"><div><h2>COMPRESSOR</h2><p>Enter compressor details and save the current values.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="compressor_details"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="compressor-sheet"><table><thead><tr><th>COMPRESSOR</th><th>VALUE</th></tr></thead><tbody>${rows.map(([label,key])=>`<tr><th>${label}</th><td><input name="value|${key}" type="number" min="0" max="10000000000" step="0.01" ${key==='total'?'readonly':''}></td></tr>`).join('')}</tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save compressor details</button></div></form></div>`;
}
function strengthReportForm(){
 const n=(key,readonly=false)=>`<input name="value|${key}" type="number" min="0" max="10000000000" step="0.01" ${readonly?'readonly':''}>`;
 const shifts=['1ST','2ND','3RD','TOTAL'];
 const strengthCols=['SPG','BS','AC','TRG','CIVIL','CUTROLL','SWEEP','8 HRS OT','4 HRS OT','TOTAL'];
 const shiftRows=shifts.map((shift,i)=>`<tr><th>${shift}</th>${strengthCols.map((col,j)=>`<td>${n(`shift_${i}_${j}`,shift==='TOTAL'||j===strengthCols.length-1)}</td>`).join('')}</tr>`).join('');
 return `<div class="panel"><div class="panel-heading"><div><h2>SHIFT STRENGTH</h2><p>Enter shift strength values for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="strength_reports" data-strength-section="shift"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="table-wrap"><table class="strength-sheet"><thead><tr><th>SHIFT</th>${strengthCols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${shiftRows}</tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save shift strength</button></div></form></div>`;
}
function strengthLabourForm(){
 const n=key=>`<input name="value|${key}" type="number" min="0" max="10000000000" step="0.01">`;
 const labour=[['NEW MILL','1','6'],['VVP,PRM','3','18'],['A MILL','1','8'],['B MILL','1','6']].map((row,i)=>`<tr><th>${row[0]}</th><td>${n(`labour_${i}_count`)}</td><td>${n(`labour_${i}_machines`)}</td></tr>`).join('');
 return `<div class="panel"><div class="panel-heading"><div><h2>LABOUR / MACHINES</h2><p>Enter labour and machine counts for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="strength_reports" data-strength-section="labour"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="table-wrap"><table class="strength-sheet"><thead><tr><th>LABOUR</th><th>NO. OF WORKERS</th><th>NO. OF MC</th></tr></thead><tbody>${labour}</tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save labour / machines</button></div></form></div>`;
}
function strengthCleaningForm(){
 const fields=[['FULL CLEANING','full_cleaning'],['SEMI CLEANING','semi_cleaning'],['GOPAL MIXING','gopal_mixing'],['B MILL MIX','b_mill_mix'],['NN MIX','nn_mix'],['SVP MIXING','svp_mixing'],['PACKING','packing']];
 return `<div class="panel"><div class="panel-heading"><div><h2>FULL / SEMI CLEANING & MIXING</h2><p>Enter cleaning, mixing, and packing values for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="strength_reports" data-strength-section="cleaning"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="table-wrap"><table class="strength-sheet"><thead><tr>${fields.map(([label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody><tr>${fields.map(([,key])=>`<td><input name="value|${key}" type="number" min="0" max="10000000000" step="0.01"></td>`).join('')}</tr></tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save cleaning / mixing</button></div></form></div>`;
}
function waterStockForm(){
 const n=(key,readonly=false)=>`<input name="value|${key}" type="number" min="0" max="10000000000" step="0.01" ${readonly?'readonly':''}>`;
 const rows=[['TOTAL WATER OP.STOCK','op_stock'],['LORRY WATER','lorry_water'],['BORE SUPPLY','bore_supply'],['TOTAL','total',true],['CONSUMP','consump',true],['CLOSING STOCK','closing_stock',true]];
 return `<div class="panel"><div class="panel-heading"><div><h2>WATER STOCK</h2><p>Opening stock comes from the previous day’s closing stock. Enter it manually if there is no stock entry for that day. Consumption comes from the water and RO water entries for this date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="water_stock"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="compressor-sheet water-stock-sheet"><table><thead><tr><th>WATER STOCK</th><th>VALUE</th></tr></thead><tbody>${rows.map(([label,key,readonly])=>`<tr><th>${label}</th><td>${n(key,readonly)}</td></tr>`).join('')}</tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save water stock</button></div></form></div>`;
}
function waterConsumptionForm(){
 const fields=[['LABOUR HND WASH','labour_hnd_wash'],['INSIDE TOILET','inside_toilet'],['OUTSIDE HOSTEL','outside_hostel'],['MP LAND','mp_land'],['BACK WASH','back_wash'],['CIVIL','civil'],['RO PLANT USAGE','ro_plant_usage'],['THALAYAM HOSTEL','thalam_hostel']];
 return `<div class="panel"><div class="panel-heading"><div><h2>WATER CONSUMPTION</h2><p>Enter water consumption for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="water_consumption"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="compressor-sheet water-stock-sheet"><table><thead><tr><th>WATER CONSUMPTION</th><th>VALUE</th></tr></thead><tbody>${fields.map(([label,key])=>`<tr><th>${label}</th><td><input name="value|${key}" type="number" min="0" max="10000000000" step="0.01"></td></tr>`).join('')}</tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save water consumption</button></div></form></div>`;
}
function gensetDetailsForm(){
 const fields=[['UNITS','units'],['DISEL CONS','disel_cons'],['DISEL STOCK','disel_stock']];
 return `<div class="panel"><div class="panel-heading"><div><h2>GENSET</h2><p>Enter genset units, diesel consumption, and diesel stock for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="genset_details"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="compressor-sheet water-stock-sheet"><table><thead><tr><th>GENSET</th><th>VALUE</th></tr></thead><tbody>${fields.map(([label,key])=>`<tr><th>${label}</th><td><input name="value|${key}" type="text" placeholder="-"></td></tr>`).join('')}</tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save genset details</button></div></form></div>`;
}
function roWaterConsumptionForm(){
 const fields=[['LUWA','luwa'],['NM PLANT','nm_plant'],['A MILL','a_mill'],['B MILL COOLER','b_mill_cooler'],['NM COOLER','nm_cooler'],['VV COOLER','vv_cooler'],['B MILL SMX','b_mill_smx'],['OFFICE','office'],['DRINKING','drinking'],['SOLAR','solar'],['SVP PLANT','svp_plant']];
 return `<div class="panel"><div class="panel-heading"><div><h2>RO WATER CONSUMPTION</h2><p>Enter RO water usage for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="ro_water_consumption"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','',localDate())}</div><div class="compressor-sheet water-stock-sheet"><table><thead><tr><th>RO WATER CONSUMPTION</th><th>VALUE</th></tr></thead><tbody>${fields.map(([label,key])=>`<tr><th>${label}</th><td><input name="value|${key}" type="number" min="0" max="10000000000" step="0.01"></td></tr>`).join('')}<tr><th>TOTAL</th><td><input name="value|total" type="number" readonly></td></tr></tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save RO water consumption</button></div></form></div>`;
}
function rawMaterialStockForm(){
 const rows=[['','','']];
 const number=(index,key,value)=>`<input name="item|${index}|${key}" type="number" min="0" max="10000000000" step="${key==='bales'?'1':'0.01'}" value="${value}" aria-label="${key}">`;
 return `<div class="panel"><div class="panel-heading"><div><h2>RAW MATERIAL STOCK</h2><p>Enter the daily bale count and weight for each raw material.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="raw_material_stock"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','')}</div><div class="table-wrap"><table class="strength-sheet raw-material-sheet"><thead><tr><th>RAW MATERIAL STOCK</th><th>NO. OF BALES</th><th>WEIGHT</th><th></th></tr></thead><tbody id="raw-material-rows">${rows.map(([name,bales,weight],i)=>`<tr data-raw-row><td><input name="item|${i}|name" type="text" value="${escapeHtml(name)}" placeholder="Material name" maxlength="120"></td><td>${number(i,'bales',bales)}</td><td>${number(i,'weight',weight)}</td><td><button type="button" class="button remove-raw-row">Remove</button></td></tr>`).join('')}<tr class="grand-total"><th>TOTAL</th><th><output data-raw-total="bales">0</output></th><th><output data-raw-total="weight">0</output></th><th></th></tr></tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><div><button type="button" class="button" id="add-raw-row">+ Add row</button></div><button type="submit" class="button primary">${svgIcon('save')} Save raw material stock</button></div></form></div>`;
}
function rawMaterialStockTable(){
 const entries=data.raw_material_stock.slice().reverse();
 return table('Raw material stock register','Saved daily raw-material bale and weight snapshots.',['DATE','NO. OF BALES','WEIGHT','ITEMS'],entries.map(entry=>[entry.date,fmt(entry.total_bales),fmt(entry.total_weight),(entry.rows||[]).filter(row=>row.name).length]),'No raw material stock snapshots recorded','','raw_material_stock',entries);
}
function ebDetailsForm(){
 const fields=[['SANCTIONED DEMAND','sanctioned_demand'],['REACHED','reached'],['DEMAND %','demand_percent'],['DAILY PF','daily_pf']];
 return `<div class="panel"><div class="panel-heading"><div><h2>EB DETAILS</h2><p>Enter the electricity-board demand and power-factor details for the selected date.</p></div><span class="tag">NEW ENTRY</span></div><form data-kind="eb_details"><div class="form-body"><div style="max-width:230px">${input('DATE','date','date','')}</div><div class="compressor-sheet"><table><thead><tr><th>EB DETAILS</th><th>VALUE</th></tr></thead><tbody>${fields.map(([label,key])=>`<tr><th>${label}</th><td>${numeric('',key,'', '',key==='demand_percent'||key==='daily_pf'?'0.01':'1','0')}</td></tr>`).join('')}</tbody></table></div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><button type="submit" class="button primary">${svgIcon('save')} Save EB details</button></div></form></div>`;
}
function bindRawMaterialStock(f){
 const calculate=()=>['bales','weight'].forEach(key=>{f.querySelector(`[data-raw-total="${key}"]`).textContent=fmt([...f.querySelectorAll(`input[name$="|${key}"]`)].reduce((sum,field)=>sum+Number(field.value||0),0));});
 const rows=f.querySelector('#raw-material-rows');
 const renumber=()=>rows.querySelectorAll('[data-raw-row]').forEach((row,index)=>row.querySelectorAll('input').forEach(field=>{field.name=field.name.replace(/item\|\d+\|/,`item|${index}|`);}));
 f.querySelector('#add-raw-row').onclick=()=>{const index=rows.querySelectorAll('[data-raw-row]').length;const total=rows.querySelector('.grand-total');const row=document.createElement('tr');row.dataset.rawRow='';row.innerHTML=`<td><input name="item|${index}|name" type="text" placeholder="Material name" maxlength="120"></td><td><input name="item|${index}|bales" type="number" min="0" max="10000000000" step="1" aria-label="bales"></td><td><input name="item|${index}|weight" type="number" min="0" max="10000000000" step="0.01" aria-label="weight"></td><td><button type="button" class="button remove-raw-row">Remove</button></td>`;rows.insertBefore(row,total);calculate();};
 f.addEventListener('click',event=>{if(!event.target.classList.contains('remove-raw-row'))return;if(rows.querySelectorAll('[data-raw-row]').length<=1)return;event.target.closest('[data-raw-row]').remove();renumber();calculate();});
 f.addEventListener('input',calculate);calculate();bindSingle(f);
}
function bindRoWaterConsumption(f){
 const total=f.elements['value|total'];
 const calculate=()=>{total.value=[...f.querySelectorAll('input[name^="value|"]:not([name="value|total"])')].reduce((sum,input)=>sum+Number(input.value||0),0);};
 f.addEventListener('input',calculate);calculate();bindSingle(f);
}
function dailyWaterConsumption(day){
 let total=0;
 for(const kind of ['water_consumption','ro_water_consumption']){
  for(const row of data[kind]){
   if(row.date!==day)continue;
   for(const [key,value] of Object.entries(row.values||{}))if(key!=='total')total+=Number(value||0);
  }
 }
 return Number(total.toFixed(2));
}
function bindWaterOpening(f,editingId){
 const dateField=f.elements.date,opening=f.elements['value|op_stock'];
 const manualByDate=new Map([[dateField.value,opening.value]]);
 const refresh=()=>{
  const day=new Date(dateField.value+'T00:00:00Z');
  day.setUTCDate(day.getUTCDate()-1);
  const previous=Number.isFinite(day.getTime())?day.toISOString().slice(0,10):'';
  const stock=data.water_stock.filter(row=>row.date===previous && String(row.id)!==String(editingId)).at(-1);
  opening.readOnly=Boolean(stock);
  opening.value=stock?stock.closing_stock:(manualByDate.get(dateField.value)??'');
 };
 opening.addEventListener('input',()=>manualByDate.set(dateField.value,opening.value));
 dateField.addEventListener('input',refresh);
 refresh();
}
function bindWaterStock(f){
 bindWaterOpening(f);
 const total=f.elements['value|total'],closing=f.elements['value|closing_stock'];
 const calculate=()=>{const sum=['op_stock','lorry_water','bore_supply'].reduce((n,key)=>n+Number(f.elements[`value|${key}`].value||0),0);const consumption=dailyWaterConsumption(f.elements.date.value);f.elements['value|consump'].value=consumption;total.value=sum;closing.value=Number((sum-consumption).toFixed(2));};
 f.addEventListener('input',calculate);calculate();
 f.onsubmit=async e=>{e.preventDefault();const button=f.querySelector('[type=submit]');button.disabled=true;f.querySelector('.error').textContent='';try{const response=await fetch('/api/water_stock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save water stock.');await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);}catch(error){f.querySelector('.error').textContent=error.message;}finally{button.disabled=false;}};
}
function bindCompressor(f){
 const total=f.elements['value|total'];
 const calculate=()=>{total.value=['18_5_kw','fs_curts','30_kw','55_kw'].reduce((sum,key)=>sum+Number(f.elements[`value|${key}`].value||0),0);};
 f.addEventListener('input',calculate);calculate();
 f.onsubmit=async e=>{e.preventDefault();const button=f.querySelector('[type=submit]');button.disabled=true;f.querySelector('.error').textContent='';try{const response=await fetch('/api/compressor_details',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to save compressor details.');await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);}catch(error){f.querySelector('.error').textContent=error.message;}finally{button.disabled=false;}};
}
function bindStrengthTabs(f){
 if(f.dataset.strengthSection!=='shift')return;
 const totalRow=3,totalColumn=9;
 const field=(row,column)=>f.elements[`value|shift_${row}_${column}`];
 const calculateTotals=()=>{
  for(let row=0;row<totalRow;row++)field(row,totalColumn).value=Array.from({length:totalColumn},(_,column)=>Number(field(row,column).value||0)).reduce((sum,value)=>sum+value,0);
  for(let column=0;column<totalColumn;column++)field(totalRow,column).value=Array.from({length:totalRow},(_,row)=>Number(field(row,column).value||0)).reduce((sum,value)=>sum+value,0);
  field(totalRow,totalColumn).value=Array.from({length:totalRow},(_,row)=>Number(field(row,totalColumn).value||0)).reduce((sum,value)=>sum+value,0);
 };
 f.addEventListener('input',calculateTotals);
 calculateTotals();
}
function productionReport(){return table('Production register','Production is added to the unit on the selected product card.',['Date','Type','Product / Count / Unit / Lot','Bags','Loose cones','Total bags'],data.production.slice().reverse().map(r=>{const p=data.products.find(p=>p.id===r.product_id);return [r.date,r.type,productLabel(p),r.bags,r.cones,fmt(r.bags+r.cones/p.cones_per_bag)];}),'No production recorded','','production',data.production.slice().reverse());}
function movementReport(){return table('Godown stock register','Every godown transfer, from its source to its destination.',['Date','Product / Count / Unit / Lot','From','To','Bags','Loose cones'],data.movements.slice().reverse().map(r=>[r.date,productLabel(data.products.find(p=>p.id===r.product_id)),r.from_unit,r.to_unit,r.bags,r.cones]),'No godown transfers recorded','','movements',data.movements.slice().reverse());}
function rawReport(type){
 const filters=reportFilters[type]||{};
 const formEntries=data.raw.filter(r=>r.type===type&&(!filters.from||r.date>=filters.from)&&(!filters.to||r.date<=filters.to)).slice().reverse();
 const html=table(type==='purchase'?'Purchase register':'Consumption register',type==='purchase'?'Recorded purchase transactions.':'Recorded consumption transactions.',['Date','Type','Material / Brand / Variety','Nos','Average weight','Price / kg'],formEntries.map(r=>{const m=data.materials.find(m=>m.id===r.material_id);return [r.date,r.type,`${m.name} / ${m.brand} / ${m.variety}`,fmt(r.nos),fmt(r.average_weight),`₹ ${fmt(r.price)}`];}),'No transactions recorded','','raw',formEntries);
 return html.replace('<div class="table-controls">',`<div class="table-controls" data-report-filter="${type}"><label>From<input type="date" data-date-filter="from" value="${escapeHtml(filters.from||'')}"></label><label>To<input type="date" data-date-filter="to" value="${escapeHtml(filters.to||'')}"></label>`);
}
async function renderDb(){
 clearTimeout(solarTimer);
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 $('#breadcrumb').textContent='DB';$('#page-title').textContent='DB';$('#page-description').textContent=titles.db[1];$('#stats').hidden=true;$('#tabs').style.display='none';
 $('#content').innerHTML='<div class="panel reference">Loading database view…</div>';
 try{
  const response=await fetch('/api/db');const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to load database view.');
  const cards=[['Tables',result.tables.length],['Materials',result.materials.length],['Products',result.products.length],['Saved entries',result.raw.length+result.production.length+result.movements.length]];
  const materialRows=result.materials.map(row=>[row.name,row.brand,row.variety,fmt(row.price),fmt(row.average_weight),row.archived?'Archived':'Active']);
  const productRows=result.products.map(row=>[`${row.name} / ${row.count}`,row.variety,row.unit,row.lot,fmt(row.cones_per_bag),fmt(row.cone_weight)]);
  const rawRows=result.raw.slice().reverse().map(row=>{const m=result.materials.find(item=>item.id===row.material_id);return [row.date,row.type,m?`${m.name} / ${m.brand}`:'Unknown material',fmt(row.nos),fmt(row.price)];});
  const productionRows=result.production.slice().reverse().map(row=>{const p=result.products.find(item=>item.id===row.product_id);return [row.date,p?`${p.name} / ${p.count} / ${p.unit}`:'Unknown product',fmt(row.bags),fmt(row.cones),row.type];});
  const movementRows=result.movements.slice().reverse().map(row=>{const p=result.products.find(item=>item.id===row.product_id);return [row.date,p?`${p.name} / ${p.count}`:'Unknown product',row.from_unit,row.to_unit,fmt(row.bags),fmt(row.cones)];});
  const stockRows=result.raw_stock.filter(row=>Number(row.balance)!==0).map(row=>[row.name,row.brand,row.variety,fmt(row.opening),fmt(row.purchase),fmt(row.consumption),fmt(row.balance)]);
  $('#content').innerHTML=`<div class="db-toolbar panel"><div><strong>${escapeHtml(result.database)}</strong><span>Live view of saved records and calculated stock balances.</span></div><span class="tag">CONNECTED</span></div><div class="rpt-cards">${cards.map(([label,value])=>`<div class="rpt-card"><span>${label}</span><strong>${fmt(value)}</strong></div>`).join('')}</div>${table('Raw materials','Master data used by purchases and consumption.',['Material','Brand','Variety','Price / kg','Average weight','Status'],materialRows,'No raw materials saved.')}${table('Products','Yarn and fabric master data used by production and stock.',['Product / Count','Variety','Unit','Lot','Cones / bag','Cone kg'],productRows,'No products saved.')}${table('Material transactions','Latest saved opening, purchase, and consumption entries.',['Date','Type','Material','Nos','Price / kg'],rawRows,'No material transactions saved.')}${table('Production records','Finished yarn production saved in the database.',['Date','Product','Bags','Loose cones','Type'],productionRows,'No production records saved.')}${table('Godown movements','Transfers between units and godown locations.',['Date','Product','From','To','Bags','Loose cones'],movementRows,'No godown movements saved.')}${table('Current raw-material stock','Opening + purchases − consumption = balance.',['Material','Brand','Variety','Opening','Purchase','Consumption','Balance'],stockRows,'No raw-material stock available.')}`;
 }catch(error){$('#content').innerHTML=`<div class="panel reference">${escapeHtml(error.message)} <button class="button" onclick="renderDb()">Retry</button></div>`;}
}
function rptBarGraph(title, block, colors){
 const categories=block?.categories||[], series=block?.series||[];
 const totals=categories.map((_,i)=>series.reduce((sum,row)=>sum+Number(row.values?.[i]||0),0));
 const max=Math.max(...totals,1);
 const bars=categories.map((category,i)=>`<div class="rpt-bar-group"><div class="rpt-bar-stack" title="${escapeHtml(category)}: ${fmtChart(totals[i])} kWh">${series.map((row,j)=>{const value=Number(row.values?.[i]||0);return `<span class="rpt-bar" title="${escapeHtml(row.name)}: ${fmtChart(value)} kWh" style="height:${(value/max)*100}%;background:${colors[j%colors.length]}"><em>${fmtChart(value)}</em></span>`}).join('')}</div><b>${escapeHtml(category)}</b><small>Total ${fmtChart(totals[i])} kWh</small></div>`).join('');
 const legend=series.map((row,i)=>`<span><i style="background:${colors[i%colors.length]}"></i>${escapeHtml(row.name)}</span>`).join('');
 const dataTable=`<div class="rpt-chart-data"><table><thead><tr><th>Category</th>${categories.map(category=>`<th>${escapeHtml(category)}</th>`).join('')}</tr></thead><tbody>${series.map((row,i)=>`<tr><th><i style="background:${colors[i%colors.length]}"></i>${escapeHtml(row.name)}</th>${categories.map((_,j)=>`<td>${fmtChart(row.values?.[j]||0)}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th>Total</th>${totals.map(total=>`<td>${fmtChart(total)}</td>`).join('')}</tr></tfoot></table></div>`;
 return `<section class="rpt-chart panel" data-category-count="${categories.length}" data-series-count="${series.length}"><div class="panel-heading"><div><h2>${escapeHtml(title)}</h2><p>Workbook values in kWh</p></div><span class="chart-unit">kWh</span></div><div class="rpt-bars">${bars||'<div class="empty">No chart data available.</div>'}</div><div class="rpt-legend">${legend}</div><div class="rpt-chart-detail-table">${dataTable}</div></section>`;
}
function rptDashboard(dashboard){
 const overall=dashboard?.overall||{categories:[],values:[]};
 const total=overall.values.reduce((sum,value)=>sum+Number(value||0),0)||1;
 let offset=0;
 const stops=overall.values.map((value,i)=>{const start=offset/total*100;offset+=Number(value||0);return `${['#4f82b8','#c44f4f','#9bbb59'][i%3]} ${start}% ${offset/total*100}%`;}).join(',');
 let running=0;
 const pieValues=overall.values.map((value)=>{const numeric=Number(value||0);const midpoint=(running+numeric/2)/total*360-90;running+=numeric;const radians=midpoint*Math.PI/180;return `<span class="rpt-pie-value" style="left:${50+Math.cos(radians)*31}%;top:${50+Math.sin(radians)*31}%">${fmtChart(numeric)}</span>`;}).join('');
 const pieLegend=overall.categories.map((name,i)=>`<span><i style="background:${['#4f82b8','#c44f4f','#9bbb59'][i%3]}"></i><b>${escapeHtml(name)}</b></span>`).join('');
 return `<section id="rpt-dashboard" class="rpt-dashboard"><div class="rpt-chart panel rpt-overall-chart"><div class="panel-heading"><div><h2>Overall Main ACB Total Value</h2><p>Daily report total by power house</p></div></div><div class="rpt-pie-layout"><div class="rpt-pie" style="background:conic-gradient(${stops})" aria-label="${fmtChart(total)} kWh total">${pieValues}</div><div class="rpt-legend rpt-pie-legend">${pieLegend}</div></div></div>${rptBarGraph('Shiftwise Data',dashboard?.shifts,['#4f82b8','#c44f4f','#9bbb59'])}${rptBarGraph('Consumption by tariff period',dashboard?.tariff,['#4f82b8','#c44f4f','#9bbb59'])}${rptBarGraph('Transformer tariff period',dashboard?.transformer,['#9bbb59','#c44f4f','#8b68a8'])}</section>`;
}
async function renderRpt(){
 clearTimeout(solarTimer);
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 const view=reportView();
  const viewTitles={'rpt-dashboard':'Dashboard','rpt-feeders':'Feeder consumption','rpt-readings':'15-minute readings','rpt-powerhouses':'Power-house details'};
 $('#breadcrumb').textContent=`RPT / ${viewTitles[view]}`; $('#page-title').textContent=viewTitles[view]; $('#page-description').textContent='Power consumption from Daily Report Excel files.'; $('#stats').hidden=true; $('#tabs').style.display='none';
 $('#content').innerHTML='<div class="panel reference">Loading power consumption report…</div>';
 try{
  const selected=window.rptFile?`?file=${encodeURIComponent(window.rptFile)}`:'';
  const separator=selected?'&':'?';
  const response=await fetch('/api/rpt'+selected+separator+'_='+Date.now(),{cache:'no-store'}); const result=await response.json(); if(!response.ok)throw Error(result.error||'Unable to load report.');
  window.rptFile=result.selected;
  const summary=result.summary;
  const mainAcbTotal=(result.dashboard?.overall?.values||[]).reduce((sum,value)=>sum+Number(value||0),0);
  const cards=[['Total consumption',`${fmt(summary.consumption)} kWh`],['Readings',fmt(summary.readings)],['Feeders',fmt(summary.feeders)],['Period',`${summary.start||'—'} → ${summary.end||'—'}`]];
  cards[0]=['Total consumption',`${fmtChart(mainAcbTotal)} kWh`];
  const fileOptions=result.files.map(file=>`<option value="${escapeHtml(file)}" ${file===result.selected?'selected':''}>${escapeHtml(file)}</option>`).join('');
  const tableRows=result.rows.map(row=>`<tr>${row.map((value,index)=>`<td class="${index?'number':''}">${escapeHtml(index&&typeof value==='number'?Number(value).toLocaleString('en-IN',{maximumFractionDigits:2}):value??'')}</td>`).join('')}</tr>`).join('');
  const dashboardMarkup=rptDashboard(result.dashboard);
  const feederRows=(summary.feeder_consumption||[]).map(row=>`<tr><td>${escapeHtml(row.feeder)}</td><td class="number">${fmt(row.minimum)}</td><td class="number">${fmt(row.maximum)}</td><td class="number">${fmt(row.consumption)}</td></tr>`).join('');
  const feederMarkup=`<div id="rpt-feeders" class="panel rpt-feeders-panel"><div class="panel-heading"><div><h2>Consumption by feeder <span class="pill">${(summary.feeder_consumption||[]).length}</span></h2><p>Each feeder’s consumption is its maximum cumulative reading minus its minimum cumulative reading.</p></div><span class="tag">kWh</span></div><div class="table-wrap"><table><thead><tr><th>Feeder</th><th>Minimum cumulative</th><th>Maximum cumulative</th><th>Consumption (range)</th></tr></thead><tbody>${feederRows||'<tr><td colspan="4" class="empty">No feeder values found.</td></tr>'}</tbody></table></div><div class="table-bottom">Total consumption: ${fmt(summary.consumption)} kWh</div></div>`;
  const readingsMarkup=`<div id="rpt-readings" class="panel rpt-readings-panel"><div class="panel-heading"><div><h2>Power consumption readings <span class="pill">${result.rows.length}</span></h2><p>15-minute cumulative active-energy values from the workbook’s Daily_RPT5 sheet. Consumption is calculated as the range of each feeder.</p></div></div><div class="table-wrap rpt-table"><table><thead><tr>${result.columns.map(column=>`<th>${escapeHtml(column)}</th>`).join('')}</tr></thead><tbody>${tableRows}</tbody></table></div><div class="table-bottom">${result.rows.length} readings · ${result.columns.length-1} feeders · Values in kWh</div></div>`;
  const powerHouseRows=(result.power_houses||[]).map(house=>`<section class="panel rpt-powerhouse-panel"><div class="panel-heading"><div><h2>${escapeHtml(house.name)}</h2><p>Feeder energy and electrical measurements from the workbook.</p></div><span class="tag">kWh / electrical</span></div><div class="table-wrap"><table><thead><tr><th>Feeder details</th><th>Initial value</th><th>Final value</th><th>Total kWh</th><th>Calculated unit</th><th>Voltage</th><th>Current</th><th>Active power</th><th>Apparent power</th><th>Power factor</th></tr></thead><tbody>${(house.rows||[]).map(row=>`<tr><td>${escapeHtml(row.feeder)}</td><td class="number">${row.initial==null?'':fmt(row.initial)}</td><td class="number">${row.final==null?'':fmt(row.final)}</td><td class="number">${row.total==null?'':fmt(row.total)}</td><td class="number">${row.calculated_unit==null?'':fmt(row.calculated_unit)}</td><td class="number">${row.voltage==null?'':fmt(row.voltage)}</td><td class="number">${row.current==null?'':fmt(row.current)}</td><td class="number">${row.active_power==null?'':fmt(row.active_power)}</td><td class="number">${row.apparent_power==null?'':fmt(row.apparent_power)}</td><td class="number">${row.power_factor==null?'':fmt(row.power_factor)}</td></tr>`).join('')||'<tr><td colspan="10" class="empty">No power-house detail rows found.</td></tr>'}</tbody></table></div></section>`).join('');
  const powerHouseMarkup=`<div class="rpt-powerhouses">${powerHouseRows||'<div class="panel reference">No power-house detail sheets found.</div>'}</div>`;
  const pages={'rpt-dashboard':dashboardMarkup,'rpt-feeders':feederMarkup,'rpt-readings':readingsMarkup,'rpt-powerhouses':powerHouseMarkup};
  $('#content').innerHTML=`<div class="rpt-toolbar panel"><label>Report file<select id="rpt-file">${fileOptions}</select></label><span class="rpt-source">Source: \\\\192.168.0.16\\spm_report\\Daily_Report</span></div><div class="rpt-cards">${cards.map(([label,value])=>`<div class="rpt-card"><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}</div><div class="rpt-nav"><a class="${view==='rpt-dashboard'?'active':''}" href="#rpt-dashboard">Dashboard</a><a class="${view==='rpt-feeders'?'active':''}" href="#rpt-feeders">Feeder consumption</a><a class="${view==='rpt-powerhouses'?'active':''}" href="#rpt-powerhouses">Power-house details</a><a class="${view==='rpt-readings'?'active':''}" href="#rpt-readings">15-minute readings</a></div>${pages[view]}`;
  $('#rpt-file').onchange=e=>{window.rptFile=e.target.value;renderRpt();};
 }catch(error){$('#content').innerHTML=`<div class="panel reference">${escapeHtml(error.message)} <button class="button" onclick="renderRpt()">Retry</button></div>`;}
}
function openingReport(){const openings=data.raw.filter(r=>r.type==='opening').slice().reverse();return table('Opening stock adjustments','Saved changes from the editable Opening stock field. These remain until deleted.',['Date','Material / Brand / Variety','Adjustment / nos'],openings.map(r=>{const m=data.materials.find(m=>m.id===r.material_id);return [r.date,`${m.name} / ${m.brand} / ${m.variety}`,fmt(r.nos)];}),'No opening adjustments','','raw',openings);}

function editFields(kind, entry){
 if(kind==='materials')return input('Material name','name','text','',entry.name)+input('Material brand','brand','text','',entry.brand)+input('Material variety','variety','text','',entry.variety)+numeric('Average price / kg','price','0.00',entry.price,'0.01')+numeric('Average weight','average_weight','0.000',entry.average_weight,'0.001');
 if(kind==='products')return select('Product name','name',option('Yarn')+option('Fabric')).replace(`value="${entry.name}"`,`value="${entry.name}" selected`)+input('Product count','count','text','',entry.count)+'<label>Variety (optional)<input name="variety" type="text" maxlength="120" value="'+escapeHtml(entry.variety||'')+'"></label>'+input('Unit name','unit','text','',entry.unit,'list="units"')+input('Lot number','lot','text','',entry.lot)+numeric('Cones per bag','cones_per_bag','32',entry.cones_per_bag,'1','1')+numeric('Average cone weight / kg','cone_weight','1.875',entry.cone_weight,'0.001','0.001')+numeric('Average price / kg','price','0.00',entry.price,'0.01');
 if(kind==='production_masters')return input('Mill','mill','text','',entry.mill)+input('Count','count','text','',entry.count);
 if(kind==='mis_production')return input('DATE','date','date','',entry.date)+input('MILL','mill','text','',entry.mill)+input('COUNT','count','text','',entry.count)+numeric('PRODUCTION','production','0',entry.production,'0.01','0');
 if(kind==='rg1_production_details')return input('DATE','date','date','',entry.date)+input('MILL','mill','text','',entry.mill)+input('COUNT','count','text','',entry.count)+numeric('OP.STOCK','opening_stock','0',entry.opening_stock,'0.01','0')+numeric('PRDN','production','0',entry.production,'0.01','0').replace(' required',' readonly')+numeric('DESPATCH','despatch','0',entry.despatch,'0.01','0')+numeric('CL.STOCK','closing_stock','0',entry.closing_stock,'0.01','0').replace(' required',' readonly')+numeric('PHYSICAL','physical','0',entry.physical,'0.01','0')+numeric('DIFF','difference','0',entry.difference,'0.01','0').replace(' required',' readonly');
 if(kind==='waste_details')return input('DATE','date','date','',entry.date)+Object.entries(entry.values||{}).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>numeric(key.replaceAll('|',' / '),`value|${key}`,'0',value,'0.01','0')).join('');
 if(kind==='compressor_details')return input('DATE','date','date','',entry.date||localDate())+[['18.5 KW','18_5_kw'],['FS CURTS','fs_curts'],['30 KW','30_kw'],['55 KW','55_kw'],['VORTEX COMP','vortex_comp']].map(([label,key])=>numeric(label,`value|${key}`,'0',entry.values?.[key]||0,'0.01','0')).join('');
 if(kind==='strength_reports')return input('DATE','date','date','',entry.date)+Object.entries(entry.values||{}).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>numeric(key.replaceAll('_',' '),`value|${key}`,'0',value,'0.01','0')).join('');
 if(kind==='van_reports')return input('DATE','date','date','',entry.date)+(entry.rows||[]).map((row,index)=>numeric(`M${index+1} STRENGTH`,`m${index+1}_strength`,'0',row.strength,'1','0')+numeric(`M${index+1} COST/LAB`,`m${index+1}_cost_per_lab`,'0',row.cost_per_lab,'0.01','0')+numeric(`M${index+1} AMOUNT`,`m${index+1}_amount`,'0',row.amount,'0.01','0')+numeric(`M${index+1} ABSENT`,`m${index+1}_absent`,'0',row.absent,'1','0')+numeric(`M${index+1} KM`,`m${index+1}_km`,'0',row.km,'0.01','0')).join('');
 if(kind==='water_stock')return input('DATE','date','date','',entry.date)+[['TOTAL WATER OP.STOCK','op_stock'],['LORRY WATER','lorry_water'],['BORE SUPPLY','bore_supply']].map(([label,key])=>numeric(label,`value|${key}`,'0',entry.values?.[key]||0,'0.01','0')).join('');
 if(kind==='water_consumption')return input('DATE','date','date','',entry.date)+Object.entries(entry.values||{}).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>numeric(key.replaceAll('_',' '),`value|${key}`,'0',value,'0.01','0')).join('');
 if(kind==='genset_details')return input('DATE','date','date','',entry.date)+Object.entries(entry.values||{}).map(([key,value])=>input(key.replaceAll('_',' ').toUpperCase(),`value|${key}`,'text','',value)).join('');
 if(kind==='ro_water_consumption')return input('DATE','date','date','',entry.date)+Object.entries(entry.values||{}).filter(([key])=>key!=='total').map(([key,value])=>numeric(key.replaceAll('_',' '),`value|${key}`,'0',value,'0.01','0')).join('');
 if(kind==='raw_material_stock')return input('DATE','date','date','',entry.date)+(entry.rows||[]).map((row,index)=>`<label>Material ${index+1}<input name="item|${index}|name" type="text" maxlength="120" value="${escapeHtml(row.name||'')}"></label>`+numeric('No. of bales',`item|${index}|bales`,'0',row.bales,'1','0')+numeric('Weight',`item|${index}|weight`,'0',row.weight,'0.01','0')).join('');
 if(kind==='eb_details')return input('DATE','date','date','',entry.date)+[['SANCTIONED DEMAND','sanctioned_demand'],['REACHED','reached'],['DEMAND %','demand_percent'],['DAILY PF','daily_pf']].map(([label,key])=>numeric(label,key,'0',entry.values?.[key]||0,key==='demand_percent'||key==='daily_pf'?'0.01':'1','0')).join('');
 if(kind==='raw')return input('Date','date','date','',entry.date)+select('Type','type',['opening','purchase','consumption'].map(v=>`<option value="${v}" ${entry.type===v?'selected':''}>${v}</option>`).join(''))+select('Material','material_id',data.materials.map(m=>`<option value="${m.id}" ${m.id===entry.material_id?'selected':''}>${escapeHtml(`${m.name} / ${m.brand} / ${m.variety}`)}</option>`).join(''))+numeric('Nos','nos','0',entry.nos,'1','1')+(entry.type==='opening'?numeric('Average weight','average_weight','0.000',entry.average_weight,'0.001'):'');
 if(kind==='production')return input('Date','date','date','',entry.date)+select('Product','product_id',data.products.map(p=>`<option value="${p.id}" ${p.id===entry.product_id?'selected':''}>${escapeHtml(productLabel(p))}</option>`).join(''))+numeric('Number of bags','bags','0',entry.bags,'1','0')+numeric('Number of loose cones','cones','0',entry.cones,'1','0')+`<input type="hidden" name="type" value="${escapeHtml(entry.type||'production')}">`;
 return input('Date','date','date','',entry.date)+select('Product','product_id',data.products.map(p=>`<option value="${p.id}" ${p.id===entry.product_id?'selected':''}>${escapeHtml(productLabel(p))}</option>`).join(''))+input('From','from_unit','text','',entry.from_unit,'list="units"')+input('To','to_unit','text','',entry.to_unit,'list="units"')+numeric('Number of bags','bags','0',entry.bags,'1','0')+numeric('Number of loose cones','cones','0',entry.cones,'1','0');
}
function openEdit(kind,id){
 const entry=(data[kind]||[]).find(r=>String(r.id)===String(id));if(!entry)return showAlert('Entry no longer exists. Refresh the page.');
 const overlay=document.createElement('div');overlay.className='edit-overlay';
 overlay.innerHTML=`<div class="edit-dialog"><form><div class="panel-heading"><div><h2>Edit saved record</h2><p>Update the entry and recalculate stock balances.</p></div><button type="button" class="button close-edit">Close</button></div><div class="form-body"><div class="form-grid">${editFields(kind,entry)}</div><p class="error" role="alert"></p></div><div class="form-actions"><span></span><div><button type="button" class="button close-edit">Cancel</button><button type="submit" class="button primary">${svgIcon('save')} Save changes</button></div></div></form></div>`;
 document.body.append(overlay);
 if(kind==='water_stock')bindWaterOpening(overlay.querySelector('form'),id);
 overlay.querySelectorAll('.close-edit').forEach(b=>b.onclick=()=>overlay.remove());
 overlay.onclick=e=>{if(e.target===overlay)overlay.remove();};
 overlay.querySelector('form').onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget;const button=form.querySelector('[type=submit]');button.disabled=true;form.querySelector('.error').textContent='';
  try{
   const response=await fetch(`/api/${kind}/${id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to update entry.');
   overlay.remove();await load();$('#toast').textContent=result.message;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500);
  }catch(error){form.querySelector('.error').textContent=error.message;}
  finally{button.disabled=false;}
 };
}

