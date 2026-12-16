/* 样板节点明确对应；不迁移旧白模节点索引，不修改原页面演示参数。 */
(function () {
    'use strict';
    window.mountFactorySceneUI = function (context) {
        var camera = context.camera, controls = context.controls, scene = context.scene, canvas = context.renderer.domElement;
        var manifest = context.manifest || {}, definitions = {}, auxiliaryIds = new Set(['S04', 'S05', 'S07', 'S08', 'S09']);
        var catalog = (window.FactoryCatalog || []).map(function (entry) { return Object.assign({}, entry, { fields: entry.fields.map(function (f) { return f.slice(); }) }); });
        (manifest.bindings || []).forEach(function (entry) { if (/^E\d\d$/.test(entry.id)) definitions[entry.id] = entry; });
        (manifest.auxiliary || []).forEach(function (entry) {
            if (!auxiliaryIds.has(entry.id)) return;
            definitions[entry.id] = entry;
            if (!catalog.some(function (item) { return item.id === entry.id; })) catalog.push({ id: entry.id, name: entry.name,
                summary: '辅助设施 · 参考外形', note: '', auxiliary: true,
                fields: [['设备名称', entry.name], ['展示类型', '辅助设施，不计入22项设备'], ['数据状态', '外观样板，无实时数据']] });
        });
        var list = document.getElementById('device-list'), panel = document.getElementById('device-info-panel'), labelLayer = document.getElementById('labels-layer');
        var model = null, meshes = [], byKey = {}, defaults = {}, links = {}, labels = [];
        var selectedDevice = null, selectedMesh = null, blink = null, outline = null, intro = null;
        var fingerprint = null, entranceProgress = 0, entranceCancelled = false, bindingWarnings = [], pointerDown = null;
        var labelsEnabled = true, visibleLabelCount = 0, raycaster = new THREE.Raycaster(), labelRaycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
        var labelOcclusionKey = '', labelOcclusionCache = new Map();
        function render() { if (context.requestRender) context.requestRender(); }
        function escape(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
        function notify(text) { if (window.showSysAlert) window.showSysAlert(text); render(); }
        function device(id) { return catalog.find(function (entry) { return entry.id === id; }); }
        function linkedMeshes(id) { return (links[id] || []).map(function (key) { return byKey[key]; }).filter(Boolean); }
        function bounds(objects) { var box = new THREE.Box3(); objects.forEach(function (object) { box.expandByObject(object); }); return box; }
        function visible(object) { for (var current = object; current; current = current.parent) if (current.visible === false) return false; return true; }
        function clearOutline() { if (outline) { scene.remove(outline); outline.geometry.dispose(); outline.material.dispose(); outline = null; } }
        function mark(objects) { clearOutline(); if (objects.length) { outline = new THREE.Box3Helper(bounds(objects), 0x00f3ff); scene.add(outline); } render(); }
        function endBlink() {
            if (!blink) return;
            blink.materials.forEach(function (entry) { entry.material.color.copy(entry.color); entry.material.emissive.copy(entry.emissive); entry.material.emissiveIntensity = entry.intensity; });
            blink = null; render();
        }
        function flash(objects) {
            endBlink(); var seen = new Set(), materials = [];
            // Loader clones per-mesh PBR materials; deduplicate references so
            // one material is saved and restored exactly once.
            objects.forEach(function (mesh) { (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(function (material) {
                if (!material || seen.has(material) || !material.color || !material.emissive) return;
                seen.add(material); materials.push({ material: material, color: material.color.clone(), emissive: material.emissive.clone(), intensity: material.emissiveIntensity });
            }); });
            if (materials.length) blink = { start: performance.now(), materials: materials }; render();
        }
        function cancelIntro() { if (intro) { intro = null; entranceCancelled = true; render(); } }
        function resetMotion() { if (context.resetCameraMotion) context.resetCameraMotion(); }
        function focus(objects, id) {
            if (!objects.length) return;
            cancelIntro(); resetMotion();
            if (context.focusObjects) context.focusObjects(objects, id);
            else { var box = bounds(objects), center = box.getCenter(new THREE.Vector3()), distance = Math.max(2.7, box.getSize(new THREE.Vector3()).length() * 1.5);
                controls.target.copy(center); camera.position.copy(center).add(new THREE.Vector3(distance * .65, distance * .45, distance)); controls.update(); }
            render();
        }
        function detail(id) {
            var entry = device(id); if (!entry) return false;
            selectedDevice = id;
            document.querySelectorAll('#device-list .device-item').forEach(function (button) { var active = button.dataset.deviceId === id;
                button.classList.toggle('active', active); button.setAttribute('aria-pressed', active ? 'true' : 'false'); });
            panel.style.display = 'block'; panel.scrollTop = 0;
            var count = linkedMeshes(id).length, definition = definitions[id], modelNote = definition ?
                ['样板标注：' + definition.name, definition.status, definition.note].filter(Boolean).join('；') : '';
            var mappingText = count ? '样板对应，非现场验收 · 已对应 ' + count + ' 个模型零件。' :
                (definition ? '样板暂无对应模型零件。' : '原页面历史目录项；当前样板没有明确位置，不推测绑定。');
            panel.innerHTML = '<h3>' + escape(entry.name) + '</h3><p class="data-origin">' +
                (entry.auxiliary ? '辅助设施外观样板 · 无实时数据 · 不计入22项' : '原页面演示数据 · 现场值待接入') + '</p>' +
                (entry.note ? '<p class="device-note">' + escape(entry.note) + '</p>' : '') +
                (modelNote ? '<p class="device-note model-evidence">' + escape(modelNote) + '</p>' : '') +
                '<dl class="equipment-fields">' + entry.fields.map(function (f) { return '<div><dt>' + escape(f[0]) + '</dt><dd' +
                    (f[1] === '待提供' ? ' class="pending-value"' : '') + '>' + escape(f[1]) + '</dd></div>'; }).join('') + '</dl>' +
                '<p class="mapping-state">' + escape(mappingText) + '</p>';
            render(); return true;
        }
        function selectDevice(id, move) {
            if (!device(id)) return false;
            cancelIntro(); endBlink(); selectedMesh = null; detail(id); var objects = linkedMeshes(id);
            mark(objects); if (objects.length) { flash(objects); if (move) focus(objects, id); } render(); return true;
        }
        function clearSelection() {
            cancelIntro(); endBlink(); clearOutline(); selectedDevice = null; selectedMesh = null; panel.style.display = 'none';
            document.querySelectorAll('#device-list .device-item').forEach(function (button) { button.classList.remove('active'); button.setAttribute('aria-pressed', 'false'); }); render();
        }
        function mappedRequiredCount() { return catalog.filter(function (e) { return /^E\d\d$/.test(e.id) && linkedMeshes(e.id).length; }).length; }
        function mappedAuxiliaryCount() { return catalog.filter(function (e) { return e.auxiliary && linkedMeshes(e.id).length; }).length; }
        function rebuildLabels() {
            labelLayer.replaceChildren(); labels = []; labelOcclusionCache.clear();
            catalog.forEach(function (entry) {
                var objects = linkedMeshes(entry.id); if (!objects.length) return;
                var box = bounds(objects), point = box.getCenter(new THREE.Vector3()); point.y = box.max.y + .18;
                var element = document.createElement('button'); element.className = 'equipment-label'; element.dataset.deviceId = entry.id; element.hidden = true;
                element.innerHTML = '<strong>' + escape(entry.name) + '</strong>' +
                    '<small>样板对应 · ' + (entry.auxiliary ? '辅助设施' : '演示数据') + '</small>';
                element.onclick = function () { selectDevice(entry.id, false); }; labelLayer.appendChild(element);
                var anchors = objects.map(function (object) { var b = bounds([object]); return { object: object, point: b.getCenter(new THREE.Vector3()), size: b.getSize(new THREE.Vector3()).lengthSq() }; })
                    .sort(function (a, b) { return b.size - a.size; }).slice(0, 3);
                labels.push({ id: entry.id, point: point, center: box.getCenter(new THREE.Vector3()), anchors: anchors, element: element });
            });
            document.getElementById('mapping-summary').textContent = '样板设备 ' + mappedRequiredCount() + ' / 22 · 辅助设施 ' + mappedAuxiliaryCount() + ' · 4项历史目录未绑定；非现场验收'; render();
        }
        list.replaceChildren();
        catalog.forEach(function (entry) {
            var button = document.createElement('button'); button.type = 'button'; button.className = 'device-item'; button.dataset.deviceId = entry.id; button.setAttribute('aria-pressed', 'false');
            button.innerHTML = '<span class="device-summary"><span>' + escape(entry.name) + '</span>' + (entry.summary ? '<span class="device-value">' + escape(entry.summary) + '</span>' : '') + '</span>';
            button.onclick = function () { selectDevice(entry.id, true); }; list.appendChild(button);
        });
        // No arbitrary manual mesh assignment: walls and unidentified items
        // must never be relabelled as one of the 22 equipment entries.
        var labelsButton = document.getElementById('toggle-equipment-labels');
        if (!labelsButton) { labelsButton = document.createElement('button'); labelsButton.id = 'toggle-equipment-labels'; labelsButton.type = 'button'; labelsButton.className = 'quick-btn';
            var viewPanel = document.getElementById('panel-r1'); if (viewPanel) viewPanel.appendChild(labelsButton); }
        function setLabelsEnabled(enabled) { labelsEnabled = !!enabled; labelsButton.textContent = labelsEnabled ? '隐藏设备标签（仅显示少量）' : '显示设备标签';
            labelsButton.setAttribute('aria-pressed', labelsEnabled ? 'true' : 'false');
            var processLabels = document.getElementById('process-labels'); if (processLabels) processLabels.checked = labelsEnabled; render(); }
        labelsButton.onclick = function () { setLabelsEnabled(!labelsEnabled); }; setLabelsEnabled(true);
        canvas.addEventListener('pointerdown', function (event) { cancelIntro(); pointerDown = { x: event.clientX, y: event.clientY, button: event.button }; render(); });
        canvas.addEventListener('pointerup', function (event) {
            if (!pointerDown || pointerDown.button !== 0 || Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) { pointerDown = null; render(); return; }
            pointerDown = null; var rect = canvas.getBoundingClientRect(); if (!rect.width || !rect.height) return;
            pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1); raycaster.setFromCamera(pointer, camera);
            // Test physical occlusion too: a wall blocks a hit but is never a
            // device. Transparent window glazing allows looking through it.
            var hit = raycaster.intersectObjects(meshes.filter(visible), false).find(function (candidate) {
                var m = Array.isArray(candidate.object.material) ? candidate.object.material[candidate.face ? candidate.face.materialIndex : 0] : candidate.object.material;
                return !(m && (m.visible === false || (m.transparent && m.opacity < .6)));
            });
            if (hit) { var key = hit.object.userData.factoryKey;
                var id = Object.keys(links).find(function (entryId) { return links[entryId].indexOf(key) !== -1; });
                if (id) { selectDevice(id, false); selectedMesh = key; } }
            render();
        });
        canvas.addEventListener('pointercancel', function () { pointerDown = null; render(); });
        canvas.addEventListener('wheel', function () { cancelIntro(); render(); }, { passive: true });
        controls.addEventListener('start', function () { cancelIntro(); render(); });
        window.addEventListener('keydown', function (event) { if (/^[wasd]$/i.test(event.key)) cancelIntro();
            if (event.key === 'Escape' && !document.querySelector('.modal-overlay.show')) clearSelection(); render(); }, { capture: true });
        window.addEventListener('resize', render);
        window.viewGod = function () { cancelIntro(); resetMotion(); if (context.overview) context.overview(false); render(); };
        window.viewUF = function () { selectDevice('E16', true); if (!linkedMeshes('E16').length) notify('超滤模型对应当前不可用，已打开原页面参数。'); };
        window.viewRO = function () { selectDevice('E15', true); if (!linkedMeshes('E15').length) notify('反渗透模型对应当前不可用，已打开原页面参数。'); };
        window.replayFactoryEntrance = function () {
            if (!model || !context.entrancePose) return;
            clearSelection(); resetMotion(); entranceCancelled = false; entranceProgress = 0;
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { context.entrancePose(1); entranceProgress = 1; intro = null; }
            else { intro = { start: performance.now(), duration: 2400 }; context.entrancePose(0); } render();
        };
        window.triggerFlowSimulation = function () { notify('实际管路拓扑与膜内结构尚未确认，流动演示暂不可用。'); return false; };
        window.stopFlowSimulation = function () { render(); return false; };
        function updateLabels() {
            camera.updateMatrixWorld(true);
            var canvasRect = canvas.getBoundingClientRect(), layerRect = labelLayer.getBoundingClientRect(), header = document.querySelector('.top-header');
            var headerBottom = header ? header.getBoundingClientRect().bottom : 0, occupied = [], limit = canvasRect.width < 650 ? 2 : 4; visibleLabelCount = 0;
            var visibleMeshes = meshes.filter(visible), cameraPoint = camera.getWorldPosition(new THREE.Vector3());
            var occlusionKey = camera.matrixWorld.elements.join(',') + '|' + visibleMeshes.map(function (mesh) { return mesh.id; }).join(',');
            if (labelOcclusionKey !== occlusionKey) { labelOcclusionKey = occlusionKey; labelOcclusionCache.clear(); }
            function equipmentVisible(label) {
                if (labelOcclusionCache.has(label.id)) return labelOcclusionCache.get(label.id);
                var targets = [label.center].concat(label.anchors.filter(function (anchor) { return visible(anchor.object); }).map(function (anchor) { return anchor.point; }));
                var result = targets.some(function (target) {
                    var direction = target.clone().sub(cameraPoint), distance = direction.length(); if (distance < .001) return true;
                    labelRaycaster.set(cameraPoint, direction.normalize()); labelRaycaster.near = 0; labelRaycaster.far = distance + .01;
                    var hit = labelRaycaster.intersectObjects(visibleMeshes, false).find(function (candidate) {
                        var material = Array.isArray(candidate.object.material) ? candidate.object.material[candidate.face ? candidate.face.materialIndex : 0] : candidate.object.material;
                        return !(material && (material.visible === false || (material.transparent && material.opacity < .6)));
                    });
                    return !!hit && hit.object.userData.factoryDeviceId === label.id;
                });
                labelOcclusionCache.set(label.id, result); return result;
            }
            labels.slice().sort(function (a, b) { if (a.id === selectedDevice) return -1; if (b.id === selectedDevice) return 1;
                return a.point.distanceToSquared(camera.position) - b.point.distanceToSquared(camera.position); }).forEach(function (label) {
                var el = label.element;
                if (!labelsEnabled || (selectedDevice && label.id !== selectedDevice) || visibleLabelCount >= limit || !linkedMeshes(label.id).some(visible)) { el.hidden = true; return; }
                var p = label.point.clone().project(camera), x = canvasRect.left + (p.x + 1) * canvasRect.width / 2, y = canvasRect.top + (1 - p.y) * canvasRect.height / 2;
                el.hidden = false; var width = el.offsetWidth || 220, height = el.offsetHeight || 80;
                var rect = { left: x - width / 2, right: x + width / 2, top: y - height, bottom: y };
                var hidden = p.z < -1 || p.z > 1 || rect.left < canvasRect.left + 4 || rect.right > canvasRect.right - 4 ||
                    rect.top < Math.max(canvasRect.top + 4, headerBottom + 4) || rect.bottom > canvasRect.bottom - 36;
                if (!hidden) document.querySelectorAll('.side-panel .data-module, .process-tools, #process-view-note').forEach(function (overlay) {
                    if (overlay.classList.contains('hidden-left') || overlay.classList.contains('hidden-right')) return;
                    var style = getComputedStyle(overlay); if (style.display === 'none' || style.visibility === 'hidden') return;
                    var r = overlay.getBoundingClientRect(); if (rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top) hidden = true; });
                if (!hidden && occupied.some(function (r) { return rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top; })) hidden = true;
                if (!hidden && !equipmentVisible(label)) hidden = true;
                el.hidden = !!hidden;
                if (!hidden) { el.style.left = (x - layerRect.left) + 'px'; el.style.top = (y - layerRect.top) + 'px'; occupied.push(rect); visibleLabelCount++; }
            });
        }
        var api = {
            refreshLayout: render,
            setModel: function (gltf) {
                endBlink(); clearOutline(); model = gltf.scene; model.updateMatrixWorld(true);
                meshes = []; byKey = {}; defaults = {}; links = {}; bindingWarnings = [];
                model.traverse(function (object) { if (object.isMesh) { meshes.push(object); delete object.userData.factoryKey; delete object.userData.factoryDeviceId; } });
                var claimed = new Set();
                Object.keys(definitions).forEach(function (id) {
                    var entry = definitions[id], matches = [];
                    model.traverse(function (object) { if (object.name === entry.node) matches.push(object); });
                    if (matches.length !== 1) { bindingWarnings.push(id + ': expected one root ' + entry.node + ', got ' + matches.length); return; }
                    var keys = [], ordinal = 0;
                    matches[0].traverse(function (object) {
                        if (!object.isMesh) return;
                        if (claimed.has(object)) { bindingWarnings.push(id + ': duplicate mesh owner ' + object.name); return; } claimed.add(object);
                        var key = 'sample:' + entry.node + '/mesh:' + object.name + '/part:' + ordinal++;
                        object.userData.factoryKey = key; object.userData.factoryDeviceId = id;
                        var a = gltf.parser && gltf.parser.associations && gltf.parser.associations.get(object);
                        object.userData.factoryNodeIndex = a && (a.nodes != null ? a.nodes : a.type === 'nodes' ? a.index : null);
                        byKey[key] = object; keys.push(key);
                    });
                    if (keys.length) defaults[id] = keys; else bindingWarnings.push(id + ': root has no meshes');
                });
                fingerprint = gltf.assetFingerprint || null;
                Object.keys(defaults).forEach(function (id) { links[id] = defaults[id].slice(); });
                rebuildLabels(); document.getElementById('model-loading').hidden = true; if (selectedDevice) detail(selectedDevice);
                window.replayFactoryEntrance(); render();
                return { mappedRequiredCount: mappedRequiredCount(), mappedAuxiliaryCount: mappedAuxiliaryCount(), warnings: bindingWarnings.slice() };
            },
            tick: function (now) {
                if (intro) { var t = Math.max(0, Math.min(1, (now - intro.start) / intro.duration)), ease = t * t * (3 - 2 * t);
                    context.entrancePose(ease); entranceProgress = t; if (t === 1) intro = null; }
                if (blink) { if (now - blink.start >= 2400) endBlink(); else {
                    var on = Math.floor((now - blink.start) / 220) % 2 === 0;
                    blink.materials.forEach(function (entry) { entry.material.color.copy(on ? new THREE.Color(0xff2525) : entry.color);
                        entry.material.emissive.copy(on ? new THREE.Color(0xff1515) : entry.emissive); entry.material.emissiveIntensity = on ? .65 : entry.intensity; });
                } }
                updateLabels(); return !!(intro || blink);
            },
            cancelEntrance: cancelIntro, cancelIntro: cancelIntro, selectDevice: selectDevice, clearSelection: clearSelection, linkedMeshes: linkedMeshes,
            setLabelsEnabled: setLabelsEnabled,
            state: function () {
                var counts = {}; Object.keys(links).forEach(function (id) { counts[id] = links[id].length; });
                return { ready: !!model, meshCount: meshes.length, catalogCount: catalog.length,
                    requiredDeviceCount: catalog.filter(function (entry) { return /^E\d\d$/.test(entry.id); }).length,
                    selectedDevice: selectedDevice, selectedMesh: selectedMesh, blinking: !!blink, binding: null, draftCount: 0,
                    mappedDeviceCount: Object.keys(links).length, mappedRequiredCount: mappedRequiredCount(), mappedAuxiliaryCount: mappedAuxiliaryCount(),
                    labelCount: labels.length, visibleLabelCount: visibleLabelCount, labelsEnabled: labelsEnabled,
                    entranceProgress: entranceProgress, entranceCancelled: entranceCancelled, camera: camera.position.toArray(),
                    fingerprint: fingerprint, modelVersion: manifest.version || null, links: counts, bindingWarnings: bindingWarnings.slice() };
            }
        };
        window.FactoryScene = api; return api;
    };
})();
