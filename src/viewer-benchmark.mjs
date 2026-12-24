// SPDX-License-Identifier: GPL-2.0-only
// The speed test of the viewer: draws without a pause while the camera sweeps around in the present place, with the governor
// running as in normal use. The result describes this browser on this device only.
import {writePose} from "./views.mjs";
import {createBenchmarkRun} from "./performance.mjs";

/**
 * cameras: see viewer-camera.mjs. isReady(): the cockpit is there. isOutside(): an outside view is open. begin(): everything
 * starts afresh, as for a first picture. result(): {tier, scale, width, height, …}, how it was drawn.
 */
export function createBenchmark({cameras,isReady,isOutside,begin,result}){
  let current=null;
  return {
    /** The camera belongs to the test. */
    get running(){return !!current;},
    start(seconds=20){
      if(!isReady())return Promise.reject(new Error("模型尚未載入，無法測試"));
      if(current)return Promise.reject(new Error("效能測試進行中"));
      const outside=isOutside(),camera=cameras.borrow(),home=Float64Array.from(camera.pose);
      if(!outside)writePose(home,"captain");
      return new Promise((resolve,reject)=>{
        const run=createBenchmarkRun({seconds,home,outside}),end=()=>{current=null;camera.giveBack();};
        current={run,camera,end,finish(){end();resolve({...run.result(),place:outside?"outside":"inside",...result()});},
          cancel(){end();reject(new Error("效能測試已取消"));}};
        begin();
      });
    },
    /** In every picture while it runs: the next pose, or the end. */
    move(now){if(current.run.move(now,current.camera.pose))current.camera.apply();else current.finish();},
    addGap(ms){current?.run.addGap(ms);},
    addWork(ms,scale){current?.run.addWork(ms,scale);},
    cancel(){current?.cancel();}
  };
}
