"use strict";

const sources = {
  uf: {
    label: "美国 EPA《膜过滤指南》",
    url: "https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=901V0500.TXT"
  },
  ro: {
    label: "DuPont FilmTec《反渗透与纳滤膜技术手册》",
    url: "https://www.dupont.com/content/dam/water/amer/us/en/water/public/documents/en/RO-NF-FilmTec-Manual-45-D01504-en.pdf"
  },
  monitoring: {
    label: "美国 EPA 在线水质监测技术资料",
    url: "https://www.epa.gov/waterresilience/online-water-quality-monitoring-resources"
  }
};

const categories = {
  uf: "超滤与预处理",
  ro: "反渗透",
  cleaning: "清洗与恢复",
  instrument: "仪表与数据",
  process: "工艺与运行指标"
};

const entries = [
  {
    id: "uf-role",
    category: "uf",
    title: "超滤和反渗透在双膜流程中各承担什么作用？",
    terms: ["超滤", "反渗透", "双膜", "UF", "RO", "预处理", "截留", "颗粒", "溶解盐"],
    summary: "超滤通常承担颗粒和胶体去除等预处理任务。反渗透在压力驱动下截留多种溶解性组分。",
    checks: [
      "查工艺流程图，确认超滤产水的去向，以及反渗透前是否还有过滤、加药或混合环节。",
      "分别查看超滤产水浊度和反渗透产水电导率等适用指标，再结合对应的采样位置判断。"
    ],
    scope: "膜型、进水水质及回用目标决定实际流程和监测要求。",
    sourceIds: ["uf", "ro"]
  },
  {
    id: "uf-tmp",
    category: "uf",
    title: "超滤跨膜压差升高时，先核对什么？",
    terms: ["UF", "TMP", "跨膜压差", "压差升高", "超滤压差", "膜污染", "产水通量", "温度", "进水压力"],
    summary: "先确认压力测点定义和稳定运行区间，再将跨膜压差与产水通量、水温和清洗事件一起看。",
    checks: [
      "核对进水侧、产水侧，以及存在时的浓水端取压位置，确认设备资料规定的计算口径。",
      "标出产水流量、有效膜面积、温度、启停和反洗时间。优先比较相近工况下的趋势。",
      "测点异常、通量提高和水温下降均可能影响压差表现。对照有效样本后再判断污染迹象。"
    ],
    scope: "不同过滤方式和组件的取压定义不同。现场阈值按设备资料和运行规程确认。",
    sourceIds: ["uf"]
  },
  {
    id: "uf-flux",
    category: "uf",
    title: "如何理解超滤膜通量与透水能力？",
    terms: ["膜通量", "通量", "透水率", "渗透率", "膜面积", "LMH", "温度修正", "UF"],
    summary: "通量是单位有效膜面积的产水流量。以通量结合跨膜压差和水温，可比较同类运行窗口的表观透水能力。",
    checks: [
      "统一流量和膜面积单位，记录当前投入运行的组件范围。",
      "对比前后需确认取压、温度、通量和流程状态可比，再采用相同的指标计算口径。"
    ],
    scope: "实际膜面积取自设备档案。温度修正方法和可比工况按膜型及用途确定。",
    sourceIds: ["uf"]
  },
  {
    id: "uf-integrity",
    category: "uf",
    title: "超滤产水浊度异常应先看哪些信号？",
    terms: ["UF", "浊度", "产水浊度", "膜完整性", "浊度升高", "旁通", "取样"],
    summary: "先核对仪表与样水，再区分阀门切换、启动冲洗、旁通和可能的膜完整性异常。",
    checks: [
      "对照采样位置、采样流量、气泡或探头状态，必要时与合适的独立测量比对。",
      "查看异常是否与启停、反洗或单机组切换重合，有条件时对照其他同类机组。",
      "异常持续时，由授权人员按已批准方法进一步核验组件完整性。"
    ],
    scope: "浊度异常用于筛查。膜完整性评价采用设备和场景适用的测试方法。",
    sourceIds: ["uf", "monitoring"]
  },
  {
    id: "ro-conductivity",
    category: "ro",
    title: "RO 产水电导率升高应先核验哪些数据？",
    terms: ["RO", "反渗透", "产水电导", "电导率", "电导升高", "脱盐率", "盐透过", "盐透过率"],
    summary: "先核对电导计的测点、温度补偿和采样状况，再结合进水电导、回收率、流量和压力分析。",
    checks: [
      "确认进水和产水样点、仪表量程、温度补偿配置及采样时间能够对齐。",
      "分开检查进水水质变化、回收率调整、水温变化以及单段和整体的产水表现。",
      "持续异常时保留趋势记录，由现场人员结合膜型和检验资料复核密封、组件或预处理等可能因素。"
    ],
    scope: "电导率是溶解离子变化的代理指标。盐透过量和合格性判断依照项目要求与适用检测方法。",
    sourceIds: ["ro", "monitoring"]
  },
  {
    id: "ro-normalization",
    category: "ro",
    title: "为什么反渗透性能比较需要标准化？",
    terms: ["反渗透", "RO", "标准化", "归一化", "温度", "产水流量下降", "基线", "标准化产水量"],
    summary: "水温、进水盐度、压力和回收率都会影响原始性能。标准化用于提高不同日期数据的可比性。",
    checks: [
      "收集相同机组、相近流程段的稳定记录，按膜厂商方法处理产水量、盐透过或压降。",
      "挑选经审核的稳定参考窗口，并对清洗、膜更换和运行方式调整单独留痕。"
    ],
    scope: "标准化是性能比较方法。对运行状态的解释仍依赖实测资料与现场核验。",
    sourceIds: ["ro"]
  },
  {
    id: "ro-pressure-drop",
    category: "ro",
    title: "RO 段间压降上升有哪些核对方向？",
    terms: ["RO", "段间压降", "段间压差", "高压泵", "压差", "堵塞", "流量变化", "结垢", "进水压力"],
    summary: "先检查取压和流量条件，再判断压降在哪一段发生变化。",
    checks: [
      "核对压降对应的入口和出口测点，并对比同时间的进水和浓水流量。",
      "结合预处理、进水颗粒负荷、回收率及分段趋势，建立待核验的原因列表。"
    ],
    scope: "段间压降的基准随设计和流量变化。压力及处置限值以对应设备文件为准。",
    sourceIds: ["ro"]
  },
  {
    id: "ro-pretreatment",
    category: "ro",
    title: "反渗透进水与预处理表现如何关联？",
    terms: ["反渗透预处理", "进水水质", "SDI", "浊度", "余氯", "保安过滤器", "预处理", "RO"],
    summary: "预处理承担保护反渗透膜的作用。进水颗粒、结垢倾向及化学兼容性应结合膜型核对。",
    checks: [
      "按工艺图匹配取样点、预处理投运或切换记录及反渗透历史趋势。",
      "参考相应膜产品资料，核查相关水质要求、取样方法、维护记录和计量可靠性。"
    ],
    scope: "适用参数与进水、膜型号及现场规范相关。化学品兼容性由正式技术文件确认。",
    sourceIds: ["ro"]
  },
  {
    id: "cleaning-types",
    category: "cleaning",
    title: "反洗、化学加强反洗和 CIP 有何区别？",
    terms: ["反洗", "CEB", "CIP", "清洗", "化学加强反洗", "化学清洗", "就地清洗"],
    summary: "反洗通常为短周期物理恢复步骤。部分超滤系统采用化学加强反洗，CIP 是按设备方案执行的就地清洗。",
    checks: [
      "先查设备规定的清洗类型，再从事件日志、阀门序列和运行记录核对实际发生的步骤。",
      "拆分事件前后稳定运行窗口，按设备允许的指标判断清洗后的性能表现。"
    ],
    scope: "各膜系统配置不同。药剂、材料兼容性和清洗顺序按制造商文件及批准规程执行。",
    sourceIds: ["uf", "ro"]
  },
  {
    id: "cleaning-recovery",
    category: "cleaning",
    title: "如何比较膜系统清洗前后的恢复情况？",
    terms: ["清洗恢复", "清洗效果", "恢复情况", "洗前洗后", "CIP", "反洗", "膜状态", "窗口"],
    summary: "用同一机组、同一指标口径的稳定窗口比较清洗前后表现，注明样本范围及可比条件。",
    checks: [
      "记录清洗类型、窗口时间、膜组状态与水质。把启停和切换过程单独标注。",
      "超滤可比较合适的表观透水指标，反渗透可比较标准化产水量、盐透过与压降。",
      "同时查看即时恢复与后续持续趋势，记录维修、更换和工况调整等影响。"
    ],
    scope: "适用条件包括可靠测点与可比工况。对清洗效果的归因和经济收益需要对应证据。",
    sourceIds: ["uf", "ro"]
  },
  {
    id: "instrument-sensor",
    category: "instrument",
    title: "仪表突然跳变时怎样核对数据？",
    terms: ["数据质量", "仪表异常", "传感器", "数据跳变", "测点", "校准", "测量漂移", "时间对齐"],
    summary: "保留原始记录，核对采样时间、单位、量程和标定状态，再与相关测点交叉比对。",
    checks: [
      "检查异常是单点跳变、长时间固定、连续漂移还是数据中断。",
      "对照同一时刻的泵阀状态、同类测点和相邻过程指标，保存质控标记。",
      "若可获得独立测量或历史标定记录，用它们确认数据可用性。"
    ],
    scope: "趋势核验用于提出原因线索。仪表检定或现场确认按适用程序执行。",
    sourceIds: ["monitoring"]
  },
  {
    id: "instrument-gap",
    category: "instrument",
    title: "趋势图中缺测、零值和异常值该怎么区分？",
    terms: ["缺测", "缺失值", "零值", "坏点", "离线", "时间戳", "趋势图", "通讯"],
    summary: "应分别保留真实零值、待确认记录、离线和缺测的状态字段，并同时显示时间、单位和覆盖范围。",
    checks: [
      "优先查看原始导出和对应的数据质量标记，核对时间轴与数据时区。",
      "分析前明确缺测处理规则，报告实测样本的覆盖情况。需要插值时标记假设与范围。"
    ],
    scope: "资料依据为通用在线监测方法。具体数据状态编码由设备、采集和业务系统共同定义。",
    sourceIds: ["monitoring"]
  },
  {
    id: "process-recovery",
    category: "process",
    title: "产水回收率如何计算和比较？",
    terms: ["回收率", "产水率", "产水流量", "浓水流量", "进水流量", "水量平衡", "回用率", "工艺"],
    summary: "反渗透回收率常按产水流量除以相同边界的进水流量计算，结果可以百分数表示。",
    checks: [
      "对齐产水、进水测点所属边界，流量取同一时间或同一累计时段。",
      "同时核对浓水、回流、储罐变化或排放支路，确认报表统计如何处理这些水量。"
    ],
    scope: "单机组回收率和全流程净回用率采用各自边界。运行上限由设计和膜供方确认。",
    sourceIds: ["ro"]
  },
  {
    id: "process-energy",
    category: "process",
    title: "如何比较不同日期的单位产水电耗？",
    terms: ["单位电耗", "吨水电耗", "电耗", "能耗", "单位产水", "kWh", "水量", "费用"],
    summary: "以同一统计时段和相同用电边界的电量除以对应产水量，再核对工况差异。",
    checks: [
      "确认电表覆盖哪一段设备、计数方式和时间窗口，再选用同窗口的产水累计量。",
      "比较前对照水温、进水条件、产水质量及启停影响，并报告缺测和计量边界。"
    ],
    scope: "比较结果用于核验运行表现。费用测算还需要对应电价和其他成本资料。",
    sourceIds: ["ro", "monitoring"]
  }
];

