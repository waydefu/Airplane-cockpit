const R=process.env.A320_WORK+"/tab/src/";
const N=await import(R+"state-save-logic.mjs"),T=await import(R+"tablet-logic.mjs"),S=await import(R+"sim.mjs");
const s=S.initialState();const raw=JSON.parse(JSON.stringify(N.packSave({state:s},Date.now())));raw.state.tablet={on:true,page:"",part:0};
const b=N.openSave(raw,{inside:[],outside:[]});
for(let i=0;i<3;i++){S.operateTablet(b.state,T.touchTabletView(T.tabletView(b.state),.95,.21));console.log(T.tabletView(b.state).title,JSON.stringify(b.state.tablet));}
S.operateTablet(b.state,{page:"flight",title:""});S.operateTablet(b.state,{part:1,title:""});console.log("after tab",T.tabletView(b.state).title);
