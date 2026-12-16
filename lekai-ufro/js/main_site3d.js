import {loadModelBuffer} from './model-delivery.js?v=lossless-cache-20261025';
import {MODEL_DELIVERY} from './model-delivery-manifest.js?v=lossless-cache-20261025';
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three-r171/jsm/controls/OrbitControls.js';
import { GLTFLoader } from '../vendor/three-r171/jsm/loaders/GLTFLoader.js';
import { createStructuralEdgeGeometry, applyHeightScale } from './main_structural_edges.js?v=20260913-repair2';
import {fetchFacilityEdgeCache, verifyFacilityEdgeCache} from './main-detail-edge-cache.js?v=20261025-pool1';
import { applySiteGeometryRepairs } from './main_geometry_repairs.js?v=20260913-repair2';
import { applyBuildingGroundRepairs } from './main_building_ground.js?v=20260913-plinth2';
import { applyDemonstrationGeometryRepair } from './main_demo_geometry.js?v=20260913-demo2';

// Permission-denied pages replace the dashboard with an account/navigation view.
// Do not start loading a model or create a WebGL context for that view.
if (document.getElementById('main-3d-canvas')) {

// Public hosting: 20 MiB lossless chunks, reassembled in original byte order.
const MODEL_VERSION = '20260920-complete-public-stage59';
const MODEL_PART_URLS = Array.from({length:6},(_,i)=>
    `models/factory_demo_1024.glb.part${String(i).padStart(2,'0')}?v=${MODEL_VERSION}`);
const RECOVERED_MODEL_PART_URLS = Array.from({length:6},(_,i)=>
    `models/factory_wastewater_recovered.glb.part${String(i).padStart(2,'0')}?v=${MODEL_VERSION}`);
const RECOVERED_NODE_NAMES = [
    '污水区域建筑1',
    ...Array.from({ length: 7 }, (_, index) => `污水池${index + 1}`)
];
const MODEL_URL = [...MODEL_PART_URLS, ...RECOVERED_MODEL_PART_URLS].join(',');
const MAX_MODEL_LOAD_RETRIES = 2;
const PROJECT_FACILITY_ID = 'dual-membrane';

const STATUS_META = {
    landmark: { label: '地标', color: 0x72d5ff, cssColor: '#72d5ff', icon: 'map-pin' },
    running: { label: '运行', color: 0x72e0ae, cssColor: '#72e0ae', icon: 'activity' },
    stopped: { label: '停运', color: 0x9aa7a9, cssColor: '#9aa7a9', icon: 'circle-pause' },
    maintenance: { label: '检修', color: 0xf2c66d, cssColor: '#f2c66d', icon: 'wrench' }
};

const FACILITY_DEFINITIONS = [
    {
        id: 'main-gate',
        name: '大门',
        nodeNames: ['大门1'],
        status: 'landmark',
        landmark: true,
        verified: true,
        metrics: [['标注类型', '厂区大门'], ['定位来源', '现有大门模型节点']]
    },
    {
        id: 'reclaimed-water',
        name: '中水回收',
        nodeNames: ['中水回收1'],
        status: 'running',
        verified: true,
        metrics: [['状态来源', '演示数据'], ['内部模型', '待接入']]
    },
    {
        id: PROJECT_FACILITY_ID,
        name: '中水双膜',
        nodeNames: ['中水双膜（本项目所在地）1'],
        status: 'running',
        verified: true,
        metrics: [['工艺配置', 'UF + RO'], ['数据接入', '待现场联调']]
    },
    {
        id: 'pure-water',
        name: '纯水站',
        nodeNames: ['黑白涂布号机（纯水站）1'],
        status: 'running',
        verified: false,
        metrics: [['状态来源', '演示数据'], ['模型位置', '待美术修订']]
    },
    {
        id: 'water-membrane-prep',
        name: '水膜纯水制备',
        nodeNames: ['水膜纯水设备1'],
        status: 'maintenance',
        verified: false,
        metrics: [['状态来源', '演示数据'], ['模型外形', '待美术修订']]
    },
    {
        id: 'reclaimed-station-2',
        name: '中水站2',
        nodeNames: ['图2'],
        status: 'stopped',
        verified: false,
        metrics: [['状态来源', '演示数据'], ['建筑映射', '待复核']]
    },
    {
        id: 'wastewater-station',
        name: '污水站',
        nodeNames: ['污水处理站建筑1', ...RECOVERED_NODE_NAMES],
        viewMode: 'wastewater',
        status: 'running',
        verified: false,
        metrics: [['状态来源', '演示数据'], ['模型范围', '污水站与池区']]
    },
    {
        id: 'membrane-phase-1',
        name: '水膜一期水处理',
        nodeNames: ['图3'],
        status: 'stopped',
        verified: false,
        metrics: [['建设状态', '待建'], ['建筑映射', '待复核']]
    },
    {
        id: 'membrane-demo-line',
        name: '水膜示范线水处理',
        nodeNames: ['图4'],
        status: 'maintenance',
        verified: false,
        metrics: [['状态来源', '演示数据'], ['建筑映射', '待复核']]
    }
];

const FUNCTIONAL_NODE_NAMES = new Set([
    ...FACILITY_DEFINITIONS.flatMap((facility) => facility.nodeNames),
    ...Array.from({ length: 9 }, (_, index) => `水膜纯水设备1_copy${index + 1}`)
]);
const HIGHLIGHT_LANDMARK_NODE_NAMES = new Set(['大门1', '喷泉1']);
const GROUND_NODE_NAMES = new Set(['PM3D_Cube3D1_1', 'PM3D_Cube3D1_2']);
const PASSIVE_LIGHT_COMPENSATION_NODE_NAMES = new Set(['东办公大楼1', '办公大楼1']);
// The passive fallback also contains signage, parking and mixed site meshes.
// Only verified building bodies receive the secondary blue architectural style.
const PASSIVE_BUILDING_NODE_NAMES = new Set([
    '厂房建筑1', '厂房建筑3', '厂房建筑4', '厂区建筑4',
    '股份先（整理中心）1', '股份先（整理中心）2', '厂房3', '厂区建筑1',
    '东办公大楼1', '办公大楼1', '影像车间1', '车间2', '车间4',
    '乐凯展览馆1', '片种研究楼1', '片基事业部一部1', '薄膜制造部1',
    '涂塑纸基车间1', '股份影像涂布线号机1', '黑白涂布1',
    '厂房建筑2', '仓库1', '车间1', '平房办公楼1',
    '西大库1', '回收院1', '物资供应公司1', '制安公司1',
    '片基车间回收工段1', '空压站1', '培训中心1', '乐凯1', 'node_2'
]);
const PASSIVE_BUILDING_STYLE = {
    color: 0x3674ac,
    emissive: 0x06396f,
    emissiveIntensity: 0.32,
    officeEmissiveIntensity: 0.34,
    edgeColor: 0x389acf,
    edgeOpacity: 0.32,
    maxSegments: 40,
    thresholdAngle: 38
};
const TECH_COLORS = {
    background: 0x03101d,
    fog: 0x051523,
    ground: 0x0a2943,
    passive: 0x3d6d8d,
    passiveEmissive: 0x0d3551,
    functional: 0x2f73a8,
    functionalEmissive: 0x083c66,
    project: 0x348fbd,
    projectEmissive: 0x066893,
    edge: 0x45c8ff,
    projectEdge: 0x83efff
};

const container = document.getElementById('main-3d-canvas');
const loadingLabel = document.getElementById('main-scene-loading');
const facilityLayer = document.getElementById('facility-label-layer');
const inspector = document.getElementById('facility-inspector');
const inspectorTitle = document.getElementById('facility-inspector-title');
const inspectorKicker = document.getElementById('facility-inspector-kicker');
const inspectorStatus = document.getElementById('facility-inspector-status');
const inspectorMetrics = document.getElementById('facility-inspector-metrics');
const mappingNote = document.getElementById('facility-mapping-note');
const enterLink = document.getElementById('facility-enter-link');
const inspectorClose = document.getElementById('facility-inspector-close');
const autoRotateButton = document.getElementById('main-auto-rotate');

if (!container) throw new Error('缺少厂区模型画布容器');

if (window.lucide) window.lucide.createIcons();

const state = {
    root: null,
    overviewBox: null,
    facilities: [],
    selectedFacility: null,
    selectionHelper: null,
    cameraTween: null,
    pixelCheckPassed: false,
    loadStartedAt: performance.now(),
    pointerDown: null
};

window.__mainSite3d = {
    ready: false,
    modelUrl: MODEL_URL,
    objectCount: 0,
    meshCount: 0,
    facilityCount: 0,
    materialAudit: null,
    pixelCheck: null,
    render: null
};

function getPixelRatio() {
    const cap = window.innerWidth <= 900 ? 1.2 : 1.4;
    return Math.min(window.devicePixelRatio, cap);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(TECH_COLORS.background);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.00001, 20);
camera.position.set(0.08, 0.06, 0.08);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
});
renderer.setPixelRatio(getPixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = false;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.screenSpacePanning = true;
controls.enablePan = false;
controls.minPolarAngle = 0.08;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotateSpeed = 0.32;

scene.add(new THREE.HemisphereLight(0xb2e5ff, 0x061527, 1.22));
scene.add(new THREE.AmbientLight(0x568bb3, 0.46));

const sunLight = new THREE.DirectionalLight(0x88cfff, 1.35);
sunLight.position.set(-5, 9, 4);
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0x5c9fff, 1.08);
fillLight.position.set(6, 3, -5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0x58e8ff, 1.36);
rimLight.position.set(-6, 4, -6);
scene.add(rimLight);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const facilityMeshLookup = new WeakMap();

