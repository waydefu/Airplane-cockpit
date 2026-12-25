import fs from "node:fs";import path from "node:path";import {createRequire} from "node:module";import {pathToFileURL} from "node:url";
export const R=process.env.REPO||"REPO/";export const require=createRequire(path.join(process.env.A320_TOOLS,"index.js"));
export const {Earcut}=await import(pathToFileURL(path.join(path.dirname(require.resolve("three")),"../src/extras/Earcut.js")).href);
export const M=await import(R+"scripts/aircraft/model.mjs"),{triangulate}=await import(R+"scripts/aircraft/ac3d.mjs");
const src=fs.readdirSync(process.env.A320_CACHE).find(f=>/^source-/.test(f)&&!/tmp/.test(f));export const folder=path.join(process.env.A320_CACHE,src,"vendor/flightgear-a320/Models/Fuselage/res");
export const raw=()=>triangulate(M.loadObjects(folder).filter(o=>!/Placards$/.test(o.name)),Earcut);
