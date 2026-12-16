// Viewing-only collisions. Room confinement is independent of visible wall/door meshes.
export function segmentEntry(start,end,box){
 let near=0,far=1;
 for(const axis of ['x','y','z']){
  const delta=end[axis]-start[axis];
  if(Math.abs(delta)<1e-10){if(start[axis]<box.min[axis]||start[axis]>box.max[axis])return null;continue;}
  let a=(box.min[axis]-start[axis])/delta,b=(box.max[axis]-start[axis])/delta;
  if(a>b)[a,b]=[b,a];near=Math.max(near,a);far=Math.min(far,b);
  if(near>far)return null;
 }
 return near;
}

export function createCameraSafety({THREE,model,spec,camera,controls,padding=.12,roomBounds=null,fallbackPosition=null}){
 const entries=[],previous=new THREE.Vector3(),previousTarget=new THREE.Vector3(),direction=new THREE.Vector3(),candidate=new THREE.Vector3(),candidateTarget=new THREE.Vector3();
 let initialized=false,blockedCount=0,lastObstacle=null,boundaryStops=0;
 const visible=object=>{for(let o=object;o;o=o.parent)if(!o.visible)return false;return true;};
 model.updateMatrixWorld(true);
 const add=object=>{if(object)entries.push({object,box:new THREE.Box3().setFromObject(object).expandByScalar(padding)});};
 for(const id of [...spec.appearanceStudy.appearanceNodes,...spec.appearanceStudy.webReferenceNodes])add(model.getObjectByName(id));
 if(spec.controlCabinetStudy)add(model.getObjectByName(spec.controlCabinetStudy.id));
 if(spec.washbasinStudy)add(model.getObjectByName(spec.washbasinStudy.id));
 for(const cfg of [spec.analyzerStudy,spec.displayStudy,spec.waterQualityCabinetStudy])if(cfg)add(model.getObjectByName(cfg.id));
 if(spec.dosingOverframeStudy)model.getObjectByName(spec.dosingOverframeStudy.node)?.traverse(o=>{if(o.isMesh)add(o);});
 for(const group of ['walls_back','walls_front','roof','entrance'])model.getObjectByName(group)?.traverse(o=>{if(o.isMesh)add(o);});
 const occupied=point=>entries.find(e=>visible(e.object)&&e.box.containsPoint(point));
 const isFree=point=>(!roomBounds||roomBounds.containsPoint(point))&&!occupied(point);
 function remember(){previous.copy(camera.position);previousTarget.copy(controls.target);initialized=true;}
 function confine(){
  if(!roomBounds||roomBounds.containsPoint(camera.position))return false;
  candidate.copy(camera.position).clamp(roomBounds.min,roomBounds.max);
  controls.target.add(candidate.clone().sub(camera.position));camera.position.copy(candidate);
  boundaryStops++;lastObstacle='室内观察边界';return true;
 }
 function reset(){
  const confined=confine(),hit=occupied(camera.position);
  if(hit){
   const desired=camera.position.clone();let found=false;
   direction.copy(camera.position).sub(controls.target).normalize();if(direction.lengthSq()<.5)direction.set(1,0,0);
   for(let d=.2;d<=12;d+=.2){
    candidate.copy(desired).addScaledVector(direction,d);
    if(isFree(candidate)){found=true;break;}
   }
   // Never escape above the roof. Preset recovery stays in a known indoor aisle.
   if(!found&&initialized&&isFree(previous)){candidate.copy(previous);found=true;}
   if(!found&&fallbackPosition&&isFree(fallbackPosition)){candidate.copy(fallbackPosition);found=true;}
   if(found){controls.target.add(candidate.clone().sub(camera.position));camera.position.copy(candidate);}
   blockedCount++;lastObstacle=hit.object.name;
  }
  camera.lookAt(controls.target);remember();return confined||!!hit;
 }
 function enforce(){
  const confined=confine();
  if(!initialized||!isFree(previous))return reset()||confined;
  const moved=camera.position.distanceToSquared(previous)>1e-12;
  if(moved){
   let hit=null,entry=Infinity;
   for(const e of entries){if(!visible(e.object))continue;const t=segmentEntry(previous,camera.position,e.box);if(t!==null&&t<entry){hit=e;entry=t;}}
   if(hit){
    const travel=Math.max(0,entry-.002/previous.distanceTo(camera.position));
    candidate.lerpVectors(previous,camera.position,travel);candidateTarget.lerpVectors(previousTarget,controls.target,travel);
    if(candidate.distanceTo(candidateTarget)>=(controls.minDistance||0)&&isFree(candidate)){camera.position.copy(candidate);controls.target.copy(candidateTarget);}
    else{camera.position.copy(previous);controls.target.copy(previousTarget);}
    camera.lookAt(controls.target);blockedCount++;lastObstacle=hit.object.name;remember();return true;
   }
  }
  camera.lookAt(controls.target);remember();return confined;
 }
 return {enforce,reset,remember,isFree,state:()=>({padding,blockedCount,boundaryStops,lastObstacle,
  inside:occupied(camera.position)?.object.name||null,outsideRoom:roomBounds?!roomBounds.containsPoint(camera.position):false,
  roomBounds:roomBounds?{min:roomBounds.min.toArray(),max:roomBounds.max.toArray()}:null,
  obstacles:entries.filter(e=>visible(e.object)).map(e=>({id:e.object.name,min:e.box.min.toArray(),max:e.box.max.toArray()}))})};
}