function updateLoading(event) {
    if (!loadingLabel) return;
    if (!event.total) {
        loadingLabel.textContent = '正在加载厂区模型';
        return;
    }

    const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
    loadingLabel.textContent = `正在加载厂区模型 ${percent}%`;
}

function setLoadError(error) {
    console.error('厂区模型加载失败', error);
    document.body.classList.add('main-scene-error');
    document.body.dataset.mainSceneError = error?.message || 'unknown';
    if (loadingLabel) {
        loadingLabel.textContent = `模型加载失败：${error?.message || '未知错误'}。请检查模型文件后刷新页面。`;
    }
}

function normalizeModel(model) {
    model.updateMatrixWorld(true);
    const initialBox = new THREE.Box3().setFromObject(model);
    const center = initialBox.getCenter(new THREE.Vector3());

    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= initialBox.min.y;
    model.updateMatrixWorld(true);

    return new THREE.Box3().setFromObject(model);
}

function polishMaterial(material, maxAnisotropy) {
    if (!material) return;
    if (material.map) {
        material.map.anisotropy = maxAnisotropy;
        material.map.needsUpdate = true;
    }
}

function isFunctionalNode(name) {
    return FUNCTIONAL_NODE_NAMES.has(name);
}

function createTechnologyMaterial(source, tier) {
    const functional = tier === 'functional' || tier === 'project';
    const project = tier === 'project';
    const ground = tier === 'ground';
    const passiveBuilding = tier === 'passive-building';
    // Roads and the independent office apron must stay matte at every view angle.
    if (ground) {
        const material = new THREE.MeshBasicMaterial({
            name: `${source.name || 'material'}-matte-ground`,
            color: TECH_COLORS.ground,
            side: THREE.DoubleSide,
            toneMapped: false
        });
        material.userData.technologyTier = tier;
        return material;
    }
    const material = new THREE.MeshPhysicalMaterial({
        name: `${source.name || 'material'}-technology`,
        map: functional ? source.map || null : null,
        color: project ? TECH_COLORS.project : (functional ? TECH_COLORS.functional : (passiveBuilding ? PASSIVE_BUILDING_STYLE.color : TECH_COLORS.passive)),
        emissive: project ? TECH_COLORS.projectEmissive : (functional ? TECH_COLORS.functionalEmissive : (passiveBuilding ? PASSIVE_BUILDING_STYLE.emissive : TECH_COLORS.passiveEmissive)),
        emissiveIntensity: project ? 0.45 : (functional ? 0.34 : (passiveBuilding ? PASSIVE_BUILDING_STYLE.emissiveIntensity : 0.48)),
        roughness: project ? 0.3 : (functional ? 0.32 : 0.62),
        metalness: project ? 0.04 : (functional ? 0.03 : 0.02),
        clearcoat: 0,
        clearcoatRoughness: 0.28,
        specularIntensity: project ? 0.12 : (functional ? 0.1 : 0.14),
        ior: functional ? 1.34 : 1.42,
        envMapIntensity: functional ? 0.82 : 0.2,
        transparent: source.transparent,
        opacity: source.opacity,
        alphaTest: source.alphaTest,
        side: THREE.DoubleSide,
        depthWrite: source.depthWrite,
        depthTest: source.depthTest
    });
    material.userData.technologyTier = tier;
    material.userData.facilityBaseEmissive = material.emissive.clone();
    material.userData.facilityBaseEmissiveIntensity = material.emissiveIntensity;
    return material;
}

function raiseFunctionalGeometry(mesh, factor) {
    const position = mesh.geometry?.getAttribute('position');
    if (!position || factor === 1) return;

    mesh.geometry = mesh.geometry.clone();
    mesh.geometry.computeBoundingBox();
    const baseZ = Number.isFinite(mesh.userData.heightReferenceZ)
        ? mesh.userData.heightReferenceZ : mesh.geometry.boundingBox.max.z;
    applyHeightScale(THREE, mesh.geometry, factor, baseZ);
    mesh.userData.heightTransform = { factor, baseZ };
}

function addLandmarkEdgeGlow(mesh) {
    const geometry = new THREE.EdgesGeometry(mesh.geometry, 28);
    const material = new THREE.LineBasicMaterial({
        color: TECH_COLORS.edge,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
    });
    const edges = new THREE.LineSegments(geometry, material);
    edges.renderOrder = 8;
    mesh.add(edges);
}

function applyTechnologyMaterials(model, verifiedPassiveEdges = new WeakMap()) {
    const passiveEdgeAudit = [];
    model.children.forEach((object) => {
        const project = object.name === '中水双膜（本项目所在地）1';
        const landmark = HIGHLIGHT_LANDMARK_NODE_NAMES.has(object.name);
        const functional = isFunctionalNode(object.name) || landmark;
        const ground = GROUND_NODE_NAMES.has(object.name);
        const compensatePassiveLight = PASSIVE_LIGHT_COMPENSATION_NODE_NAMES.has(object.name);
        const passiveBuilding = PASSIVE_BUILDING_NODE_NAMES.has(object.name);
        const tier = ground ? 'ground' : (project ? 'project' : (functional ? 'functional' : (passiveBuilding ? 'passive-building' : 'passive')));
        const passiveMeshes = [];

        object.traverse((child) => {
            if (!child.isMesh || !child.material) return;
            const childTier = child.userData.siteGroundSurface ? 'ground' : tier;
            // Recovered geometry keeps the source FBX shape and coordinates exactly.
            if (childTier !== 'ground' && functional && !landmark && !RECOVERED_NODE_NAMES.includes(object.name)) {
                raiseFunctionalGeometry(child, project ? 1.08 : 1.045);
            }
            const sources = Array.isArray(child.material) ? child.material : [child.material];
            const materials = sources.map((source) => {
                const material = createTechnologyMaterial(source, childTier);
                if (compensatePassiveLight && childTier === 'passive-building') {
                    material.emissiveIntensity = PASSIVE_BUILDING_STYLE.officeEmissiveIntensity;
                    material.userData.facilityBaseEmissiveIntensity = material.emissiveIntensity;
                }
                return material;
            });
            child.material = Array.isArray(child.material) ? materials : materials[0];
            child.userData.technologyTier = childTier;
            if (landmark) addLandmarkEdgeGlow(child);
            if (childTier === 'passive-building') passiveMeshes.push(child);
        });
        passiveMeshes.forEach((mesh) => {
            // Work on the repaired body, never its separate ground child. Sparse
            // real edges avoid exposing triangulation or a fabricated wire box.
            const cached = verifiedPassiveEdges.get(mesh);
            const geometry = cached ? new THREE.BufferGeometry() : createStructuralEdgeGeometry(THREE, mesh.geometry, {
                thresholdAngle: PASSIVE_BUILDING_STYLE.thresholdAngle,
                maxSegments: PASSIVE_BUILDING_STYLE.maxSegments,
                directionTolerance: 4
            });
            if (cached) {
                geometry.setAttribute('position', new THREE.Float32BufferAttribute(cached.positions, 3));
                geometry.userData.structuralEdgeAudit = cached.audit;
            }
            const audit = geometry.userData.structuralEdgeAudit;
            passiveEdgeAudit.push({ name: mesh.name, cached: Boolean(cached), ...audit });
            if (!geometry.getAttribute('position')?.count) {
                geometry.dispose();
                return;
            }
            const edges = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
                color: PASSIVE_BUILDING_STYLE.edgeColor,
                transparent: true,
                opacity: PASSIVE_BUILDING_STYLE.edgeOpacity,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                depthTest: true,
                toneMapped: false
            }));
            edges.name = `${mesh.name}_主要建筑轮廓`;
            edges.userData.passiveBuildingOutline = true;
            edges.renderOrder = 7;
            mesh.add(edges);
        });
    });
    document.body.dataset.mainPassiveVisualVersion = '20260913-passive1';
    document.body.dataset.mainPassiveVisualAudit = JSON.stringify({
        style: PASSIVE_BUILDING_STYLE,
        buildingCount: passiveEdgeAudit.length,
        cachedBuildingCount: passiveEdgeAudit.filter(item => item.cached).length,
        segmentCount: passiveEdgeAudit.reduce((sum, item) => sum + item.outputSegments, 0),
        buildings: passiveEdgeAudit
    });
}

