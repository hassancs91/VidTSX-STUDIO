// Planning probe for docs/release-1.6.1/PLAN.md step 1. Reads only. Delete with the fix.
// Usage: node docs/release-1.6.1/import-check-probe.mjs <project folder> [...]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const req = createRequire(ROOT + 'package.json'); const es = req('esbuild');
const out = await es.build({ entryPoints:[ROOT + 'src/shared/studio/shot-lint.ts'], bundle:true, format:'esm', write:false });
const m = await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].contents).toString('base64'));
async function parsed(code){ const f=[]; 
 await es.build({stdin:{contents:code,loader:'tsx',sourcefile:'shot.tsx'},bundle:true,write:false,format:'esm',logLevel:'silent',jsx:'automatic',
  tsconfigRaw:{compilerOptions:{verbatimModuleSyntax:true}},
  plugins:[{name:'c',setup(b){b.onResolve({filter:/.*/},a=>{ if(a.kind==='entry-point')return; f.push(a.path+(a.kind==='import-statement'?'':':'+a.kind)); return {path:a.path,external:true}})}}]}); return f;}
const cases={
'template text static':"export const a = `\nimport fs from 'node:fs'\n`;",
'template text require':"export const a = `\nconst x = require('fs')\n`;",
'block comment':"/*\nimport fs from 'fs'\n*/",
'JSX text':"export const a = <p>\nimport fs from 'fs'\n</p>;",
'REAL multiline':"import {\n a,\n b,\n} from 'three';",
'REAL type import':"import type { A } from 'three'; import {type B} from 'lodash';",
'REAL require ${}':"export const a = `x ${require('fs')}`;",
'REAL import() ${}':"export const a = `x ${import('fs')}`;",
'REAL import(`fs`)':"export const a = import(`fs`);",
'REAL nospace':"import{a}from'three';",
'REAL same line':"const a=1; import x from 'three'; export {a}",
'REAL export star':"export * from './x';",
'REAL after regex':"const r=/'/; export const z=require('fs');",
'REAL unused fn require':"function f(){return require('fs')}",
'computed import':"export const a = (n)=>import(n);",
};
for(const [n,c] of Object.entries(cases)){let p;try{p=await parsed(c)}catch(e){p='ERR '+e.message.slice(0,100)}; console.log(n.padEnd(24),'old',JSON.stringify(m.collectImportSpecifiers(c)).padEnd(14),'new',JSON.stringify(p));}
for(const root of process.argv.slice(2)){ const files=[]; const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name); if(e.isDirectory()){ if(!/node_modules|cache/.test(e.name)) walk(p)} else if(/^v\d+\.tsx$/.test(e.name)) files.push(p)}}; walk(root);
 let oldBad=0,newBad=0,t=0,err=0; const ex=new Set(); for(const f of files){const c=fs.readFileSync(f,'utf8'); if(m.collectImportSpecifiers(c).some(s=>!m.isShotModuleSpecifier(s))) oldBad++; const s=performance.now(); try{const p=await parsed(c); const bad=p.filter(s=>!m.isShotModuleSpecifier(s)&&s!=='react/jsx-runtime'); if(bad.length){newBad++;bad.forEach(x=>ex.add(x))}}catch(e){err++} t+=performance.now()-s}
 console.log(root,'files',files.length,'old refused',oldBad,'new refused',newBad,[...ex],'errors',err,'avg ms',(t/files.length).toFixed(1)); }
process.exit(0)
