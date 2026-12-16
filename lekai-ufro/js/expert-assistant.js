/* 专家面板嵌入适配层。正式问答只由同源服务提供，禁止回落到未审核旧规则。 */
(() => {
  'use strict';
  const CHANNEL = 'luckey-expert-v2';
  let frame = null, ready = false, host = null, context = null, alarm = null, pending = {};
  const clone = value => value == null ? null : structuredClone(value);
  function send(type, payload = {}) {
    if (ready && frame?.contentWindow) frame.contentWindow.postMessage({ channel: CHANNEL, type, ...payload }, location.origin);
  }
  function pushContext() { send('context', { context: clone(context), currentAlarm: clone(alarm), question: pending.question || '' }); }
  function mount(target = 'expert-embed-host') {
    const destination = typeof target === 'string' ? document.getElementById(target) : target;
    if (!destination) return null;
    if (frame && host === destination) return frame;
    destroy(); host = destination;
    if (!/^https?:$/.test(location.protocol)) {
      const p = document.createElement('p'); p.textContent = '请从公开演示网址打开专家库。';
      const a = document.createElement('p'); a.textContent = '进入公开演示页后再打开水务专家。';
      destination.replaceChildren(p, a); return null;
    }
    const configured = window.EXPERT_PANEL_PATH || 'expert.html';
    const url = new URL(configured, location.href);
    if (url.origin !== location.origin) { destination.textContent = '专家面板必须与当前页面同源，请通过正式专家服务打开。'; return null; }
    url.searchParams.set('embedded', '1');
    frame = document.createElement('iframe'); frame.title = '水务专家服务'; frame.src = url.href;
    frame.style.cssText = 'display:block;border:0;width:100%;height:100%;min-height:380px;background:#091521;';
    frame.setAttribute('referrerpolicy', 'same-origin'); destination.replaceChildren(frame);
    return frame;
  }
  function open(options = {}) {
    pending = { ...pending, ...options, tab: options.tab || 'chat' };
    if (options.context) context = clone(options.context);
    if (options.currentAlarm) alarm = clone(options.currentAlarm);
    document.getElementById('expert-modal')?.classList.add('show');
    mount(options.target || host || 'expert-embed-host'); pushContext(); send('open', { tab: options.tab || 'chat' });
  }
  function setContext(next = {}) { context = clone(next); if ('currentAlarm' in next) alarm = clone(next.currentAlarm); pushContext(); }
  function selectAlarm(next) {
    alarm = clone(next);
    context = next ? { source: next.source || 'unknown', deviceId: next.deviceId || null, metrics: next.metrics == null ? [] : clone(next.metrics), ruleSnapshot: clone(next.ruleSnapshot), time: next.time || next.timestamp || null, quality: clone(next.quality) } : null;
    pending.question = next ? '请分析预警“' + String(next.name || '') + '”，先核验数据来源和质量，再给出有依据的检查项。' : '';
    pushContext();
  }
  function destroy() { ready = false; frame?.remove(); frame = null; host = null; }
  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin || event.data?.channel !== CHANNEL) return;
    if (event.data.type === 'ready') { ready = true; pushContext(); send('open', { tab: pending.tab || 'chat' }); }
  });
  window.ExpertAssistant = {
    mount, open, setContext, destroy, selectAlarm,
    reset() { context = null; alarm = null; pending = {}; pushContext(); send('reset'); },
    search(question) { open({ question: String(question || '') }); },
    persistRules() { return false; },
    getRuleCount() { return 0; }
  };
})();
