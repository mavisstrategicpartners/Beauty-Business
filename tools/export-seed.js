// Exports the deterministic demo state to server/seed-state.json (run after build.py).
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{const root=path.resolve(__dirname,'..');const b=await chromium.launch();const p=await b.newPage();
await p.goto('file://'+root+'/index.html');await p.waitForTimeout(400);
const s=await p.evaluate(()=>JSON.stringify({today:TODAY,state:S}));
fs.writeFileSync(root+'/server/seed-state.json',s);await b.close();console.log('seed bytes',s.length)})();
