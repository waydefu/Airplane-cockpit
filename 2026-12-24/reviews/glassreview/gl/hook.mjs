import {register} from "node:module";
register("data:text/javascript,"+encodeURIComponent(`export async function resolve(s,c,n){if(s==="three")return {url:"file://"+process.env.A320_WORK+"/bake/tools/node_modules/three/build/three.module.js",shortCircuit:true};return n(s,c);}`));
