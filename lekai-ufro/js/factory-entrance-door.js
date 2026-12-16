// Photo-referenced entrance detail. The approved source GLB stays immutable.
// Dimensions retain its existing display opening; they are not field measurements.
export function refineEntranceDoor({THREE, model, environment}) {
    const entrance = model.getObjectByName('entrance');
    if (!entrance) return {applied:false, reason:'entrance group missing'};
    if (entrance.getObjectByName('PHOTO_ENTRANCE_DOOR')) return entrance.userData.photoDoor;

    const placeholders = ['ENTRY_HEADER','ENTRY_JAMB_NORTH','ENTRY_JAMB_SOUTH'];
    for (const name of placeholders) {
        const object = entrance.getObjectByName(name);
        if (object) object.visible = false;
    }
    const door = new THREE.Group();
    door.name = 'PHOTO_ENTRANCE_DOOR';
    // Local +X is right when seen from outside, local +Z points outdoors (+world X).
    door.position.set(18.065, 0, -6.725);
    door.rotation.y = Math.PI / 2;
    entrance.add(door);

    const envMap = environment?.texture || environment;
    const frame = new THREE.MeshStandardMaterial({name:'Entrance - graphite aluminium',color:0x243036,
        metalness:.68,roughness:.28,envMap,envMapIntensity:.9});
    const rubber = new THREE.MeshStandardMaterial({name:'Entrance - glazing gasket',color:0x101719,
        metalness:.05,roughness:.72});
    const silver = new THREE.MeshStandardMaterial({name:'Entrance - brushed handle steel',color:0xbac5ca,
        metalness:.9,roughness:.2,envMap,envMapIntensity:1});
    // Alpha glazing + environment reflections avoid a second full-room transmission pass.
    const glass = new THREE.MeshPhysicalMaterial({name:'Entrance - blue grey reflective glass',color:0x9eb5be,
        metalness:.05,roughness:.09,envMap,envMapIntensity:1.2,
        transparent:true,opacity:.45,transmission:0,thickness:.012,ior:1.5,
        clearcoat:1,clearcoatRoughness:.06,side:THREE.DoubleSide,depthWrite:false});
    let meshCount = 0;
    function box(parent,name,size,position,material) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size),material);
        mesh.name = 'ENTRY_PHOTO__'+name;mesh.position.set(...position);
        mesh.castShadow = material !== glass;mesh.receiveShadow = true;
        if (material === glass) { mesh.renderOrder = 2;mesh.userData.noCastShadow = true; }
        parent.add(mesh);meshCount++;return mesh;
    }
    function cylinder(parent,name,radius,length,position,material,axis='y') {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,16),material);
        mesh.name = 'ENTRY_PHOTO__'+name;mesh.position.set(...position);
        if(axis==='z')mesh.rotation.x=Math.PI/2;
        mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);meshCount++;return mesh;
    }
    // Keep the original 2.45 m x 3.20 m wall aperture and its location intact.
    const width=2.45,height=3.2,edge=.085,transomY=2.43,depth=.11;
    box(door,'outer_left',[edge,height,depth],[-width/2+edge/2,height/2,0],frame);
    box(door,'outer_right',[edge,height,depth],[width/2-edge/2,height/2,0],frame);
    box(door,'outer_top',[width,edge,depth],[0,height-edge/2,0],frame);
    box(door,'transom_rail',[width-2*edge,.09,depth],[0,transomY,0],frame);
    box(door,'threshold',[width,.026,.16],[0,.013,0],silver);
    const transomHeight=height-edge-transomY-.045;
    box(door,'transom_glass',[width-2*edge-.042,transomHeight-.014,.013],
        [0,transomY+.045+transomHeight/2,-.016],glass);
    // The transom gasket is an outline, not an opaque panel behind the glass.
    const transomInnerWidth=width-2*edge;
    for(const x of [-transomInnerWidth/2+.009,transomInnerWidth/2-.009])
        box(door,'transom_gasket_side_'+x,[.018,transomHeight,.025],[x,transomY+.045+transomHeight/2,0],rubber);
    for(const y of [transomY+.051,height-edge-.009])
        box(door,'transom_gasket_horizontal_'+y,[transomInnerWidth,.018,.025],[0,y,0],rubber);

    const clearWidth=width-2*edge,meeting=-.12,leafBottom=.034,leafTop=transomY-.047;
    function leaf(name,hingeX,freeX,openAngle) {
        const group=new THREE.Group();group.name='ENTRY_PHOTO__'+name;
        group.position.set(hingeX,0,.006);group.rotation.y=openAngle;door.add(group);
        const leafWidth=Math.abs(freeX-hingeX),sign=Math.sign(freeX-hingeX),center=sign*leafWidth/2;
        const leafHeight=leafTop-leafBottom,rail=.075;
        box(group,name+'_hinge_stile',[rail,leafHeight,.078],[sign*rail/2,(leafTop+leafBottom)/2,0],frame);
        box(group,name+'_meeting_stile',[rail,leafHeight,.078],[sign*(leafWidth-rail/2),(leafTop+leafBottom)/2,0],frame);
        box(group,name+'_top_rail',[leafWidth,rail,.078],[center,leafTop-rail/2,0],frame);
        box(group,name+'_bottom_rail',[leafWidth,.105,.078],[center,leafBottom+.0525,0],frame);
        const glassHeight=leafHeight-rail-.105,glassCenterY=leafBottom+.105+glassHeight/2;
        box(group,name+'_glass',[leafWidth-rail*2-.018,glassHeight-.018,.012],[center,glassCenterY,0],glass);
        for(const x of [sign*(rail+.006),sign*(leafWidth-rail-.006)])
            box(group,name+'_gasket_vertical_'+x,[.014,glassHeight,.02],[x,glassCenterY,0],rubber);
        for(const y of [leafBottom+.11,leafTop-rail-.005])
            box(group,name+'_gasket_horizontal_'+y,[leafWidth-rail*2,.014,.02],[center,y,0],rubber);
        // Narrow pull bars on both faces remain legible from the indoor camera.
        const handleX=sign*(leafWidth-.16);
        for(const side of [-1,1]) {
            cylinder(group,name+'_pull_'+side,.017,.57,[handleX,1.19,side*.098],silver);
            for(const y of [.965,1.415]){
                cylinder(group,name+'_pull_mount_'+side+'_'+y,.021,.074,[handleX,y,side*.067],silver,'z');
                cylinder(group,name+'_pull_rosette_'+side+'_'+y,.029,.009,[handleX,y,side*.042],silver,'z');
            }
        }
        for(const y of [.31,1.21,2.08])
            cylinder(group,name+'_hinge_'+y,.019,.095,[0,y,.045],silver);
        box(group,name+'_lock',[.023,.125,.015],[handleX,1.63,-.048],silver);
        return group;
    }
    leaf('left_closed_leaf',-clearWidth/2+.012,meeting-.008,0);
    const rightLeaf=leaf('right_outward_leaf',clearWidth/2-.012,meeting+.008,THREE.MathUtils.degToRad(42));
    // Visible closer on the active leaf, as a finite metal detail, not a live mechanism.
    box(rightLeaf,'closer_body',[.20,.055,.055],[-.32,leafTop-.12,-.052],silver);
    box(rightLeaf,'closer_arm',[.33,.018,.018],[-.24,leafTop-.064,-.088],silver);

    const metadata={applied:true,kind:'PhotoReferencedEntranceDoor',meshCount,
        source:'User entrance photo from video2 00:00',opening:[width,height],
        worldPlaneX:18.065,worldZRange:[-7.95,-5.5],
        exteriorRightLeaf:'north side (-Z)',outwardDirection:'+X',openAngleDegrees:42,
        originalBorderNames:placeholders,originalGLBChanged:false,
        dimensionsMeasured:false,openingAngleMeasured:false,fieldAccepted:false,
        countsToward22:false,boundary:'Reference appearance only; original display opening retained, not field or egress acceptance.'};
    door.userData={...metadata};
    entrance.userData.photoDoor=metadata;
    model.updateMatrixWorld(true);
    return metadata;
}