const popularIds = ["uf-role", "uf-tmp", "ro-conductivity", "ro-normalization", "cleaning-types", "cleaning-recovery", "instrument-sensor", "process-recovery"];
const byId = id => document.getElementById(id);
const normalized = value => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const entriesById = new Map(entries.map(entry => [entry.id, entry]));
const queryField = byId("knowledge-query");
const categoryField = byId("knowledge-category");
const cardList = byId("knowledge-list");
const statusLine = byId("result-status");
const detail = byId("detail-dialog");
const demoContext = byId("demo-context");
const expertChannel = "luckey-expert-v2";
const demoTopics = [
  ["超滤反洗", "反洗"],
  ["进水压力", "进水压力"],
  ["产水电导率", "产水电导率"]
];

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function section(title, content) {
  const section = node("div", undefined, "answer-section");
  section.append(node("h3", title), content);
  return section;
}

function showDetail(entry) {
  byId("detail-title").textContent = entry.title;
  const checks = node("ul");
  for (const check of entry.checks) checks.append(node("li", check));
  const references = node("ul");
  for (const id of entry.sourceIds) {
    const reference = sources[id];
    const link = node("a", reference.label);
    link.href = reference.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const item = node("li");
    item.append(link);
    references.append(item);
  }
  byId("detail-content").replaceChildren(
    node("p", categories[entry.category], "muted"),
    section("要点", node("p", entry.summary)),
    section("建议核对", checks),
    section("适用边界", node("p", entry.scope)),
    section("公开资料来源", references)
  );
  detail.showModal();
}