function createTechnologyPlatform(box) {
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const diagonal = size.length();
    const thickness = Math.max(diagonal * 0.006, 0.001);
    const geometry = new THREE.BoxGeometry(size.x * 1.055, thickness, size.z * 1.055);
    const material = new THREE.MeshBasicMaterial({
        color: 0x071b2d,
        toneMapped: false
    });
    const platform = new THREE.Mesh(geometry, material);
    platform.position.set(center.x, box.min.y - (thickness * 0.6), center.z);
    platform.receiveShadow = false;
    platform.userData.overviewPlatform = true;
    platform.userData.technologyTier = 'ground';
    platform.renderOrder = -2;
    scene.add(platform);

    const boundary = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry),
        new THREE.LineBasicMaterial({
            color: 0x178fcc,
            transparent: true,
            opacity: 0.58,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false
        })
    );
    boundary.position.copy(platform.position);
    boundary.renderOrder = 2;
    scene.add(boundary);

    // Keep the actual road geometry; omit the decorative checker grid.
}

function auditAndPolishMaterials(model) {
    const audit = {
        meshes: 0,
        materialSlots: 0,
        texturedSlots: 0,
        untexturedSlots: 0,
        missingUv: 0,
        invalidUvValues: 0,
        missingTextureImages: 0,
        unexpectedFlipY: 0,
        uvOutsideUnitRange: 0,
        passed: false
    };
    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    model.traverse((child) => {
        if (!child.isMesh) return;
        audit.meshes += 1;
        child.castShadow = false;
        child.receiveShadow = false;
        child.frustumCulled = true;

        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => {
            if (!material) return;
            audit.materialSlots += 1;
            polishMaterial(material, maxAnisotropy);

            if (!material.map) {
                audit.untexturedSlots += 1;
                return;
            }

            audit.texturedSlots += 1;
            const uv = child.geometry.getAttribute('uv');
            if (!uv) {
                audit.missingUv += 1;
            } else {
                let outsideRange = false;
                for (let index = 0; index < uv.count; index += 1) {
                    const u = uv.getX(index);
                    const v = uv.getY(index);
                    if (!Number.isFinite(u) || !Number.isFinite(v)) audit.invalidUvValues += 1;
                    if (u < -0.001 || u > 1.001 || v < -0.001 || v > 1.001) outsideRange = true;
                }
                if (outsideRange) audit.uvOutsideUnitRange += 1;
            }

            const image = material.map.image;
            if (!image || !image.width || !image.height) audit.missingTextureImages += 1;
            if (material.map.flipY !== false) audit.unexpectedFlipY += 1;
        });
    });

    audit.passed = audit.missingUv === 0
        && audit.invalidUvValues === 0
        && audit.missingTextureImages === 0
        && audit.unexpectedFlipY === 0;

    window.__mainSite3d.materialAudit = audit;
    document.body.dataset.materialAudit = audit.passed ? 'passed' : 'failed';
    document.body.dataset.materialAuditDetail = [
        `meshes:${audit.meshes}`,
        `textured:${audit.texturedSlots}`,
        `untextured:${audit.untexturedSlots}`,
        `missingUv:${audit.missingUv}`,
        `missingImages:${audit.missingTextureImages}`,
        `invalidUv:${audit.invalidUvValues}`,
        `uvOutside:${audit.uvOutsideUnitRange}`
    ].join(',');

    return audit;
}

function measureSceneViewport() {
    const rect = container.getBoundingClientRect();
    return {
        width: Math.max(1, Math.round(rect.width || window.innerWidth)),
        height: Math.max(1, Math.round(rect.height || window.innerHeight)),
        pixelRatio: getPixelRatio()
    };
}

let sceneViewport = { width: window.innerWidth, height: window.innerHeight, pixelRatio: getPixelRatio() };
let sceneResizeCount = 0;
let sceneFitCount = 0;

function publishCameraDiagnostics() {
    if (document.hidden) return;
    const values = {
        cameraPose: JSON.stringify({ position: camera.position.toArray(), quaternion: camera.quaternion.toArray(), up: camera.up.toArray(), distance: camera.position.distanceTo(controls.target) }),
        cameraTarget: JSON.stringify(controls.target.toArray()),
        cameraViewport: JSON.stringify(sceneViewport),
        cameraResizeCount: String(sceneResizeCount),
        cameraFitCount: String(sceneFitCount)
    };
    Object.entries(values).forEach(([name, value]) => {
        if (container.dataset[name] !== value) container.dataset[name] = value;
    });
}
// Observable DOM diagnostics for UI checks. Four samples/second; unchanged
// values never rewrite the DOM, and no private camera object is exposed.
window.setInterval(publishCameraDiagnostics, 250);
publishCameraDiagnostics();

function getSceneFitViewport() {
    const { width, height } = measureSceneViewport();
    const canvasRect = container.getBoundingClientRect();
    const horizontalMargin = Math.max(12, Math.min(28, width * 0.018));
    let top = 16, bottom = height - 16;
    for (const selector of ['.top-header', '.site-status-legend']) {
        const rect = document.querySelector(selector)?.getBoundingClientRect();
        if (rect?.width > 0 && rect.height > 0 && rect.bottom > canvasRect.top && rect.top < canvasRect.top + height * 0.4) {
            top = Math.max(top, rect.bottom - canvasRect.top + 12);
        }
    }
    const toolbar = document.querySelector('.main-scene-toolbar')?.getBoundingClientRect();
    if (toolbar?.width > 0 && toolbar.height > 0 && toolbar.top > canvasRect.top + height * 0.5) {
        bottom = Math.min(bottom, toolbar.top - canvasRect.top - 12);
    }
    top = Math.min(top, height * 0.4);
    bottom = Math.max(bottom, top + height * 0.2);
    return { width, height, left: horizontalMargin, right: width - horizontalMargin, top, bottom };
}

