'use strict';

// Este frontend NUNCA abre um CSV e NUNCA acessa o PostgreSQL diretamente.
// Todos os dados chegam pelas rotas /api/.., que consultam o banco tp_fema.
const state = { section: 'overview', filterPage: 1, disasters: [], disasterTotal: 0,
  disasterPages: 1, optionsLoaded: false, currentReport: 'states', reportRows: [], reportLoaded: false };
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const formatInt = n => new Intl.NumberFormat('pt-BR').format(Number(n || 0));
const esc = value => String(value ?? '—').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const plain = v => (v === null || v === undefined || v === '') ? 'Não informado' : String(v);
// Nomes de apresentação das 59 siglas da tabela estado (inclui territórios e países associados).
// As siglas, os identificadores e os valores enviados ao PostgreSQL não mudam.
const stateNames = Object.freeze({"AL":"Alabama","AK":"Alasca","AZ":"Arizona","AR":"Arkansas","CA":"Califórnia","CO":"Colorado","CT":"Connecticut","DE":"Delaware","DC":"Distrito de Colúmbia","FL":"Flórida","GA":"Geórgia","HI":"Havaí","ID":"Idaho","IL":"Illinois","IN":"Indiana","IA":"Iowa","KS":"Kansas","KY":"Kentucky","LA":"Luisiana","ME":"Maine","MD":"Maryland","MA":"Massachusetts","MI":"Michigan","MN":"Minnesota","MS":"Mississippi","MO":"Missouri","MT":"Montana","NE":"Nebraska","NV":"Nevada","NH":"Nova Hampshire","NJ":"Nova Jersey","NM":"Novo México","NY":"Nova York","NC":"Carolina do Norte","ND":"Dakota do Norte","OH":"Ohio","OK":"Oklahoma","OR":"Oregon","PA":"Pensilvânia","RI":"Rhode Island","SC":"Carolina do Sul","SD":"Dakota do Sul","TN":"Tennessee","TX":"Texas","UT":"Utah","VT":"Vermont","VA":"Virgínia","WA":"Washington","WV":"Virgínia Ocidental","WI":"Wisconsin","WY":"Wyoming","AS":"Samoa Americana","FM":"Estados Federados da Micronésia","GU":"Guam","MH":"Ilhas Marshall","MP":"Ilhas Marianas do Norte","PW":"Palau","PR":"Porto Rico","VI":"Ilhas Virgens Americanas"});
function stateLabel(value) {
  if (value === null || value === undefined || value === '') return plain(value);
  const code = String(value).trim().toUpperCase();
  return Object.hasOwn(stateNames, code) ? `${code} (${stateNames[code]})` : plain(value);
}
function declarationLabel(value) {
  const original = plain(value);
  const match = typeof value === 'string' && value.match(/^[A-Z]+-\d+-([A-Z]{2})$/);
  return match && Object.hasOwn(stateNames, match[1]) ? `${original} (${stateNames[match[1]]})` : original;
}
const isStateColumn = key => key === 'estado' || key === 'sigla_estado';
const incidentTranslations = Object.freeze({"Biological":"Biológico","Coastal Storm":"Tempestade costeira","Dam/Levee Break":"Rompimento de barragem ou dique","Drought":"Seca","Earthquake":"Terremoto","Fire":"Incêndio","Fishing Losses":"Perdas na pesca","Flood":"Inundação","Freezing":"Congelamento","Hurricane":"Furacão","Mud/Landslide":"Deslizamento de lama ou terra","Other":"Outro","Severe Ice Storm":"Tempestade severa de gelo","Severe Storm":"Tempestade severa","Snowstorm":"Tempestade de neve","Straight-Line Winds":"Ventos em linha reta","Terrorist":"Terrorismo","Tornado":"Tornado","Tropical Depression":"Depressão tropical","Tropical Storm":"Tempestade tropical","Typhoon":"Tufão","Volcanic Eruption":"Erupção vulcânica","Winter Storm":"Tempestade de inverno"});
const incidentPT = value => Object.hasOwn(incidentTranslations, value) ? incidentTranslations[value] : plain(value);
// Identidade visual estável de cada tipo de incidente; nenhuma alteração no banco.
const incidentColors = Object.freeze({"Severe Storm":["#8055B5","#B998E9"],"Flood":["#3276C4","#70ADF2"],"Hurricane":["#C33D4B","#F17D89"],"Fire":["#E67E22","#F7AC60"],"Biological":["#32966D","#6DCEA0"],"Snowstorm":["#B0BEC5","#D4E0E5"],"Severe Ice Storm":["#65B9D6","#95DDF0"],"Coastal Storm":["#167C91","#60C7D5"],"Dam/Levee Break":["#536C94","#96B1DB"],"Drought":["#B28A2A","#E5C46B"],"Earthquake":["#805B46","#CFA487"],"Fishing Losses":["#34877D","#75D3C7"],"Freezing":["#8296BD","#B4C6ED"],"Mud/Landslide":["#966D43","#D4AA79"],"Other":["#737781","#B8BAC6"],"Straight-Line Winds":["#9B5D91","#D69BCB"],"Terrorist":["#713F4B","#B98493"],"Tornado":["#574B9C","#A497E8"],"Tropical Depression":["#4F859F","#92C3D9"],"Tropical Storm":["#168DAB","#62D2ED"],"Typhoon":["#A34E78","#E38DB8"],"Volcanic Eruption":["#BD5226","#F2916B"],"Winter Storm":["#6476A8","#A2B4E9"]});
function incidentStyle(value) {
  const colors = Object.hasOwn(incidentColors, value) ? incidentColors[value] : ["#737781", "#B8BAC6"];
  return `--incident-light:${colors[0]};--incident-dark:${colors[1]};`;
}
function incidentBadge(value) {
  return `<span class="type-pill incident-pill" style="${incidentStyle(value)}"><span class="incident-dot" aria-hidden="true"></span>${esc(incidentPT(value))}</span>`;
}
function translatedTitle(value) {
  const original = plain(value);
  if (typeof value !== 'string') return original;
  const translation = Object.hasOwn(disasterTranslations, value) ? disasterTranslations[value] : null;
  if (translation) return `${original} (${translation})`;
  // A base pode receber novos registros: não inventar uma tradução para títulos desconhecidos.
  return `${original} (tradução não cadastrada)`;
}
function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme-toggle').setAttribute('aria-pressed', String(dark));
  $('#theme-toggle').setAttribute('aria-label', dark ? 'Ativar tema claro' : 'Ativar tema escuro');
  $('#theme-icon').textContent = dark ? '☀' : '☾';
  $('#theme-label').textContent = dark ? 'Tema claro' : 'Tema escuro';
}
function initTheme() {
  let saved; try { saved = localStorage.getItem('dados-fema-theme'); } catch {}
  applyTheme(saved === 'dark' || saved === 'light' ? saved : 'light');
  $('#theme-toggle').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme); try { localStorage.setItem('dados-fema-theme',theme); } catch {}
  });
}
function formatDate(value) {
  if (!value) return '—';
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value);
}
async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  let payload;
  try { payload = await response.json(); } catch { throw new Error('Resposta inválida do servidor.'); }
  if (!response.ok) throw new Error(payload.error || `Falha HTTP ${response.status}`);
  return payload;
}
function showError(error) {
  $('#error-message').textContent = error?.message || 'Não foi possível acessar o servidor.';
  $('#error-banner').hidden = false;
  $('#sidebar-led').classList.remove('connected');
  $('#sidebar-led').classList.add('disconnected');
  $('#sidebar-status').textContent = 'Banco desconectado';
  $('#update-label').textContent = 'Conexão indisponível';
  console.error('[DADOS FEMA]', error);
}
function setConnected() {
  $('#error-banner').hidden = true;
  $('#sidebar-led').classList.add('connected');
  $('#sidebar-led').classList.remove('disconnected');
  $('#sidebar-status').textContent = 'PostgreSQL conectado';
  $('#update-label').textContent = 'Dados do PostgreSQL';
}

