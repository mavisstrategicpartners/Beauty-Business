import os
d='src/'
css=open(d+'styles.css').read()
js=''.join(open(d+f).read()+'\n' for f in ['core.js','tax.js','engine.js','ops.js','automations.js','seed.js','ui.js','v-dash.js','goals.js','drill.js','v-cal.js','v-clients.js','v-money.js','v-fin.js','v-growth.js','packages.js','v-setup.js','login.js','landing.js','api.js','admin.js','checklist.js','checklist-view.js','main.js'])
html=f'''<title>BeautyBusiness Dashboard</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700&family=Inter:wght@400;500;600;700&display=swap">
<style>
{css}
</style>
<a class="skip-link" href="#main">Skip to main content</a>
<div class="app"><aside id="rail" class="rail" aria-label="Sidebar"></aside><div style="min-width:0"><header id="top" class="top"></header><main id="main" class="main" tabindex="-1"></main></div></div>
<div id="landing" hidden></div><div id="login" hidden></div><div id="modal-root"></div><div class="toasts" id="toasts" aria-live="polite"></div>
<script>
{js}
</script>
'''
open('index.html','w').write(html)   # fragment: the claude.ai artifact wrapper supplies the document shell
# the server serves a complete document: doctype (standards mode), page language, charset and a mobile viewport
open('server/public/index.html','w').write('<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+html+'\n</html>\n')
open('server/engine.bundle.js','w').write(''.join(open(d+f).read()+'\n' for f in ['core.js','tax.js','engine.js','ops.js','automations.js']))
print(len(html))
