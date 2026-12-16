/* AI 预测中心：视图只读取演示/历史适配器，不执行模型训练或现场控制。 */
(() => {
  'use strict';
  if (!window.TwinSession?.requirePermission('AI预测中心')) return;
  const D = window.TwinAICenterData;
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const HOUR = 3600000, DAY = HOUR * 24;
  const labels = {demo:'演示场景', replay:'历史实测回放', live:'真实接口'};
  const date = (time, full = false) => Number.isFinite(Number(time)) ? new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai',year:full?'numeric':undefined,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(Number(time))).replaceAll('/','-') : '—';
  const day = time => new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit'}).format(new Date(time));
  const num = (value, digits = 2) => Number.isFinite(value) ? value.toLocaleString('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '—';
  const saved = {};
  const initial = D.models.find(m => m.id === location.hash.slice(1)) || D.models.find(m => m.id === 'm10');
  const state = {modelId:initial.id,metricId:null,source:'demo',step:initial.id==='m11'?1440:60,horizon:72,tab:'analysis',anchor:Math.floor(Date.now() / 300000) * 300000,settings:saved,page:0,detail:[],selectedTime:null};
  let data, chart, outputRecords=[];
  const model = () => D.models.find(m=>m.id===state.modelId);
  const settings = () => {
    const entry = state.settings[state.modelId] || {};
    return {cadence:[5,15,60,1440].includes(+entry.cadence)?+entry.cadence:state.modelId==='m11'?1440:5,
      horizon:[24,48,72].includes(+entry.horizon)?+entry.horizon:72,
      threshold:entry.thresholds?.[state.metricId] ?? null};
  };
  const isEvents = () => model().kind === 'events';
  const isClass = () => ['classification','diagnostic','instrument','instruments'].includes(model().kind);
  const finiteRows = rows => (rows || []).filter(r => Number.isFinite(r.value));
  const sourceText = () => data.isSynthetic?'演示':state.source==='replay'?'实测回放':'未接入';
  const metric = () => data.metric || model().metrics?.find(m=>m.id===state.metricId) || model().metrics?.[0] || {label:'事件',unit:'',digits:2};
  const threshold = () => {
    const value=settings().threshold;
    if(value!==null && value!=='' && Number.isFinite(+value))return {value:+value,label:'本机分析参考'};
    if(state.source==='demo' && state.modelId==='m10')return {value:20,label:'演示参考'};
    return null;
  };
  const badge = (text, kind='demo') => `<span class="badge is-${kind}">${esc(text)}</span>`;
  function renderModels() {
    const q=$('modelSearch').value.trim().toLowerCase();
    const groups=[...new Set(D.models.map(m=>m.group))];
    $('modelList').innerHTML=groups.map(group=>{
      const rows=D.models.filter(m=>m.group===group && (m.name+' '+m.id+' '+(m.shortName||'')).toLowerCase().includes(q));
      return rows.length?`<div class="group-title">${esc(group)}</div>`+rows.map(m=>`<button class="model-item ${m.id===state.modelId?'is-active':''}" data-model="${m.id}" aria-pressed="${m.id===state.modelId}" title="${esc(m.name)}"><span class="model-item-name">${esc(m.shortName||m.name)}</span><span class="model-availability">示例</span></button>`).join(''):'';
    }).join('') || '<p class="text-muted">没有匹配的模型</p>';
  }
  function build() {
    data = D.build({modelId:state.modelId,metricId:state.metricId,source:state.source,step:state.step,horizon:state.horizon,anchor:state.anchor});
    state.metricId=data.metric?.id||state.metricId;
    data.history ||= []; data.future ||= []; data.events ||= []; data.inputRows ||= [];
    data.future=data.future.map(r=>({...r,time:r.end??r.time}));
    data.events=[...data.events].sort((a,b)=>a.time-b.time);
    data.start ??= data.range?.start; data.anchor ??= data.range?.anchor; data.end ??= data.range?.end;
  }
  function renderContext() {
    const m=model(), mt=metric();
    $('pageTitle').textContent=m.name;
    const topic=isEvents()?'清洗事件时机':state.modelId==='m7'?'仪表异常记录':mt.label+(mt.unit?' ('+mt.unit+')':'');
    $('pageDescription').textContent=`${topic} · ${{UF:'超滤系统',RO:'反渗透系统',SYSTEM:'双膜系统'}[m.processGroup]||'双膜系统'}`;
    $('sourceBadge').textContent=labels[state.source]; $('sourceBadge').className='badge is-'+state.source;
    $('sourceSelect').value=state.source; $('railSource').textContent=labels[state.source];
    $('metricSelect').innerHTML=(m.metrics||[]).map(x=>`<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')||'<option value="">事件 / 诊断</option>';
    $('metricSelect').value=state.metricId||'';
    $('metricSelect').disabled=(m.metrics||[]).length<2||isEvents()||isClass();
    if(isEvents()||state.modelId==='m7')$('metricSelect').innerHTML=`<option value="${esc(state.metricId)}">${esc(topic)}</option>`;
    $('horizonSelect').value=state.horizon;
    document.querySelectorAll('[data-step]').forEach(b=>{b.classList.toggle('is-active',+b.dataset.step===state.step);b.setAttribute('aria-pressed',+b.dataset.step===state.step);b.disabled=state.modelId==='m11'&&+b.dataset.step!==1440;});
    $('chartTitle').textContent=isEvents()?'清洗时机与计划':state.modelId==='m11'?'每日评估记录':state.modelId==='m7'?'仪表异常核查记录':mt.label+'趋势';
    $('chartContext').textContent=`${date(data.start)} → ${date(data.end)} · 北京时间`;
    $('inputTime').textContent=data.inputRows.length?date(data.inputRows[0].time??data.anchor):'暂无快照';
    $('inputCount').textContent=`${data.inputRows.length} 项`;
    $('exportBtn').disabled=!TwinSession.can('导出Excel')||(!data.history.length&&!data.future.length&&!data.events.length);
    $('exportBtn').title=TwinSession.can('导出Excel')?'导出当前模型、来源、时间范围的全部记录（CSV）':'当前演示角色没有导出权限';

  }
  function intervals() {
    const ref=threshold(); if(!ref)return [];
    const rows=data.future.length?data.future:data.history;
    const groups=[];let group=null;
    for(const row of rows){
      const value=row.max??row.value;
      if(Number.isFinite(value)&&value>ref.value){
        if(!group){group={time:row.start??row.time,end:row.end??row.time,value,count:0};groups.push(group);}
        group.end=row.end??row.time;group.value=Math.max(group.value,value);group.count++;
      }else group=null;
    }
    return groups;
  }
  function summaries() {
    const mt=metric(), history=finiteRows(data.history),future=finiteRows(data.future);
    const last=data.lastObservation || history.at(-1), ref=threshold();
    let cells;
    if(isEvents()) {
      const futureEvents=data.events.filter(e=>e.time>data.anchor),past=data.events.filter(e=>e.time<=data.anchor);
      cells=[['历史事件',past.length,'条','最近 5 天'],['未来计划',futureEvents.length,'条',`未来 ${state.horizon} 小时`],['下一时机',futureEvents[0]?date(futureEvents[0].time):'—','','通用时机 · '+sourceText()],['输出类型','事件','','药剂与执行参数待审批来源']];
    } else if(isClass()) {
      const events=data.events, latest=events.at(-1);
      cells=[['最近记录',latest?date(latest.time):'—','',''+sourceText()],['记录数量',events.length,'条',state.modelId==='m11'?'每日评估':'按仪表记录'],['输出内容',state.modelId==='m11'?'类别 / 证据':'异常 / 核查','','不展示未经验证的概率'],['预测服务','未接入','',state.modelId==='m11'?'当前分类不代表未来预测':'当前展示记录不代表故障预报']];
    } else if(future.length) {
      const peak=Math.max(...future.map(r=>r.max??r.value));
      cells=[['最近观测',num(last?.value,mt.digits),mt.unit,last?date(last.time)+' · '+sourceText():'暂无观测'],[`${state.horizon}h 末段均值`,num(future.at(-1).value,mt.digits),mt.unit,`${state.step===1440?'24小时':state.step+'分钟'}聚合 · 演示`],['未来窗口最高',num(peak,mt.digits),mt.unit,'按原生 5 分钟示例点'],[ref?'参考线以上时段':'分析参考线',ref?intervals().length:'未设置',ref?'段':'',ref?`${ref.label} ${ref.value} ${mt.unit}`:'可在发布配置中设置']];
    } else {
      cells=[['最近观测',num(last?.value,mt.digits),mt.unit,last?date(last.time)+' · '+sourceText():'暂无可用观测'],['历史窗口最高',num(history.length?Math.max(...history.map(r=>r.max??r.value)):null,mt.digits),mt.unit,'近 5 天原始值最大值'],['历史窗口最低',num(history.length?Math.min(...history.map(r=>r.min??r.value)):null,mt.digits),mt.unit,'近 5 天原始值最小值'],['有效观测',history.reduce((s,r)=>s+(r.count||0),0).toLocaleString(),'条',data.future.length?'含预测':'未来结果未生成']];
    }
    $('summaryGrid').innerHTML=cells.map(([label,value,unit,note])=>`<div class="summary-cell"><div class="summary-label">${esc(label)}</div><div class="summary-value ${String(value).length>11?'is-text':''}">${esc(value)} <small>${esc(unit)}</small></div><div class="summary-note">${esc(note)}</div></div>`).join('');
  }
  function chartOptions() {
    const mt=metric(), axisColor='#70879f', gridColor='#20364a', ref=threshold();
    const common={backgroundColor:'transparent',animation:false,textStyle:{fontFamily:'Microsoft YaHei, sans-serif',color:'#a8bfd2'},grid:{left:65,right:24,top:42,bottom:64},legend:{top:0,right:8,itemWidth:20,itemHeight:7,textStyle:{color:'#aac0d2',fontSize:12}},tooltip:{trigger:'axis',backgroundColor:'#13263c',borderColor:'#35516b',textStyle:{color:'#e6f1fa',fontSize:12},confine:true},xAxis:{type:'time',min:data.start,max:data.end,splitNumber:8,axisLabel:{color:axisColor,fontSize:12,hideOverlap:true,formatter:v=>day(v)},axisLine:{lineStyle:{color:'#395066'}},axisTick:{show:false},splitLine:{show:true,lineStyle:{color:gridColor,type:'dashed'}}},yAxis:{type:'value',name:mt.unit,scale:true,nameTextStyle:{color:axisColor,padding:[0,20,4,0]},axisLabel:{color:axisColor,fontSize:12},splitLine:{lineStyle:{color:gridColor}},axisLine:{show:false}},dataZoom:[{type:'inside',filterMode:'none'},{type:'slider',height:20,bottom:7,borderColor:'#294157',backgroundColor:'#101f31',fillerColor:'rgba(54,210,210,.12)',dataBackground:{lineStyle:{color:'#51778b'},areaStyle:{color:'#294654'}},selectedDataBackground:{lineStyle:{color:'#36d2d2'},areaStyle:{color:'#214953'}},handleStyle:{color:'#6ecfd3',borderColor:'#6ecfd3'},textStyle:{color:'#9ab0c2'},labelFormatter:v=>date(v)}]};
    const boundary={silent:true,symbol:['none','none'],label:{formatter:'历史终点 '+date(data.anchor),color:'#c0cfdd',fontSize:12,position:'insideEndTop',rotate:0,align:'right',backgroundColor:'#142236',padding:[3,4]},lineStyle:{color:'#718499',type:'dashed'},data:[{xAxis:data.anchor}]};
    const shade={silent:true,itemStyle:{color:'rgba(245,186,89,.035)'},data:[[{xAxis:data.anchor},{xAxis:data.end}]]};
    if(isEvents()||isClass()){
      const events=data.events;
      const eventLabel=e=>state.modelId==='m11'?e.label:e.trackLabel||e.instrument||e.category||e.type||e.label||'记录';
      const tracks=[...new Set(events.map(eventLabel))];
      const points=events.map(e=>({value:[e.time,eventLabel(e)],event:e,itemStyle:{color:e.time>data.anchor?'#f5ba59':'#36d2d2'}}));
      common.grid.left=state.modelId==='m11'||state.modelId==='m7'?125:100;
      common.yAxis={type:'category',data:tracks.length?tracks:['暂无记录'],axisLabel:{color:'#a8bfd2',fontSize:12,width:105,overflow:'truncate'},axisTick:{show:false},axisLine:{show:false},splitLine:{show:true,lineStyle:{color:gridColor,type:'dashed'}}};
      common.tooltip={...common.tooltip,trigger:'item',formatter:p=>`${esc(eventLabel(p.data.event))}<br>${date(p.value[0],true)}<br>${esc(p.data.event.label||p.data.event.status||'')}<br>来源：${sourceText()}`};
      common.series=[{name:state.modelId==='m11'?'按日分类示例':isEvents()?'历史时机示例':'仪表异常示例',type:'scatter',symbol:state.modelId==='m11'?'rect':'diamond',symbolSize:15,itemStyle:{color:'#36d2d2'},data:points.filter(p=>p.value[0]<=data.anchor),markLine:boundary,markArea:shade}];
      if(isEvents())common.series.push({name:'未来计划示例',type:'scatter',symbol:'diamond',symbolSize:15,itemStyle:{color:'#f5ba59'},data:points.filter(p=>p.value[0]>data.anchor)});
    }else{
      const historicalName=data.isSynthetic?'历史示例':'历史实测',futureName='未来预测示例';
      const toPoints=rows=>rows.map(r=>({value:[r.time,r.value],row:r}));
      common.tooltip.formatter=items=>{
        const p=items.find(p=>p.data?.row);if(!p)return '';
        const r=p.data.row;return `<b>${date(r.start??r.time,true)} → ${date(r.end??r.time)}</b><br>${esc(p.seriesName)} · 时段均值 <b>${num(r.value,mt.digits)} ${esc(mt.unit)}</b><br>原始范围 ${num(r.min,mt.digits)}–${num(r.max,mt.digits)} · ${r.count||0} 点${r.flagged?'<br><span style="color:#f5ba59">含 '+r.flagged+' 条离线低质量标记（原值保留）</span>':''}`;
      };
      const refLine=ref?{silent:true,symbol:['none','none'],lineStyle:{color:'#f07881',type:'dotted'},label:{formatter:`${ref.label} ${ref.value}`,color:'#f07881',fontSize:12,position:'insideEndTop'},data:[{yAxis:ref.value}]}:null;
      const last=data.lastObservation;
      const futurePoints=toPoints(data.future);
      if(last&&data.future.length)futurePoints.unshift({value:[data.anchor,last.value],row:{...last,count:1,min:last.value,max:last.value,start:data.anchor,end:data.anchor}});
      common.series=[{name:historicalName,type:'line',data:toPoints(data.history),showSymbol:false,connectNulls:false,lineStyle:{color:'#36d2d2',width:2},itemStyle:{color:'#36d2d2'},areaStyle:{color:'rgba(54,210,210,.06)'},markLine:boundary,markArea:shade},
        {name:futureName,type:'line',data:futurePoints,showSymbol:false,lineStyle:{color:'#f5ba59',width:2,type:'dashed'},itemStyle:{color:'#f5ba59'},markLine:refLine||undefined},
        {name:'离线质量待核查',type:'scatter',symbolSize:6,itemStyle:{color:'#f07881'},data:toPoints(data.history.filter(r=>r.flagged))}];
      common.legend.data=[historicalName,...(data.future.length?[futureName]:[]),...(data.history.some(r=>r.flagged)?['离线质量待核查']:[])];
    }
    if(!data.history.length&&!data.events.length)common.graphic=[{type:'text',left:'center',top:'43%',style:{text:state.source==='replay'?'该模型暂无历史回放数据\n可切换“演示场景”查看输出结构':'真实数据与预测服务待接入\n可切换“演示场景”体验完整界面',fill:'#9aafc3',font:'14px Microsoft YaHei',textAlign:'center',lineHeight:27}}];
    else if(!data.future.length&&!data.events.some(e=>e.time>data.anchor))common.graphic=[{type:'text',left:'77%',top:'43%',style:{text:'未来结果\n未生成',fill:'#8295a8',font:'12px Microsoft YaHei',textAlign:'center',lineHeight:22}}];
    return common;
  }
  function renderChart(){
    if(!chart) {chart=echarts.init($('trendChart'),null,{renderer:'canvas'});chart.on('click',p=>{const time=Array.isArray(p.value)?p.value[0]:null;if(time)focusTime(time);});}
    chart.setOption(chartOptions(),true);
    const kind=isEvents()?'事件保留原始时机，不按粒度插值。':isClass()?(state.modelId==='m11'?'每日类别快照，不插值为5分钟分类。':'异常记录只供仪表核查，不等于故障预测。'):`按${state.step===1440?'24小时':state.step+'分钟'}时段取均值；悬停查看原始最小/最大值与点数。`;
    $('chartFootnote').textContent=`${kind} ${state.source==='demo'?'本页为场景示例，无结果的未来区间留空。':state.source==='replay'?'原始观测保留；历史预测存档、未来结果未接入。':'暂无接口数据。'} 拖动底部滑块放大，点击记录定位。`;
  }
  function eventText(e){return e.label||e.category||e.status||e.type||'记录';}
  function prepareRows(){
    if(isEvents()||isClass()) return data.events.map(e=>({time:e.time,cells:[date(e.time),eventText(e),e.time>data.anchor?'计划示例':'历史示例'],raw:e}));
    const rows=data.future.length?data.future:data.history;
    return rows.map(r=>({time:r.time,cells:[date(r.time),num(r.value,metric().digits)+(metric().unit?' '+metric().unit:''),data.future.length?'预测示例':data.isSynthetic?'历史示例':r.flagged?'实测 · 需核查':'实测'],raw:r}));
  }
  function renderTables(){
    $('inputsTable').innerHTML=data.inputRows.map(r=>`<tr title="${esc((r.label||r.name)+' · '+(r.source||'')+' · '+(r.note||''))}"><td>${esc((r.label||r.name).replace(/（原表数值）|（原表）/g,''))}</td><td class="numeric">${typeof r.value==='number'?num(r.value,r.digits??(state.source==='replay'?3:2)):esc(r.value??'—')}</td><td>${esc(r.unit||'—')}</td><td class="text-muted">${r.isSynthetic?'演示':r.unitUnverified?'原表 · 待核定':'原始表'}</td></tr>`).join('')||'<tr><td colspan="4" class="empty-cell">暂无该来源的输入快照</td></tr>';
    outputRecords=prepareRows();
    $('outputTitle').textContent=isEvents()?'计划与事件明细':isClass()?'评估记录':data.future.length?'预测时段明细':'历史时段明细';
    $('outputCount').textContent=`${outputRecords.length} 条`;
    const headers=['时刻',isEvents()||isClass()?'内容':'均值 / 单位','类型'];
    $('outputHead').innerHTML='<tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr>';
    let preview=outputRecords;
    if(isEvents())preview=outputRecords.filter(r=>r.time>data.anchor).concat(outputRecords.filter(r=>r.time<=data.anchor).slice(-2));
    else if(!data.future.length)preview=outputRecords.slice(-6);
    if(preview.length>6)preview=Array.from({length:6},(_,i)=>preview[Math.round(i*(preview.length-1)/5)]);
    $('outputRows').innerHTML=preview.map(r=>`<tr><td><button class="table-link" data-focus="${r.time}">${esc(r.cells[0])}</button></td><td class="numeric">${esc(r.cells[1])}</td><td class="text-muted">${esc(r.cells[2])}</td></tr>`).join('')||'<tr><td colspan="3" class="empty-cell">当前来源暂无结果</td></tr>';
    $('detailBtn').disabled=!outputRecords.length;
  }
  function renderInsights(){
    const mt=metric(), h=finiteRows(data.history), f=finiteRows(data.future),last=data.lastObservation||h.at(-1);
    $('insightTitle').textContent=isEvents()?'清洗决策摘要':isClass()?'诊断记录摘要':'预测摘要';
    let text;
    if(state.source==='live')text='当前尚未连接实时采集与模型服务。下面保留本模型所需的核查项，接入后由同一批次数据更新。';
    else if(state.source==='replay'&&state.modelId!=='m10')text='该模型暂无可用实测回放。可切换演示场景查看未来输出与交互结构。';
    else if(isEvents())text=`此窗口包含 ${data.events.filter(e=>e.time>data.anchor).length} 条未来清洗时机示例。选择时间点可核对对象；清洗类型、参数与协同约束需正式记录提供。`;
    else if(isClass())text=state.modelId==='m11'?'按日展示污染或损伤的类别记录。类别字典与置信数含义待确认，当前只展示明确标记的分类示例。':'逐仪表呈现待核查记录。信号冻结、跳变等现象需结合运行状态核查，不能直接认定仪表损坏。';
    else if(f.length&&last){const change=f.at(-1).value-last.value;text=`演示情景下，${state.horizon}h末段均值较当前${change>=0?'上升':'下降'} ${num(Math.abs(change),mt.digits)} ${mt.unit}。未来窗口最高 ${num(Math.max(...f.map(r=>r.max??r.value)),mt.digits)} ${mt.unit}；详见同一批次明细。`;}
    else text=h.length?`已载入 ${h.reduce((s,r)=>s+(r.count||0),0).toLocaleString()} 条${data.isSynthetic?'历史示例':'历史实测'}，截至 ${date(data.anchor,true)}。未来预测尚未生成，可先核查历史变化与输入数据。`:'当前来源暂无有效结果。';
    $('insightSummary').textContent=text;
    $('horizonSummary').innerHTML=[24,48,72].map(hour=>{const row=f.find(r=>r.time>=data.anchor+hour*HOUR);return `<div class="horizon-cell"><span>+${hour}h 末段</span><strong>${row?num(row.value,mt.digits):'—'}</strong><small>${row?esc(mt.unit):'暂无结果'}</small></div>`;}).join('');
    $('horizonSummary').hidden=isEvents()||isClass();
    const periods=intervals(),ref=threshold();
    let attention;
    if(isEvents())attention=data.events.filter(e=>e.time>data.anchor).slice(0,3).map(e=>({time:e.time,title:date(e.time),detail:eventText(e)}));
    else if(isClass())attention=data.events.slice(-3).map(e=>({time:e.time,title:date(e.time),detail:eventText(e)}));
    else if(periods.length)attention=periods.slice(0,3).map(r=>({time:r.time,title:date(r.time)+' → '+date(r.end),detail:`时段最高 ${num(r.value,mt.digits)} ${mt.unit} · 高于${ref.label}`}));
    else if(h.some(r=>r.flagged))attention=h.filter(r=>r.flagged).slice(0,3).map(r=>({time:r.time,title:date(r.time),detail:`${r.flagged} 条离线质量标记 · 原值保留`}));
    else attention=[];
    $('attentionList').innerHTML=attention.map(r=>`<button class="attention-item" data-focus="${r.time}"><strong>${esc(r.title)}</strong><span>${esc(r.detail)}</span></button>`).join('')||`<div class="attention-empty">${state.source==='live'||(!h.length&&!data.events.length)?'暂无可判断的记录':ref?'当前窗口未见高于参考线的时段':isEvents()||isClass()?'当前窗口没有待核查记录':'尚未设置分析参考线'}<small>${ref?'仅按当前来源和参考条件判断':isEvents()||isClass()?'等待正式记录或切换演示场景':'公开演示未设置现场参考线'}</small></div>`;
    const advice = operationalAdvice();
    $('adviceList').innerHTML=advice.slice(0,3).map((a,i)=>`<li class="advice-item"><span class="advice-index">${i+1}</span><div>${typeof a==='string'?esc(a):`<strong>${esc(a.title)}</strong><p>${esc(a.text||a.detail)}</p>`}</div></li>`).join('');
    const lastTime=data.lastObservation?.time??data.events.at(-1)?.time;
    const rows=[['数据截止',lastTime?date(lastTime):'暂无数据'],['历史范围','最近 5 天'],['原生输出',state.source==='live'?'待接入':state.source==='replay'?'原始历史观测':isEvents()?'事件时机':state.modelId==='m11'?'每日类别':state.modelId==='m7'?'仪表记录':'演示 5 分钟点'],['期望发布周期',settings().cadence===1440?'每天':settings().cadence+' 分钟'],['服务状态','尚未接入'],['模型来源',state.modelId==='m10'?'历史数据 / 离线试验':'规划模型 / 场景示例']];
    $('contextRows').innerHTML=rows.map(([k,v])=>`<div class="context-row"><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  }
  function operationalAdvice(){
    if(isEvents())return [
      {title:'核对清洗窗口',text:'选择候选时段，核查供水负荷、可停机时间和近期清洗记录。'},
      {title:state.modelId==='m3'?'检查双膜供水约束':'对照性能变化',text:state.modelId==='m3'?'核对UF、RO清洗是否重叠，确认缓冲水量和下游用水需求。':'结合跨膜压差、通量与可比工况，确认清洗依据。'},
      {title:'人工确认执行条件',text:'清洗类型、药剂和参数取自企业批准方案；此处只展示候选时机。'}];
    if(state.modelId==='m7')return [
      {title:'核对运行状态',text:'冻结或跳变发生时，先确认是否停机、启停或通信中断。'},
      {title:'比对相关仪表',text:'结合冗余测点、量程与校准记录，判断信号异常的来源。'},
      {title:'记录现场核查',text:'保留异常起止时间与检修结果，确认后再形成故障标签。'}];
    if(state.modelId==='m11')return [
      {title:'查看当日评估依据',text:'点击分类记录，结合压力、通量、水质和清洗反应核查。'},
      {title:'区分污染与结构失效',text:'核对检修、拆检或化验记录，不能仅靠单一运行信号认定类型。'},
      {title:'保留人工确认标签',text:'记录确认日期和证据。类型示例不作为清洗处方。'}];
    if(['m6','m10'].includes(state.modelId))return [
      {title:'核对水质变化',text:state.modelId==='m10'?'同步对照进水、产水电导率与温度，确认测量时间和仪表状态。':'同步核对进出水浊度与化验结果，确认浊度仪状态和采样时间。'},
      {title:'排查关联工况',text:'结合流量、膜前后压力和清洗记录，核查变化是否与工况有关。'},
      {title:'留存异常时段依据',text:'将关注时段与运行、校准记录关联，正式处置由现场人员确认。'}];
    return [
      {title:'确认可比基准',text:'核对温度、流量、膜面积与标准化口径，避免工况变化影响判断。'},
      {title:'对照清洗前后变化',text:'将指标变化与清洗、停机和检修记录对照，核查恢复情况。'},
      {title:'跟踪性能与水质',text:'综合压差、通量和产水表现记录核查结果，单一指标不换算膜寿命。'}];
  }
  function setTab(tab){
    state.tab=tab;document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('is-active',b.dataset.tab===tab);b.setAttribute('aria-selected',b.dataset.tab===tab);});
    ['analysis'].forEach(name=>$('tab-'+name).hidden=name!==tab);
    if(tab==='analysis')requestAnimationFrame(()=>chart?.resize());
  }
  function render(){build();renderModels();renderContext();summaries();renderTables();renderInsights();renderChart();setTab(state.tab);}
  function focusTime(time){
    if(!Number.isFinite(+time))return;
    state.selectedTime=+time;setTab('analysis');
    chart.dispatchAction({type:'dataZoom',startValue:Math.max(data.start,+time-12*HOUR),endValue:Math.min(data.end,+time+12*HOUR)});
    $('chartFootnote').textContent=`已定位 ${date(time,true)} 前后12小时；点击“重置视图”恢复。来源：${labels[state.source]}。`;
  }
  function showDetails(){
    state.page=0;state.detail=outputRecords;
    $('detailHeading').textContent=model().name+' · '+$('outputTitle').textContent;
    $('detailMeta').textContent=`${labels[state.source]} · ${date(data.start,true)} 至 ${date(data.end,true)} · 共 ${state.detail.length} 条`;
    $('detailHead').innerHTML='<tr><th>时刻</th><th>输出 / 均值</th><th>类型</th><th>原始范围 / 说明</th><th>点数</th></tr>';
    renderDetailPage();$('detailDialog').showModal();
  }
  function renderDetailPage(){
    const start=state.page*30,rows=state.detail.slice(start,start+30),mt=metric();
    $('detailBody').innerHTML=rows.map(r=>`<tr>${r.cells.map(c=>'<td>'+esc(c)+'</td>').join('')}<td>${r.raw.min!==undefined?num(r.raw.min,mt.digits)+' – '+num(r.raw.max,mt.digits):esc((r.raw.end>r.time?'截至 '+date(r.raw.end)+' · ':'')+(r.raw.evidence||r.raw.note||'场景示例，需人工核查'))}</td><td>${r.raw.count??'—'}</td></tr>`).join('');
    $('pageInfo').textContent=`${state.page+1} / ${Math.max(1,Math.ceil(state.detail.length/30))} 页 · 每页30条`;
    $('prevPage').disabled=state.page===0;$('nextPage').disabled=start+30>=state.detail.length;
  }
  function exportData(){
    if(!TwinSession.can('导出Excel'))return;
    const mt=metric(), rows=[['模型ID','模型','指标','数据来源','记录类型','时段开始/目标时间','时段结束','均值/内容','单位','最小值','最大值','原始点数','离线低质量条数','历史终点','当前视图粒度分钟']];
    const prefix=[state.modelId,model().name,isEvents()?'清洗时机':state.modelId==='m7'?'仪表异常记录':mt.label,labels[state.source]];
    if(!isEvents()&&!isClass())[...data.history.map(r=>({...r,type:data.isSynthetic?'历史示例':'历史实测'})),...data.future.map(r=>({...r,type:'未来预测示例'}))].forEach(r=>rows.push([...prefix,r.type,date(r.start??r.time,true),date(r.end??r.time,true),r.value??'',mt.unit,r.min??'',r.max??'',r.count??'',r.flagged??'',date(data.anchor,true),state.step]));
    data.events.forEach(e=>rows.push([...prefix,e.time>data.anchor?'计划示例':'历史示例',date(e.time,true),date(e.end??e.time,true),eventText(e),'','','','','',date(data.anchor,true),state.modelId==='m11'?1440:'事件']));
    if(rows.length===1)return;
    const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'})),a=document.createElement('a');
    a.href=url;a.download=`AI_${state.modelId}_${state.source}_${state.step}min_${state.horizon}h.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);
    $('chartFootnote').textContent=`已导出当前模型完整范围 ${rows.length-1} 条记录（CSV），保存位置由浏览器下载设置决定。`;
  }
  $('modelSearch').addEventListener('input',renderModels);
  window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(id===state.modelId||!D.models.some(m=>m.id===id))return;state.modelId=id;state.metricId=model().metrics[0].id;state.step=id==='m11'?1440:60;state.horizon=settings().horizon;render();});
  $('modelList').addEventListener('click',e=>{const b=e.target.closest('[data-model]');if(!b)return;state.modelId=b.dataset.model;state.metricId=model().metrics?.[0]?.id||null;state.step=state.modelId==='m11'?1440:60;state.horizon=settings().horizon;location.hash=state.modelId;document.body.classList.remove('sidebar-open');render();});
  $('sourceSelect').addEventListener('change',e=>{state.source=e.target.value;render();});
  $('metricSelect').addEventListener('change',e=>{state.metricId=e.target.value;render();});
  $('stepGroup').addEventListener('click',e=>{const b=e.target.closest('[data-step]');if(b&&!b.disabled){state.step=+b.dataset.step;render();}});
  $('horizonSelect').addEventListener('change',e=>{state.horizon=+e.target.value;render();});
  document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
  $('sidebarToggle').addEventListener('click',()=>{document.body.classList.toggle('sidebar-open');$('sidebarToggle').setAttribute('aria-expanded',document.body.classList.contains('sidebar-open'));});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-focus]');if(b)focusTime(+b.dataset.focus);});
  $('resetZoom').addEventListener('click',()=>{chart.dispatchAction({type:'dataZoom',start:0,end:100});state.selectedTime=null;renderChart();});

  $('detailBtn').addEventListener('click',showDetails);$('closeDetail').addEventListener('click',()=>$('detailDialog').close());
  $('prevPage').addEventListener('click',()=>{state.page--;renderDetailPage();});$('nextPage').addEventListener('click',()=>{state.page++;renderDetailPage();});
  $('exportBtn').addEventListener('click',exportData);
  new ResizeObserver(()=>chart?.resize()).observe($('trendChart'));
  state.metricId=model().metrics?.[0]?.id||null;state.horizon=settings().horizon;render();
})();