function topicButton(label, entry) {
  const button = node("button", label);
  button.type = "button";
  button.addEventListener("click", () => showDetail(entry));
  return button;
}

function cardFor(entry) {
  const card = node("article", undefined, "card");
  const heading = node("div", undefined, "card-title");
  heading.append(node("h3", entry.title), node("span", categories[entry.category], "badge"));
  const actions = node("div", undefined, "actions");
  const button = topicButton("查看详情", entry);
  button.setAttribute("aria-label", `查看「${entry.title}」详情`);
  actions.append(button);
  card.append(heading, node("p", entry.summary), actions);
  return card;
}

function matchScore(entry, value) {
  if (!value) return 1;
  const term = normalized(value);
  if (!term) return 0;
  const title = normalized(entry.title);
  if (title.includes(term)) return 30 + term.length;

  let score = 0;
  const asciiTokens = value.normalize("NFKC").toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const alias of entry.terms) {
    const key = normalized(alias);
    if (/^[a-z0-9]+$/.test(key)) {
      if (asciiTokens.includes(key)) score += key.length * 2;
      continue;
    }
    if (key.includes(term) && term.length >= 2) score += 12 + term.length;
    else if (term.includes(key)) score += key.length * 3;
  }
  return score;
}

function renderResults() {
  const value = queryField.value.trim();
  const category = categoryField.value;
  const matches = entries
    .filter(entry => category === "all" || entry.category === category)
    .map(entry => ({ entry, score: matchScore(entry, value) }))
    .filter(match => match.score > 0)
    .sort((a, b) => b.score - a.score);

  statusLine.textContent = value ? `找到 ${matches.length} 条相关知识` : `共 ${matches.length} 条`;
  if (!matches.length) {
    cardList.replaceChildren(node("p", "未找到相关条目。可简化关键词或选择「全部」主题后再试。", "empty-state"));
    return;
  }
  cardList.replaceChildren(...matches.map(({ entry }) => cardFor(entry)));
}

