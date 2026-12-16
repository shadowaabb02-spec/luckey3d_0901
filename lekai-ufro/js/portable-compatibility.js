/* Portable entry capability check. Never changes project data or browser accounts. */
(function () {
  'use strict';
  var issues = [], checks = {}, gl = null;
  var fromFile = window.location.protocol === 'file:';
  checks.http = !fromFile;
  if (fromFile) {
    issues.push('网页需要本机服务。请回到“20261001各板块最新进度”总文件夹，双击“启动最新完整系统.cmd”，再使用启动器打开的网页。');
  } else {
    checks.secureContext = !!window.isSecureContext;
    checks.crypto = !!(window.crypto && window.crypto.subtle && window.crypto.randomUUID);
    checks.importMaps = !!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap'));
    checks.structuredClone = typeof window.structuredClone === 'function';
    if (!checks.secureContext || !checks.crypto) issues.push('浏览器无法使用本机安全功能。请使用支持 Web Crypto 的 Edge 或 Chrome 打开此展示网页。');
    if (!checks.importMaps || !checks.structuredClone) issues.push('浏览器版本不支持当前三维页面。请换用或更新 Edge / Chrome；不要使用 Internet Explorer 或兼容模式。');
    try {
      var key = '__luckey_portable_check_' + Date.now();
      window.localStorage.setItem(key, 'ok');
      checks.storage = window.localStorage.getItem(key) === 'ok';
      window.localStorage.removeItem(key);
    } catch (_) { checks.storage = false; }
    if (!checks.storage) issues.push('浏览器禁止保存本机数据。请允许该本机地址使用网站存储，再刷新页面。');
    try {
      gl = document.createElement('canvas').getContext('webgl2');
      checks.webgl2 = !!gl;
      if (gl) { var release = gl.getExtension('WEBGL_lose_context'); if (release) release.loseContext(); }
    } catch (_) { checks.webgl2 = false; }
    if (!checks.webgl2) issues.push('当前浏览器或显卡无法创建 WebGL2 三维画面。请开启浏览器图形加速、更新显卡驱动，或换用支持 WebGL2 的电脑后重试。');
  }
  window.TwinCompatibility = { ok: issues.length === 0, checks: checks, issues: issues.slice() };
  if (!issues.length) return;
  function showIssues() {
    if (document.getElementById('portable-compatibility-alert')) return;
    var panel = document.createElement('section');
    panel.id = 'portable-compatibility-alert';
    panel.setAttribute('role', 'alert');
    panel.setAttribute('aria-labelledby', 'portable-compatibility-title');
    panel.style.cssText = 'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#081824;color:#eef5fa;padding:clamp(24px,6vw,72px);box-sizing:border-box;font:16px/1.8 system-ui,sans-serif;text-align:left;';
    var title = document.createElement('h1'); title.id = 'portable-compatibility-title';
    title.textContent = fromFile ? '请从便携启动器打开系统' : '这台电脑需要完成以下检查';
    title.style.cssText = 'font-size:28px;line-height:1.4;color:#fff;'; panel.appendChild(title);
    var intro = document.createElement('p'); intro.textContent = '项目文件已保留。按下面提示处理后，可重新打开系统。'; panel.appendChild(intro);
    var list = document.createElement('ul');
    issues.forEach(function (issue) { var item = document.createElement('li'); item.textContent = issue; item.style.marginBottom = '18px'; list.appendChild(item); });
    panel.appendChild(list);
    var retry = document.createElement('button'); retry.type = 'button'; retry.textContent = '重新检查';
    retry.style.cssText = 'padding:12px 24px;background:#096986;border:1px solid #8edaf1;color:#fff;font:inherit;border-radius:6px;cursor:pointer;';
    retry.onclick = function () { window.location.reload(); }; panel.appendChild(retry);
    document.body.appendChild(panel);
    title.tabIndex = -1; title.focus();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showIssues);
  else showIssues();
}());