function fitProjectedBox(box, direction, up, viewport) {
    const center = box.getCenter(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(up, direction).normalize();
    const vertical = new THREE.Vector3().crossVectors(direction, right).normalize();
    const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom;
    const tanX = tanY * viewport.width / viewport.height;
    const left = viewport.left / viewport.width * 2 - 1;
    const rightLimit = viewport.right / viewport.width * 2 - 1;
    const bottom = 1 - viewport.bottom / viewport.height * 2;
    const top = 1 - viewport.top / viewport.height * 2;
    const corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const offset = new THREE.Vector3(x, y, z).sub(center);
        corners.push({ x: offset.dot(right), y: offset.dot(vertical), z: offset.dot(direction) });
    }
    // Solve the intersection of the eight perspective-frustum inequalities.
    // Near/far corners have different depths; a max-dimension multiplier cannot
    // account for that, or for a narrow viewport and asymmetric header padding.
    const widthDistance = (Math.max(...corners.map(p => p.x + rightLimit * tanX * p.z)) - Math.min(...corners.map(p => p.x + left * tanX * p.z))) / ((rightLimit - left) * tanX);
    const heightDistance = (Math.max(...corners.map(p => p.y + top * tanY * p.z)) - Math.min(...corners.map(p => p.y + bottom * tanY * p.z))) / ((top - bottom) * tanY);
    const distance = Math.max(widthDistance, heightDistance, Math.max(...corners.map(p => p.z)) + camera.near * 2, 0.00001);
    const xLower = Math.max(...corners.map(p => p.x - rightLimit * tanX * (distance - p.z)));
    const xUpper = Math.min(...corners.map(p => p.x - left * tanX * (distance - p.z)));
    const yLower = Math.max(...corners.map(p => p.y - top * tanY * (distance - p.z)));
    const yUpper = Math.min(...corners.map(p => p.y - bottom * tanY * (distance - p.z)));
    const target = center.clone().addScaledVector(right, (xLower + xUpper) / 2).addScaledVector(vertical, (yLower + yUpper) / 2);
    return { position: target.clone().addScaledVector(direction, distance), target, distance, up, fitViewport: viewport, size: box.getSize(new THREE.Vector3()) };
}

function getBoxView(box, mode) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxSize = Math.max(size.x, size.y, size.z, 0.0001);
    let direction;
    if (mode === 'top') direction = new THREE.Vector3(0, Math.cos(controls.minPolarAngle), Math.sin(controls.minPolarAngle)).normalize();
    // View the recovered pools from the site boundary, away from the tall workshop.
    else if (mode === 'wastewater') direction = new THREE.Vector3(-1.24, 1.1, -1.04).normalize();
    else if (mode === 'facility') direction = new THREE.Vector3(1.24, 0.8, 1.04).normalize();
    else direction = new THREE.Vector3(1.2, 0.92, 1.22).normalize();

    const up = mode === 'top' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    if (mode === 'overview' || mode === 'top') return fitProjectedBox(box, direction, up, getSceneFitViewport());
    // Preserve the established individual-facility zoom; this change concerns
    // initial/explicit site overview, not a new close-up navigation style.
    const fitHeight = maxSize / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    const distance = Math.max(fitHeight, fitHeight / Math.max(camera.aspect, 0.7)) * 1.7;

    return {
        position: center.clone().add(direction.multiplyScalar(distance)),
        target: center,
        size, distance, up
    };
}

function animateCamera(position, target, duration = 850) {
    state.cameraTween = {
        startedAt: performance.now(),
        duration,
        fromPosition: camera.position.clone(),
        fromTarget: controls.target.clone(),
        toPosition: position.clone(),
        toTarget: target.clone()
    };
}

function focusBox(box, mode, duration = 850) {
    if (!box) return;
    const view = getBoxView(box, mode);
    const maxSize = Math.max(view.size.x, view.size.y, view.size.z, 0.0001);
    controls.minDistance = Math.max(maxSize * 0.08, 0.00005);
    controls.maxDistance = Math.max(maxSize * 7, 0.5, view.distance * 1.2);
    camera.up.copy(view.up);
    camera.updateProjectionMatrix();
    sceneFitCount += 1;
    if (view.fitViewport) container.dataset.cameraFitViewport = JSON.stringify(view.fitViewport);
    animateCamera(view.position, view.target, duration);
}

function setActiveView(name) {
    document.querySelectorAll('[data-main-view]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.mainView === name);
    });
}

function showOverview(mode = 'overview') {
    clearFacilitySelection(true);
    const box = state.overviewBox?.clone();
    if (box) scene.children.forEach(object => {
        if (object.userData.overviewPlatform) box.expandByObject(object);
    });
    focusBox(box, mode, 850);
    setActiveView(mode === 'top' ? 'top' : 'overview');
}

function updateCameraTween(time) {
    if (!state.cameraTween) return;
    const progress = Math.min(1, (time - state.cameraTween.startedAt) / state.cameraTween.duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    camera.position.lerpVectors(state.cameraTween.fromPosition, state.cameraTween.toPosition, eased);
    controls.target.lerpVectors(state.cameraTween.fromTarget, state.cameraTween.toTarget, eased);
    if (progress >= 1) state.cameraTween = null;
}

function createFacilityMarker(facility) {
    if (!facilityLayer) return null;
    const meta = STATUS_META[facility.status];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'facility-marker';
    button.hidden = true;
    button.dataset.facilityId = facility.id;
    button.dataset.status = facility.status;
    button.dataset.anchorNode = facility.object.name;
    button.dataset.anchorSurface = facility.anchorObject.name || facility.object.name;
    button.dataset.anchorMethod = facility.anchorMethod;
    button.dataset.anchorLocal = JSON.stringify(facility.anchorLocal.toArray());
    button.dataset.anchorGapPx = '8';
    button.dataset.hiddenReason = 'awaiting-projection';
    button.setAttribute('aria-label', `${facility.name}，${meta.label}`);
    button.title = `${facility.name} · ${meta.label}`;
    button.innerHTML = `
        <span class="facility-marker-icon"><i data-lucide="${meta.icon}" aria-hidden="true"></i></span>
        <span class="facility-marker-copy">
            <span class="facility-marker-name">${facility.name}</span>
            <span class="facility-marker-state">${meta.label}</span>
        </span>
    `;
    button.addEventListener('click', () => selectFacility(facility, true));
    facilityLayer.appendChild(button);
    return button;
}

function cloneFacilityMaterials(facility) {
    facility.objects.forEach((object) => object.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const source = Array.isArray(child.material) ? child.material : [child.material];
        const clones = source.map((material) => {
            const clone = material.clone();
            clone.userData.facilityBaseEmissive = clone.emissive?.clone() || new THREE.Color(0x000000);
            clone.userData.facilityBaseEmissiveIntensity = clone.emissiveIntensity || 0;
            return clone;
        });
        child.material = Array.isArray(child.material) ? clones : clones[0];
        facilityMeshLookup.set(child, facility);
        facility.meshes.push(child);
    }));
}

let verifiedFacilityEdges = new WeakMap();

function addFacilityEdgeGlow(facility) {
    const project = facility.id === PROJECT_FACILITY_ID;
    facility.edgeLines = [];
    facility.meshes.forEach((mesh) => {
        const roofOcclusionBoxes = mesh.children
            .filter(child => child.isMesh && child.userData.siteRoofRepair)
            .map(child => {
                child.geometry.computeBoundingBox();
                child.updateMatrix();
                return child.geometry.boundingBox.clone().applyMatrix4(child.matrix);
            });
        const cached = verifiedFacilityEdges.get(mesh);
        const geometry = cached ? new THREE.BufferGeometry() : createStructuralEdgeGeometry(THREE, mesh.geometry, {
            thresholdAngle: project ? 24 : 32,
            maxSegments: project ? 112 : 96,
            preserveDetailedTopology: /^污水池[1-7]$/.test(mesh.name),
            roofOcclusionBoxes
        });
        if (cached) {
            geometry.setAttribute('position', new THREE.BufferAttribute(cached.positions, 3));
            geometry.userData.structuralEdgeAudit = cached.audit;
        }
        mesh.userData.facilityEdgeCached = Boolean(cached);
        mesh.userData.structuralEdgeAudit = geometry.userData.structuralEdgeAudit;
        const material = new THREE.LineBasicMaterial({
            color: project ? TECH_COLORS.projectEdge : TECH_COLORS.edge,
            transparent: true,
            opacity: project ? 0.9 : 0.58,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: true,
            toneMapped: false
        });
        const edges = new THREE.LineSegments(geometry, material);
        edges.renderOrder = 8;
        mesh.add(edges);
        facility.edgeLines.push(edges);
    });
}