function showPanel(name) {
  for (const panel of ["knowledge", "guide"]) {
    const selected = panel === name;
    byId(`${panel}-panel`).hidden = !selected;
    byId(`${panel}-tab`).classList.toggle("active", selected);
    byId(`${panel}-tab`).setAttribute("aria-expanded", String(selected));
  }
}

const searchParams = new URLSearchParams(location.search);
const inFrame = window.self !== window.top;
if (inFrame || searchParams.get("embed") === "1" || searchParams.get("embedded") === "1") {
  document.body.classList.add("embedded");
}

function resetSearch() {
  queryField.value = "";
  categoryField.value = "all";
  demoContext.hidden = true;
  demoContext.textContent = "";
  renderResults();
}

function receiveDemoContext(message) {
  if (message.context?.source !== "simulation" && message.currentAlarm?.source !== "simulation") return;
  const cue = typeof message.question === "string" ? message.question.slice(0, 160) : "";
  const alarm = typeof message.currentAlarm?.name === "string" ? message.currentAlarm.name.slice(0, 80) : "";
  const topic = demoTopics.find(([name]) => cue.includes(name) || alarm.includes(name));
  demoContext.hidden = false;
  if (topic) {
    queryField.value = topic[1];
    categoryField.value = "all";
    demoContext.textContent = `已带入演示事件，当前检索「${topic[1]}」相关公开知识。`;
    renderResults();
  } else {
    demoContext.textContent = "已带入演示事件，可按相关设备现象或指标查找公开知识。";
  }
}

for (const id of popularIds) {
  const entry = entriesById.get(id);
  byId("popular-topics").append(topicButton(entry.title, entry));
}

byId("knowledge-search").addEventListener("submit", event => {
  event.preventDefault();
  renderResults();
});
categoryField.addEventListener("change", renderResults);
byId("reset-search").addEventListener("click", () => {
  resetSearch();
  queryField.focus();
});
byId("knowledge-tab").addEventListener("click", () => showPanel("knowledge"));
byId("guide-tab").addEventListener("click", () => showPanel("guide"));
byId("open-guide").addEventListener("click", () => {
  showPanel("guide");
  byId("guide-tab").focus();
});
byId("back-to-knowledge").addEventListener("click", () => {
  showPanel("knowledge");
  queryField.focus();
});

renderResults();

if (inFrame && /^https?:$/.test(location.protocol)) {
  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.source !== window.parent ||
        event.data?.channel !== expertChannel) return;
    const message = event.data;
    if (message.type === "context") receiveDemoContext(message);
    if (message.type === "open") showPanel(message.tab === "guide" ? "guide" : "knowledge");
    if (message.type === "reset") resetSearch();
  });
  window.parent.postMessage({ channel: expertChannel, type: "ready" }, location.origin);
}
