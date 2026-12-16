import {loadModelBuffer} from './model-delivery.js?v=lossless-cache-20261025';
import {MODEL_DELIVERY} from './model-delivery-manifest.js?v=lossless-cache-20261025';
// Approved Stage52 process room. Native metre scale, Y-up; no legacy room overlay.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCameraSafety} from './factory-camera-safety.js';
import {createRenderScheduler} from './factory-render-scheduler.js';
import {createRoofPresentation} from './factory-roof-presentation.js';
import {addIndoorLighting,finishWhiteWalls} from './factory-room-appearance.js?v=charcoal-ceiling-stage58';
import {refineEntranceDoor} from './factory-entrance-door.js?v=room-stage55';
window.THREE = THREE;
const container = document.getElementById('canvas-container');
if (container && window.factoryAccessAllowed !== false) startFactory();

async function startFactory() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe5ece4);
    const camera = new THREE.PerspectiveCamera(78, 1, .05, 180);
    const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    container.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', '厂房工艺设备三维模型');
    renderer.domElement.tabIndex = 0;

    addIndoorLighting({THREE,scene});
    const studio = new THREE.Scene();
    studio.background = new THREE.Color(0x434f57);
    for(const [position,scale,intensity] of [
        [[3,2,0],[.08,4,1.6],3],[[-3,1,-1],[.08,3,2],1.8],[[0,4,0],[4,.08,3],2]
    ]) {
        const light = new THREE.Mesh(new THREE.BoxGeometry(...scale),new THREE.MeshBasicMaterial({color:new THREE.Color().setScalar(intensity)}));
        light.position.set(...position); studio.add(light);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(studio,.04);
    pmrem.dispose();
    studio.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});

    const controls = new OrbitControls(camera,renderer.domElement);
    Object.assign(controls,{enableDamping:true,dampingFactor:.12,minDistance:.2,maxDistance:2.2,
        rotateSpeed:.5,minPolarAngle:.08,maxPolarAngle:Math.PI-.08});
    const entryPosition=new THREE.Vector3(17.4,1.65,-7.05),entryTarget=new THREE.Vector3(6.7,1.5,-5.3);
    camera.position.copy(entryPosition);
    controls.target.copy(entryPosition).add(entryTarget.clone().sub(entryPosition).normalize());controls.update();
    let model, spec, manifest, sceneUI, safety, scheduler, roomBounds, sceneBounds, roofPresentation, currentView = 'indoor-entry';
    let cameraMode = 'indoor', fittedView = null, compactLayout = innerWidth<=760||innerHeight<=600;
    let lastTime = 0, lastPaint = 0;
    const keys = new Set();
    const note = document.getElementById('process-view-note');
    const requestRender = ()=>scheduler?.request();
    function shadows() { renderer.shadowMap.needsUpdate = true; requestRender(); }
    function resetCameraMotion() {
        const position=camera.position.clone(),target=controls.target.clone();
        const damping=controls.enableDamping;
        controls.enableDamping=false; controls.update();
        camera.position.copy(position);controls.target.copy(target);
        controls.update();controls.enableDamping=damping;
    }
    function setEnclosure() {
        // Preserve the approved building in every camera view, including its doors and windows.
        const visible = true;
        let changed=false;
        for(const name of ['walls_back','walls_front','entrance','roof']) {
            const group=model?.getObjectByName(name);
            if(group){changed ||= group.visible!==visible;group.visible=visible;}
        }
        for(const id of ['process-walls','process-roof'])document.getElementById(id).checked=visible;
        if(changed)shadows();
    }
    function indoorMode() {
        fittedView=null;resetCameraMotion();cameraMode='indoor';keys.clear();
        roofPresentation?.setActive(false);
        Object.assign(controls,{minDistance:.2,maxDistance:2.2,minPolarAngle:.08,maxPolarAngle:Math.PI-.08});
        setEnclosure();
    }
    function pose(position,target,fov=78) {
        indoorMode();camera.fov=fov;camera.updateProjectionMatrix();
        camera.position.copy(position);
        if(roomBounds)camera.position.clamp(roomBounds.min,roomBounds.max);
        // A nearby look target turns locally instead of orbiting outside the room.
        controls.target.copy(camera.position).add(target.clone().sub(camera.position).normalize());
        camera.up.set(0,1,0);controls.update();safety?.reset();requestRender();
    }
    function overviewPose() {
        return {position:entryPosition.clone(),target:entryTarget.clone()};
    }
    function fitOverview(top) {
        if(!sceneBounds)return;
        const rect=container.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
        let left=rect.left+20,right=rect.right-20;
        for(const selector of ['.left-panel','.right-panel']) {
            const panel=document.querySelector(selector);
            if(!panel||!panel.getClientRects().length||getComputedStyle(panel).visibility==='hidden')continue;
            const bounds=panel.getBoundingClientRect();
            if(selector==='.left-panel')left=Math.max(left,bounds.right+16);
            else right=Math.min(right,bounds.left-16);
        }
        const topEdge=document.querySelector('.top-header').getBoundingClientRect().bottom+16;
        const bottomEdge=document.querySelector('.process-tools').getBoundingClientRect().top-16;
        const safeX=Math.max(.12,Math.min(cx-left,right-cx)/(rect.width/2));
        const safeY=Math.max(.12,Math.min(cy-topEdge,bottomEdge-cy)/(rect.height/2));
        // Compact screens need a higher angle to keep the wall-side sink in view.
        const direction=top?new THREE.Vector3(0,1,.0001).normalize():(compactLayout?new THREE.Vector3(.08,1,.12):new THREE.Vector3(.14,1,.22)).normalize();
        const rightAxis=new THREE.Vector3().crossVectors(camera.up,direction).normalize();
        const upAxis=new THREE.Vector3().crossVectors(direction,rightAxis).normalize();
        const fitBounds=roofPresentation.equipmentBounds;
        const center=fitBounds.getCenter(new THREE.Vector3()),size=fitBounds.getSize(new THREE.Vector3());
        camera.fov=50;
        const tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*safeY;
        const tanH=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect*safeX;
        let distance=1;
        // Fit all eight corners in the unobscured area, including depth in perspective.
        for(const x of [fitBounds.min.x,fitBounds.max.x])for(const y of [fitBounds.min.y,fitBounds.max.y])for(const z of [fitBounds.min.z,fitBounds.max.z]) {
            const corner=new THREE.Vector3(x,y,z).sub(center),depth=corner.dot(direction);
            distance=Math.max(distance,depth+Math.abs(corner.dot(rightAxis))/tanH,depth+Math.abs(corner.dot(upAxis))/tanV);
        }
        // Keep the top view fully fitted; use the requested close inspection scale for the panorama.
        distance *= top ? 1.08 : (compactLayout ? .92 : .54);
        resetCameraMotion();cameraMode=top?'equipment-top':'indoor-overview';keys.clear();setEnclosure();
        Object.assign(controls,{minDistance:Math.max(2,size.length()*.12),maxDistance:Math.max(size.length()*4,distance*3),
            minPolarAngle:0,maxPolarAngle:Math.PI/2-.02});
        camera.far=Math.max(180,controls.maxDistance*3);camera.updateProjectionMatrix();
        controls.target.copy(center);camera.position.copy(center).addScaledVector(direction,distance);
        controls.update();roofPresentation.setActive(true);fittedView=top?'top':'overview';requestRender();
    }
    function overview(top=false) {
        if(!sceneBounds)return;
        if(compactLayout&&!document.body.classList.contains('factory-focus'))setFocus(true);
        sceneUI?.cancelEntrance();sceneUI?.clearSelection();fitOverview(top);
        currentView=top?'top':'overview';
        note.textContent=top?'设备俯瞰 · 拖动调角度/高位悬停，滚轮调距离 · 屋顶仅作展示临时抬升，返回室内入口或设备巡检时复位':'室内全景 · 放大观察设施，滚轮调距离 / 右键平移 · 屋顶临时抬升，返回室内入口复位';
        shadows();
    }
    // Verified aisle positions in the approved model's native metre coordinates.
    const indoorDeviceViews={
        E01:[1.45,1.65,-3.75],E02:[13,1.65,-3.4],E03:[14.4,1.65,.1],
        E04:[6.35,1.65,-4.1],E05:[8.8,1.65,-4.45],E06:[11.25,1.65,-6.9],
        E07:[11.6,1.65,-6.55],E08:[11.25,1.65,-7.25],E09:[10.55,1.65,-7.25],
        E10:[10.55,1.65,-3.75],E11:[7.75,1.65,-4.1],E12:[9.5,1.65,-3.4],
        E13:[4.6,1.65,.45],E14:[8.1,1.65,-.25],E15:[15.45,1.65,-3.4],
        E16:[9.85,1.65,-7.25],E17:[4.25,1.65,-.95],E18:[11.95,1.65,-3.05],
        E19:[17.55,1.65,-4.1],E20:[13.35,1.65,-3.05],E21:[10.55,1.65,-7.25],
        E22:[8.1,1.65,-7.25],S05:[15,1.65,-7.1],S07:[11.25,1.65,-.25],
        S04:[5.7,1.85,.55],S08:[11.95,1.65,-6.9],S09:[3.1,1.65,-.35]
    };
    function focusObjects(objects,id) {
        const row=[...manifest.bindings,...manifest.auxiliary].find(entry=>entry.id===id);
        const selected=row&&model.getObjectByName(row.node);
        if(!selected)return;
        setEnclosure();
        const target=new THREE.Box3().setFromObject(selected).getCenter(new THREE.Vector3());
        if(id==='S04')target.set(5.7,1.1,-.46);
        if(id==='S09')target.set(.48,1,-.30);
        pose(new THREE.Vector3(...(indoorDeviceViews[id]||entryPosition.toArray())),target,
            id==='S04'?(innerWidth<=760?100:85):(innerWidth<=760?92:82));
        currentView='device:'+id;
        note.textContent='室内设备观察 · 点“室内全景”看全部设施，或点“返回室内入口”复位';
        shadows();
    }
    function setView(name) {
        sceneUI?.cancelEntrance();sceneUI?.clearSelection();setEnclosure();
        if(name==='overview'||name==='top'){overview(name==='top');return;}
        const mobile=innerWidth<=760;
        const views={
            'entry-door':[[14.4,1.7,-7.1],[18,1.65,-6.725],mobile?82:68],
            'water-quality':[[3.1,1.65,-.35],[.48,1,-.30],mobile?75:68],
            'turbidity':[[5.7,1.85,.55],[5.7,1.1,-.46],mobile?100:85],
            'entrance':[[17.4,1.65,-7.05],[6.7,1.5,-5.3],mobile?88:78]
        };
        const view=views[name];if(!view)return;
        pose(new THREE.Vector3(...view[0]),new THREE.Vector3(...view[1]),view[2]);
        currentView=name;
        const selectedId={'turbidity':'S04','water-quality':'S09'}[name];
        if(selectedId)sceneUI?.selectDevice(selectedId,false);
        note.textContent='室内观察 · 拖动转向 / 滚轮调整距离 / WASD移动 · 观察边界不代表现场安全距离';
        shadows();
    }
    function entrancePose(t) {
        if(cameraMode!=='indoor')indoorMode();
        fittedView=null;setEnclosure();
        const view=overviewPose(),start=new THREE.Vector3(17.55,1.65,-7.05);
        camera.fov=innerWidth<=760?88:78;camera.updateProjectionMatrix();
        camera.position.lerpVectors(start,view.position,t);
        controls.target.copy(camera.position).add(view.target.clone().sub(camera.position).normalize());
        camera.lookAt(controls.target);safety?.reset();
        currentView='indoor-entry';
        note.textContent='室内入口 · 拖动转向 / 滚轮调整距离 / WASD移动 · 相机限制在厂房内';
        requestRender();
    }
    function resize() {
        const compact=innerWidth<=760||innerHeight<=600,enteredCompact=compact&&!compactLayout;
        compactLayout=compact;
        if(enteredCompact){setFocus(true);return;}
        const rect=container.getBoundingClientRect();
        if(!rect.width||!rect.height)return;
        camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix();
        renderer.setSize(rect.width,rect.height);
        if(fittedView&&(!compactLayout||document.body.classList.contains('factory-focus')))fitOverview(fittedView==='top');
        requestRender();
    }
    new ResizeObserver(resize).observe(container);
    const focusButton=document.getElementById('factory-focus');
    function setFocus(value) {
        document.body.classList.toggle('factory-focus',value);
        focusButton.textContent=value?'显示设备与控制面板':'专注模型';
        focusButton.setAttribute('aria-pressed',String(value));resize();
    }
    focusButton.onclick=()=>setFocus(!document.body.classList.contains('factory-focus'));
    if(innerWidth<=760||innerHeight<=600)setFocus(true);
    document.getElementById('process-overview').onclick=()=>overview();
    document.getElementById('process-top').onclick=()=>overview(true);
    document.querySelectorAll('[data-process-view]').forEach(button=>button.onclick=()=>setView(button.dataset.processView));
    for(const id of ['process-walls','process-roof'])document.getElementById(id).onchange=()=>{
        sceneUI?.cancelEntrance();setEnclosure();if(cameraMode==='indoor')safety?.reset();resetCameraMotion();shadows();
    };
    document.getElementById('process-labels').onchange=event=>{sceneUI?.setLabelsEnabled(event.target.checked);requestRender();};
    controls.addEventListener('change',requestRender);
    controls.addEventListener('start',()=>{sceneUI?.cancelEntrance();fittedView=null;});
    window.addEventListener('keydown',event=>{
        if(/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName)||document.querySelector('.modal-overlay.show'))return;
        if(cameraMode==='indoor'&&['w','a','s','d'].includes(event.key.toLowerCase())){event.preventDefault();keys.add(event.key.toLowerCase());sceneUI?.cancelEntrance();requestRender();}
    });
    window.addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur',()=>keys.clear());
    scheduler=createRenderScheduler({step(time,dirty){
        const dt=Math.min(.04,(time-lastTime)/1000||0);lastTime=time;
        if(keys.size) {
            const forward=new THREE.Vector3();camera.getWorldDirection(forward);forward.y=0;forward.normalize();
            const right=new THREE.Vector3().crossVectors(forward,camera.up).normalize(),move=new THREE.Vector3();
            if(keys.has('w'))move.add(forward);if(keys.has('s'))move.sub(forward);
            if(keys.has('d'))move.add(right);if(keys.has('a'))move.sub(right);
            move.normalize().multiplyScalar(dt*1.4);camera.position.add(move);controls.target.add(move);
        }
        const moving=controls.update();
        const roofMoved=roofPresentation?.sync()||false;
        const animating=sceneUI?.tick(time)||false;
        if(cameraMode==='indoor'&&safety?.enforce())resetCameraMotion();
        if(dirty||moving||roofMoved||keys.size||(animating&&time-lastPaint>=1000/30)) {
            renderer.render(scene,camera);lastPaint=time;
        }
        return !!(moving||animating||keys.size);
    }});
    resize();
    let alertTimer;
    window.showSysAlert=text=>{
        const alert=document.getElementById('sys-alert');alert.textContent=text;alert.classList.add('show');
        clearTimeout(alertTimer);alertTimer=setTimeout(()=>alert.classList.remove('show'),4500);
    };
    // Existing dashboard metrics are presentation-only; never a field feed.
    setInterval(()=>{
        for(const [id,value] of [['kpi-flow',12.5+Math.random()*.4],['kpi-recov',68.5+Math.random()],['kpi-cond',13.2+Math.random()*.3]])
            document.getElementById(id).textContent=value.toFixed(1);
    },3000);
    try {
        async function json(url) {const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error(url+' HTTP '+response.status);return response.json();}
        [manifest,spec]=await Promise.all([json('models/factory-process/manifest.json'),json('models/factory-process/scene-spec.json')]);
        roomBounds=new THREE.Box3(new THREE.Vector3(.25,.45,-spec.axisSpans[1]+.25),
            new THREE.Vector3(spec.axisSpans[0]-.25,spec.enclosure.height-.35,(spec.enclosure.southExtensionMeters||0)-.22));
        sceneUI=window.mountFactorySceneUI({scene,camera,renderer,controls,manifest,requestRender,focusObjects,overview,entrancePose,setView,resetCameraMotion});
        if(MODEL_DELIVERY.process.sha256!==manifest.sha256)throw Error('模型版本不一致，请刷新页面');
        const bytes=await loadModelBuffer({asset:MODEL_DELIVERY.process,
            fallbackUrls:(manifest.modelParts||[manifest.modelUrl]).map(url=>url+'?sha='+manifest.sha256.slice(0,12)),
            onProgress:event=>{
                const loading=document.getElementById('model-loading');if(!loading)return;
                if(event.phase==='download')loading.textContent=event.mode==='original'?'正在加载原始厂房模型…':`正在加载厂房模型 ${Math.min(100,Math.round(event.loadedBytes/MODEL_DELIVERY.process.encodedBytes*100))}%`;
                else if(event.phase==='decode'||event.phase==='ready')loading.textContent='正在准备完整厂房设备…';
            }});

        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
        if(hash!==manifest.sha256)throw Error('模型校验不一致，请刷新或核对部署文件');
        const gltf=await new GLTFLoader().parseAsync(bytes,'models/factory-process/');
        model=gltf.scene;model.name='ConfirmedFactoryProcess';model.updateMatrixWorld(true);
        finishWhiteWalls({THREE,model});
        const entranceDoor=refineEntranceDoor({THREE,model,environment});
        model.traverse(object=>{
            if(!object.isMesh)return;
            object.castShadow=!object.userData.noCastShadow;object.receiveShadow=true;
            const clone=material=>{const copy=material.clone();if(copy.metalness>.4){copy.envMap=environment.texture;copy.envMapIntensity=.8;}return copy;};
            object.material=Array.isArray(object.material)?object.material.map(clone):clone(object.material);
        });
        scene.add(model);sceneBounds=new THREE.Box3().setFromObject(model);setEnclosure();
        roofPresentation=createRoofPresentation({THREE,model,manifest,spec,camera,invalidateShadows:shadows});
        safety=createCameraSafety({THREE,model,spec,camera,controls,roomBounds,fallbackPosition:entryPosition});
        gltf.assetFingerprint=hash;window.deviceModel=model;
        window.FactoryProcess={scene,model,camera,renderer,controls,manifest,spec,setView,overview,
            state:()=>({modelVersion:manifest.version,roomAppearance:model.userData.roomAppearance,entranceDoor,scale:model.scale.toArray(),rotation:model.rotation.toArray(),view:currentView,cameraMode,roofPresentation:roofPresentation.state(),isolated:false,
                roof:model.getObjectByName('roof')?.visible,walls:model.getObjectByName('walls_back')?.visible,camera:camera.position.toArray(),
                target:controls.target.toArray(),cameraSafety:{...safety.state(),enabled:cameraMode==='indoor'},scheduler:scheduler.state(),drawCalls:renderer.info.render.calls})};
        window.FactoryRuntime=window.FactoryProcess;
        sceneUI.setModel(gltf);shadows();requestRender();
    }catch(error){
        const loading=document.getElementById('model-loading');loading.hidden=false;loading.style.display='block';
        loading.setAttribute('role','alert');loading.textContent='厂房样板加载失败：'+error.message;
        document.getElementById('mapping-summary').textContent='模型未加载，不显示过期白模';
        console.error(error);
    }
}
