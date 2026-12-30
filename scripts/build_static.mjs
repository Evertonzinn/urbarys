// Compila uma distribuição estática com Three.js local.
// Não modifica saves, banco, segredos ou arquivos existentes do projeto.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'dist');
const three=path.join(root,'node_modules','three');
const moduleFile=path.join(three,'build','three.module.js');
const coreFile=path.join(three,'build','three.core.js');
const addons=path.join(three,'examples','jsm');
if(!fs.existsSync(moduleFile)||!fs.existsSync(coreFile)||!fs.existsSync(addons)){
 console.error('Dependências ausentes. Execute: npm install --ignore-scripts');
 process.exit(1);
}
fs.mkdirSync(output,{recursive:true});
const files=[
 'index.html','renderer3d.js','traffic-routing.js','zoning.js',
 'terrain-engine.js','environment-system.js','infrastructure-layers.js',
 'mission-editor.js','project-io.js','premium-ui.css','sw.js',
 'manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'
];
for(const name of files){
 const src=path.join(root,name);
 if(!fs.existsSync(src))throw new Error('Arquivo necessário ausente: '+name);
 fs.copyFileSync(src,path.join(output,name));
}
if(fs.existsSync(path.join(root,'assets'))){
 fs.cpSync(path.join(root,'assets'),path.join(output,'assets'),{recursive:true,force:true});
}else console.warn('Aviso: assets locais ausentes. GLBs opcionais terão fallback procedural.');

const vendor=path.join(output,'vendor');
fs.mkdirSync(vendor,{recursive:true});
fs.copyFileSync(moduleFile,path.join(vendor,'three.module.js'));
// Three.js r188: three.module.js imports ./three.core.js. Keep both siblings.
fs.copyFileSync(coreFile,path.join(vendor,'three.core.js'));
fs.cpSync(addons,path.join(vendor,'addons'),{recursive:true,force:true});
for(const required of ['three.module.js','three.core.js','addons/loaders/GLTFLoader.js']){
 if(!fs.statSync(path.join(vendor,required)).size)throw new Error('Módulo 3D vazio: '+required);
}

const rendererPath=path.join(output,'renderer3d.js');
let renderer=fs.readFileSync(rendererPath,'utf8');
const imports=[
 ["'https://esm.sh/three@0.188.0'","'three'"],
 ["'https://esm.sh/three@0.188.0/examples/jsm/loaders/GLTFLoader.js'","'three/addons/loaders/GLTFLoader.js'"]
];
for(const [from,to] of imports){
 if(!renderer.includes(from))throw new Error('Importação Three.js inesperada: '+from);
 renderer=renderer.replace(from,to);
}
fs.writeFileSync(rendererPath,renderer);
const indexPath=path.join(output,'index.html');
let html=fs.readFileSync(indexPath,'utf8');
if(!html.includes('</head>'))throw new Error('Documento HTML inválido.');
html=html.replace('</head>',`<script type="importmap">
{"imports":{"three":"./vendor/three.module.js","three/addons/":"./vendor/addons/"}}
</script>
</head>`);
fs.writeFileSync(indexPath,html);
const swPath=path.join(output,'sw.js');
let worker=fs.readFileSync(swPath,'utf8');
worker=worker.replace("'./renderer3d.js'","'./renderer3d.js','./vendor/three.module.js','./vendor/three.core.js','./vendor/addons/loaders/GLTFLoader.js'");
fs.writeFileSync(swPath,worker);
console.log('URBARYS distribuído em ./dist com Three.js local e sem CDN no 3D.');
console.log('Homologue com: python3 -m http.server 5173 --bind 127.0.0.1 --directory dist');