const sectionNames = { overview: 'Visão geral', disasters: 'Explorar desastres', reports: 'Relatórios SQL', work: 'Consultas do trabalho', about: 'Sobre o projeto' };
const hashNames = { overview: 'visao-geral', disasters: 'desastres', reports: 'relatorios', work: 'consultas', about: 'sobre' };
function navigate(section, updateHash = true) {
  if (!Object.hasOwn(sectionNames, section)) section = 'overview';
  state.section = section;
  $$('.view-section').forEach(v => { v.hidden = v.id !== `section-${section}`; });
  $$('.nav-item').forEach(b => {
    const active = b.dataset.section === section;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#breadcrumb-current').textContent = sectionNames[section];
  $('#sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (updateHash && location.hash !== `#${hashNames[section]}`) location.hash = hashNames[section];
  if (section === 'overview') loadOverview().catch(showError);
  if (section === 'disasters') { loadOptions().then(loadDisasters).catch(showError); }
  if (section === 'reports') loadReport(state.currentReport).catch(showError);
  if (section === 'work') loadWorkCatalog().catch(showError);
  if (section === 'about') loadModelCounts().catch(showError);
}
function handleHash() {
  const wanted = Object.keys(hashNames).find(k => hashNames[k] === location.hash.replace('#','')) || 'overview';
  if (wanted !== state.section) navigate(wanted, false);
}

function makeBars(container, data, maxRows = 7) {
  container.replaceChildren();
  if (!data.length) { container.innerHTML = '<div class="placeholder">Nenhum registro encontrado.</div>'; return; }
  const max = Math.max(...data.map(row => Number(row.total || 0)), 1);
  data.slice(0, maxRows).forEach(row => {
    const item = document.createElement('div'); item.className = 'bar-row';
    item.innerHTML = `<div class="bar-label" title="${esc(incidentPT(row.tipo))}">${esc(incidentPT(row.tipo))}</div><div class="bar-rail"><div class="bar-fill incident-fill" style="${incidentStyle(row.tipo)}width:${Math.max(0,Math.min(100,100 * Number(row.total || 0) / max)).toFixed(2)}%"></div></div><div class="bar-number">${formatInt(row.total)}</div>`;
    container.append(item);
  });
}
function makeTrend(container, rows) {
  container.replaceChildren();
  const data = rows.filter(r => Number.isFinite(Number(r.ano)) && Number.isFinite(Number(r.total)));
  if (data.length === 0) { container.innerHTML = '<div class="placeholder">Sem datas cadastradas.</div>'; return; }
  const width = 550, height = 250, left = 37, right = 10, top = 15, bottom = 32;
  const innerW = width-left-right, innerH = height-top-bottom;
  const max = Math.max(...data.map(r=>Number(r.total)), 1);
  const scaleY = count => top + innerH - (Number(count) / max) * innerH;
  const scaleX = idx => left + idx / Math.max(1, data.length-1) * innerW;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg'); svg.setAttribute('viewBox',`0 0 ${width} ${height}`); svg.setAttribute('role','img');svg.setAttribute('aria-label','Gráfico de número de desastres por ano');
  const make = (tag,attrs,text) => {const el=document.createElementNS(ns,tag); Object.entries(attrs||{}).forEach(([key,val])=>el.setAttribute(key,String(val))); if(text!==undefined)el.textContent=String(text);svg.append(el);return el;};
  const gridValues=[0,.25,.5,.75,1];
  gridValues.forEach(v=>{
    const y = top + innerH * (1-v);
    make('line',{x1:left,x2:width-right,y1:y,y2:y,class:'trend-grid'});
    make('text',{x:left-7,y:y+4,'text-anchor':'end',class:'trend-axis'},String(Math.round(max*v)));
  });
  const points = data.map((d,i)=>[scaleX(i),scaleY(d.total)]);
  const areaPoints = `${left},${top+innerH} ` + points.map(p=>p.join(',')).join(' ') + ` ${width-right},${top+innerH}`;
  const defs = document.createElementNS(ns,'defs');
  const grad=document.createElementNS(ns,'linearGradient');grad.id='trendGradient';grad.setAttribute('x1','0');grad.setAttribute('x2','0');grad.setAttribute('y1','0');grad.setAttribute('y2','1');
  [['0%','#2b6799','.18'],['100%','#2b6799','0']].forEach(([offset,color,opacity])=>{const stop=document.createElementNS(ns,'stop');stop.setAttribute('offset',offset);stop.setAttribute('stop-color',color);stop.setAttribute('stop-opacity',opacity);grad.append(stop);});defs.append(grad);svg.append(defs);
  make('polygon',{points:areaPoints,fill:'url(#trendGradient)'});
  make('polyline',{points:points.map(p=>p.join(',')).join(' '),class:'trend-line'});
  const indices = Array.from(new Set([0,Math.floor((data.length-1)/4),Math.floor((data.length-1)/2),Math.floor(3*(data.length-1)/4),data.length-1]));
  indices.forEach(i=>{
    make('text',{x:scaleX(i),y:height-8,'text-anchor':i===0?'start':i===data.length-1?'end':'middle',class:'trend-axis'},data[i].ano);
  });
  points.forEach((p,i)=>{if(data.length<20||i===data.length-1||i%Math.max(1,Math.ceil(data.length/12))===0){const circle=make('circle',{cx:p[0],cy:p[1],r:3,class:'trend-dot'});const title=document.createElementNS(ns,'title');title.textContent=`${data[i].ano}: ${formatInt(data[i].total)} desastres`;circle.append(title);}});
  container.append(svg);
}
async function loadOverview() {
  const response = await getJson('/api/overview');
  setConnected();
  Object.entries(response.stats).forEach(([name,value])=>{const target=$(`[data-stat="${name}"]`); if(target)target.textContent=formatInt(value);});
  $('#total-records').textContent = formatInt(Object.values(response.stats).reduce((acc,v)=>acc+Number(v||0),0));
  makeBars($('#type-chart'),response.types);
  makeTrend($('#trend-chart'),response.trend);
  $('#recent-body').innerHTML = response.recent.map(row=>`<tr><td class="table-strong">#${esc(row.numero_desastre)}</td><td class="table-ellipsis" title="${esc(translatedTitle(row.titulo))}">${esc(translatedTitle(row.titulo))}</td><td>${incidentBadge(row.tipo_incidente)}</td><td>${formatDate(row.data_inicio)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty-cell">Sem dados no banco.</td></tr>';
}

async function loadOptions() {
  if (state.optionsLoaded) return;
  const result = await getJson('/api/options');
  setConnected();
  const incidentSelect=$('#filter-incident');
  result.types.forEach(row=>{
    const opt=document.createElement('option');opt.value=row.tipo;opt.textContent=incidentPT(row.tipo);incidentSelect.append(opt);
  });
  const stateSelect=$('#filter-state');
  result.states.forEach(row=>{const opt=document.createElement('option');opt.value=row.id_estado;opt.textContent=stateLabel(row.sigla_estado);stateSelect.append(opt);});
  const updateStateTitle=()=>{stateSelect.title=stateSelect.selectedOptions[0]?.textContent || '';};
  stateSelect.addEventListener('change',updateStateTitle);
  updateStateTitle();
  if(result.range){$('#filter-from').placeholder='Ex.: 1953';$('#filter-to').placeholder=`Ex.: ${result.range.ano_max||2020}`;}
  state.optionsLoaded=true;
}
function buildFilters(){const form=new FormData($('#filter-form'));const q=new URLSearchParams(); for(const [name,val] of form.entries()){const value=String(val).trim(); if(value)q.set(name,value);} q.set('page',String(state.filterPage));q.set('limit','10');return q.toString();}
async function loadDisasters() {
  $('#disasters-body').innerHTML='<tr><td colspan="7" class="empty-cell">Consultando o PostgreSQL...</td></tr>';
  const result = await getJson(`/api/disasters?${buildFilters()}`);
  setConnected();state.disasters=result.rows;state.disasterTotal=result.total;state.disasterPages=result.pages;
  $('#result-total').textContent=formatInt(result.total);
  $('#page-counter').textContent=`${result.page} / ${result.pages}`;
  $('#prev-page').disabled=result.page<=1;$('#next-page').disabled=result.page>=result.pages;
  const start=result.total?((result.page-1)*result.limit)+1:0;
  const end=Math.min(result.total,result.page*result.limit);
  $('#pagination-label').textContent=`Exibindo ${formatInt(start)}–${formatInt(end)} de ${formatInt(result.total)}`;
  $('#disasters-body').innerHTML = result.rows.map(row=>`<tr>
    <td class="table-strong">#${esc(row.numero_desastre)}</td>
    <td><div class="table-strong table-ellipsis" title="${esc(translatedTitle(row.titulo))}">${esc(translatedTitle(row.titulo))}</div><div class="table-secondary">${esc(declarationLabel(row.codigo_declaracao_fema))}</div></td>
    <td>${incidentBadge(row.tipo_incidente)}</td><td><span class="type-pill ${row.tipo_declaracao==='FM'?'pill-amber':row.tipo_declaracao==='EM'?'pill-green':''}">${esc(plain(row.tipo_declaracao))}</span></td>
    <td>${formatDate(row.data_inicio)}</td><td>${formatInt(row.localidades)}</td><td><button type="button" class="detail-trigger" data-number="${esc(row.numero_desastre)}">Detalhes ↗</button></td>
    </tr>`).join('') || '<tr><td colspan="7" class="empty-cell">Nenhum desastre encontrado. Ajuste os filtros e tente novamente.</td></tr>';
}
async function openDetail(number) {
  const overlay=$('#detail-overlay');overlay.hidden=false;
  $('#modal-content').innerHTML='<div class="placeholder">Buscando detalhes no banco...</div>';
  $('.modal').focus();
  try {
    const { disaster:d, locations }=await getJson(`/api/disasters/${encodeURIComponent(number)}`);
    $('#modal-title').textContent=`Desastre #${d.numero_desastre}`;
    const fields=[['TÍTULO',translatedTitle(d.titulo)],['TIPO DE INCIDENTE',incidentPT(d.tipo_incidente)],['TIPO DE DECLARAÇÃO',d.tipo_declaracao],['IDENTIFICADOR FEMA',declarationLabel(d.codigo_declaracao_fema)],['DATA DE INÍCIO',formatDate(d.data_inicio)],['DATA DE FIM',formatDate(d.data_fim)]];
    const bool=v=>`<span class="bool-chip ${v===true?'yes':''}">${v===true?'SIM':v===false?'NÃO':'—'}</span>`;
    $('#modal-content').innerHTML=`<div class="modal-summary">${fields.map(([name,value])=>`<div class="modal-data"><small>${name}</small><strong>${esc(plain(value))}</strong></div>`).join('')}</div><div class="modal-section-head"><h3>Localizações relacionadas</h3><small>Exibindo até 40 das ${formatInt(d.localidades)} áreas</small></div><div class="table-wrap"><table><thead><tr><th>CÓDIGO</th><th>LOCALIZAÇÃO</th><th>HM</th><th>PA</th><th>IA</th><th>IH</th></tr></thead><tbody>${locations.map(l=>`<tr><td>${esc(l.codigo_lugar)}</td><td>${esc(plain(l.area))}</td><td>${bool(l.declaracao_hm)}</td><td>${bool(l.declaracao_pa)}</td><td>${bool(l.declaracao_ia)}</td><td>${bool(l.declaracao_ih)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty-cell">Nenhuma área cadastrada.</td></tr>'}</tbody></table></div>`;
  } catch(e) { $('#modal-content').textContent=e.message; }
}
function closeDetail(){$('#detail-overlay').hidden=true;}

const reportMeta={
  states:{ eyebrow:'RELATÓRIO 01 · RANKING',title:'Estados com mais desastres',description:'Ranking de declarações de desastre associadas às áreas de cada estado.',columns:[['estado','ESTADO'],['desastres','DESASTRES DISTINTOS'],['registros_areas','ÁREAS AFETADAS']],label:'estado',metric:'desastres'},
  years:{eyebrow:'RELATÓRIO 02 · SÉRIE TEMPORAL',title:'Panorama anual dos desastres',description:'Quantidade de desastres e incidentes agrupados pelo ano do início.',columns:[['ano','ANO'],['desastres','DESASTRES'],['incidentes','INCIDENTES']],label:'ano',metric:'desastres'},
  assistance:{eyebrow:'RELATÓRIO 03 · ASSISTÊNCIAS',title:'Programas de assistência por incidente',description:'Número de desastres com assistência individual (IA) ou pública (PA), por tipo de incidente.',columns:[['tipo','INCIDENTE'],['desastres','DESASTRES'],['com_ia','COM IA'],['com_pa','COM PA']],label:'tipo',metric:'desastres'},
  declarations:{eyebrow:'RELATÓRIO 04 · DISTRIBUIÇÃO POR CATEGORIA',title:'Desastres por tipo de declaração',description:'Quantidade de desastres agrupados por tipo de declaração da FEMA. Consulta da página 27 do PDF.',columns:[['tipo_declaracao','DECLARAÇÃO'],['total_desastres','TOTAL DE DESASTRES']],label:'tipo_declaracao',metric:'total_desastres',source:'PDF · SEÇÃO 11 · PÁG. 27'},
  states_pdf:{eyebrow:'RELATÓRIO 05 · RANKING GEOGRÁFICO',title:'Desastres por estado — consulta do PDF',description:'Conta desastres distintos em áreas vinculadas a condados por meio da junção de quatro tabelas. Áreas sem condado não entram neste resultado.',columns:[['sigla_estado','ESTADO'],['total_desastres','TOTAL DE DESASTRES']],label:'sigla_estado',metric:'total_desastres',source:'PDF · SEÇÃO 11 · PÁG. 28'},
  months:{eyebrow:'RELATÓRIO 06 · DISTRIBUIÇÃO TEMPORAL',title:'Incidentes por mês',description:'Agrupa os incidentes pelo mês de início, considerando todos os anos da amostra. Consulta da página 29 do PDF.',columns:[['mes','MÊS'],['total_incidentes','TOTAL DE INCIDENTES']],label:'mes',metric:'total_incidentes',source:'PDF · SEÇÃO 11 · PÁG. 29'}
};
const monthNames=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const declarationNames={DR:'DR — Grande desastre',EM:'EM — Emergência',FM:'FM — Incêndio'};
function reportValue(key,value){
  if(isStateColumn(key)) return stateLabel(value);
  if(key==='mes') return monthNames[Number(value)-1] || plain(value);
  if(key==='tipo_declaracao') return Object.hasOwn(declarationNames,value)?declarationNames[value]:plain(value);
  if(key==='tipo')return incidentPT(value);
  return plain(value);
}
let reportRequest=0;
async function loadReport(type) {
  const request=++reportRequest;
  state.currentReport=type;
  state.reportRows=[];
  $('#export-report').disabled=true;
  $('#copy-report-sql').disabled=true;
  $('#report-sql').textContent='Consultando o PostgreSQL...';
  $('#report-thead').innerHTML='';$('#report-tbody').innerHTML='';
  $('#report-month-option').hidden=type!=='months';
  const allMonths=type==='months'&&$('#report-all-months').checked;
  $('#report-limit').textContent=allMonths?'TODOS OS MESES':'LIMIT 10';
  $$('[data-report]').forEach(b=>{const yes=b.dataset.report===type;b.classList.toggle('active',yes);b.setAttribute('aria-selected',String(yes));});
  const meta=reportMeta[type];$('#report-eyebrow').textContent=meta.eyebrow;$('#report-title').textContent=meta.title;$('#report-description').textContent=meta.description;$('#report-source').textContent=meta.source||'RELATÓRIO COMPLEMENTAR';
  $('#report-visual').innerHTML='<div class="placeholder">Consultando o PostgreSQL...</div>';
  const result=await getJson(`/api/reports/${encodeURIComponent(allMonths?'months_all':type)}`);
  if (request!==reportRequest) return;
  $('#report-sql').textContent=result.sql;$('#copy-report-sql').disabled=false;$('#export-report').disabled=false;
  setConnected();state.reportRows=result.rows;state.reportLoaded=true;
  const rows=result.rows;const max=Math.max(...rows.map(r=>Number(r[meta.metric]||0)),1);
  $('#report-visual').innerHTML=rows.map(row=>`<div class="report-vis-row${isStateColumn(meta.label)?' report-vis-state':''}"><label title="${esc(reportValue(meta.label,row[meta.label]))}">${esc(reportValue(meta.label,row[meta.label]))}</label><div class="report-vis-track"><div class="report-vis-fill${meta.label==='tipo'?' incident-fill':''}" style="${meta.label==='tipo'?incidentStyle(row[meta.label]):''}width:${Math.max(0,Math.min(100,(Number(row[meta.metric]||0)/max*100))).toFixed(2)}%"></div></div><b>${formatInt(row[meta.metric])}</b></div>`).join('') || '<div class="placeholder">Sem resultados para este relatório.</div>';
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) $('#report-visual').animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:320,easing:'ease-out'});
  $('#report-thead').innerHTML=`<tr>${meta.columns.map(([key,title])=>`<th>${title}</th>`).join('')}</tr>`;
  $('#report-tbody').innerHTML=rows.map(row=>`<tr>${meta.columns.map(([key])=>`<td>${key==='tipo'?incidentBadge(row[key]):key==='mes'||key==='tipo_declaracao'||isStateColumn(key)?esc(reportValue(key,row[key])):key===meta.metric||typeof row[key]==='number'?formatInt(row[key]):esc(plain(row[key]))}</td>`).join('')}</tr>`).join('') || '<tr><td class="empty-cell">Sem dados.</td></tr>';
}
function downloadCSV(filename,columns,rows) {
  if(!rows.length){alert('Não há registros para exportar nesta consulta.');return;}
  const safeCell=value=>{
    let raw=value===null||value===undefined?'':String(value);
    if(/^[=+@\-]/.test(raw)) raw="'"+raw;
    return `"${raw.replace(/"/g,'""')}"`;
  };
  const output='\uFEFF'+[columns.map(c=>safeCell(c[1])).join(';'),...rows.map(row=>columns.map(c=>safeCell(row[c[0]])).join(';'))].join('\r\n');
  const url=URL.createObjectURL(new Blob([output],{type:'text/csv;charset=utf-8;'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// Catálogo acadêmico: os comandos exibidos são enviados pelo servidor, nunca editados pelo usuário.
const workState={catalog:null,mode:'queries',selected:null,rows:[],columns:[],request:0};
const numberText=n=>Number(n).toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3});
async function copyText(value,button){
  try {
    if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(value);
    else {const field=document.createElement('textarea');field.value=value;field.style.position='fixed';field.style.opacity='0';document.body.append(field);field.select();const ok=document.execCommand('copy');field.remove();if(!ok)throw Error('Cópia indisponível');}
    const original=button.textContent;button.textContent='Copiado!';setTimeout(()=>{button.textContent=original;},1200);
  }catch{alert('Não foi possível copiar automaticamente. Selecione o SQL e use Ctrl+C.');}
}
async function loadWorkCatalog(){
  if(workState.catalog)return;
  workState.catalog=await getJson('/api/trabalho/catalogo');
  setWorkMode(workState.mode);
}
function workItems(){
  if(!workState.catalog)return [];
  if(workState.mode==='compare')return workState.catalog.comparisons;
  return workState.catalog.queries.filter(q=>workState.mode==='special'?q.limitedForSite:!q.limitedForSite);
}
function setWorkMode(mode){
  workState.mode=mode;
  $$('[data-work-mode]').forEach(b=>{const active=b.dataset.workMode===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  const items=workItems();const select=$('#work-select');select.replaceChildren();
  let lastCategory='',group=null;
  for(const item of items){
    const category=item.category||'Comparações do PDF';
    if(category!==lastCategory){group=document.createElement('optgroup');group.label=category;select.append(group);lastCategory=category;}
    const opt=document.createElement('option');opt.value=item.id;opt.textContent=`${item.id.slice(1)} · ${item.title}`;group.append(opt);
  }
  select.disabled=!items.length;$('#work-run').disabled=!items.length;
  selectWork(items[0]?.id);
}
function selectWork(id){
  const item=workItems().find(q=>q.id===id);if(!item)return;
  ++workState.request;workState.selected=item;workState.rows=[];workState.columns=[];
  const compare=workState.mode==='compare';
  $('#work-single').hidden=compare;$('#work-comparison').hidden=!compare;$('#work-run').disabled=false;
  $('#work-run').textContent=compare?'Executar as duas formas →':'Executar consulta →';
  $('#work-panel-title').textContent=item.title;
  $('#work-eyebrow').textContent=compare?'SEÇÃO 9 · COMPARAÇÃO DE EFICIÊNCIA':workState.mode==='special'?'SEÇÃO 10 · DATAS E TEXTOS':`SEÇÃO 8 · ${item.category.toUpperCase()}`;
  $('#work-description').textContent=compare?'Duas formulações do mesmo objetivo de recuperação. Compare os resultados e os tempos.':item.description;
  $('#work-notice').textContent=compare?'Tempos do PDF são históricos. O novo teste usa EXPLAIN ANALYZE no Render, em uma execução por forma. Cache, plano e carga do servidor podem afetar o resultado. Sem ORDER BY, as 10 linhas exibidas podem variar.':item.limitedForSite?'Consulta da seção 10 (tipos não convencionais no PDF). Acrescentamos LIMIT 10 apenas para apresentação.':'Comando da seção 8 do PDF, limitado a 10 linhas. Sem ORDER BY, as linhas retornadas podem variar.';
  if(!compare){
    $('#work-page').textContent=`PDF · PÁG. ${item.page}`;$('#work-sql').textContent=item.sql;
    $('#work-table').innerHTML='<p class="placeholder">Execute para obter os registros.</p>';$('#work-count').textContent='';$('#export-work').disabled=true;
  }else{
    $('#comparison-source').textContent=`PDF · PÁG. ${item.page} — ${item.conclusion}`;
    $('#comparison-summary').textContent='';
    $('#comparison-grid').innerHTML=item.forms.map((sql,index)=>`<article class="comparison-form"><div class="academic-toolbar"><h3>Forma ${index+1}</h3><button type="button" class="btn btn-outline" data-copy-form="${index}">Copiar SQL</button></div><div class="comparison-time"><span>Tempo registrado no PDF</span><strong>${numberText(item.times[index])} ms</strong><span>Execução atual (EXPLAIN ANALYZE)</span><strong id="comparison-time-${index}">—</strong><span id="comparison-plan-${index}"></span></div><pre tabindex="0">${esc(sql)}</pre><div class="report-table-heading"><h3>Resultado</h3><span>LIMIT 10</span></div><div class="table-wrap" id="comparison-result-${index}"><p class="placeholder">Aguardando execução.</p></div></article>`).join('');
  }
}
function workCell(key,value){
  if(value===null||value===undefined)return 'NULL';
  if(isStateColumn(key))return esc(stateLabel(value));
  if(key==='codigo_declaracao_fema')return esc(declarationLabel(value));
  if(key==='titulo'||key==='Titulo do desastre')return esc(translatedTitle(value));
  if(key==='tipo_incidente')return incidentBadge(value);
  if(key==='data_inicio'||key==='data_fim')return esc(formatDate(value));
  if(typeof value==='boolean')return value?'TRUE':'FALSE';
  return esc(String(value));
}
function renderWorkTable(container,columns,rows){
  container.innerHTML=rows.length?`<table><thead><tr>${columns.map(key=>`<th>${esc(key)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${columns.map(key=>`<td>${workCell(key,row[key])}</td>`).join('')}</tr>`).join('')}</tbody></table>`:'<p class="placeholder">Nenhum registro encontrado.</p>';
}
async function executeWork(){
  const item=workState.selected;if(!item)return;
  const compare=workState.mode==='compare';const request=++workState.request;
  $('#work-run').disabled=true;$('#export-work').disabled=true;
  if(compare){$('#comparison-summary').textContent='Executando as duas formas...';for(let i=0;i<2;i++){$(`#comparison-time-${i}`).textContent='—';$(`#comparison-plan-${i}`).textContent='';$(`#comparison-result-${i}`).innerHTML='<p class="placeholder">Consultando PostgreSQL...</p>';}}
  else {$('#work-table').innerHTML='<p class="placeholder">Consultando PostgreSQL...</p>';$('#work-count').textContent='';}
  try{
    const result=await getJson(`/api/trabalho/${compare?'comparacao':'consulta'}/${encodeURIComponent(item.id)}`);
    if(request!==workState.request)return;
    setConnected();
    if(compare){
      result.forms.forEach((f,i)=>{$(`#comparison-time-${i}`).textContent=numberText(f.execution_ms)+' ms';$(`#comparison-plan-${i}`).textContent='Planejamento: '+numberText(f.planning_ms)+' ms';renderWorkTable($(`#comparison-result-${i}`),f.columns,f.rows);});
      const [a,b]=result.forms.map(f=>f.execution_ms);$('#comparison-summary').textContent=a===b?'As duas formas tiveram o mesmo tempo medido nesta execução.':`Nesta execução, a forma ${a<b?'1':'2'} teve menor tempo. Isso não garante superioridade em outros testes.`;
    }else{workState.rows=result.rows;workState.columns=result.columns;renderWorkTable($('#work-table'),result.columns,result.rows);$('#work-count').textContent=`${result.rows.length} registro(s) retornado(s).`;$('#export-work').disabled=!result.rows.length;}
  }catch(error){if(request!==workState.request)return;if(compare)$('#comparison-summary').textContent=error.message;else $('#work-table').textContent=error.message;showError(error);}
  finally{if(request===workState.request)$('#work-run').disabled=false;}
}
async function loadModelCounts(){
  const {stats}=await getJson('/api/overview');
  const baseline=[['estado','estados',59],['condado','condados',1556],['localizacao','localizacoes',1627],['incidente','incidentes',1099],['desastre','desastres',1240],['desastre_afetou_lugar','areas_afetadas',2211],['incidente_ocorre_local','ocorrencias',2208]];
  const total=baseline.reduce((acc,[,key])=>acc+Number(stats[key]||0),0);
  $('#model-counts').innerHTML=baseline.map(([table,key,count])=>`<tr><td>${table}</td><td>${formatInt(count)}</td><td>${formatInt(stats[key])}</td></tr>`).join('')+`<tr><td><strong>TOTAL</strong></td><td><strong>10.000</strong></td><td><strong>${formatInt(total)}</strong></td></tr>`;
  const matches=baseline.every(([,key,count])=>Number(stats[key])===count);
  $('#model-count-status').textContent=matches?'As sete contagens coincidem com o PDF. Isso confirma as quantidades, não a igualdade de cada registro.':'As contagens atuais diferem da amostra documentada; o banco pode ter sido atualizado.';setConnected();
}

function bindEvents() {
  $$('.nav-item').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.section)));
  $('[data-nav="overview"]').addEventListener('click',e=>{e.preventDefault();navigate('overview');});
  $('#hero-explore').addEventListener('click',()=>navigate('disasters'));
  $('#see-all').addEventListener('click',()=>navigate('disasters'));
  $('#show-schema').addEventListener('click',()=>navigate('about'));
  $('#menu-toggle').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
  $('#retry-button').addEventListener('click',()=>{
    if(state.section==='overview')loadOverview().catch(showError);
    else if(state.section==='disasters'){loadOptions().then(loadDisasters).catch(showError);}
    else if(state.section==='reports')loadReport(state.currentReport).catch(showError);
    else if(state.section==='work')loadWorkCatalog().catch(showError);
    else if(state.section==='about')loadModelCounts().catch(showError);
    else getJson('/api/health').then(setConnected).catch(showError);
  });
  $('#filter-form').addEventListener('submit',e=>{e.preventDefault();state.filterPage=1;loadDisasters().catch(showError);});
  $('#clear-filters').addEventListener('click',()=>{$('#filter-form').reset();$('#filter-state').dispatchEvent(new Event('change'));state.filterPage=1;loadDisasters().catch(showError);});
  $('#prev-page').addEventListener('click',()=>{if(state.filterPage>1){state.filterPage--;loadDisasters().catch(showError);}});
  $('#next-page').addEventListener('click',()=>{if(state.filterPage<state.disasterPages){state.filterPage++;loadDisasters().catch(showError);}});
  $('#disasters-body').addEventListener('click',e=>{const btn=e.target.closest('[data-number]');if(btn)openDetail(btn.dataset.number);});
  $('#close-detail').addEventListener('click',closeDetail);
  $('#detail-overlay').addEventListener('click',e=>{if(e.target===$('#detail-overlay'))closeDetail();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDetail();});
  $$('[data-report]').forEach(tab=>tab.addEventListener('click',()=>loadReport(tab.dataset.report).catch(showError)));
  $('#export-disasters').addEventListener('click',()=>downloadCSV(`desastres_pagina_${state.filterPage}.csv`,[['numero_desastre','Número'],['titulo','Título'],['tipo_incidente','Incidente'],['tipo_declaracao','Declaração'],['data_inicio','Data início'],['localidades','Áreas']],state.disasters));
  $('#export-report').addEventListener('click',()=>downloadCSV(`relatorio_${state.currentReport}.csv`,reportMeta[state.currentReport].columns,state.reportRows));
  $('#report-all-months').addEventListener('change',()=>loadReport('months').catch(showError));
  $('#copy-report-sql').addEventListener('click',e=>copyText($('#report-sql').textContent,e.currentTarget));
  $$('[data-work-mode]').forEach(b=>b.addEventListener('click',()=>setWorkMode(b.dataset.workMode)));
  $('#work-select').addEventListener('change',e=>selectWork(e.target.value));
  $('#work-run').addEventListener('click',executeWork);
  $('#copy-work-sql').addEventListener('click',e=>copyText($('#work-sql').textContent,e.currentTarget));
  $('#comparison-grid').addEventListener('click',e=>{const btn=e.target.closest('[data-copy-form]');if(btn&&workState.selected?.forms)copyText(workState.selected.forms[Number(btn.dataset.copyForm)],btn);});
  $('#export-work').addEventListener('click',()=>downloadCSV(`consulta_${workState.selected.id}.csv`,workState.columns.map(c=>[c,c]),workState.rows));
  $('#copy-ddl').addEventListener('click',e=>copyText($('#model-ddl').textContent,e.currentTarget));
  $('#about-work').addEventListener('click',()=>navigate('work'));
  window.addEventListener('hashchange',handleHash);
}

async function init() {
  initTheme();
  bindEvents();
  const hashSection=Object.keys(hashNames).find(k=>hashNames[k]===location.hash.replace('#',''));
  if(hashSection && hashSection!=='overview')navigate(hashSection,false);
  try {await loadOverview();} catch(error) {showError(error);}
}
init();
