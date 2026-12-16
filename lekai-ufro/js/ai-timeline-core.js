/* AI页面的纯时间/示例逻辑。示例不调用模型，不生成现场预测或处方。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TwinAITimeline = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const MINUTE = 60000, DAY = 86400000, BASE_STEP = 5 * MINUTE;
  const models = [
    { id:'m1', name:'超滤膜清洗指令', prd:'3.3.3', kind:'events', unit:'', base:0, detail:'用事件时间轴表达清洗时机。当前展示情景示例，尚未形成经验证的清洗指令模型。', metric:'UF清洗事件' },
    { id:'m2', name:'反渗透膜清洗指令', prd:'3.3.7', kind:'events', unit:'', base:0, detail:'清洗计划需要运行、清洗与恢复记录；页面示例不指定药剂、剂量或操作参数。', metric:'RO清洗事件' },
    { id:'m3', name:'双膜清洗协同', prd:'3.3.10', kind:'events', unit:'', base:0, detail:'以UF与RO两条时间轨道展示错峰安排。示例仅验证交互，尚未接入现场排程。', metric:'双膜计划事件' },
    { id:'m4', name:'超滤膜健康度评估', prd:'3.3.1', kind:'health', unit:'分', base:87, detail:'显示当前评价与历史趋势。分数目前是模拟值，尚无现场校准的健康评价服务。', metric:'健康度示例' },
    { id:'m5', name:'超滤膜健康度预测', prd:'3.3.2', kind:'health', unit:'分', base:84, detail:'健康趋势预测需标准化指标和清洗周期数据。未来曲线为情景示例。', metric:'健康度示例' },
    { id:'m6', name:'超滤膜产水水质预测', prd:'3.3.4', kind:'continuous', unit:'NTU', base:0.09, detail:'规划预测产水浊度。当前没有已接入的浊度模型或真实浊度时序。', metric:'产水浊度示例' },
    { id:'m7', name:'各仪表损坏预测', prd:'3.3.11', kind:'risk', unit:'分', base:18, detail:'示例风险指数用于演示趋势；它不是故障概率。离线质量筛查不能替代仪表损坏预测。', metric:'风险指数示例' },
    { id:'m8', name:'反渗透膜健康度评估', prd:'3.3.5', kind:'health', unit:'分', base:91, detail:'正式评价需要准确的流量、压力、温度、脱盐率与基准资料。当前分数为模拟。', metric:'健康度示例' },
    { id:'m9', name:'反渗透膜健康度预测', prd:'3.3.6', kind:'health', unit:'分', base:88, detail:'未来健康趋势应经过多清洗周期验证；示例曲线不能用作剩余寿命判断。', metric:'健康度示例' },
    { id:'m10', name:'反渗透产水水质预测', prd:'3.3.8', kind:'continuous', unit:'μS/cm', base:17, detail:'可切换至真实电导率历史回放。既有离线实验仅包含30/60/180分钟目标，时间对齐修正及重评待完成；尚未接入在线预测。', metric:'产水电导率' },
    { id:'m11', name:'RO膜污染类型评估', prd:'3.3.9', kind:'classification', unit:'%', base:0, detail:'按日展示模拟分类分布，当前尚无经标签验证的污染分类服务。每日评估不等于能预测未来三天的污染类别。', metric:'分类分布示例' }
  ];
  const getModel = id => models.find(model => model.id === id) || models[0];
  const defaultCadence = id => id === 'm11' ? 1440 : 5;
  const normalizeSettings = (value, id) => ({
    cadence: [5,15,60,1440].includes(Number(value?.cadence)) ? Number(value.cadence) : defaultCadence(id),
    horizon: [24,48,72].includes(Number(value?.horizon)) ? Number(value.horizon) : 72
  });
  const round = n => Math.round(n * 10000) / 10000;
  const validStep = value => [5,60,1440].includes(Number(value)) ? Number(value) : 60;
  const bounds = (anchor, horizon) => ({ start:anchor - 5 * DAY, anchor, end:anchor + normalizeSettings({horizon},'m1').horizon * 60 * MINUTE });
  function grid(anchor, horizon) {
    const range = bounds(anchor, horizon), history = [], future = [];
    for (let time = range.start; time <= anchor; time += BASE_STEP) history.push(time);
    for (let time = anchor + BASE_STEP; time <= range.end; time += BASE_STEP) future.push(time);
    return { ...range, history, future };
  }
  function demoValue(model, timestamp, anchor, future) {
    const offset = (timestamp - anchor) / DAY;
    const seed = Number(model.id.slice(1));
    const wave = Math.sin(timestamp / (4 * 3600000) + seed) + Math.cos(timestamp / 10000000 + seed) * 0.3;
    const amplitude = model.kind === 'health' ? 1.4 : model.base * 0.055;
    let value = model.base + wave * amplitude + (future ? offset * (model.kind === 'health' ? -0.65 : model.base * 0.013) : offset * 0.01 * model.base);
    if (model.kind === 'health' || model.kind === 'risk') value = Math.max(0, Math.min(100,value));
    return round(value);
  }
  /* Buckets are half-open except the final range boundary; origin keeps the replay horizon exact.
     All observed values are retained in mean/min/max. Quality flags never rewrite raw values. */
  function aggregate(rows, stepMinutes, start, end) {
    const step = validStep(stepMinutes) * MINUTE, buckets = new Map();
    rows.forEach(row => {
      const [time, value, quality] = row;
      if (!Number.isFinite(time) || !Number.isFinite(value) || time < start || time > end) return;
      const slot = Math.min(Math.floor((time-start) / step), Math.max(0, Math.ceil((end-start)/step)-1));
      const binTime = start + slot * step;
      if (!buckets.has(binTime)) buckets.set(binTime,{time:binTime,end:Math.min(binTime+step,end),sum:0,count:0,min:value,max:value,quality:100,flagged:0});
      const bin = buckets.get(binTime);
      bin.sum += value; bin.count++; bin.min=Math.min(bin.min,value); bin.max=Math.max(bin.max,value);
      if (Number.isFinite(quality)) {bin.quality=Math.min(bin.quality,quality);if(quality<85)bin.flagged++;}
    });
    const result = [];
    for (let time=start; time<end; time+=step) {
      const bin=buckets.get(time);
      result.push(bin ? {...bin,value:round(bin.sum/bin.count),min:round(bin.min),max:round(bin.max)} : {time,end:Math.min(time+step,end),value:null,count:0,quality:null,flagged:0,min:null,max:null});
    }
    return result;
  }
  function demoSeries(id, anchor, horizon, stepMinutes) {
    const model=getModel(id), timeline=grid(anchor,horizon);
    const history=aggregate(timeline.history.map(time=>[time,demoValue(model,time,anchor,false),100]),stepMinutes,timeline.start,anchor);
    const future=[], step=validStep(stepMinutes)*MINUTE;
    for(let start=anchor;start<timeline.end;start+=step){
      const end=Math.min(start+step,timeline.end),values=[];
      for(let time=start+BASE_STEP;time<=end;time+=BASE_STEP)values.push(demoValue(model,time,anchor,true));
      future.push({time:end,start,end,value:round(values.reduce((a,b)=>a+b,0)/values.length),min:Math.min(...values),max:Math.max(...values),count:values.length,quality:100,flagged:0});
    }
    return {...timeline,history,future,isSynthetic:true};
  }
  function demoEvents(id,anchor,horizon) {
    const range=bounds(anchor,horizon), result=[];
    const hours=id==='m1'?12:id==='m2'?36:18;
    for(let time=range.start+6*3600000, i=0;time<=range.end;time+=hours*3600000,i++) {
      result.push({time,track:id==='m3'?i%2:0,label:(id==='m3'?(i%2?'RO':'UF'):id==='m1'?'UF':'RO')+' 清洗时机示例',future:time>anchor,isSynthetic:true});
    }
    return result;
  }
  function demoClasses(anchor,horizon) {
    const range=bounds(anchor,horizon), samples=[];
    for(let time=range.start;time<=range.end;time+=DAY){
      const a=round(50+Math.sin(time/DAY)*7), b=round(30+Math.cos(time/DAY)*4);
      samples.push({time,values:[a,b,round(100-a-b)],future:time>anchor,isSynthetic:true});
    }
    return samples;
  }
  function replaySeries(data,id,horizon,stepMinutes) {
    if(id!=='m10'||!data||!Array.isArray(data.rows)||!Number.isFinite(data.anchor))return null;
    const range=bounds(data.anchor,horizon);
    return {...range,history:aggregate(data.rows,stepMinutes,range.start,range.anchor),future:[],isSynthetic:false};
  }
  return {MINUTE,DAY,models,getModel,defaultCadence,normalizeSettings,validStep,bounds,grid,demoSeries,demoEvents,demoClasses,aggregate,replaySeries};
});
