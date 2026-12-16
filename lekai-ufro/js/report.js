/* 数据中心：同一时间序列驱动看板、表格和下载。当前数据均为可复现的前端模拟值。 */
(() => {
    'use strict';
    const SOURCE = '前端模拟数据（按时间生成，未接入现场采集）';
    const HOUR = 3600000, MINUTE = 60000, D = TwinReportData;
    const BOXES = Array.from({ length: 8 }, (_, i) => `box${i + 1}`);
    const PANEL_KEY = 'lefilm_report_panels_v2', LOG_KEY = 'lefilm_report_logs_v2';
    const metric = (name, base, wave, color) => ({ name, base, wave, color });
    const metrics = {
        uf_tmp: metric('超滤膜 跨膜压差 (MPa)', .07, .04, '#ff4d4f'),
        ro_cond: metric('反渗透 产水电导率 (μS/cm)', 13.2, 2, '#00f3ff'),
        raw_level: metric('原水箱 液位 (m)', 2.5, .5, '#00fa9a'),
        ro_ph: metric('反渗透 进水 pH', 7.2, .4, '#ffeb3b'),
        turbidity1: metric('超滤 进水在线浊度 (NTU)', 14, 3, '#ff9800'),
        cl2: metric('反渗透 余氯浓度 (mg/L)', .04, .03, '#e91e63'),
        pump_freq: metric('反渗透 高压泵频率 (Hz)', 43, 3, '#9c27b0'),
        turbidity2: metric('超滤 产水在线浊度 (NTU)', .08, .04, '#ff9800'),
        uf_flow: metric('超滤 产水通量 (m³/h)', 45, 3, '#3f51b5'),
        air_press: metric('超滤 压缩空气压力 (MPa)', .58, .05, '#00bcd4'),
        ro_flow: metric('反渗透 产水流量 (m³/h)', 12.5, 1, '#03a9f4'),
        uf_level: metric('超滤水箱 液位 (m)', 3.2, .4, '#8bc34a'),
        soft_level: metric('软水箱 液位 (m)', 2.8, .3, '#cddc39'),
        chem_level: metric('化学清洗水箱 液位 (m)', .5, .1, '#ffc107'),
        bac_flow: metric('杀菌剂 投加流量 (L/h)', 1.5, .2, '#f44336'),
        red_flow: metric('还原剂 投加流量 (L/h)', 2, .3, '#673ab7'),
        sca_flow: metric('阻垢剂 投加流量 (L/h)', 3.5, .4, '#3f51b5'),
        sdi_val: metric('便携式 SDI 测试值', 2.8, .5, '#009688'),
        ro_press_in: metric('反渗透 进水压力 (MPa)', 1.2, .1, '#4caf50'),
        ro_press_out: metric('反渗透 浓水压力 (MPa)', 1, .1, '#8bc34a'),
        multi_diff: metric('多介质过滤器压差 (MPa)', .08, .02, '#ff9800'),
        sec_filter: metric('保安过滤器压差 (MPa)', .05, .01, '#ff5722')
    };
    const defaults = ['uf_tmp', 'ro_cond', 'raw_level', 'ro_ph', 'turbidity1', 'cl2', 'pump_freq'];
    const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem('lekai_public_report:' + key)) ?? fallback; } catch (_) { return fallback; } };
    const write = (key, value) => { try { localStorage.setItem('lekai_public_report:' + key, JSON.stringify(value)); return true; } catch (_) { return false; } };
    const pad = n => String(n).padStart(2, '0');
    const dateText = d => D.format(d.getTime(), false);
    const timeText = d => D.format(d.getTime());
    const round = (v, places = 2) => Number.isFinite(v) ? +v.toFixed(places) : null;
    const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
    const addDays = (d, days) => new Date(d.getTime() + days * D.DAY);
    const parseDate = (date, hour = 0) => { const t = D.parse(date, Number(hour)); return Number.isFinite(t) ? new Date(t) : null; };
    let toastTimer;
    function notify(message) {
        const el = document.getElementById('sys-alert');
        el.textContent = message; el.style.display = 'block';
        clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.style.display = 'none'; }, 4000);
    }
    const can = permission => window.TwinSession?.can(permission) === true;
    const exportAllowed = () => can('导出Excel') || (notify('当前本机演示账号没有导出 Excel 权限。'), false);

    // A date/key seed keeps refresh, chart/table switching, and downloads on the same values.
    function sample(key, date, base, wave) {
        let hash = 2166136261;
        const seed = `${key}:${timeText(date)}`;
        for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
        hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d); hash ^= hash >>> 15;
        return base + ((hash >>> 0) / 4294967296 - .5) * wave;
    }
    function aggregate(start, end) {
        const p = D.aggregate(start.getTime(), end.getTime());
        Object.keys(p).forEach(k => { p[k] = round(p[k], k === 'chemical' ? 3 : 2); });
        return p;
    }
    let selectedMetrics = read('lefilm_dashboard_config', defaults);
    if (!Array.isArray(selectedMetrics) || selectedMetrics.length !== 7 || new Set(selectedMetrics).size !== 7 || selectedMetrics.some(k => !metrics[k])) selectedMetrics = [...defaults];
    const initialDate = dateText(addDays(new Date(), -6));
    const storedPanels = read(PANEL_KEY, {});
    const panels = Object.fromEntries(BOXES.map(id => {
        const saved = storedPanels?.[id] || {};
        const date = parseDate(saved.date) ? saved.date : initialDate;
        const state = { mode: ['day','hour','five'].includes(saved.mode) ? saved.mode : 'day', date, endDate: parseDate(saved.endDate) ? saved.endDate : dateText(addDays(parseDate(date),6)), hour: Number.isInteger(saved.hour) ? saved.hour : 0, endHour: Number.isInteger(saved.endHour) ? saved.endHour : 23, view: 0 };
        try { D.range(state); } catch (_) { Object.assign(state,{date:initialDate,endDate:dateText(new Date()),hour:0,endHour:23}); }
        return [id,state];
    }));
    const panelData = {}, charts = {}, reportCharts = {};
    const specialViews = { box1: '环形图', box2: '箱线图', box3: '柱对比', box4: '面积图', box5: '散点图', box6: '双轴图', box7: '直方图', box8: '漏斗图' };
    const panelMetric = id => id === 'box1' ? null : metrics[selectedMetrics[BOXES.indexOf(id) - 1]];
    const panelTitle = id => id === 'box1' ? '综合运行指标' : panelMetric(id).name;
    const panelHeaders = id => id === 'box1' ? ['时间', '产水量 (m³)', '吨水能耗 (kWh/m³)', '吨水药耗 (g/m³)'] : ['时间', panelMetric(id).name];
    function panelRow(id, query, i) {
        const start = query.start + i * query.step, end = start + query.step, m = panelMetric(id);
        let values;
        if (id === 'box1') {
            const p = D.aggregate(start, end);
            values = [round(p.outFlow,3), round(p.power / p.outFlow,4), round(p.chemical / p.outFlow * 1000,4)];
        } else {
            const key = selectedMetrics[BOXES.indexOf(id)-1];
            values = [round(D.metricAverage(key,m,start,end),m.base < 1 ? 4 : 2)];
        }
        return {time:D.format(start,query.mode!=='day'),values};
    }
    function buildPanelData(id) {
        const query = D.range(panels[id]);
        return Array.from({length:Math.min(200,query.count)},(_,i)=>panelRow(id,query,i));
    }
    function installPanelControls(id) {
        const state=panels[id],box=document.getElementById(`${id}-chart`).parentElement;
        box.dataset.box=id;
        const controls=document.createElement('div');controls.className='panel-time-controls';
        const hours=Array.from({length:24},(_,h)=>`<option value="${h}">${pad(h)}:00</option>`).join('');
        controls.innerHTML=`<label>粒度<select id="${id}-mode" aria-label="${id} 时间粒度"><option value="day">日</option><option value="hour">小时</option><option value="five">5分钟</option></select></label>
          <label>开始<input id="${id}-date" type="date" min="1970-01-01" max="2100-12-31" aria-label="${id} 起始日期"></label><label class="panel-hour">时<select id="${id}-hour" aria-label="${id} 起始小时">${hours}</select></label>
          <label>结束<input id="${id}-endDate" type="date" min="1970-01-01" max="2100-12-31" aria-label="${id} 截止日期"></label><label class="panel-hour">时<select id="${id}-endHour" aria-label="${id} 截止小时">${hours}</select></label>`;
        const status=document.createElement('p');status.id=`${id}-query-status`;status.className='query-status';status.setAttribute('aria-live','polite');
        box.querySelector('.box-header').after(controls);controls.after(status);
        ['mode','date','hour','endDate','endHour'].forEach(key=>{const input=document.getElementById(`${id}-${key}`);input.value=state[key];input.addEventListener('change',()=>updatePanel(id));});
        box.querySelector('.toggle-view-btn').setAttribute('aria-label',`${id} 切换图表与数据`);
    }
    function updatePanel(id) {
        if(!can('数据分析'))return;
        const proposed={...panels[id]};
        ['mode','date','hour','endDate','endHour'].forEach(key=>{const value=document.getElementById(`${id}-${key}`).value;proposed[key]=key.toLowerCase().includes('hour')?Number(value):value;});
        try { D.range(proposed); } catch(error) {
            notify(error.message); document.getElementById(`${id}-query-status`).textContent=error.message+' 已保留上一有效查询。';
            ['mode','date','hour','endDate','endHour'].forEach(key=>document.getElementById(`${id}-${key}`).value=panels[id][key]);return;
        }
        Object.assign(panels[id],proposed);write(PANEL_KEY,panels);renderPanel(id);
    }
    function syncView(id) {
        const state=panels[id],query=D.range(state),allowed=D.viewPolicy(query.count).chartAllowed;
        if(!allowed)state.view=1;
        ['chart','table','ai'].forEach((part,i)=>document.getElementById(`${id}-${part}`).style.display=i===state.view?'block':'none');
        const button=document.querySelector(`[data-box="${id}"] .toggle-view-btn`);
        button.disabled=!allowed;button.textContent=allowed?['趋势图','纯数据',specialViews[id]][state.view]:'仅数据表';
        button.title=allowed?'切换趋势图、纯数据与专属图':'超过30条，图表已禁用';
    }
    function renderPanel(id) {
        const state=panels[id],query=D.range(state),rows=panelData[id]=buildPanelData(id);
        document.getElementById(`${id}-hour`).closest('label').hidden=state.mode==='day';
        document.getElementById(`${id}-endHour`).closest('label').hidden=state.mode==='day';
        if(id!=='box1')document.getElementById(`title-${id}`).textContent=panelTitle(id);
        document.getElementById(`${id}-thead`).innerHTML=`<tr>${panelHeaders(id).map(h=>`<th>${escape(h)}</th>`).join('')}</tr>`;
        document.getElementById(`${id}-tbody`).innerHTML=rows.map(r=>`<tr><td>${r.time}</td>${r.values.map(v=>`<td>${v??'缺测'}</td>`).join('')}</tr>`).join('');
        document.getElementById(`${id}-query-status`).textContent=`共${query.count.toLocaleString()}条 · 预览${rows.length}条 · 结束${state.mode==='day'?'日期':'小时'}完整包含 · 东八区${query.count>30?' · 超过30条仅数据表':''}。导出保留全部查询记录。`;
        syncView(id);renderPanelChart(id);
    }
    function baseChart(labels) {
        return { animation: false, tooltip: { trigger: 'axis' }, grid: { left: 42, right: 30, bottom: 35, top: 30 },
            xAxis: { type: 'category', data: labels, axisLabel: { color: '#9db4c5', fontSize: 9, hideOverlap: true } },
            yAxis: { type: 'value', axisLabel: { color: '#9db4c5', fontSize: 9 }, splitLine: { lineStyle: { color: '#173146' } } } };
    }
    function panelOption(id) {
        const state = panels[id], rows = panelData[id], m = panelMetric(id);
        const option = baseChart(rows.map(r => r.time.slice(5)));
        if (state.view === 2 && id === 'box1') {
            return { animation: false, title: { text: '各时段产水量占比', left: 'center', textStyle: { color: '#b0c4de', fontSize: 10 } }, tooltip: { trigger: 'item', formatter: '{b}<br/>产水量: {c} m³ ({d}%)' },
                series: [{ name: '周期产水量分布', type: 'pie', radius: ['35%', '65%'], label: { show: false }, data: rows.map(r => ({ name: r.time, value: r.values[0] })) }] };
        }
        if (state.view === 2 && m) {
            const values = rows.map(r => r.values[0]), min = Math.min(...values), max = Math.max(...values), width = (max - min || 1) / 5;
            const bins = Array(5).fill(0); values.forEach(v => { bins[Math.min(4, Math.floor((v - min) / width))]++; });
            const binLabels = bins.map((_, i) => `${round(min + i * width, 4)}–${round(min + (i + 1) * width, 4)}`);
            const legend = { top: 0, textStyle: { color: '#b0c4de', fontSize: 9 }, itemWidth: 12, itemHeight: 8 };
            if (id === 'box2') {
                // Each box describes the real values in the current point and at most four preceding points.
                const quantile = (sorted, q) => { const at = (sorted.length - 1) * q, low = Math.floor(at); return round(sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low), 4); };
                const distributions = values.map((_, i) => { const group = values.slice(Math.max(0, i - 4), i + 1).sort((a, b) => a - b); return [group[0], quantile(group, .25), quantile(group, .5), quantile(group, .75), group.at(-1)]; });
                option.title = { text: '滚动最多5点分布', left: 'center', textStyle: { color: '#b0c4de', fontSize: 10 } };
                option.yAxis.scale = true;
                option.series = [{ name: '滚动最多5点：最小/下四分位/中位/上四分位/最大', type: 'boxplot', data: distributions, itemStyle: { color: m.color, borderColor: m.color } }];
            } else if (id === 'box3') {
                const mean = round(values.reduce((sum, v) => sum + v, 0) / values.length, 4);
                option.legend = { ...legend, data: ['模拟值', '周期均值'] };
                option.series = [
                    { name: '模拟值', type: 'bar', data: values, itemStyle: { color: m.color } },
                    { name: '周期均值', type: 'bar', data: values.map(() => mean), itemStyle: { color: '#667b92' } }
                ];
            } else if (id === 'box4') {
                option.xAxis.boundaryGap = false;
                option.series = [{ name: m.name, type: 'line', data: values, itemStyle: { color: m.color }, areaStyle: { opacity: .4 }, symbol: 'none' }];
            } else if (id === 'box5') {
                option.yAxis.scale = true;
                option.tooltip = { trigger: 'item', formatter: p => `${rows[p.data[0]].time}<br/>${escape(m.name)}：${p.data[1]}` };
                option.series = [{ name: m.name, type: 'scatter', data: values.map((v, i) => [i, v]), symbolSize: 8, itemStyle: { color: m.color } }];
            } else if (id === 'box6') {
                const changes = values.map((v, i) => i === 0 || values[i - 1] === 0 ? null : round((v / values[i - 1] - 1) * 100));
                option.legend = { ...legend, data: ['模拟值', '环比变化 (%)'] };
                option.grid.right = 40;
                option.yAxis = [option.yAxis, { ...option.yAxis, position: 'right', splitLine: { show: false }, axisLabel: { color: '#9db4c5', fontSize: 9, formatter: '{value}%' } }];
                option.series = [
                    { name: '模拟值', type: 'bar', data: values, itemStyle: { color: m.color } },
                    { name: '环比变化 (%)', type: 'line', yAxisIndex: 1, data: changes, itemStyle: { color: '#00fa9a' } }
                ];
            } else if (id === 'box7') {
                option.xAxis.data = binLabels.map(label => label.replace('–', '\n–'));
                option.xAxis.axisLabel.fontSize = 8; option.grid.left = 30; option.yAxis.minInterval = 1;
                option.series = [{ name: `${m.name} 频次（${rows.length}点）`, type: 'bar', data: bins, itemStyle: { color: m.color } }];
            } else if (id === 'box8') {
                return { animation: false, tooltip: { trigger: 'item', formatter: p => `${escape(m.name)}<br/>区间 ${p.name}：${p.value} 次（共 ${rows.length} 点）` },
                    series: [{ name: '数值区间频次', type: 'funnel', left: '3%', width: '62%', top: 8, bottom: 8, gap: 2, min: 0, max: Math.max(...bins),
                        label: { show: true, position: 'right', color: '#b0c4de', fontSize: 9, formatter: '{b}\n{c}次' }, labelLine: { length: 8, length2: 3 },
                        data: bins.map((value, i) => ({ name: binLabels[i], value })) }] };
            }
        } else if (id === 'box1') {
            option.legend = { top: 0, textStyle: { color: '#b0c4de', fontSize: 9 }, data: ['产水量', '吨水能耗', '吨水药耗'] };
            option.yAxis = [option.yAxis, { ...option.yAxis, position: 'right', splitLine: { show: false } }];
            option.series = ['产水量', '吨水能耗', '吨水药耗'].map((name, i) => ({ name, type: i ? 'line' : 'bar', yAxisIndex: i ? 1 : 0, data: rows.map(r => r.values[i]), itemStyle: { color: ['#00b9e8', '#ffeb3b', '#00fa9a'][i] } }));
        } else option.series = [{ name: m.name, type: 'line', data: rows.map(r => r.values[0]), itemStyle: { color: m.color }, areaStyle: { opacity: .12 } }];
        return option;
    }
    function renderPanelChart(id) {
        if (!D.viewPolicy(D.range(panels[id]).count).chartAllowed || panels[id].view === 1 || !document.getElementById('tab-analysis').offsetWidth) return;
        const target = `${id}-${panels[id].view === 2 ? 'ai' : 'chart'}`, dom = document.getElementById(target);
        if (!dom.offsetWidth) return;
        charts[target] ||= echarts.init(dom);
        charts[target].resize(); charts[target].setOption(panelOption(id), true);
    }
    window.toggleViewCycle = (id, button) => {
        if(!can('数据分析') || !D.viewPolicy(D.range(panels[id]).count).chartAllowed)return;
        panels[id].view=(panels[id].view+1)%3;syncView(id);renderPanelChart(id);
    };
    window.openGlobalConfig = () => {
        if (!can('数据分析')) return;
        document.getElementById('metric-checkbox-list').innerHTML = Object.entries(metrics).map(([key, m]) => `<label style="font-size:12px;color:#b0c4de"><input class="metric-cb" type="checkbox" value="${key}" ${selectedMetrics.includes(key) ? 'checked' : ''} onchange="checkMaxLimits(this)"> ${m.name}</label>`).join('');
        document.getElementById('chart-config-modal').classList.add('show');
    };
    window.checkMaxLimits = input => { if (document.querySelectorAll('.metric-cb:checked').length > 7) { input.checked = false; notify('最多选择 7 个自定义指标。'); } };
    window.closeModal = id => document.getElementById(id).classList.remove('show');
    window.saveGlobalConfig = () => {
        if (!can('数据分析')) return;
        const checked = [...document.querySelectorAll('.metric-cb:checked')];
        if (checked.length !== 7) return notify('请选择 7 个自定义指标。');
        selectedMetrics = checked.map(el => el.value); write('lefilm_dashboard_config', selectedMetrics);
        BOXES.slice(1).forEach(renderPanel); closeModal('chart-config-modal');
    };

    // Calendar periods use the selected date, including leap years and cross-year weeks.
    let currentReportType = 'daily', reportCache = null;
    const typeNames = { daily: '日报', weekly: '周报', monthly: '月报', quarterly: '季报', annual: '年报' };
    function reportPeriods(type, selected) {
        const d = parseDate(selected); if (!d) return null;
        const shifted=new Date(d.getTime()+8*HOUR), y=shifted.getUTCFullYear(),month=shifted.getUTCMonth();
        const dateAt=(yy,mm,dd)=>new Date(Date.UTC(yy,mm,dd)-8*HOUR);
        let start,rows,endAt;
        if(type==='daily'){start=d;rows=24;endAt=i=>new Date(start.getTime()+i*HOUR);}
        else if(type==='weekly'){start=addDays(d,-((shifted.getUTCDay()+6)%7));rows=7;endAt=i=>addDays(start,i);}
        else if(type==='monthly'){start=dateAt(y,month,1);rows=new Date(Date.UTC(y,month+1,0)).getUTCDate();endAt=i=>addDays(start,i);}
        else{const startMonth=type==='quarterly'?Math.floor(month/3)*3:0;start=dateAt(y,startMonth,1);rows=type==='quarterly'?3:12;endAt=i=>dateAt(y,startMonth+i,1);}
        return { start, end: endAt(rows), periods: Array.from({ length: rows }, (_, i) => [endAt(i), endAt(i + 1)]) };
    }
    function buildReport() {
        const selected = document.getElementById('report-date').value, range = reportPeriods(currentReportType, selected);
        if (!range) return null;
        const data = range.periods.map(([start, end]) => ({ time: currentReportType === 'daily' ? timeText(start) : ['quarterly', 'annual'].includes(currentReportType) ? dateText(start).slice(0, 7) : dateText(start), ...aggregate(start, end) }));
        const totals = { inFlow: 0, outFlow: 0, power: 0, chemical: 0, alarms: 0 };
        data.forEach(row => Object.keys(totals).forEach(key => { totals[key] += row[key]; }));
        Object.keys(totals).forEach(key => { totals[key] = round(totals[key], key === 'chemical' ? 3 : 2); });
        totals.recovery = round(totals.outFlow / totals.inFlow * 100);
        return { type: currentReportType, selected, start: timeText(range.start), end: timeText(range.end), data, totals };
    }
    const reportHeaders = ['时间', '进水总量 (m³)', '产水总量 (m³)', '回收率 (%)', '耗电量 (kWh)', '药剂耗量 (kg)', '模拟预警次数'];
    const reportRow = row => [row.time, row.inFlow, row.outFlow, row.recovery, row.power, row.chemical, row.alarms];
    function reportSummary(report) {
        const t = report.totals;
        return `① 产能汇总：进水 ${t.inFlow} m³，产水 ${t.outFlow} m³，周期回收率 ${t.recovery}%。\n② 能耗与药耗：耗电 ${t.power} kWh，药剂 ${t.chemical} kg；单位产水能耗 ${round(t.power / t.outFlow, 3)} kWh/m³，药剂单耗 ${round(t.chemical / t.outFlow * 1000)} g/m³。\n③ 模拟预警计数：${t.alarms} 次。此计数未对应真实事件或处置记录。\n以上为当前模拟数据的计算汇总，不代表现场运行结论。`;
    }
    function renderReportCharts(report) {
        const first = document.getElementById('report-chart-1'), second = document.getElementById('report-chart-2');
        const chartAllowed=D.viewPolicy(report.data.length).chartAllowed;
        document.getElementById('report-charts-area').style.display=chartAllowed?'flex':'none';
        document.getElementById('report-chart-limit-note').hidden=chartAllowed;
        if (!chartAllowed || !first.offsetWidth) return;
        second.style.display = ['weekly', 'annual'].includes(report.type) ? 'none' : 'block';
        first.style.flex = second.style.display === 'none' ? '1' : '3';
        const option = baseChart(report.data.map(row => report.type === 'daily' ? row.time.slice(11) : row.time));
        option.grid = { left: 55, right: 50, top: 35, bottom: 40 };
        option.legend = { top: 0, textStyle: { color: '#b0c4de', fontSize: 10 }, data: ['进水', '产水', '回收率'] };
        option.yAxis = [{ ...option.yAxis, name: 'm³' }, { ...option.yAxis, name: '%', splitLine: { show: false }, max: 100 }];
        option.series = [
            { name: '进水', type: 'bar', data: report.data.map(r => r.inFlow), itemStyle: { color: '#005f99' } },
            { name: '产水', type: 'bar', data: report.data.map(r => r.outFlow), itemStyle: { color: '#00f3ff' } },
            { name: '回收率', type: 'line', yAxisIndex: 1, data: report.data.map(r => r.recovery), itemStyle: { color: '#ffeb3b' } }
        ];
        reportCharts.main ||= echarts.init(first); reportCharts.main.resize(); reportCharts.main.setOption(option, true);
        if (second.offsetWidth) {
            reportCharts.balance ||= echarts.init(second); reportCharts.balance.resize();
            reportCharts.balance.setOption({ animation: false, title: { text: '水量组成（模拟）', left: 'center', textStyle: { fontSize: 11, color: '#b0c4de' } },
                tooltip: { trigger: 'item', formatter: '{b}: {c} m³ ({d}%)' }, legend: { bottom: 0, textStyle: { color: '#b0c4de', fontSize: 9 } },
                series: [{ type: 'pie', radius: ['30%', '60%'], label: { show: false }, data: [
                    { name: '产水', value: report.totals.outFlow, itemStyle: { color: '#00fa9a' } },
                    { name: '浓水及损耗', value: round(report.totals.inFlow - report.totals.outFlow), itemStyle: { color: '#ff9800' } }
                ] }] }, true);
        }
    }
    window.generateReport = () => {
        if (!can('查看报表')) return;
        const report = buildReport();
        if (!report) { notify('请选择 1970–2100 年间的有效查询日期。'); if (reportCache) document.getElementById('report-date').value = reportCache.selected; return; }
        reportCache = report;
        document.getElementById('report-thead').innerHTML = reportHeaders.map(h => `<th>${h}</th>`).join('');
        document.getElementById('report-tbody').innerHTML = [{ time: '周期合计', ...report.totals }, ...report.data].map((r, i) => `<tr${i === 0 ? ' style="font-weight:bold;color:#00f3ff"' : ''}>${reportRow(r).map(v => `<td>${v}</td>`).join('')}</tr>`).join('');
        document.getElementById('report-summary-text').textContent = reportSummary(report); renderReportCharts(report);
    };
    window.switchReportType = (type, card) => {
        if (!can('查看报表') || !typeNames[type]) return;
        currentReportType = type;
        document.querySelectorAll('.type-card').forEach(el => el.classList.toggle('active', el === card)); generateReport();
    };
    window.switchReportTab = (id, button) => {
        if (!can(id === 'analysis' ? '数据分析' : '查看报表')) return notify('当前本机演示账号没有该页签权限。');
        document.querySelectorAll('.report-tab').forEach(el => el.classList.toggle('active', el === button));
        ['analysis', 'report'].forEach(tab => { document.getElementById(`tab-${tab}`).style.display = id === tab ? 'flex' : 'none'; });
        document.getElementById('btn-global-config').style.display = id === 'analysis' ? '' : 'none';
        if (id === 'analysis') BOXES.forEach(renderPanelChart); else generateReport();
    };

    // One simulated sample per minute, retained for the rolling two-hour window across reloads.
    let logs = [], logTimer;
    function logEntry(timestamp) {
        const date = new Date(timestamp), nodes = ['1# 预处理多介质', 'UF 超滤膜组 (A段)', 'UF 超滤膜组 (B段)', 'RO 反渗透高压泵', 'RO 膜组件 (1段)'];
        return { timestamp, node: nodes[Math.floor(timestamp / MINUTE) % nodes.length], pressure: round(sample('logPressure', date, .7, 1.1)), conductivity: round(sample('logConductivity', date, 14, 3)), status: sample('logStatus', date, .5, 1) > .95 ? '模拟预警' : '模拟正常' };
    }
    function refreshLogs() {
        const minute = Math.floor(Date.now() / MINUTE) * MINUTE, from = minute - 119 * MINUTE;
        const cached = read(LOG_KEY, []);
        const valid = new Map((Array.isArray(cached) ? cached : []).filter(r => Number.isFinite(r?.timestamp) && r.timestamp >= from && r.timestamp <= minute && typeof r.node === 'string' && typeof r.status === 'string' && Number.isFinite(r.pressure) && Number.isFinite(r.conductivity)).map(r => [r.timestamp, r]));
        logs = Array.from({ length: 120 }, (_, i) => { const timestamp = minute - i * MINUTE; return valid.get(timestamp) || logEntry(timestamp); });
        const persisted = write(LOG_KEY, logs), table = document.getElementById('table-body'), scroller = table.closest('.scroll-table'), scrollTop = scroller.scrollTop;
        table.innerHTML = logs.map(r => `<tr><td>${timeText(new Date(r.timestamp))}</td><td>${escape(r.node)}</td><td>${r.pressure}</td><td>${r.conductivity}</td><td><span class="status-badge ${r.status === '模拟预警' ? 'status-warn' : 'status-normal'}">${escape(r.status)}</span></td></tr>`).join('');
        scroller.scrollTop = scrollTop;
        document.getElementById('log-status').textContent = `每分钟模拟采样 · 近 2 小时 / ${logs.length} 条 · ${persisted ? '已缓存至本浏览器' : '浏览器存储不可用，仅保留本页数据'} · 更新 ${timeText(new Date(minute))}`;
    }

    // Minimal standards-based XLSX package. ZIP STORE and inline strings avoid any new CDN/runtime dependency.
    const utf8 = new TextEncoder();
    function zipStore(entries) {
        const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
        const crc32 = bytes => { let crc = 0xffffffff; for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ crc >>> 8; return (crc ^ 0xffffffff) >>> 0; };
        const chunks = [], central = []; let offset = 0;
        for (const [name, content] of entries) {
            const filename = utf8.encode(name), bytes = typeof content === 'string' ? utf8.encode(content) : content, crc = crc32(bytes);
            const header = new Uint8Array(30 + filename.length), h = new DataView(header.buffer);
            h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true);
            h.setUint32(14, crc, true); h.setUint32(18, bytes.length, true); h.setUint32(22, bytes.length, true); h.setUint16(26, filename.length, true); header.set(filename, 30);
            const dir = new Uint8Array(46 + filename.length), d = new DataView(dir.buffer);
            d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x800, true); d.setUint16(14, 0x21, true);
            d.setUint32(16, crc, true); d.setUint32(20, bytes.length, true); d.setUint32(24, bytes.length, true); d.setUint16(28, filename.length, true); d.setUint32(42, offset, true); dir.set(filename, 46);
            chunks.push(header, bytes); central.push(dir); offset += header.length + bytes.length;
        }
        const centralSize = central.reduce((n, v) => n + v.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
        e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, centralSize, true); e.setUint32(16, offset, true);
        return new Blob([...chunks, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    }
    function workbook(sheets) {
        const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', relns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
        const rels = items => `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.join('')}</Relationships>`;
        const relationship = (id, type, target) => `<Relationship Id="rId${id}" Type="${relns}/${type}" Target="${target}"/>`;
        const entries = [], overrides = [], wbRels = [];
        const colName = index => { let result = ''; for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result; return result; };
        let imageCount = 0;
        sheets.forEach((sheet, index) => {
            const id = index + 1, hasImages = !!sheet.images?.length;
            const rows = sheet.rows.map((row, r) => `<row r="${r + 1}"${r === 0 ? ' ht="24" customHeight="1"' : ''}>${row.map((value, c) => {
                const ref = `${colName(c)}${r + 1}`, style = r === 0 ? 1 : 0;
                return typeof value === 'number' && Number.isFinite(value) ? `<c r="${ref}" s="${style}"><v>${value}</v></c>` : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
            }).join('')}</row>`).join('');
            entries.push([`xl/worksheets/sheet${id}.xml`, `${xml}<worksheet xmlns="${ns}" xmlns:r="${relns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="12" width="${sheet.wide ? 88 : 23}" customWidth="1"/></cols><sheetData>${rows}</sheetData>${hasImages ? '<drawing r:id="rId1"/>' : ''}</worksheet>`]);
            overrides.push(`<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
            wbRels.push(relationship(id, 'worksheet', `worksheets/sheet${id}.xml`));
            if (hasImages) {
                const drawingRels = [], anchors = []; let imageRow = 3;
                sheet.images.forEach((url, i) => {
                    const img = ++imageCount, bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
                    const png = new DataView(bytes.buffer), originalWidth = png.getUint32(16), originalHeight = png.getUint32(20);
                    const width = Math.min(840, originalWidth / 2), height = width * originalHeight / originalWidth;
                    entries.push([`xl/media/image${img}.png`, bytes]); drawingRels.push(relationship(i + 1, 'image', `../media/image${img}.png`));
                    anchors.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${imageRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(width * 9525)}" cy="${Math.round(height * 9525)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 1}" name="统计图 ${i + 1}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`);
                    imageRow += Math.ceil(height / 20) + 2;
                });
                entries.push([`xl/drawings/drawing${id}.xml`, `${xml}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${relns}">${anchors.join('')}</xdr:wsDr>`]);
                entries.push([`xl/drawings/_rels/drawing${id}.xml.rels`, rels(drawingRels)]);
                entries.push([`xl/worksheets/_rels/sheet${id}.xml.rels`, rels([relationship(1, 'drawing', `../drawings/drawing${id}.xml`)])]);
                overrides.push(`<Override PartName="/xl/drawings/drawing${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
            }
        });
        entries.push(['xl/workbook.xml', `${xml}<workbook xmlns="${ns}" xmlns:r="${relns}"><sheets>${sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`]);
        wbRels.push(relationship(sheets.length + 1, 'styles', 'styles.xml'));
        entries.push(['xl/_rels/workbook.xml.rels', rels(wbRels)]);
        entries.push(['_rels/.rels', rels([relationship(1, 'officeDocument', 'xl/workbook.xml')])]);
        entries.push(['xl/styles.xml', `${xml}<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><name val="Microsoft YaHei"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]);
        entries.push(['[Content_Types].xml', `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides.join('')}</Types>`]);
        return zipStore(entries);
    }
    function download(sheets, filename) {
        if (!exportAllowed()) return false;
        try {
            const blob = workbook(sheets), url = URL.createObjectURL(blob), link = document.createElement('a');
            link.href = url; link.download = filename.replace(/[\\/:*?"<>|]/g, '_'); document.body.append(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000); notify(`已发起下载：${link.download}。保存位置由浏览器下载设置决定。`); return true;
        } catch (error) { console.error('Excel generation failed', error); notify('Excel 生成失败，请重试。'); return false; }
    }
    let activeExport=null;
    window.cancelReportExport=()=>{if(activeExport)activeExport.cancelled=true;};
    window.exportBoxData=async id=>{
        if(!exportAllowed()||!can('数据分析')||!panelData[id])return;
        if(activeExport)return notify('已有导出正在生成，请等待或取消。');
        const state={...panels[id]},query=D.range(state),token=activeExport={cancelled:false};
        const title=panelTitle(id),headers=panelHeaders(id),key=id==='box1'?null:selectedMetrics[BOXES.indexOf(id)-1],m=key?{...metrics[key]}:null;
        const snapshotRow=i=>{const start=query.start+i*query.step,end=start+query.step;let values;if(!m){const p=D.aggregate(start,end);values=[round(p.outFlow,3),round(p.power/p.outFlow,4),round(p.chemical/p.outFlow*1000,4)];}else values=[round(D.metricAverage(key,m,start,end),m.base<1?4:2)];return [D.format(start,query.mode!=='day'),...values];};
        const progress=document.getElementById('export-progress');progress.hidden=false;
        try{
            // A work-sheet limit is not a preview limit: split very large results into complete files.
            const perFile=50000,totalFiles=Math.ceil(query.count/perFile);
            for(let first=0;first<query.count;first+=perFile){
                const end=Math.min(query.count,first+perFile),rows=[headers];
                for(let i=first;i<end;i++){
                    if(token.cancelled)throw new Error('导出已取消；此前已开始下载的分段文件会保留。');
                    rows.push(snapshotRow(i));
                    if((i-first)%100===0){document.getElementById('export-progress-text').textContent=`正在生成 ${i+1}/${query.count} 条，文件 ${Math.floor(first/perFile)+1}/${totalFiles}`;await new Promise(resolve=>setTimeout(resolve,0));}
                }
                const suffix=totalFiles>1?`_分段${Math.floor(first/perFile)+1}共${totalFiles}`:'';
                const downloaded=download([{name:'全部查询数据',rows},{name:'数据说明',wide:true,rows:[['项目','内容'],['指标',title],['数据来源',SOURCE],['开始（含）',D.format(query.start)],['结束（不含）',D.format(query.end)],['时区','Asia/Shanghai UTC+08:00'],['粒度',{day:'日',hour:'小时',five:'5分钟'}[state.mode]],['聚合口径','5分钟模拟基础样本；水量积分累加，瞬时测量等权均值；吨水比率=总消耗/总产水。'],['查询总记录数',query.count],['本文件记录数',end-first],['分段',`${Math.floor(first/perFile)+1}/${totalFiles}`],['下载说明','文件保存位置由浏览器下载设置决定；发起下载不代表已保存。']]}],`${title}_${state.date}_${state.endDate}_${state.mode}_模拟${suffix}.xlsx`);
                if(!downloaded)throw new Error('导出中止：文件生成失败或当前账号没有导出权限。此前已发起下载的文件会保留。');
                await new Promise(resolve=>setTimeout(resolve,0));
            }
            notify(`已发起${totalFiles}个文件下载，共${query.count}条。请在浏览器下载列表查看${totalFiles>1?'并允许多个文件下载':''}。`);
        }catch(error){notify(error.message);}finally{activeExport=null;progress.hidden=true;}
    };
    window.exportExcel = window.exportData = () => {
        if (!exportAllowed() || !can('查看报表')) return;
        if(!buildReport())return notify('请选择有效报表日期后再导出。'); generateReport(); if (!reportCache) return;
        const report = reportCache;
        const images = D.viewPolicy(report.data.length).chartAllowed ? Object.entries(reportCharts).filter(([key]) => key === 'main' || document.getElementById('report-chart-2').offsetWidth).map(([, chart]) => chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#07152b' })) : [];
        download([
            { name: '报表明细', rows: [reportHeaders, reportRow({ time: '周期合计', ...report.totals }), ...report.data.map(reportRow)] },
            { name: '汇总与说明', wide: true, rows: [['项目', '内容'], ['报表类型', typeNames[report.type]], ['数据来源', SOURCE], ['周期开始', report.start], ['周期结束（不含）', report.end], ...reportSummary(report).split('\n').map((text, i) => [`总结 ${i + 1}`, text]), ['导出时间', timeText(new Date())]] },
            { name: '统计图表', rows: [['统计图表'], [SOURCE], [D.viewPolicy(report.data.length).chartAllowed?'与报表明细对应的统计图表':'查询超过30条，按显示规则仅导出数据，不生成统计图表。']], images }
        ], `双膜运营${typeNames[report.type]}_${report.selected}_模拟.xlsx`);
    };
    window.exportLogs = () => {
        if (!exportAllowed() || !can('数据分析')) return;
        refreshLogs();
        download([{ name: '近2小时日志', rows: [['采集时间', '监测节点', '进水压力 (MPa)', '产水电导率 (μS/cm)', '健康状态', '数据来源'], ...logs.map(r => [timeText(new Date(r.timestamp)), r.node, r.pressure, r.conductivity, r.status, SOURCE])] }], `设备日志_近2小时_${dateText(new Date())}_模拟.xlsx`);
    };
    function applyPermissions() {
        document.querySelectorAll('[data-perm="exportExcel"]').forEach(el => { el.hidden = !can('导出Excel'); });
        const tabs = document.querySelectorAll('.report-tab'); tabs[0].hidden = !can('数据分析'); tabs[1].hidden = !can('查看报表');
    }
    function init() {
        if (!window.TwinSession?.requirePermission()) return;
        if (!can('数据分析') && !can('查看报表')) { TwinSession.requirePermission('数据分析'); return; }
        if (!window.echarts) { notify('图表库未能加载，请检查本地文件并刷新。'); return; }
        document.getElementById('report-date').value = dateText(new Date());
        BOXES.forEach(id => { installPanelControls(id); renderPanel(id); });
        refreshLogs(); logTimer = setInterval(refreshLogs, 15000); applyPermissions();
        const tab = can('数据分析') ? 0 : 1; switchReportTab(tab ? 'report' : 'analysis', document.querySelectorAll('.report-tab')[tab]);
    }
    window.addEventListener('resize', () => { BOXES.forEach(renderPanelChart); if (reportCache) renderReportCharts(reportCache); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && logTimer) refreshLogs(); });
    window.addEventListener('pagehide', () => { clearInterval(logTimer); });
    window.addEventListener('pageshow', event => { if (event.persisted) { refreshLogs(); clearInterval(logTimer); logTimer = setInterval(refreshLogs, 15000); } });
    window.addEventListener('storage', event => {
        if (!['lefilm_perm_data', 'lefilm_current_user', 'lefilm_user_list'].includes(event.key)) return;
        if (!TwinSession.requirePermission()) return;
        applyPermissions();
        const active = document.getElementById('tab-analysis').style.display !== 'none' ? '数据分析' : '查看报表';
        if (!can(active)) { const tab = can('数据分析') ? 0 : 1; if (can(tab ? '查看报表' : '数据分析')) switchReportTab(tab ? 'report' : 'analysis', document.querySelectorAll('.report-tab')[tab]); else TwinSession.requirePermission(active); }
    });
    init();
})();