function applyFacilityVisualState(facility, selected) {
    const project = facility.id === PROJECT_FACILITY_ID;
    facility.meshes.forEach((mesh) => {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => {
            if (!material.emissive?.isColor) return;
            material.emissive.setHex(project ? TECH_COLORS.projectEmissive : TECH_COLORS.functionalEmissive);
            material.emissiveIntensity = selected ? (project ? 0.58 : 0.46) : (project ? 0.45 : 0.34);
        });
    });
    facility.edgeLines?.forEach((edges) => {
        edges.material.opacity = project ? 0.9 : (selected ? 0.72 : 0.58);
        edges.material.color.setHex(selected ? TECH_COLORS.projectEdge : (project ? TECH_COLORS.projectEdge : TECH_COLORS.edge));
    });
    facility.marker?.classList.toggle('is-selected', selected);
}

function buildFacilities(model) {
    model.updateWorldMatrix(true, true);
    return FACILITY_DEFINITIONS.map((definition) => {
        const objects = definition.nodeNames
            .map((name) => model.getObjectByName(name))
            .filter(Boolean);
        if (!objects.length) return null;
        const object = objects[0];

        const box = new THREE.Box3();
        objects.forEach((member) => box.expandByObject(member));
        // The focus box may span a whole treatment area. The label belongs to
        // its first named building, never the empty centre between its pools.
        const primaryBox = new THREE.Box3().setFromObject(object);
        const center = primaryBox.getCenter(new THREE.Vector3());
        const size = primaryBox.getSize(new THREE.Vector3());
        const surfaces = [];
        object.traverseVisible((child) => {
            if (child.isMesh && child.geometry?.getAttribute('position')) surfaces.push(child);
        });
        const clearance = Math.max(size.y, 0.00001);
        const roofRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, clearance * 3);
        const samples = [[0, 0], [-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25],
            [-0.25, -0.25], [-0.25, 0.25], [0.25, -0.25], [0.25, 0.25]];
        const hits = [];
        for (const [x, z] of samples) {
            roofRay.ray.origin.set(center.x + size.x * x, primaryBox.max.y + clearance, center.z + size.z * z);
            const hit = roofRay.intersectObjects(surfaces, false).find((entry) => {
                if (!entry.face) return false;
                const normal = entry.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(entry.object.matrixWorld));
                return Math.abs(normal.normalize().y) > 0.35;
            });
            if (hit) hits.push({ ...hit, centerDistance: x * x + z * z });
        }
        const highestHit = hits.length ? Math.max(...hits.map(hit => hit.point.y)) : -Infinity;
        const hit = hits.filter(entry => entry.point.y >= highestHit - size.y * 0.12)
            .sort((a, b) => a.centerDistance - b.centerDistance || b.point.y - a.point.y)[0];
        let anchorObject = hit?.object || object;
        let anchor = hit?.point.clone();
        let anchorMethod = 'primary-roof-ray';
        if (!anchor) {
            // A narrow/open object can miss the bounded ray samples. Use an
            // actual upper vertex instead of inventing a point in an empty AABB.
            anchorMethod = 'primary-surface-vertex';
            let bestHeight = -Infinity;
            let bestDistance = Infinity;
            const point = new THREE.Vector3();
            surfaces.forEach((mesh) => {
                const positions = mesh.geometry.getAttribute('position');
                for (let index = 0; index < positions.count; index += 1) {
                    point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld);
                    const distance = Math.hypot(point.x - center.x, point.z - center.z);
                    if (point.y > bestHeight + 1e-10 || (Math.abs(point.y - bestHeight) <= 1e-10 && distance < bestDistance)) {
                        bestHeight = point.y;
                        bestDistance = distance;
                        anchor = point.clone();
                        anchorObject = mesh;
                    }
                }
            });
        }
        if (!anchor) return null;
        const anchorLocal = anchorObject.worldToLocal(anchor.clone());
        const facility = {
            ...definition,
            object,
            objects,
            box,
            anchor,
            anchorObject,
            anchorLocal,
            anchorMethod,
            meshes: [],
            marker: null
        };
        facility.marker = createFacilityMarker(facility);
        cloneFacilityMaterials(facility);
        // Landmarks already receive their outline during material setup.
        if (!facility.landmark) addFacilityEdgeGlow(facility);
        applyFacilityVisualState(facility, false);
        return facility;
    }).filter(Boolean);
}

