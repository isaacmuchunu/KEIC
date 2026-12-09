import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./test/browser',workers:1,use:{baseURL:'http://127.0.0.1:5173',headless:true,viewport:{width:1440,height:1000},launchOptions:{args:['--enable-unsafe-swiftshader']}},webServer:{command:'pnpm exec vite --mode browser-test',url:'http://127.0.0.1:5173',reuseExistingServer:false,timeout:60000}});
