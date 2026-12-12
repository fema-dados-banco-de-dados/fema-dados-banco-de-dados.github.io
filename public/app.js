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

const sectionNames = { overview: 'Visão geral', disasters: 'Explorar desastres', reports: 'Relatórios SQL', about: 'Sobre o projeto' };
const hashNames = { overview: 'visao-geral', disasters: 'desastres', reports: 'relatorios', about: 'sobre' };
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
  result.states.forEach(row=>{const opt=document.createElement('option');opt.value=row.id_estado;opt.textContent=row.sigla_estado;stateSelect.append(opt);});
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
    <td><div class="table-strong table-ellipsis" title="${esc(translatedTitle(row.titulo))}">${esc(translatedTitle(row.titulo))}</div><div class="table-secondary">${esc(plain(row.codigo_declaracao_fema))}</div></td>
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
    const fields=[['TÍTULO',translatedTitle(d.titulo)],['TIPO DE INCIDENTE',incidentPT(d.tipo_incidente)],['TIPO DE DECLARAÇÃO',d.tipo_declaracao],['IDENTIFICADOR FEMA',d.codigo_declaracao_fema],['DATA DE INÍCIO',formatDate(d.data_inicio)],['DATA DE FIM',formatDate(d.data_fim)]];
    const bool=v=>`<span class="bool-chip ${v===true?'yes':''}">${v===true?'SIM':v===false?'NÃO':'—'}</span>`;
    $('#modal-content').innerHTML=`<div class="modal-summary">${fields.map(([name,value])=>`<div class="modal-data"><small>${name}</small><strong>${esc(plain(value))}</strong></div>`).join('')}</div><div class="modal-section-head"><h3>Localizações relacionadas</h3><small>Exibindo até 40 das ${formatInt(d.localidades)} áreas</small></div><div class="table-wrap"><table><thead><tr><th>CÓDIGO</th><th>LOCALIZAÇÃO</th><th>HM</th><th>PA</th><th>IA</th><th>IH</th></tr></thead><tbody>${locations.map(l=>`<tr><td>${esc(l.codigo_lugar)}</td><td>${esc(plain(l.area))}</td><td>${bool(l.declaracao_hm)}</td><td>${bool(l.declaracao_pa)}</td><td>${bool(l.declaracao_ia)}</td><td>${bool(l.declaracao_ih)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty-cell">Nenhuma área cadastrada.</td></tr>'}</tbody></table></div>`;
  } catch(e) { $('#modal-content').textContent=e.message; }
}
function closeDetail(){$('#detail-overlay').hidden=true;}

const reportMeta={
  states:{ eyebrow:'RELATÓRIO 01 · RANKING',title:'Estados com mais desastres',description:'Ranking de declarações de desastre associadas às áreas de cada estado.',columns:[['estado','ESTADO'],['desastres','DESASTRES DISTINTOS'],['registros_areas','ÁREAS AFETADAS']],label:'estado',metric:'desastres'},
  years:{eyebrow:'RELATÓRIO 02 · SÉRIE TEMPORAL',title:'Panorama anual dos desastres',description:'Quantidade de desastres e incidentes agrupados pelo ano do início.',columns:[['ano','ANO'],['desastres','DESASTRES'],['incidentes','INCIDENTES']],label:'ano',metric:'desastres'},
  assistance:{eyebrow:'RELATÓRIO 03 · ASSISTÊNCIAS',title:'Programas de assistência por incidente',description:'Número de desastres com assistência individual (IA) ou pública (PA), por tipo de incidente.',columns:[['tipo','INCIDENTE'],['desastres','DESASTRES'],['com_ia','COM IA'],['com_pa','COM PA']],label:'tipo',metric:'desastres'}
};
async function loadReport(type) {
  state.currentReport=type;
  $$('.report-tab').forEach(b=>{const yes=b.dataset.report===type;b.classList.toggle('active',yes);b.setAttribute('aria-selected',String(yes));});
  const meta=reportMeta[type];$('#report-eyebrow').textContent=meta.eyebrow;$('#report-title').textContent=meta.title;$('#report-description').textContent=meta.description;
  $('#report-visual').innerHTML='<div class="placeholder">Consultando o PostgreSQL...</div>';
  const result=await getJson(`/api/reports/${encodeURIComponent(type)}`);
  if (state.currentReport !== type) return;
  setConnected();state.reportRows=result.rows;state.reportLoaded=true;
  const rows=result.rows;const max=Math.max(...rows.map(r=>Number(r[meta.metric]||0)),1);
  $('#report-visual').innerHTML=rows.map(row=>`<div class="report-vis-row"><label title="${esc(meta.label==='tipo'?incidentPT(row[meta.label]):plain(row[meta.label]))}">${esc(meta.label==='tipo'?incidentPT(row[meta.label]):plain(row[meta.label]))}</label><div class="report-vis-track"><div class="report-vis-fill${meta.label==='tipo'?' incident-fill':''}" style="${meta.label==='tipo'?incidentStyle(row[meta.label]):''}width:${Math.max(0,Math.min(100,(Number(row[meta.metric]||0)/max*100))).toFixed(2)}%"></div></div><b>${formatInt(row[meta.metric])}</b></div>`).join('') || '<div class="placeholder">Sem resultados para este relatório.</div>';
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) $('#report-visual').animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:320,easing:'ease-out'});
  $('#report-thead').innerHTML=`<tr>${meta.columns.map(([key,title])=>`<th>${title}</th>`).join('')}</tr>`;
  $('#report-tbody').innerHTML=rows.map(row=>`<tr>${meta.columns.map(([key])=>`<td>${key==='tipo'?incidentBadge(row[key]):typeof row[key]==='number'?formatInt(row[key]):esc(plain(row[key]))}</td>`).join('')}</tr>`).join('') || '<tr><td class="empty-cell">Sem dados.</td></tr>';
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
    else getJson('/api/health').then(setConnected).catch(showError);
  });
  $('#filter-form').addEventListener('submit',e=>{e.preventDefault();state.filterPage=1;loadDisasters().catch(showError);});
  $('#clear-filters').addEventListener('click',()=>{$('#filter-form').reset();state.filterPage=1;loadDisasters().catch(showError);});
  $('#prev-page').addEventListener('click',()=>{if(state.filterPage>1){state.filterPage--;loadDisasters().catch(showError);}});
  $('#next-page').addEventListener('click',()=>{if(state.filterPage<state.disasterPages){state.filterPage++;loadDisasters().catch(showError);}});
  $('#disasters-body').addEventListener('click',e=>{const btn=e.target.closest('[data-number]');if(btn)openDetail(btn.dataset.number);});
  $('#close-detail').addEventListener('click',closeDetail);
  $('#detail-overlay').addEventListener('click',e=>{if(e.target===$('#detail-overlay'))closeDetail();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDetail();});
  $$('.report-tab').forEach(tab=>tab.addEventListener('click',()=>loadReport(tab.dataset.report).catch(showError)));
  $('#export-disasters').addEventListener('click',()=>downloadCSV(`desastres_pagina_${state.filterPage}.csv`,[['numero_desastre','Número'],['titulo','Título'],['tipo_incidente','Incidente'],['tipo_declaracao','Declaração'],['data_inicio','Data início'],['localidades','Áreas']],state.disasters));
  $('#export-report').addEventListener('click',()=>downloadCSV(`relatorio_${state.currentReport}.csv`,reportMeta[state.currentReport].columns,state.reportRows));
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