function updateFacilityMarkers() {
    if (!facilityLayer || !state.facilities.length) return;
    const now = performance.now();
    let cache = updateFacilityMarkers.layoutCache;
    if (!cache) {
        cache = updateFacilityMarkers.layoutCache = {
            sizes: new Map(), dirty: true, panelNodes: [], panelQueryAt: -Infinity, auditAt: -Infinity,
            sizeReads: 0, auditReads: 0, styleWrites: 0, dataWrites: 0
        };
        // Observers invalidate dimensions without measuring or writing layout.
        // Ignore the zero-size notification caused by hiding a collided label.
        if (typeof ResizeObserver !== 'undefined') {
            cache.resizeObserver = new ResizeObserver(entries => {
                for (const entry of entries) {
                    const border = entry.borderBoxSize?.[0] || entry.borderBoxSize;
                    const width = border?.inlineSize || entry.contentRect.width;
                    const height = border?.blockSize || entry.contentRect.height;
                    const previous = cache.sizes.get(entry.target);
                    if (!previous || !width || !height) continue;
                    const baseline = border ? previous : previous.observedContent;
                    if (!baseline || Math.abs(width - baseline.width) > 0.08 || Math.abs(height - baseline.height) > 0.08) {
                        previous.dirty = true;
                    }
                    if (!border) previous.observedContent = { width, height };
                }
            });
        }
        if (typeof MutationObserver !== 'undefined') {
            cache.textObserver = new MutationObserver(() => { cache.dirty = true; });
            cache.textObserver.observe(facilityLayer, { childList: true, characterData: true, subtree: true });
        }
        document.fonts?.addEventListener?.('loadingdone', () => { cache.dirty = true; });
        document.fonts?.ready?.then(() => { cache.dirty = true; });
    }
    const writeStyle = (marker, property, value) => {
        if (marker.style[property] !== value) { marker.style[property] = value; cache.styleWrites += 1; }
    };
    const writeData = (marker, property, value) => {
        const text = String(value);
        if (marker.dataset[property] !== text) { marker.dataset[property] = text; cache.dataWrites += 1; }
    };
    camera.updateMatrixWorld(true);
    // Read phase: actual panel rectangles are deliberately refreshed while
    // cards animate. No label writes are interleaved with these layout reads.
    const canvasRect = renderer.domElement.getBoundingClientRect();
    const layerRect = facilityLayer.getBoundingClientRect();
    const viewport = {
        left: Math.max(0, canvasRect.left, layerRect.left),
        top: Math.max(0, canvasRect.top, layerRect.top),
        right: Math.min(window.innerWidth, canvasRect.right, layerRect.right),
        bottom: Math.min(window.innerHeight, canvasRect.bottom, layerRect.bottom)
    };
    const layerStyle = getComputedStyle(facilityLayer);
    // clientWidth/clientHeight round fractional CSS pixels to integers. Use
    // the untransformed CSS box size so that rounding is not treated as scale.
    const layerWidth = parseFloat(layerStyle.width) || facilityLayer.clientWidth;
    const layerHeight = parseFloat(layerStyle.height) || facilityLayer.clientHeight;
    const scaleX = layerRect.width / layerWidth || 1;
    const scaleY = layerRect.height / layerHeight || 1;
    const gap = 8;
    const spacing = 4;
    const overlaps = (a, b, padding = 0) => a.left < b.right + padding && a.right > b.left - padding
        && a.top < b.bottom + padding && a.bottom > b.top - padding;
    if (now - cache.panelQueryAt >= 250 || cache.panelNodes.some(panel => panel.isConnected === false)) {
        cache.panelNodes = [...document.querySelectorAll(
            '#side-left .data-module, #side-right .data-module, .top-header, .site-status-legend, .main-scene-toolbar, #facility-inspector'
        )];
        cache.panelQueryAt = now;
    }
    const panels = cache.panelNodes.filter(panel => {
        if (panel.hidden) return false;
        const style = getComputedStyle(panel);
        return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
    }).map(panel => panel.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
    const sizeKey = [window.innerWidth, window.innerHeight, layerRect.width, layerRect.height,
        facilityLayer.clientWidth, facilityLayer.clientHeight, scaleX, scaleY].join(':');
    if (sizeKey !== cache.sizeKey) { cache.dirty = true; cache.sizeKey = sizeKey; }
    const toMeasure = [];
    for (const facility of state.facilities) {
        const marker = facility.marker;
        if (!marker) continue;
        let dimensions = cache.sizes.get(marker);
        if (!dimensions) {
            dimensions = { width: 0, height: 0, dirty: true };
            cache.sizes.set(marker, dimensions);
            cache.resizeObserver?.observe(marker);
        }
        if (cache.dirty || dimensions.dirty) toMeasure.push(marker);
    }
    // Only invalidated labels are revealed for measurement. Batch every write
    // first, then every read: one layout flush, not one flush per facility.
    toMeasure.forEach(marker => {
        if (marker.hidden) marker.hidden = false;
        writeStyle(marker, 'display', 'flex');
        writeStyle(marker, 'visibility', 'hidden');
    });
    const measured = toMeasure.map(marker => ({ marker, rect: marker.getBoundingClientRect() }));
    for (const { marker, rect } of measured) {
        const dimensions = cache.sizes.get(marker);
        if (rect.width > 0 && rect.height > 0) {
            dimensions.width = rect.width / scaleX;
            dimensions.height = rect.height / scaleY;
            dimensions.dirty = false;
        }
    }
    cache.sizeReads += measured.length;
    cache.dirty = false;
    const placed = [];
    const audit = [];
    const priority = facility => (facility === state.selectedFacility ? 100 : 0)
        + (facility.id === PROJECT_FACILITY_ID ? 20 : 0)
        + (facility.marker === document.activeElement ? 10 : 0);
    const ordered = state.facilities.slice().sort((a, b) => priority(b) - priority(a));
    ordered.forEach((facility) => {
        const marker = facility.marker;
        if (!marker) return;
        facility.anchorObject.updateWorldMatrix(true, false);
        facility.anchor.copy(facility.anchorLocal).applyMatrix4(facility.anchorObject.matrixWorld);
        const point = facility.anchor.clone().project(camera);
        const screenX = canvasRect.left + (point.x * 0.5 + 0.5) * canvasRect.width;
        const screenY = canvasRect.top + (-point.y * 0.5 + 0.5) * canvasRect.height;
        const entry = { id: facility.id, anchorNode: facility.object.name, anchorMethod: facility.anchorMethod,
            world: facility.anchor.toArray(), screenX, screenY, ndcZ: point.z, gap, visible: false, errorPx: null };
        entry.marker = marker;
        audit.push(entry);
        if (!(canvasRect.width > 0 && canvasRect.height > 0 && layerRect.width > 0 && layerRect.height > 0)
            || ![point.x, point.y, point.z].every(Number.isFinite)
            || point.z <= -1 || point.z >= 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1
            || screenX < viewport.left || screenX > viewport.right || screenY < viewport.top || screenY > viewport.bottom) {
            entry.reason = 'anchor-outside-viewport';
            return;
        }
        const dimensions = cache.sizes.get(marker);
        const width = dimensions.width * scaleX;
        const height = dimensions.height * scaleY;
        const rect = { left: screenX - width / 2, right: screenX + width / 2,
            top: screenY - gap - height, bottom: screenY - gap };
        const footprint = { left: rect.left, right: rect.right, top: rect.top, bottom: screenY };
        if (!width || !height || rect.left < viewport.left || rect.right > viewport.right
            || rect.top < viewport.top || rect.bottom > viewport.bottom) {
            entry.reason = 'label-outside-viewport';
            return;
        }
        if (panels.some(panel => overlaps(footprint, panel))) {
            entry.reason = 'covered-by-panel';
            return;
        }
        if (placed.some(other => overlaps(footprint, other, spacing))) {
            entry.reason = 'lower-priority-collision';
            return;
        }
        Object.assign(entry, { visible: true, reason: '', selected: facility === state.selectedFacility });
        placed.push(footprint);
    });
    // Write phase: unchanged poses/visibility cause no repeated style or data
    // mutations. Screen anchors stay current even between diagnostic samples.
    for (const entry of audit) {
        const { marker } = entry;
        writeData(marker, 'anchorScreenX', entry.screenX);
        writeData(marker, 'anchorScreenY', entry.screenY);
        writeData(marker, 'anchorNdcZ', entry.ndcZ);
        writeData(marker, 'visible', entry.visible);
        writeData(marker, 'hiddenReason', entry.reason);
        if (marker.hidden === entry.visible) marker.hidden = !entry.visible;
        writeStyle(marker, 'display', entry.visible ? 'flex' : 'none');
        writeStyle(marker, 'visibility', entry.visible ? 'visible' : 'hidden');
        if (!entry.visible) { writeData(marker, 'anchorErrorPx', ''); continue; }
        const dimensions = cache.sizes.get(marker);
        const gapValue = `${gap / scaleY}px`;
        if (dimensions.gapValue !== gapValue) {
            marker.style.setProperty('--facility-anchor-gap', gapValue);
            dimensions.gapValue = gapValue;
            cache.styleWrites += 1;
        }
        writeStyle(marker, 'left', `${(entry.screenX - layerRect.left) / scaleX}px`);
        writeStyle(marker, 'top', `${(entry.screenY - layerRect.top) / scaleY}px`);
        writeStyle(marker, 'zIndex', entry.selected ? '3' : '1');
    }
    if (now - cache.auditAt >= 250 || measured.length) {
        // Actual DOM error is sampled, with all reads completed before any
        // diagnostic data writes. Hidden labels are never revealed here.
        const rectangles = audit.map(entry => entry.visible ? entry.marker.getBoundingClientRect() : null);
        cache.auditReads += rectangles.filter(Boolean).length;
        cache.auditAt = now;
        audit.forEach((entry, index) => {
            const { marker } = entry;
            const rect = rectangles[index];
            writeData(marker, 'anchorWorld', JSON.stringify(entry.world));
            writeData(marker, 'anchorAuditAt', now);
            if (rect) {
                entry.errorPx = Math.hypot((rect.left + rect.right) / 2 - entry.screenX, rect.bottom + gap - entry.screenY);
                entry.markerRect = { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
                writeData(marker, 'anchorErrorPx', entry.errorPx);
                writeData(marker, 'markerBottomX', (rect.left + rect.right) / 2);
                writeData(marker, 'markerBottomY', rect.bottom);
            }
            delete entry.marker;
        });
        window.__mainSite3d.markerAudit = { strategy: 'primary-surface-fixed-pixel-anchor', gap, sampledAt: now, sampleIntervalMs: 250,
            canvasRect: { left: canvasRect.left, top: canvasRect.top, width: canvasRect.width, height: canvasRect.height },
            layerRect: { left: layerRect.left, top: layerRect.top, width: layerRect.width, height: layerRect.height },
            visibleCount: audit.filter(entry => entry.visible).length, markers: audit,
            layoutStats: { sizeReads: cache.sizeReads, auditReads: cache.auditReads, styleWrites: cache.styleWrites, dataWrites: cache.dataWrites } };
    }
}

function removeSelectionHelper() {
    if (!state.selectionHelper) return;
    scene.remove(state.selectionHelper);
    state.selectionHelper.geometry.dispose();
    state.selectionHelper.material.dispose();
    state.selectionHelper = null;
}

function showFacilityInspector(facility) {
    if (!inspector) return;
    const meta = STATUS_META[facility.status];
    inspector.hidden = false;
    inspectorTitle.textContent = facility.name;
    inspectorKicker.textContent = facility.landmark ? '厂区地标' : (facility.id === PROJECT_FACILITY_ID ? '本项目所在建筑' : '厂区功能建筑');
    inspectorStatus.textContent = meta.label;
    inspectorStatus.style.color = meta.cssColor;
    inspectorMetrics.innerHTML = facility.metrics.map(([label, value]) => (
        `<div><dt>${label}</dt><dd>${value}</dd></div>`
    )).join('');
    mappingNote.textContent = facility.id === 'wastewater-station'
        ? '已按原始厂区模型恢复建筑及池区，支持整片区域定位。'
        : (facility.verified
            ? `模型节点已核对 · ${facility.object.name}`
            : `当前节点“${facility.object.name}” · 位置或外形待建模复核`);
    enterLink.hidden = facility.id !== PROJECT_FACILITY_ID;
}

function clearFacilitySelection(hideInspector = true) {
    if (state.selectedFacility) applyFacilityVisualState(state.selectedFacility, false);
    state.selectedFacility = null;
    removeSelectionHelper();
    if (hideInspector && inspector) inspector.hidden = true;
}

function setAutoRotate(enabled) {
    controls.autoRotate = enabled;
    if (!autoRotateButton) return;
    autoRotateButton.classList.toggle('is-active', enabled);
    autoRotateButton.setAttribute('aria-label', enabled ? '关闭自动旋转' : '开启自动旋转');
}

function selectFacility(facility, moveCamera = true) {
    if (!facility) return;
    clearFacilitySelection(false);
    state.selectedFacility = facility;
    applyFacilityVisualState(facility, true);
    setAutoRotate(false);

    showFacilityInspector(facility);
    setActiveView(facility.id === PROJECT_FACILITY_ID ? 'project' : 'facility');
    if (moveCamera) focusBox(facility.box, facility.viewMode || 'facility', 760);
}

function performPixelCheck() {
    const gl = renderer.getContext();
    const width = Math.min(96, gl.drawingBufferWidth);
    const height = Math.min(96, gl.drawingBufferHeight);
    const pixels = new Uint8Array(width * height * 4);
    const x = Math.max(0, Math.floor((gl.drawingBufferWidth - width) / 2));
    const y = Math.max(0, Math.floor((gl.drawingBufferHeight - height) / 2));
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    let brightPixels = 0;
    for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index] + pixels[index + 1] + pixels[index + 2] > 240) brightPixels += 1;
    }

    const result = {
        samplePixels: width * height,
        brightPixels,
        passed: brightPixels > 24 && renderer.info.render.triangles > 0
    };
    window.__mainSite3d.pixelCheck = result;
    document.body.dataset.mainCanvasPixelCheck = result.passed ? 'passed' : 'failed';
    document.body.dataset.mainCanvasBrightPixels = String(brightPixels);
    state.pixelCheckPassed = result.passed;
}

