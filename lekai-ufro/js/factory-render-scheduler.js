// Demand-driven scheduling; page visibility is not an equipment running state.
export function createRenderScheduler({step,host=document,requestFrame=requestAnimationFrame,cancelFrame=cancelAnimationFrame}){
 let frameId=null,dirty=true,paused=host.hidden,callbacks=0,requests=0;
 function schedule(){if(!paused&&frameId===null)frameId=requestFrame(frame);}
 function request(){dirty=true;requests++;schedule();}
 function frame(time){
  frameId=null;if(paused)return;callbacks++;
  const requested=dirty;dirty=false;
  const more=step(time,requested);
  if(more||dirty)schedule();
 }
 function visibility(){
  paused=host.hidden;
  if(paused){if(frameId!==null)cancelFrame(frameId);frameId=null;}
  else request();
 }
 host.addEventListener('visibilitychange',visibility);schedule();
 return {request,state:()=>({paused,scheduled:frameId!==null,dirty,callbacks,requests}),dispose(){if(frameId!==null)cancelFrame(frameId);frameId=null;host.removeEventListener('visibilitychange',visibility);}};
}
