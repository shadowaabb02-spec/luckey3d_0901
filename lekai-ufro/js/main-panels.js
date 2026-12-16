/* 四个面板：先选数据组，再选参数或维度/指标；配置按本机用户隔离。 */
(() => {
  'use strict';
  if (!document.getElementById('panel-custom-1')) return;
  const S=TwinSession,$=id=>document.getElementById(id);
  const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
  const groups={production:{name:'生产运行总量',items:['flow_in','flow_out','recovery','uf_flow','ro_flow','ro_conc_flow']},uf:{name:'超滤膜运行参数',items:['tmp_uf_a','tmp_uf_b','uf_flux_norm','uf_backwash_t','uf_ceb_t']},ro:{name:'反渗透膜运行参数',items:['ro_press_in','ro_press_out','ro_diff_1','ro_diff_2','ro_salt_rej','ro_perm_coef']},quality:{name:'全流程水质',items:['turb_in','turb_out','sdi_val','cond_in','cond_out','ph_val','orp_val','cl2_val','temp_val','cod_val','hardness_val']},tank:{name:'水箱液位',items:['raw_level','uf_level','ro_level','soft_level','chem_level']},dose:{name:'药剂投加',items:['dose_bac','dose_red','dose_sca','dose_acid','dose_alkali']},filter:{name:'过滤器压差',items:['self_clean_diff','multi_diff','sec_filter_diff']},energy:{name:'泵、气源与能耗',items:['pump_hp_freq','pump_hp_curr','air_press','energy_total','energy_perton','chem_total']},all:{name:'全部参数（自定义组合）',items:Object.keys(mainMetricsDict)}};
  const legacyCharts={chart_flow:['flow_out','recovery'],chart_wq:['turb_out','cond_out'],chart_eng:['energy_perton'],chart_press:['tmp_uf_a','ro_diff_1'],chart_level:['raw_level','uf_level','soft_level'],chart_dose:['dose_bac','dose_red','dose_sca'],chart_pump:['pump_hp_freq','ro_press_in'],chart_sdi:['sdi_val','orp_val']};
  let owner=null,target='',mode='data',selected=[];
  const MAX_DATA_ITEMS=7;
  let chartObserver=null;
  const resizeCharts=()=>Object.values(activeEcharts).forEach(c=>{if(!c.isDisposed()&&c.getDom()?.clientHeight>0)c.resize();});
  const storageKey=()=> 'lefilm_main_dashboard_user_'+(S.current()?.id??'guest');
  function load(){
    owner=S.current()?.id??'guest';
    let stored=S.read(storageKey(),null);
    // 旧公共配置仅归属原来的默认 Admin，其他用户从默认配置开始。
    if(!stored&&S.current()?.username.toLowerCase()==='admin')stored=S.read('lefilm_main_dashboard',null);
    const result={};Object.entries(defaultDashboardConfig).forEach(([id,fallback])=>{
      const value=stored?.[id]||structuredClone(fallback),items=(value.mode==='chart'?(value.metrics||legacyCharts[value.chartId]||['flow_out']):(value.items||fallback.items)).filter(k=>mainMetricsDict[k]);
      result[id]={...value,title:String(value.title||fallback.title),mode:value.mode==='chart'?'chart':'data',group:groups[value.group]?value.group:'all',items:value.mode==='chart'?items.slice(0,3):items.slice(0,MAX_DATA_ITEMS),metrics:items.slice(0,3),dimension:value.dimension==='hour'?'hour':'day',chartType:value.chartType==='bar'?'bar':'line'};
      if(!stored&&result[id].mode==='data')result[id].items=result[id].items.slice(0,MAX_DATA_ITEMS);
    });dashboardConfig=result;S.write(storageKey(),result);
  }
  window.renderCustomPanels=()=>{
    if(owner!==(S.current()?.id??'guest'))load();
    chartObserver?.disconnect();
    Object.values(activeEcharts).forEach(c=>c.dispose());activeEcharts={};
    Object.entries(dashboardConfig).forEach(([id,conf])=>{
      const panel=$(id);if(!panel)return;panel.replaceChildren();
      const side=id==='panel-custom-4'?'right':'left',toggle=node('button',null,'toggle-btn '+side+'-btn');toggle.type='button';toggle.setAttribute('aria-label','收起或恢复'+conf.title);toggle.addEventListener('click',()=>togglePanel(id,side));
      const header=node('div',null,'custom-panel-header'),title=node('div',conf.title,'module-title');title.style.cssText='margin:0;border:none;padding:0';const config=node('button','⚙ 配置','custom-config-btn');config.addEventListener('click',()=>openMainConfig(id));header.append(title,config);const content=node('div',null,'custom-panel-content '+(conf.mode==='data'?'data-panel-content':'chart-panel-content'));content.dataset.itemCount=String(conf.items?.length||0);content.id='content-'+id;panel.append(toggle,header,content);
      if(conf.mode==='data'){conf.items.forEach(key=>{const m=mainMetricsDict[key];if(!m)return;const row=node('div',null,'dynamic-data-item');row.append(node('span',m.name,'dynamic-data-name'));const value=node('div'),span=node('span',m.gen(),'dynamic-data-val');span.id='val-'+id+'-'+key;span.style.color=m.color;const unit=node('span',' '+m.unit);unit.style.cssText='font-size:11px;color:#a0b2c3';value.append(span,unit);row.append(value);content.append(row);});}
      else{const chart=node('div');chart.id='chart-'+id;chart.className='main-responsive-chart';chart.style.cssText='width:100%;height:100%;min-height:128px';content.append(chart);renderConfiguredChart(id);}
    });
    chartObserver=new ResizeObserver(()=>requestAnimationFrame(resizeCharts));
    document.querySelectorAll('.chart-panel-content').forEach(el=>chartObserver.observe(el));
    requestAnimationFrame(resizeCharts);
  };
  function renderConfiguredChart(id){const conf=dashboardConfig[id],dom=$('chart-'+id);if(!dom)return;const chart=activeEcharts['chart-'+id]||echarts.init(dom);activeEcharts['chart-'+id]=chart;const count=conf.dimension==='hour'?24:7;const times=Array.from({length:count},(_,i)=>{const d=new Date();if(conf.dimension==='hour'){d.setHours(d.getHours()-(count-1-i));return String(d.getHours()).padStart(2,'0')+':00';}d.setDate(d.getDate()-(count-1-i));return(d.getMonth()+1)+'/'+d.getDate();});const keys=conf.metrics.filter(k=>mainMetricsDict[k]);const units=[...new Set(keys.map(k=>mainMetricsDict[k].unit))];chart.setOption({animation:false,tooltip:{trigger:'axis'},legend:{top:0,textStyle:{color:'#b0c4de',fontSize:11}},grid:{top:48,left:45,right:units.length>1?76:16,bottom:30},xAxis:{type:'category',data:times,axisLabel:{color:'#8898aa',fontSize:11}},yAxis:units.map((unit,i)=>({type:'value',name:unit,position:i===0?'left':'right',offset:i>1?35:0,axisLabel:{color:'#8898aa',fontSize:11},nameTextStyle:{fontSize:11,color:'#a0b2c3'},splitLine:{show:i===0,lineStyle:{color:'rgba(255,255,255,.08)'}}})),series:keys.map(key=>({name:mainMetricsDict[key].name,type:conf.chartType,yAxisIndex:units.indexOf(mainMetricsDict[key].unit),data:times.map(()=>Number(mainMetricsDict[key].gen())),smooth:true,symbol:'none'}))},true);}
  function renderChoices(){const group=groups[$('main-data-group').value],box=mode==='data'?$('main-metric-list'):$('main-chart-list');box.replaceChildren();group.items.forEach(key=>{const label=node('label',null);label.style.cssText='display:flex;align-items:center;color:#b0c4de;font-size:12px;gap:5px';const cb=node('input');cb.type='checkbox';cb.value=key;cb.className=mode==='data'?'config-cb-data':'config-cb-chart';cb.checked=selected.includes(key);cb.addEventListener('change',()=>{const limit=mode==='data'?MAX_DATA_ITEMS:3;if(cb.checked&&selected.length>=limit){cb.checked=false;return alert('最多选择'+limit+'个指标。');}selected=cb.checked?[...selected,key]:selected.filter(v=>v!==key);});label.append(cb,node('span',mainMetricsDict[key].name));box.append(label);});}
  window.openMainConfig=id=>{target=id;const conf=dashboardConfig[id];$('custom-panel-title').value=conf.title;$('main-data-group').value=conf.group;mode=conf.mode;selected=[...(mode==='data'?conf.items:conf.metrics)].slice(0,mode==='data'?MAX_DATA_ITEMS:3);$('main-chart-dimension').value=conf.dimension;$('main-chart-type').value=conf.chartType;switchConfigTab(mode,true);$('main-config-modal').classList.add('show');};
  window.switchConfigTab=(value,preserve=false)=>{mode=value;if(!preserve)selected=selected.slice(0,mode==='data'?MAX_DATA_ITEMS:3);$('tab-btn-data').classList.toggle('active',mode==='data');$('tab-btn-chart').classList.toggle('active',mode==='chart');$('config-area-data').style.display=mode==='data'?'block':'none';$('config-area-chart').style.display=mode==='chart'?'block':'none';renderChoices();};
  window.saveMainConfig=()=>{if(!selected.length)return alert('请至少选择一个指标。');const conf={title:$('custom-panel-title').value.trim()||'未命名面板',group:$('main-data-group').value,mode,items:[...selected],metrics:selected.slice(0,3),dimension:$('main-chart-dimension').value,chartType:$('main-chart-type').value};dashboardConfig[target]=conf;try{S.write(storageKey(),dashboardConfig);renderCustomPanels();closeMainConfigModal();}catch(e){alert('配置保存失败，请检查本机存储空间。');}};
  function setup(){load();const modal=$('main-config-modal');modal.querySelector('h3').textContent='看板自定义配置';modal.querySelector('#config-area-data p').textContent='先选择数据组，再选择1–7个参数。字号保持一致，行间距随卡片高度自动分配。';modal.querySelector('#config-area-chart p').textContent='选择1个时间维度和1–3个指标，图表根据当前模拟数据动态更新。';
    const group=node('select',null,'login-input');group.id='main-data-group';group.style.cssText='width:100%;padding:7px;margin-bottom:10px;font-size:12px';Object.entries(groups).forEach(([key,g])=>{const opt=node('option',g.name+'（'+g.items.length+'项）');opt.value=key;group.append(opt);});group.addEventListener('change',()=>{selected=selected.filter(k=>groups[group.value].items.includes(k));renderChoices();});modal.querySelector('h3').after(group);
    const chartControls=node('div');chartControls.style.cssText='display:flex;gap:8px;margin-bottom:10px';[['main-chart-dimension',[['day','日期维度 · 近7天'],['hour','小时维度 · 近24小时']]],['main-chart-type',[['line','折线图'],['bar','柱状图']]]].forEach(([id,choices])=>{const sel=node('select',null,'login-input');sel.id=id;sel.style.cssText='margin:0;padding:5px;font-size:12px';choices.forEach(([v,t])=>{const opt=node('option',t);opt.value=v;sel.append(opt);});chartControls.append(sel);});$('main-chart-list').before(chartControls);
    renderCustomPanels();setInterval(()=>!document.hidden&&Object.entries(dashboardConfig).forEach(([id,c])=>{if(c.mode==='chart')renderConfiguredChart(id);}),15000);
    window.addEventListener('storage',e=>{if(e.key==='lefilm_current_user'){load();renderCustomPanels();window.applyPermissions?.();}});
  }
  window.addEventListener('main-panels-layout-changed',()=>requestAnimationFrame(resizeCharts));
  setup();
})();