function finalizeModel(model, verifiedPassiveEdges) {
    document.body.dataset.mainDisplayVersion = '20260913-display3';
    const audit = auditAndPolishMaterials(model);
    applyTechnologyMaterials(model, verifiedPassiveEdges);
    state.overviewBox = normalizeModel(model);
    state.root = model;

    scene.add(model);
    state.facilities = buildFacilities(model);
    createTechnologyPlatform(state.overviewBox);
    const surfaceAudit = { grounds: [], gridCount: 0, buildingEmission: {} };
    scene.traverse((object) => {
        if (object.isGridHelper) surfaceAudit.gridCount += 1;
        if (!object.isMesh) return;
        const tier = object.userData.technologyTier;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        if (tier === 'ground') surfaceAudit.grounds.push({
            name: object.userData.overviewPlatform ? 'overview-platform' : object.name,
            unlit: materials.every((material) => material.isMeshBasicMaterial)
        });
        else if (tier) materials.forEach((material) => {
            if (!Number.isFinite(material.emissiveIntensity)) return;
            const range = surfaceAudit.buildingEmission[tier] ||= { min: Infinity, max: -Infinity };
            range.min = Math.min(range.min, material.emissiveIntensity);
            range.max = Math.max(range.max, material.emissiveIntensity);
        });
    });
    document.body.dataset.mainSurfaceAudit = JSON.stringify(surfaceAudit);

    const size = state.overviewBox.getSize(new THREE.Vector3());
    const diagonal = size.length();
    camera.near = Math.max(diagonal / 6000, 0.00001);
    camera.far = Math.max(diagonal * 16, 20);
    camera.updateProjectionMatrix();
    scene.fog = new THREE.Fog(TECH_COLORS.fog, diagonal * 2.8, diagonal * 7.4);

    window.__mainSite3d.ready = true;
    window.__mainSite3d.objectCount = model.children.length;
    window.__mainSite3d.meshCount = audit.meshes;
    window.__mainSite3d.facilityCount = state.facilities.length;
    window.__mainSite3d.facilities = state.facilities.map((facility) => ({
        id: facility.id,
        name: facility.name,
        nodeName: facility.object.name,
        nodeNames: facility.objects.map((object) => object.name),
        status: facility.status,
        verified: facility.verified
    }));
    window.__mainSite3d.loadDurationMs = Math.round(performance.now() - state.loadStartedAt);

    document.body.dataset.mainSceneObjects = String(model.children.length);
    document.body.dataset.mainSceneMeshes = String(audit.meshes);
    document.body.dataset.mainFacilityCount = String(state.facilities.length);
    document.body.classList.add('main-scene-ready');

    if (window.lucide) window.lucide.createIcons();
    showOverview('overview');
    const inspectionName = new URLSearchParams(window.location.search).get('inspectNode');
    const inspectionObject = inspectionName && model.getObjectByName(inspectionName);
    if (inspectionObject) {
        focusBox(new THREE.Box3().setFromObject(inspectionObject), 'facility');
        const material = Array.isArray(inspectionObject.material)
            ? inspectionObject.material[0]
            : inspectionObject.material;
        document.body.dataset.mainInspectedNode = inspectionObject.name;
        document.body.dataset.mainInspectedTier = inspectionObject.userData.technologyTier || '';
        document.body.dataset.mainInspectedColor = material?.color?.getHexString() || '';
        document.body.dataset.mainInspectedTextured = String(Boolean(material?.map));
    }
    window.dispatchEvent(new CustomEvent('main-site-model-ready', { detail: window.__mainSite3d }));
}

const downloadProgress = new Map();
function updateModelDownload(event) {
    if (!loadingLabel) return;
    if (event.phase === 'download') {
        downloadProgress.set(event.assetId, event.loadedBytes);
        const completed = [...downloadProgress.values()].reduce((sum, bytes) => sum + bytes, 0);
        const total = MODEL_DELIVERY.main.encodedBytes + MODEL_DELIVERY.water.encodedBytes;
        const percent = Math.min(100, Math.round(completed / total * 100));
        loadingLabel.textContent = event.mode === 'original' ? '正在加载原始厂区模型…' : `正在加载厂区模型 ${percent}%`;
    } else if (event.phase === 'decode') loadingLabel.textContent = '正在准备完整厂区模型…';
}
async function fetchModelParts() {
    downloadProgress.clear();
    if (loadingLabel) loadingLabel.textContent = '正在加载厂区模型…';
    return loadModelBuffer({asset:MODEL_DELIVERY.main, fallbackUrls:MODEL_PART_URLS, onProgress:updateModelDownload});
}

function handleModelLoadError(error, attempt) {
    if (attempt < MAX_MODEL_LOAD_RETRIES) {
        if (loadingLabel) {
            loadingLabel.textContent = `${error?.message || '模型加载失败'}，正在重试 ${attempt + 1}/${MAX_MODEL_LOAD_RETRIES}`;
        }
        window.setTimeout(() => loadModel(attempt + 1), 1200);
        return;
    }
    setLoadError(error);
}

async function fetchRecoveredModel() {
    return loadModelBuffer({asset:MODEL_DELIVERY.water, fallbackUrls:RECOVERED_MODEL_PART_URLS, onProgress:updateModelDownload});
}

function parseModel(buffer, label) {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
        try {
            loader.parse(
                buffer,
                '',
                (gltf) => resolve(gltf.scene),
                (error) => reject(new Error(`${label}解析失败：${error?.message || error}`))
            );
        } catch (error) {
            reject(new Error(`${label}解析失败：${error?.message || error}`));
        }
    });
}

