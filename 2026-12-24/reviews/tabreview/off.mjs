const R=process.env.A320_WORK+"/tab/src/";
const S=await import(R+"sim.mjs"),T=await import(R+"tablet-logic.mjs");
const pages=T.PAGES.filter(p=>p.id!=="flight"),s=S.initialState();S.operateTablet(s,{wake:true});
for(let i=0;i<3;i++){const v=T.tabletView(s,pages);const t=T.touchTabletView(v,980/1024,160/768);console.log(v.title,"->",S.operateTablet(s,t),"->",T.tabletView(s,pages).title);}
