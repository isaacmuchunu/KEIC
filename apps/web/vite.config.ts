import {defineConfig,type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// Test entry and fixtures are never served by the ordinary development server.
function blockFixtures():Plugin{return {name:'keic-block-synthetic-fixtures',configureServer(server){
 server.middlewares.use((req,res,next)=>{let path:string;try{path=decodeURIComponent((req.url??'').split('?')[0]).replace(/\\/g,'/');}catch{res.statusCode=400;res.end();return;}
 if(/(?:^|\/)(?:test|synthetic)(?:\/|$)/.test(path)){res.statusCode=404;res.end('Not found');return;}next();});
}};}
// Reject fixture imports anywhere in the application bundle, including lazy imports.
function preventFixtureBundle():Plugin{return {name:'keic-no-fixture-bundle',apply:'build',generateBundle(){for(const id of this.getModuleIds()){const path=id.replace(/\\/g,'/');if(!path.includes('/node_modules/')&&/(?:^|\/)(?:synthetic|test)(?:\/|$)/.test(path))this.error('Test fixture imported into application build: '+id);}}};}
export default defineConfig(({mode})=>({plugins:[react(),tailwindcss(),preventFixtureBundle(),...(mode==='browser-test'?[]:[blockFixtures()])],server:{host:'127.0.0.1',port:5173,strictPort:true,proxy:mode==='browser-test'?undefined:{'/api':{target:'http://127.0.0.1:3000',changeOrigin:false}}}}));