function mergeRecoveredModel(model, recoveredModel) {
    const missing = RECOVERED_NODE_NAMES.filter((name) => {
        const object = recoveredModel.getObjectByName(name);
        let hasMesh = false;
        object?.traverse((child) => { if (child.isMesh) hasMesh = true; });
        return !hasMesh;
    });
    if (missing.length) throw new Error(`污水区域模型缺少对象：${missing.join('、')}`);
    const duplicates = RECOVERED_NODE_NAMES.filter((name) => model.getObjectByName(name));
    if (duplicates.length) throw new Error(`污水区域模型对象重复：${duplicates.join('、')}`);

    model.updateMatrixWorld(true);
    recoveredModel.updateMatrixWorld(true);
    // Attach before the shared normalization so source-world alignment is retained.
    [...recoveredModel.children].forEach((object) => model.attach(object));
    window.__mainSite3d.recoveredNodes = [...RECOVERED_NODE_NAMES];
}

async function fetchPassiveBuildingEdges() {
    try {
        const url = new URL('../models/passive_building_edges.json?v=20260913-passive1', import.meta.url);
        const response = await fetch(url, { cache: 'force-cache', signal: AbortSignal.timeout(3000) });
        return response.ok ? await response.json() : null;
    } catch {
        // This small optional asset must never prevent the factory from opening.
        return null;
    }
}

async function verifyPassiveBuildingEdges(model, cache) {
    const verified = new WeakMap();
    if (cache?.schema !== 'passive-building-edges-v1'
        || cache.parameters?.thresholdAngle !== PASSIVE_BUILDING_STYLE.thresholdAngle
        || cache.parameters?.maxSegments !== PASSIVE_BUILDING_STYLE.maxSegments
        || cache.parameters?.directionTolerance !== 4
        || !globalThis.crypto?.subtle) return verified;
    const digest = async (attribute) => {
        if (!attribute) return null;
        const array = attribute.array;
        const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
        const hash = await crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    };
    const jobs = [];
    model.children.forEach(object => {
        if (!PASSIVE_BUILDING_NODE_NAMES.has(object.name)) return;
        object.traverse(mesh => {
            if (!mesh.isMesh || mesh.userData.siteGroundSurface) return;
            const entry = cache.nodes?.[mesh.name];
            const position = mesh.geometry?.getAttribute('position');
            const index = mesh.geometry?.getIndex();
            if (!entry || !position || position.isInterleavedBufferAttribute
                || entry.source?.positionCount !== position.count
                || entry.source?.indexCount !== (index?.count || 0)
                || !Array.isArray(entry.positions) || entry.positions.length === 0 || entry.positions.length % 6 !== 0
                || entry.positions.length > PASSIVE_BUILDING_STYLE.maxSegments * 6
                || !entry.positions.every(value => Number.isFinite(value) && Number.isFinite(Math.fround(value)))
                || entry.audit?.outputSegments !== entry.positions.length / 6) return;
            if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
            const box = mesh.geometry.boundingBox;
            const lower = box.min.toArray(), upper = box.max.toArray();
            const padding = Math.max(...upper.map((value, axis) => value - lower[axis]), 1e-9) * 0.001;
            if (!entry.positions.every((value, i) => value >= lower[i % 3] - padding && value <= upper[i % 3] + padding)) return;
            jobs.push(Promise.all([digest(position), digest(index)]).then(([positionHash, indexHash]) => {
                // Counts alone miss geometry edits. Exact repaired vertex/index
                // hashes prevent cached lines from drifting off changed buildings.
                if (positionHash === entry.source.positionSha256 && indexHash === entry.source.indexSha256) {
                    verified.set(mesh, entry);
                }
            }).catch(() => {}));
        });
    });
    await Promise.all(jobs);
    return verified;
}

async function loadModel(attempt = 0) {
    try {
        const downloads = await Promise.allSettled([
            fetchModelParts(),
            fetchRecoveredModel(),
            fetchPassiveBuildingEdges(),
            fetchFacilityEdgeCache()
        ]);
        const failedDownload = downloads.find((result) => result.status === 'rejected');
        if (failedDownload) throw failedDownload.reason;
        const [mainBuffer, recoveredBuffer, passiveEdges, facilityEdges] = downloads.map((result) => result.value);
        if (loadingLabel) loadingLabel.textContent = '正在解析厂区主模型和污水区域模型';
        const [model, recoveredModel] = await Promise.all([
            parseModel(mainBuffer, '厂区主模型'),
            parseModel(recoveredBuffer, '污水区域模型')
        ]);
        mergeRecoveredModel(model, recoveredModel);
        if (loadingLabel) loadingLabel.textContent = '正在应用厂区局部模型修复';
        const repairs = await applySiteGeometryRepairs(model);
        window.__mainSite3d.geometryRepairs = repairs;
        document.body.dataset.mainGeometryRepairs = repairs.version;
        const buildingGround = await applyBuildingGroundRepairs(model);
        window.__mainSite3d.buildingGroundRepair = buildingGround;
        document.body.dataset.buildingGroundRepair = JSON.stringify(buildingGround);
        const demonstration = await applyDemonstrationGeometryRepair(model);
        window.__mainSite3d.demonstrationGeometryRepair = demonstration;
        document.body.dataset.demonstrationGeometryRepair = JSON.stringify(demonstration);
        const verifiedPassiveEdges = await verifyPassiveBuildingEdges(model, passiveEdges);
        const facilityCache = await verifyFacilityEdgeCache(THREE, model, facilityEdges);
        verifiedFacilityEdges = facilityCache.verified;
        window.__mainSite3d.facilityEdgeCache = facilityCache.audit;
        finalizeModel(model, verifiedPassiveEdges);
    } catch (error) {
        handleModelLoadError(error, attempt);
    }
}

function getFacilityAtPointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const meshes = state.facilities.flatMap((facility) => facility.meshes);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    return hit ? facilityMeshLookup.get(hit.object) || null : null;
}

renderer.domElement.addEventListener('pointerdown', (event) => {
    state.pointerDown = { x: event.clientX, y: event.clientY };
});

renderer.domElement.addEventListener('pointerup', (event) => {
    if (!state.pointerDown) return;
    const distance = Math.hypot(event.clientX - state.pointerDown.x, event.clientY - state.pointerDown.y);
    state.pointerDown = null;
    if (distance > 6) return;
    const facility = getFacilityAtPointer(event);
    if (facility) selectFacility(facility, true);
});

renderer.domElement.addEventListener('pointermove', (event) => {
    if (event.buttons) return;
    renderer.domElement.style.cursor = getFacilityAtPointer(event) ? 'pointer' : 'grab';
});

function animate(time) {
    updateCameraTween(time);
    controls.update();
    updateFacilityMarkers();
    renderer.render(scene, camera);

    if (window.__mainSite3d.ready) {
        window.__mainSite3d.render = {
            calls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            pixelRatio: renderer.getPixelRatio(),
            width: renderer.domElement.width,
            height: renderer.domElement.height
        };
        document.body.dataset.mainRenderCalls = String(renderer.info.render.calls);
        document.body.dataset.mainRenderTriangles = String(renderer.info.render.triangles);
        if (!state.cameraTween && !state.pixelCheckPassed) performPixelCheck();
    }
}

renderer.setAnimationLoop(animate);

document.querySelectorAll('[data-main-view]').forEach((button) => {
    button.addEventListener('click', () => {
        const view = button.dataset.mainView;
        if (view === 'project') selectFacility(
            state.facilities.find((facility) => facility.id === PROJECT_FACILITY_ID),
            true
        );
        else showOverview(view);
    });
});

if (inspectorClose) inspectorClose.addEventListener('click', () => clearFacilitySelection(true));

if (autoRotateButton) {
    autoRotateButton.addEventListener('click', () => setAutoRotate(!controls.autoRotate));
}

function resizeSceneViewport() {
    const next = measureSceneViewport();
    if (next.width === sceneViewport.width && next.height === sceneViewport.height && next.pixelRatio === sceneViewport.pixelRatio) return;
    sceneViewport = next;
    camera.aspect = next.width / next.height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(next.pixelRatio);
    renderer.setSize(next.width, next.height);
    sceneResizeCount += 1;
    state.pixelCheckPassed = false;
    publishCameraDiagnostics();
}

// Native resize and actual canvas CSS sizing share one guarded path. Card
// overlays and synthetic resize events never restart a camera fit/tween.
window.addEventListener('resize', resizeSceneViewport);
if (typeof ResizeObserver === 'function') new ResizeObserver(resizeSceneViewport).observe(container);

loadModel();
}
