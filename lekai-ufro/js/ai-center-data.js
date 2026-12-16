/* AI 预测中心的数据契约。纯本地数据变换：不调用模型、不连接现场、不写控制指令。
 * Browser: window.TwinAICenterData. CommonJS: require('./ai-center-data.js').
 * 演示数值只用于界面验证；真实回放仅使用已有电导率原始观测包。
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TwinAICenterData = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, BASE_STEP = 5 * MINUTE;
  const DEMO = '演示场景 · 非现场观测或模型计算';
  const MASTER = 'RO_Permeate_Conductivity_Prediction0816/模型开发/output/dataset/master_dataset.csv';
  const MASTER_HASH = 'ee61cbfe64a3f40b0d22f3f1cda97be8db990961d3d740acf1f755860e35cb6c';
  const SNAPSHOT_TIME = 1785828761000; // 2026-08-04 15:32:41 Asia/Shanghai
  const FORECAST_MODELS = ['m5', 'm6', 'm9', 'm10'];
  const LAGS = [1, 2, 3, 5, 10, 15, 30, 60];
  const metric = (id, label, unit, base, digits, amplitude, trend) => ({
    id, label, unit, base, digits, amplitude, trend, kind: 'numeric'
  });
  const input = (id, label, unit, demoValue) => ({ id, label, unit, demoValue, source: DEMO });
  const ufInputs = () => [
    input('uf-feed-flow', '超滤进水流量', 'm³/h', 52),
    input('uf-temperature', '进水温度', '℃', 25),
    input('uf-pressure', '超滤跨膜压差', 'MPa', 0.082),
    input('uf-turbidity', '超滤产水浊度', 'NTU', 0.08)
  ];
  const roInputs = () => [
    input('ro-feed-conductivity', 'RO 进水电导率', 'μS/cm', 1180),
    input('ro-pre-pressure', 'RO 膜前压力', 'MPa', 1.15),
    input('ro-feed-flow', 'RO 进水流量', 'm³/h', 46),
    input('permeate-temperature', '产水温度', '℃', 25),
    input('permeate-conductivity', '产水电导率', 'μS/cm', 17.2)
  ];
  const ufTmp = () => metric('uf-tmp', '标准化超滤跨膜压差', 'MPa', 0.082, 3, 0.007, 0.004);
  const ufFlux = () => metric('uf-flux', '标准化超滤膜通量', 'L/(m²·h)', 61, 1, 2.1, -0.8);
  const roFlux = () => metric('ro-flux', '标准化 RO 膜通量', 'L/(m²·h)', 18.5, 2, 0.65, -0.35);
  const models = [
    { id: 'm1', name: '超滤膜清洗指令', shortName: '超滤清洗', group: 'UF', kind: 'events', prd: '3.3.3',
      metrics: [ufTmp(), ufFlux()], inputs: ufInputs(),
      description: '结合标准化性能与清洗记录，展示清洗候选时间窗及其依据。',
      readiness: '候选清洗窗口为演示；清洗记录与排程服务待接入。',
      advice: ['先核对跨膜压差、通量和运行阶段，再确认是否需要清洗。', '药剂、浓度、温度与时长需经现场规程和人工审核；示例不提供处方。'] },
    { id: 'm2', name: '反渗透膜清洗指令', shortName: '反渗透清洗', group: 'RO', kind: 'events', prd: '3.3.7',
      metrics: [metric('ro-dp', 'RO 段间压差', 'MPa', 0.12, 3, 0.009, 0.005), roFlux()], inputs: roInputs(),
      description: '用压差、标准化通量与历史清洗恢复效果辅助安排清洗。',
      readiness: '候选清洗窗口为演示；尚无经验证的清洗指令服务。',
      advice: ['比对运行工况、膜元件资料与前后清洗效果。', '当前候选时间窗不能直接用于停机或加药操作。'] },
    { id: 'm3', name: '双膜清洗协同', shortName: '双膜协同', group: 'SYSTEM', kind: 'events', prd: '3.3.10',
      metrics: [metric('permeate-flow', '系统产水流量', 'm³/h', 38, 1, 2.6, 0), metric('buffer-level', '缓冲水箱液位', 'm', 2.8, 2, 0.22, 0)],
      inputs: [...ufInputs().slice(0, 2), ...roInputs().slice(1, 3), input('buffer-level', '缓冲水箱液位', 'm', 2.8)],
      description: '按 UF、RO 两条时间轨道比较清洗安排与供水约束。',
      readiness: '协同事件为演示；工况联动、库存和排程约束待接入。',
      advice: ['先核实缓冲容量、供水负荷与可停机窗口。', '事件错峰只是界面场景，不代表系统已经优化或下发计划。'] },
    { id: 'm4', name: '超滤膜健康度评估', shortName: '超滤性能评估', group: 'UF', kind: 'assessment', prd: '3.3.1',
      metrics: [ufTmp(), metric('flux-recovery', '清洗后通量恢复率', '%', 92, 1, 1.8, 0)], inputs: ufInputs(),
      description: '以标准化跨膜压差、通量恢复等物理指标评估性能，不生成任意健康分。',
      readiness: '物理指标为演示；膜面积、基准工况与清洗恢复记录待确认。',
      advice: ['先确认标准化公式、参考温度和膜面积。', '通量恢复率需要可比工况下的清洗前后记录；本页不宣称剩余寿命。'] },
    { id: 'm5', name: '超滤膜健康度预测', shortName: '超滤性能预测', group: 'UF', kind: 'forecast', prd: '3.3.2',
      metrics: [ufTmp(), ufFlux()], inputs: ufInputs(),
      description: '规划预测未来标准化跨膜压差或通量，并与到期实测逐点对齐评估。',
      readiness: '未来曲线为演示；72 小时预测模型尚未接入。',
      advice: ['历史真值、历史时点发布的预测和当前未来预测需分别保留。', '多清洗周期数据、未来工况假设与按步长评估是接入前提。'] },
    { id: 'm6', name: '超滤膜产水水质预测', shortName: '超滤产水水质', group: 'UF', kind: 'forecast', prd: '3.3.4',
      metrics: [metric('turbidity', '超滤产水浊度', 'NTU', 0.082, 3, 0.013, 0.006)], inputs: ufInputs(),
      description: '规划展示产水浊度趋势和到期预测误差。',
      readiness: '浊度时序与模型待接入；当前所有浊度数值为演示。',
      advice: ['需要可靠的进出水浊度记录、运行阶段与仪表校验信息。', '异常点应保留质量标记，不能用平滑后的曲线代替现场核查。'] },
    { id: 'm7', name: '各仪表损坏预测', shortName: '仪表状态', group: 'SYSTEM', kind: 'instrument', prd: '3.3.11',
      metrics: [metric('sensor-pressure', '压力测点读数', 'MPa', 0.16, 3, 0.011, 0)],
      inputs: [input('signal-pressure', '压力测点读数', 'MPa', 0.16), input('sample-period', '采样间隔', 's', 60), input('freeze-duration', '连续冻结时长', 'min', 15)],
      description: '展示仪表清单、信号异常片段和复核状态；信号异常不等于硬件损坏。',
      readiness: '故障状态为演示；离线质量筛查已有资料，尚未接入实时仪表诊断。',
      advice: ['冻结、跳变、越界需要结合运行阶段、冗余仪表和维修记录判断。', '没有故障标签与校准评估时，不显示损坏概率或预计损坏时间。'] },
    { id: 'm8', name: '反渗透膜健康度评估', shortName: '反渗透性能评估', group: 'RO', kind: 'assessment', prd: '3.3.5',
      metrics: [roFlux(), metric('salt-rejection', '脱盐率', '%', 98.4, 2, 0.13, 0)], inputs: roInputs(),
      description: '用标准化通量与脱盐率等指标辅助评价 RO 膜性能。',
      readiness: '物理指标为演示；标准化基准、膜面积与有效运行筛选待确认。',
      advice: ['进产水电导率与流量必须时间对齐，并确认有效运行工况。', '不能把原始累计流量直接当作瞬时膜通量或回收率。'] },
    { id: 'm9', name: '反渗透膜健康度预测', shortName: '反渗透性能预测', group: 'RO', kind: 'forecast', prd: '3.3.6',
      metrics: [roFlux(), metric('ro-tmp', '标准化 RO 跨膜压差', 'MPa', 1.05, 3, 0.038, 0.017)], inputs: roInputs(),
      description: '规划预测标准化膜通量或跨膜压差的变化趋势。',
      readiness: '未来曲线为演示；长期性能标签和 72 小时服务尚未接入。',
      advice: ['需要跨清洗周期的基准和独立时间段评估。', '趋势曲线不能直接换算膜寿命，也不支持自动调整压力或加药。'] },
    { id: 'm10', name: '反渗透产水水质预测', shortName: '反渗透产水水质', group: 'RO', kind: 'forecast', prd: '3.3.8',
      metrics: [metric('conductivity', '产水电导率', 'μS/cm', 17.2, 2, 1.7, 0.55)], inputs: roInputs(),
      description: '演示产水电导率的历史和未来趋势。',
      readiness: '已有离线 30/60/180 分钟实验；时间对齐修正和重评待完成，在线及 72 小时预测未接入。',
      advice: ['已有固定滞后为 1、2、3、5、10、15、30、60 分钟，不是 8 个可调预测周期。', '当前回放没有历史发布预测，不能由其计算历史预测准确率。', '药剂页面样例仅用于说明字段，不能作为模型处方或直接执行依据。'] },
    { id: 'm11', name: 'RO 膜污染类型评估', shortName: 'RO 污染类型', group: 'RO', kind: 'classification', prd: '3.3.9',
      metrics: [{ id: 'category', label: '污染类型', unit: '', base: null, digits: 0, kind: 'category' }],
      inputs: [...roInputs().slice(0, 3), input('ro-dp', 'RO 段间压差', 'MPa', 0.12)],
      description: '按日展示污染或失效类型与证据项；当前只提供历史分类示例。',
      readiness: '每日分类为演示；污染标签、混合类型口径与分类服务待接入。',
      advice: ['PRD 涵盖有机污染、颗粒污染、膜老化穿刺、密封失效等，不能套用旧版饼图字典。', '没有标注和校准结果时不显示概率、置信度或未来污染类别。'] }
  ];
  models.forEach(model => {
    model.processGroup = model.group;
    model.group = ['m6', 'm10'].includes(model.id) ? '水质预测' : ['m4', 'm5', 'm8', 'm9'].includes(model.id) ? '膜健康' : ['m1', 'm2', 'm3'].includes(model.id) ? '清洗决策' : '诊断分析';
    model.availableSources = ['demo'];
    model.cadenceMinutes = model.id === 'm11' ? 1440 : 5;
    model.publication = model.id === 'm11' ? '规划每日评估一次；定时任务未接入' : '规划每 5 分钟发布；定时任务未接入';
    model.historyDays = 5;
    model.maxHorizonHours = FORECAST_MODELS.includes(model.id) || model.kind === 'events' ? 72 : 0;
    model.support = { live: false, replay: false, future: FORECAST_MODELS.includes(model.id) ? 'demo' : model.kind === 'events' ? 'demo-events' : false };
    model.metrics.forEach(selected => { selected.sampling = selected.id === 'flux-recovery' ? 'after-cleaning' : selected.kind === 'category' ? 'daily' : 'continuous'; });
  });
  const modelOrder = ['m6', 'm10', 'm4', 'm5', 'm8', 'm9', 'm1', 'm2', 'm3', 'm7', 'm11'];
  models.sort((a, b) => modelOrder.indexOf(a.id) - modelOrder.indexOf(b.id));
  function deepFreeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.keys(value).forEach(key => deepFreeze(value[key]));
      Object.freeze(value);
    }
    return value;
  }
  deepFreeze(models);
  const number = value => typeof value === 'number' && Number.isFinite(value);
  const rounded = (value, digits = 6) => number(value) ? Number(value.toFixed(digits)) : null;
  const point = row => Array.isArray(row) ? { time: row[0], value: row[1], quality: row[2] } : row || {};
  function validateStep(step) {
    if (![5, 60, 1440].includes(step)) throw new RangeError('step 必须为 5、60 或 1440 分钟');
  }
  /**
   * 聚合原始点；rows: [time,value,quality][] 或 {time,value,quality}[]。
   * 默认按 start 相对分桶，[start,end] 的最后端点归最后桶；中间桶左闭右开。
   * value 为有效观测均值，min/max 是观测极值，不是预测置信区间。
   * 空桶保持 null/count=0；质量只标记，不删除或改写数值。
   * options.pointGrid=true 用于以预测目标时刻为起点的离散目标网格。
   */
  function aggregate(rows, stepMinutes, start, end, options = {}) {
    validateStep(stepMinutes);
    if (!Array.isArray(rows) || !number(start) || !number(end) || end < start) throw new TypeError('聚合范围或原始点无效');
    const width = stepMinutes * MINUTE;
    const length = Math.max(1, options.pointGrid ? Math.floor((end - start) / width) + 1 : Math.ceil((end - start) / width));
    const bins = Array.from({ length }, (_, index) => ({
      time: start + index * width, start: start + index * width, end: Math.min(start + (index + 1) * width, end),
      value: null, min: null, max: null, count: 0, quality: null, flagged: 0,
      lastTime: null, lastValue: null, lastQuality: null, sum: 0
    }));
    rows.forEach(raw => {
      const row = point(raw);
      if (!number(row.time) || !number(row.value) || row.time < start || row.time > end) return;
      const index = Math.min(length - 1, Math.floor((row.time - start) / width));
      const bin = bins[index];
      bin.sum += row.value;
      bin.count += 1;
      bin.min = bin.min === null ? row.value : Math.min(bin.min, row.value);
      bin.max = bin.max === null ? row.value : Math.max(bin.max, row.value);
      if (number(row.quality)) {
        bin.quality = bin.quality === null ? row.quality : Math.min(bin.quality, row.quality);
        if (row.quality < 85) bin.flagged += 1;
      }
      if (bin.lastTime === null || row.time >= bin.lastTime) {
        bin.lastTime = row.time; bin.lastValue = row.value; bin.lastQuality = number(row.quality) ? row.quality : null;
      }
    });
    return bins.map(bin => {
      bin.value = bin.count ? rounded(bin.sum / bin.count) : null;
      delete bin.sum;
      return bin;
    });
  }
  function lastObservation(rows) {
    let last = null;
    rows.forEach(raw => {
      const row = point(raw);
      if (number(row.time) && number(row.value) && (!last || row.time >= last.time)) {
        last = { time: row.time, value: row.value, quality: number(row.quality) ? row.quality : null };
      }
    });
    return last;
  }
  function statistics(series) {
    const valid = series.filter(row => row.count > 0 && number(row.value));
    const count = valid.reduce((sum, row) => sum + row.count, 0);
    if (!count) return { count: 0, bucketCount: series.length, mean: null, min: null, max: null, flagged: 0, lastBucket: null };
    return {
      count, bucketCount: series.length,
      mean: rounded(valid.reduce((sum, row) => sum + row.value * row.count, 0) / count),
      min: Math.min(...valid.map(row => row.min)), max: Math.max(...valid.map(row => row.max)),
      flagged: valid.reduce((sum, row) => sum + row.flagged, 0), lastBucket: { ...valid[valid.length - 1] }
    };
  }
  function syntheticValue(model, selected, time, anchor) {
    const days = (time - anchor) / DAY;
    const seed = Number(model.id.slice(1)) + selected.id.length * 0.17;
    const wave = Math.sin((time - anchor) / (4.6 * HOUR) + seed) * 0.68 + Math.cos((time - anchor) / (9 * HOUR) + seed) * 0.32;
    const trend = days > 0 ? selected.trend * days : selected.trend * days * 0.25;
    let value = selected.base + selected.amplitude * wave + trend;
    if (model.id === 'm7' && time >= anchor - 45 * MINUTE) value += 0.035;
    if (selected.unit === '%') value = Math.min(100, Math.max(0, value));
    return rounded(Math.max(0, value), Math.max(4, selected.digits));
  }
  function demoRaw(model, selected, start, anchor, end) {
    const history = [], future = [];
    if (selected.sampling === 'after-cleaning') {
      // 清洗恢复率只有清洗后的比较记录，不能补成连续五分钟测量。
      [-96, -72, -48, -24, 0].forEach(hours => {
        const time = anchor + hours * HOUR;
        history.push([time, syntheticValue(model, selected, time, anchor), null]);
      });
    } else {
      for (let time = start; time <= anchor; time += BASE_STEP) history.push([time, syntheticValue(model, selected, time, anchor), null]);
    }
    if (FORECAST_MODELS.includes(model.id)) {
      for (let time = anchor + BASE_STEP; time <= end; time += BASE_STEP) future.push([time, syntheticValue(model, selected, time, anchor), null]);
    }
    return { history, future };
  }
  function demoEvents(model, start, anchor, end) {
    const lanes = model.id === 'm3' ? ['UF', 'RO'] : [model.id === 'm1' ? 'UF' : 'RO'];
    const events = [];
    lanes.forEach((lane, laneIndex) => {
      [-88, -42, 18, 50].forEach((hourOffset, index) => {
        const time = anchor + (hourOffset + laneIndex * 8) * HOUR;
        const duration = lane === 'UF' ? 1.5 : 3;
        if (time < start || time + duration * HOUR > end) return;
        const phase = time <= anchor ? 'history' : 'future';
        events.push({
          id: `${model.id}-${lane}-${index}`, lane, trackLabel: lane, type: 'cleaning', time, start: time, end: time + duration * HOUR,
          phase, label: `${lane} ${phase === 'history' ? '清洗记录示例' : '候选清洗窗口'}`,
          status: phase === 'history' ? '历史记录示例' : '待人工评审的场景示例',
          reason: '为验证时间窗与错峰展示而构造，尚未核算现场清洗条件。',
          evidence: '示例：需核对跨膜压差、通量、运行阶段及清洗恢复记录。', source: DEMO, isSynthetic: true
        });
      });
    });
    return events.sort((a, b) => a.start - b.start);
  }
  function demoClasses(start, anchor) {
    const labels = ['有机污染', '颗粒污染', '有机污染', '膜老化穿刺', '密封失效'];
    const shanghaiDay = time => Math.floor((time + 8 * HOUR) / DAY) * DAY - 8 * HOUR;
    const result = [];
    for (let time = shanghaiDay(start) + DAY; time <= anchor; time += DAY) {
      result.push({
        id: `class-${time}`, time, start: time, end: Math.min(time + DAY, anchor),
        label: labels[result.length % labels.length], type: labels[result.length % labels.length],
        status: '每日分类示例', evidence: ['压差变化（示例）', '通量变化（示例）', '电导率变化（示例）'],
        source: DEMO, isSynthetic: true
      });
    }
    return result;
  }
  function demoInstruments(anchor, pressureValue) {
    return [
      { id: 'demo-pressure', tag: '演示-P-01', label: 'RO 压力测点', unit: 'MPa', value: pressureValue, state: '待复核', faultType: '跳变片段示例', since: anchor - 45 * MINUTE },
      { id: 'demo-conductivity', tag: '演示-EC-01', label: '产水电导率测点', unit: 'μS/cm', value: 17.2, state: '待复核', faultType: '冻结片段示例', since: anchor - 15 * MINUTE },
      { id: 'demo-ph', tag: '演示-PH-01', label: '进水 pH 测点', unit: 'pH', value: 7.8, state: '未标记异常（示例）', faultType: null, since: null }
    ].map(row => ({ ...row, time: anchor, source: DEMO, isSynthetic: true, note: '示例仪表标识，不对应现场 Tag；未判定硬件损坏。' }));
  }
  function demoInputs(model, selected, observation, anchor) {
    return model.inputs.map(row => {
      let value = row.demoValue;
      if (observation && ((selected.id === 'conductivity' && row.id === 'permeate-conductivity') || (selected.id === 'uf-tmp' && row.id === 'uf-pressure') || (selected.id === 'sensor-pressure' && row.id === 'signal-pressure'))) value = observation.value;
      return { ...row, value, time: anchor, source: DEMO, isSynthetic: true, note: '场景输入示例，未送入实际模型。' };
    });
  }
  function getReplay() {
    const data = root && (root.TwinAIReplay || root.TwinAIHistory);
    return data && data.isSynthetic === false && Array.isArray(data.rows) && number(data.anchor)
      && data.schema === 'ai-conductivity-replay-v1' && data.field === '产水电导率'
      && data.unit === 'μS/cm' && data.timezone === 'Asia/Shanghai' ? data : null;
  }
  // 只在所读原表的 SHA256 与末次时间吻合时提供静态原始输入快照。
  // 此快照不是完整模型特征向量；原表流量含义/压力单位尚未由现场点表核定。
  function replayInputs(data) {
    if (data.sourceSha256 !== MASTER_HASH || data.anchor !== SNAPSHOT_TIME) return [];
    const values = [
      ['ro-feed-conductivity', '进水电导率（原表）', 'μS/cm', 1163.339, false],
      ['ro-pre-pressure', 'RO 膜前压力（原表数值）', '待核定', 0.003, true],
      ['ro-feed-flow', 'RO 进水流量（原表数值）', '待核定', 44071.95, true],
      ['permeate-temperature', '产水温度（原表）', '℃', 26.718, false],
      ['permeate-conductivity', '产水电导率（原表）', 'μS/cm', 28.161, false]
    ];
    return values.map(([id, label, unit, value, unitUnverified]) => ({
      id, label, unit, value, time: SNAPSHOT_TIME, source: MASTER, sourceSha256: MASTER_HASH,
      isSynthetic: false, snapshotOnly: true, unitUnverified,
      note: unitUnverified ? '保留原表数值；单位或累计/瞬时含义待点表核定，不用于计算标准化指标。' : '原表末次记录快照；未构成完整模型特征或预测输入。'
    }));
  }
  function build(options = {}) {
    const modelId = options.modelId === undefined ? 'm10' : options.modelId;
    const model = models.find(item => item.id === modelId);
    if (!model) throw new RangeError('未知模型：' + modelId);
    const selected = model.metrics.find(item => item.id === (options.metricId === undefined ? model.metrics[0].id : options.metricId));
    if (!selected) throw new RangeError('指标不属于当前模型：' + options.metricId);
    const source = options.source === undefined ? 'demo' : options.source;
    if (!['demo', 'replay', 'live'].includes(source)) throw new RangeError('未知来源：' + source);
    const requestedStep = options.step === undefined ? 60 : options.step;
    const horizon = options.horizon === undefined ? 72 : options.horizon;
    validateStep(requestedStep);
    if (![24, 48, 72].includes(horizon)) throw new RangeError('horizon 必须为 24、48 或 72 小时');
    let anchor = options.anchor === undefined ? Math.floor(Date.now() / BASE_STEP) * BASE_STEP : options.anchor;
    if (!number(anchor)) throw new TypeError('anchor 必须是有限的 Unix 毫秒时间戳');
    const replay = source === 'replay' ? getReplay() : null;
    if (replay) anchor = replay.anchor;
    const start = anchor - 5 * DAY, end = anchor + horizon * HOUR;
    const step = model.kind === 'classification' ? 1440 : requestedStep;
    const result = {
      model, metric: selected, source, isSynthetic: source === 'demo', start, anchor, end,
      range: { start, anchor, end }, step, requestedStep, horizon, timezone: 'Asia/Shanghai',
      history: [], future: [], events: [], dailyClasses: [], instruments: [], inputRows: [], lastObservation: null,
      issuedAt: null, inputCutoff: null, targetStart: null, targetEnd: null,
      availability: 'unavailable', sourceLabel: source === 'demo' ? DEMO : source === 'replay' ? '真实历史观测回放' : '现场数据未接入',
      sourceMeta: null, evaluation: null,
      summary: null, narrative: '', notices: [],
      schedule: { intervalMinutes: model.cadenceMinutes, requestedHorizonHours: horizon, state: 'not-connected', label: model.publication },
      semantics: {
        history: source === 'demo' ? '历史观测场景示例' : '历史原始观测的时段统计',
        future: '未来目标值场景示例；不是模型推理结果', value: '时段内有效原始点的算术平均',
        minMax: '时段内原始点的最小/最大值，不是置信区间', lastObservation: '末次有效原始点，独立于时段均值',
        quality: '回放数据的离线质量分；演示不编造质量分', time: '相对查询范围起点分桶；未来从第一个未来目标时刻开始',
        accuracy: '没有历史发布预测及到期真值配对，不计算预测准确率'
      }
    };
    if (source === 'live') {
      result.narrative = '现场采集、模型推理与定时发布均未接入。此来源没有观测、预测或运行状态。';
      result.notices.push('接入后需分别提供观测时间、预测发布时间、输入截止时间与目标时间。');
    } else if (source === 'replay') {
      if (model.id !== 'm10') {
        result.narrative = '当前真实回放包仅含 RO 产水电导率；本模型没有对应的真实输出，不从电导率推造其他指标。';
      } else if (!replay) {
        result.narrative = '真实历史回放包尚未加载或格式无效。请先加载 ai-history-replay.js；不会退回演示数据。';
      } else {
        const rows = replay.rows.filter(raw => { const row = point(raw); return number(row.time) && row.time >= start && row.time <= anchor; });
        result.history = aggregate(rows, step, start, anchor);
        result.lastObservation = lastObservation(rows);
        result.inputRows = replayInputs(replay);
        result.availability = result.lastObservation ? 'available' : 'empty';
        result.sourceMeta = {
          source: replay.source, sourceSha256: replay.sourceSha256, sourceRows: replay.sourceRows,
          sourceStart: replay.sourceStart, sourceEnd: replay.sourceEnd, windowStart: start, windowEnd: anchor,
          qualitySource: replay.qualitySource, qualitySha256: replay.qualitySha256, qualityScope: replay.qualityScope,
          field: replay.field, rawWindowRows: rows.length
        };
        result.narrative = '该回放保留 2026 年 8 月历史时间，不代表当前现场。仅展示原始观测与离线质量标记；没有历史预测、未来预测或可计算的预测准确率。';
        result.notices.push('旧实验仅测试 30/60/180 分钟；时序对齐修正和重新评估待完成，不能声称支持 72 小时。');
        result.notices.push('低质量点保留原值；离线质量标记尚未经过在线因果验证。');
      }
    } else {
      result.availability = 'demo';
      if (model.kind !== 'classification') {
        const raw = demoRaw(model, selected, start, anchor, end);
        result.history = aggregate(raw.history, step, start, anchor);
        result.lastObservation = lastObservation(raw.history);
        if (raw.future.length) {
          result.future = aggregate(raw.future, step, anchor + BASE_STEP, end, { pointGrid: true });
          result.issuedAt = anchor; result.inputCutoff = anchor; result.targetStart = anchor + BASE_STEP; result.targetEnd = end;
          result.future.forEach(row => {
            row.issuedAt = anchor; row.inputCutoff = anchor;
            // future.end 是此桶实际最后目标时刻（5 分钟粒度时 start=end），供图轴及到期对齐。
            row.end = row.lastTime;
          });
        }
      }
      result.inputRows = demoInputs(model, selected, result.lastObservation, anchor);
      if (model.kind === 'events') result.events = demoEvents(model, start, anchor, end);
      if (model.kind === 'instrument') {
        result.instruments = demoInstruments(anchor, result.lastObservation.value);
        result.events = result.instruments.filter(row => row.faultType).map(row => ({
          id: row.id + '-event', type: 'instrument', lane: row.tag, trackLabel: row.label,
          time: row.since, start: row.since, end: anchor, phase: 'history', label: row.faultType,
          status: row.state, evidence: row.note, source: DEMO, isSynthetic: true
        }));
      }
      if (model.kind === 'classification') {
        result.dailyClasses = demoClasses(start, anchor);
        result.events = result.dailyClasses.map(row => ({
          id: row.id + '-event', type: 'classification', lane: 'RO', trackLabel: 'RO 每日类型',
          time: row.time, start: row.start, end: row.end, phase: 'history', label: row.label,
          status: row.status, evidence: row.evidence.join('、'), source: DEMO, isSynthetic: true
        }));
      }
      result.narrative = model.description + ' 所有数值、输入和结果均来自同一演示场景，不是现场数据或已训练模型的输出。';
      result.notices.push('时段极值带用于展示采样波动，不是预测置信区间。');
      if (FORECAST_MODELS.includes(model.id)) result.notices.push(`${horizon} 小时 / 5 分钟 = ${horizon * 12} 个未来示例目标点；此点数不代表模型具备该预测能力。`);
      if (model.kind === 'assessment') result.notices.push('本模型评估当前及历史性能，不生成未来评估曲线。');
      if (model.kind === 'classification') result.notices.push('仅按日展示过去的类型示例；不补成 5 分钟类别，不生成未来类别或概率。');
      if (model.kind === 'events') result.notices.push('以候选时间窗表达清洗安排；不能作为已经发布的操作指令。');
    }
    const pastStats = statistics(result.history), futureStats = statistics(result.future);
    const finalTarget = futureStats.lastBucket ? { time: futureStats.lastBucket.lastTime, value: futureStats.lastBucket.lastValue } : null;
    result.summary = {
      history: pastStats, future: futureStats,
      lastObservation: result.lastObservation, lastBucket: pastStats.lastBucket, futureEndpoint: finalTarget,
      deltaAtEnd: finalTarget && result.lastObservation ? rounded(finalTarget.value - result.lastObservation.value) : null,
      eventCount: result.events.length, futureEventCount: result.events.filter(event => event.phase === 'future').length,
      dailyClassCount: result.dailyClasses.length, instrumentCount: result.instruments.length,
      reviewInstrumentCount: result.instruments.filter(row => row.state === '待复核').length,
      evaluation: null, qualityScope: source === 'replay' && replay ? replay.qualityScope : null
    };
    if (model.id === 'm10') result.lagInfo = {
      lagsMinutes: LAGS.slice(), rollingMinutes: [30, 60, 180], offlineTargetMinutes: [30, 60, 180],
      note: '8 个固定滞后阶会应用于多个变量；不是仅有 8 个输入特征。清除超量程行后的 shift 按行偏移问题待修正。'
    };
    return result;
  }
  return Object.freeze({ models, build, aggregate, version: '1.0.0', MINUTE, HOUR, DAY });
});
