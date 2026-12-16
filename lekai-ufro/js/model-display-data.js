// 两个页面共用的默认演示状态与展示参数；不改变实际模型。
window.TwinModelDefaultStates = Object.freeze({
  m1:'running', m2:'running', m3:'running', m4:'running', m5:'running',
  m6:'running', m7:'training', m8:'running', m9:'running', m10:'running', m11:'dormant'
});
window.readTwinModelStates = () => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('lefilm_ai_model_states')) || {}; } catch (_) {}
  return Object.fromEntries(Object.entries(window.TwinModelDefaultStates).map(([key, fallback]) =>
    [key, ['running','training','dormant'].includes(saved[key]) ? saved[key] : fallback]));
};
window.TwinModelDefaults = {
  "m1": {
    "inputs": [
      "进水浊度 (NTU)",
      "进水温度 (℃)",
      "实时跨膜压差 TMP",
      "产水流量 (m³/h)"
    ],
    "outputs": [
      "下一次物理反洗时间点",
      "CEB 化学加强反洗预告",
      "建议气洗/水洗强度"
    ]
  },
  "m2": {
    "inputs": [
      "进水电导率 (μS/cm)",
      "进水压力 (MPa)",
      "段间压差 (MPa)",
      "浓水流量"
    ],
    "outputs": [
      "CIP 清洗触发时间窗口",
      "碱洗/酸洗药剂种类判定",
      "清洗药剂需求量 (kg)"
    ]
  },
  "m3": {
    "inputs": [
      "原水箱液位",
      "中间水箱液位",
      "纯水站需水量",
      "UF/RO同步污染度"
    ],
    "outputs": [
      "双膜错峰清洗排程表",
      "清洗水泵能耗最优化指令"
    ]
  },
  "m4": {
    "inputs": [
      "初始膜通量",
      "当前衰减通量",
      "物理清洗恢复率",
      "累计运行小时数"
    ],
    "outputs": [
      "UF健康度综合评分 (0-100)",
      "膜丝断裂风险指数"
    ]
  },
  "m5": {
    "inputs": [
      "历史6个月TMP时序序列",
      "历史清洗频率",
      "原水恶化频次"
    ],
    "outputs": [
      "未来30天健康度趋势",
      "预计更换膜组件日期 (YYYY-MM)"
    ]
  },
  "m6": {
    "inputs": [
      "原水浊度波动率",
      "原水 COD (mg/L)",
      "水温 (℃)",
      "投加絮凝剂浓度"
    ],
    "outputs": [
      "未来1小时产水浊度预估 (NTU)",
      "水质不达标置信度 (%)"
    ]
  },
  "m7": {
    "inputs": [
      "仪表通讯延迟时序",
      "信号方差/毛刺频次",
      "标定漂移量",
      "环境温湿度"
    ],
    "outputs": [
      "各仪表故障概率 (%)",
      "建议校验/更换维护清单"
    ]
  },
  "m8": {
    "inputs": [
      "实时脱盐率 (%)",
      "透水系数",
      "进水/产水电导率比",
      "累计加药量"
    ],
    "outputs": [
      "RO膜健康度得分",
      "当前脱盐效率评级"
    ]
  },
  "m9": {
    "inputs": [
      "历史脱盐率下降曲线",
      "历史高压冲击频次",
      "累计运行日"
    ],
    "outputs": [
      "不可逆衰减临界日",
      "剩余使用寿命 (Days)"
    ]
  },
  "m10": {
    "inputs": [
      "进水总溶解固体 (TDS)",
      "进水温度",
      "高压泵运行频率",
      "阻垢剂浓度"
    ],
    "outputs": [
      "未来2小时产水电导率 (μS/cm)",
      "出水达标率预测"
    ]
  },
  "m11": {
    "inputs": [
      "段压差占比(前段/后段)",
      "流量衰减梯度",
      "进水有机物/硬度分析",
      "压降温度系数"
    ],
    "outputs": [
      "主导污染类型识别结果",
      "针对性配药清洗方案"
    ]
  }
};
