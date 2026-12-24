const {CONTROLS}=await import(process.argv[2]+"/src/controls.mjs");
console.log(CONTROLS.length,Object.keys(CONTROLS[0]));
const by={};for(const c of CONTROLS)(by[c.type||c.kind]??=[]).push(c.id);for(const k in by)console.log(k,by[k].length,by[k].join(" "));
console.log(JSON.stringify(CONTROLS.filter(c=>/未實作|尚未|示意|不能/.test(JSON.stringify(c))),null,0).slice(0,3000));
