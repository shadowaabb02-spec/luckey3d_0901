/* 固定东八区、半开区间、5分钟基础样本。纯函数同时用于展示和导出。 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.TwinReportData = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
    'use strict';
    const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, STEP = 5 * MINUTE, OFFSET = 8 * HOUR;
    const pad = n => String(n).padStart(2, '0');
    function format(timestamp, withTime = true) {
        const d = new Date(timestamp + OFFSET);
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}${withTime ? ' '+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes()) : ''}`;
    }
    function parse(date, hour = 0) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isInteger(Number(hour)) || Number(hour) < 0 || Number(hour) > 23) return NaN;
        const [y,m,d] = date.split('-').map(Number);
        const t = Date.UTC(y,m-1,d,Number(hour)) - OFFSET;
        return y >= 1970 && y <= 2100 && format(t,false) === date ? t : NaN;
    }
    function range(state) {
        const mode = state.mode;
        if (!['day','hour','five'].includes(mode)) throw new Error('请选择日、小时或5分钟粒度。');
        const start = parse(state.date, mode === 'day' ? 0 : Number(state.hour));
        const last = parse(state.endDate, mode === 'day' ? 0 : Number(state.endHour));
        if (!Number.isFinite(start) || !Number.isFinite(last)) throw new Error('请选择1970–2100年间有效的起止日期和小时。');
        if (last < start) throw new Error('结束时间不能早于开始时间。');
        // UI选择的结束日期/结束小时包含在范围内。
        const end = last + (mode === 'day' ? DAY : HOUR);
        const step = mode === 'day' ? DAY : mode === 'hour' ? HOUR : STEP;
        return {start,end,step,count:(end-start)/step,mode,timeZone:'Asia/Shanghai',boundary:'起点包含；结束日期/小时完整包含'};
    }
    function sample(key, timestamp, base, wave) {
        let hash = 2166136261;
        const seed = `${key}:${Math.floor(timestamp/STEP)}`;
        for (let i=0;i<seed.length;i++) hash=Math.imul(hash^seed.charCodeAt(i),16777619);
        hash^=hash>>>16;hash=Math.imul(hash,0x7feb352d);hash^=hash>>>15;
        return base+((hash>>>0)/4294967296-.5)*wave;
    }
    function processSample(t) {
        const outFlow = sample('water',t,800/24,5) / 12;
        return {outFlow,inFlow:outFlow/sample('recovery',t,.7,.08),power:outFlow*sample('energy',t,.4,.08),chemical:outFlow*sample('chemical',t,12,3)/1000,alarms:sample('alarm',t,.5,1)>.997?1:0};
    }
    function aggregate(start,end) {
        const sums={inFlow:0,outFlow:0,power:0,chemical:0,alarms:0};
        for(let t=start;t<end;t+=STEP){const p=processSample(t);Object.keys(sums).forEach(k=>sums[k]+=p[k]);}
        sums.recovery=sums.inFlow?sums.outFlow/sums.inFlow*100:null;
        return sums;
    }
    function metricAverage(key,m,start,end) {
        let total=0,count=0;
        for(let t=start;t<end;t+=STEP){total+=sample(key,t,m.base,m.wave);count++;}
        return count?total/count:null;
    }
    const viewPolicy = count => ({chartAllowed:count>0&&count<=30,previewCount:Math.min(200,count)});
    return {MINUTE,HOUR,DAY,STEP,format,parse,range,sample,aggregate,metricAverage,viewPolicy};
});
