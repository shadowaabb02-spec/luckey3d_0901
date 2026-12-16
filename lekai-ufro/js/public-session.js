/* Public browser-only display identity and view preferences. */
(() => {
    'use strict';
    const visitor = Object.freeze({id: 'public-demo', username: '公开访客', name: '公开访客', group: 'viewer'});
    const viewing = new Set(['厂区总览', '工艺流程', 'AI预测中心', '数据分析', '查看报表', '导出Excel', '专家库']);
    const viewPrefs = new Map();
    const prefix = 'lekai_public_demo_view:';

    function read(key, fallback) {
        if (viewPrefs.has(key)) return viewPrefs.get(key);
        try {
            const saved = localStorage.getItem(prefix + key);
            return saved === null ? fallback : JSON.parse(saved);
        } catch (_) {
            return fallback;
        }
    }

    function write(key, value) {
        viewPrefs.set(key, value);
        try {
            localStorage.setItem(prefix + key, JSON.stringify(value));
        } catch (_) {
            // The current tab retains its view settings.
        }
    }

    const can = action => viewing.has(action);
    window.TwinSession = Object.freeze({
        current: () => visitor,
        read,
        write,
        can,
        // The report page first checks whether the visitor session exists.
        requirePermission: action => action === undefined || can(action)
    });
})();
