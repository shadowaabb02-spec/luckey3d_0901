/* Read-only example events, generated for this viewing session. */
(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const types = {normal: '正常事件', warn_low: '低级预警', warn_mid: '中级预警', warn: '高级预警'};
    const samples = [
        ['超滤反洗流程已完成', 'normal', '示例流程事件，用于演示工艺记录的查阅。'],
        ['进水压力出现波动', 'warn_low', '示例预警。可查看模拟曲线并核对压力采样窗口。'],
        ['产水电导率变化', 'warn_mid', '示例预警。对照模拟时序检查变化的时间段。']
    ].map(([name, status, solution], i) => {
        const timestamp = Date.now() - (i + 1) * 4 * 60000;
        const time = new Date(timestamp).toLocaleTimeString('zh-CN', {hour12: false});
        return {id: i + 1, name, status, solution, timestamp, time, source: 'simulation'};
    });
    let selected = null;

    function appendCell(row, tag, content) {
        const element = document.createElement(tag);
        element.textContent = content;
        row.append(element);
        return element;
    }

    function showDetails(event) {
        selected = event;
        byId('alert-action-content').textContent = event.name + ' · ' + event.solution;
        byId('alert-action-modal').classList.add('show');
    }

    window.filterEventTable = () => {
        const filter = byId('event-filter-status').value;
        const query = byId('event-search-input').value.trim();
        const visible = samples.filter(event => (filter === 'all' || event.status === filter) && event.name.includes(query));
        const body = byId('event-library-tbody');
        body.replaceChildren();
        for (const event of visible) {
            const row = body.insertRow();
            appendCell(row, 'td', event.time);
            appendCell(row, 'td', event.name);
            appendCell(row, 'td', types[event.status]);
            const action = appendCell(row, 'td', '');
            const button = appendCell(action, 'button', '查看');
            button.type = 'button';
            button.className = 'nav-btn';
            button.addEventListener('click', () => {
                byId('event-solution-input').value = event.solution;
                byId('solution-event-name').textContent = ' · ' + event.name;
            });
        }
        byId('event-count-label').textContent = '示例事件 ' + visible.length + ' 条';
    };

    window.openEventLibraryModal = () => {
        byId('event-search-input').value = '';
        byId('event-filter-status').value = 'all';
        byId('event-solution-input').value = '';
        byId('solution-event-name').textContent = '';
        window.filterEventTable();
        byId('event-library-modal').classList.add('show');
    };

    byId('btn-send-demo-expert').addEventListener('click', () => {
        if (!selected) return;
        byId('alert-action-modal').classList.remove('show');
        window.ExpertAssistant?.open({
            question: '如何查看“' + selected.name + '”的演示核验结果？',
            context: {source: 'simulation'}
        });
    });

    window.sysEventsList = samples;
    window.scheduleAlerts = () => {
        byId('pinned-alerts').replaceChildren();
        byId('normal-alerts').replaceChildren();
        for (const event of samples) {
            const host = byId(event.status === 'normal' ? 'normal-alerts' : 'pinned-alerts');
            const button = appendCell(host, 'button', '[' + event.time + '] ' + event.name);
            button.type = 'button';
            button.className = 'event-item ' + (event.status === 'normal' ? 'normal' : 'warn');
            button.style.cssText = 'text-align:left;color:inherit;background:transparent;cursor:pointer;width:100%;';
            button.addEventListener('click', () => showDetails(event));
        }
    };
})();
