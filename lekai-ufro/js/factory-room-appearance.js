// Presentation lighting and paint, not a measured lighting / construction design.
export function addIndoorLighting({THREE,scene}) {
    const group=new THREE.Group();group.name='IndoorPresentationLighting';
    // Neutral reflected fill also reaches the underside of the closed ceiling.
    const ambient=new THREE.HemisphereLight(0xffffff,0xd0d1d3,2.15);
    ambient.name='NeutralRoomBounce';group.add(ambient);
    const key=new THREE.DirectionalLight(0xfffcf7,1.7);
    key.name='IndoorSoftKey';key.position.set(10,4.32,-4.1);key.target.position.set(8,0,-4.5);
    key.castShadow=true;key.shadow.mapSize.set(2048,2048);
    Object.assign(key.shadow.camera,{left:-11,right:11,top:7,bottom:-7,near:.05,far:25});
    key.shadow.bias=-.00015;key.shadow.normalBias=.018;key.shadow.radius=2;
    group.add(key,key.target);
    // Broad, downward fills avoid point-light hotspots on the ceiling.
    for(const x of [3,9,15])for(const z of [-6.8,-1.5]) {
        const light=new THREE.SpotLight(0xf6faff,28,12,Math.PI/2.9,.9,2);
        light.name=`IndoorCeilingFill_${x}_${z}`;
        light.position.set(x,4.22,z);light.target.position.set(x,0,z);
        light.castShadow=false;group.add(light,light.target);
    }
    scene.add(group);
    return {group,description:'Neutral indoor fill with one soft shadow light; illustrative, not measured lux'};
}

export function finishWhiteWalls({THREE,model}) {
    // Subtle paint grain, generated locally; not a photograph or a source-asset edit.
    const width=64,pixels=new Uint8Array(width*width*4);let seed=55;
    for(let i=0;i<width*width;i++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const value=110+(seed>>>24)%36;
        pixels.set([value,value,value,255],i*4);
    }
    const grain=new THREE.DataTexture(pixels,width,width,THREE.RGBAFormat);
    grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.magFilter=THREE.LinearFilter;
    grain.minFilter=THREE.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
    const finished=[],darkCeilingSurfaces=[];
    for(const name of ['walls_back','walls_front','roof'])model.getObjectByName(name)?.traverse(object=>{
        if(!object.isMesh)return;
        const finish=material=>{
            // Windows, closed south door, trim and all equipment keep their materials.
            if(!material.name.startsWith('Neutral enclosure'))return material;
            const copy=material.clone(),ceiling=name==='roof';
            // Charcoal gray instead of pure black; retain the white walls and room lighting.
            copy.name=ceiling?'Interior matte charcoal ceiling':'Interior matte white wall paint';
            copy.color.set(ceiling?0x50565c:0xf1f0ec);copy.metalness=0;copy.roughness=ceiling ? .92 : .88;
            const size=new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
            const bump=grain.clone();bump.repeat.set(Math.max(size.x,size.z)*5,Math.max(size.y,.5)*5);bump.needsUpdate=true;
            copy.bumpMap=bump;copy.bumpScale=.001;copy.emissive.set(0x000000);
            (ceiling?darkCeilingSurfaces:finished).push(object.name);return copy;
        };
        object.material=Array.isArray(object.material)?object.material.map(finish):finish(object.material);
    });
    model.userData.roomAppearance={version:'stage58-charcoal-ceiling-white-walls',whiteSurfaces:finished,darkCeilingSurfaces,
        evidence:'User requested matte white walls and a dark gray ceiling instead of pure black; lighting values and paint grain are presentation settings'};
    return model.userData.roomAppearance;
}
