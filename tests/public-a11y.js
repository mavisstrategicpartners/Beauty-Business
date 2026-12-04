// Accessibility scan of the public pages (booking wizard steps + client account). Run: AXE=path/to/axe.min.js node tests/public-a11y.js
const {chromium}=require('playwright');const {createApp}=require('../server/server.js');const fs=require('fs');
const axe=fs.readFileSync(process.env.AXE||require.resolve('axe-core/axe.min.js'),'utf8');
(async()=>{const app=createApp({port:0,dbFile:':memory:',demo:true,dev:true,rate:10000});await app.bootstrap();const base='http://localhost:'+await app.listen();
 const b=await chromium.launch();let bad=0;
 for(const scheme of ['light','dark']){const p=await b.newPage({viewport:{width:390,height:800},colorScheme:scheme});
  const scan=async(n)=>{await p.evaluate(axe);const r=await p.evaluate(()=>axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']}));r.violations.forEach(v=>{bad++;console.log(scheme,n,v.id,v.nodes[0].html.slice(0,100))});console.log(scheme,n,'violations:',r.violations.length)};
  await p.goto(base+'/book/ubuhle');await p.waitForSelector('.opt');await scan('book/branch');
  await p.click('[data-br]');await p.click('#next');await p.waitForSelector('[data-sv]');await p.click('[data-sv]');await scan('book/services');
  await p.click('#next');await p.waitForSelector('[data-st]');await scan('book/stylist');await p.click('#next');await p.waitForSelector('[data-tm]');await p.click('[data-tm]');await scan('book/time');
  await p.click('#next');await p.waitForSelector('#f');await scan('book/details');
  await p.goto(base+'/account/ubuhle');await p.waitForSelector('#f');await scan('account/phone');
  await p.fill('#p','0815550200');await p.click('button.pri');await p.waitForSelector('#c');await scan('account/code');
  await p.fill('#c',(await p.textContent('.msg b')));await p.click('button.pri');await p.waitForSelector('#df');await scan('account/home');await p.close()}
 await b.close();await app.close();console.log(bad?'FAIL':'public pages: 0 violations');process.exit(bad?1:0)})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
