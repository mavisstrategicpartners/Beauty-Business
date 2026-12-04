#!/usr/bin/env node
'use strict';
/* Runs every test suite and writes docs/TEST-RESULTS.md (plan §9: "Test results and user acceptance checklist").
   node tools/test-report.js            (set AXE=path/to/axe.min.js to include the accessibility scans) */
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),run=(cmd,args,env={})=>{const t=Date.now(),r=spawnSync(cmd,args,{cwd:root,encoding:'utf8',env:{...process.env,...env},timeout:15*60e3,shell:process.platform==='win32'});return {ok:r.status===0,out:(r.stdout||'')+(r.stderr||''),ms:Date.now()-t}};
const lines=[];const L=(s='')=>lines.push(s);
const pkg=require('../package.json'),node=run('node',['--test',...pkg.scripts.test.replace(/^node --test /,'').split(' ')]);
// node prints TAP when piped ("ok 1 - name", "# pass 9") and the spec format on a terminal; read either
const items=[...node.out.matchAll(/^(not ok|ok) \d+ - (.+)$/gm)].map(m=>({ok:m[1]==='ok',name:m[2]})).concat([...node.out.matchAll(/^(✔|✖) (.+?) \([\d.]+ms\)$/gm)].map(m=>({ok:m[1]==='✔',name:m[2]})));
const num=(k)=>(node.out.match(new RegExp('^(?:# |ℹ )'+k+' (\\d+)','m'))||[])[1]||'?';
L('# Test results');L();L(`Generated ${new Date().toISOString()} by \`node tools/test-report.js\` on Node ${process.version}.`);L();
L('## Automated server and logic tests (`npm test`)');L();L(`**${num('pass')} passed, ${num('fail')} failed** of ${num('tests')}.`);L();
for(const i of items)L(`- ${i.ok?'PASS':'FAIL'}: ${i.name}`);L();
L('## Browser tests (`npm run test:browser`)');L();
const browser=pkg.scripts['test:browser'].split(' && ').map(s=>s.replace(/^node /,''));
for(const f of browser){const r=run('node',[f]);L(`- ${r.ok?'PASS':'FAIL'}: ${f} (${Math.round(r.ms/1000)} s)`)}
L();L('## Accessibility (WCAG 2.1 AA, axe-core)');L();
if(process.env.AXE&&fs.existsSync(process.env.AXE)){for(const f of ['tests/a11y.js','tests/public-a11y.js']){const r=run('node',[f],{AXE:process.env.AXE});const last=r.out.split('\n').filter(l=>/violations|screens scanned/.test(l)).join(' | ')||'no summary';L(`- ${r.ok?'PASS':'FAIL'}: ${f}: ${last}`)}}else L('- Not run (set AXE to the path of axe.min.js).');
L();L('## Not covered by automated tests');L();
L('* A manual pass with a screen reader (NVDA / VoiceOver) and real-user usability testing.\n* Live provider behaviour: PayFast (sandbox, then live), WhatsApp, SMS and email.\n* Load testing for many businesses on one server.\n* Independent penetration test and dependency review before real client data.\n* User acceptance testing and sign-off by the client (UAT.md).');
fs.mkdirSync(path.join(root,'docs'),{recursive:true});fs.writeFileSync(path.join(root,'docs','TEST-RESULTS.md'),lines.join('\n')+'\n');
console.log(`wrote docs/TEST-RESULTS.md: ${num('pass')} pass, ${num('fail')} fail`);process.exit(+num('fail')?1:0);
