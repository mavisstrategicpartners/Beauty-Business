/* ============ Sign-in (demo authentication) ============ */
/* DEMO ONLY: credentials live in the page. In the real build, authentication is handled by the backend
   (hashed passwords, rate limiting, email reset links, optional 2FA) and the browser never sees other users' details. */
const ACCOUNTS=[
 {email:'naomi@ubuhle.example',role:'owner'},{email:'busisiwe@ubuhle.example',role:'manager'},{email:'nomsa@ubuhle.example',role:'reception'},
 {email:'thandi@ubuhle.example',role:'stylist'},{email:'ruth@ubuhle.example',role:'finance'},{email:'kagiso@ubuhle.example',role:'stock'},{email:'platform@beautybusiness.example',role:'admin'},
];
const DEMO_PASSWORD='Salon#2026';
const auth={on:false,fails:0,lockUntil:0,mode:'in',msg:'',err:''};
function showLogin(mode){
  auth.on=false;auth.mode=mode||'in';closeModal();
  document.body.classList.add('locked');
  const el=$('#login');el.hidden=false;const lp=$('#landing');if(lp)lp.hidden=true;
  const demo=ACCOUNTS.map(a=>`<button type="button" class="chipsel" data-a="preview_as" data-r="${a.role}">${ROLES[a.role].name}</button>`).join('');
  let form;
  if(auth.mode==='reset')form=`<h2>Choose a new password</h2><p class="muted" style="margin:6px 0 18px">Use at least 10 characters with upper case, lower case and a number.</p><form id="lf" class="stack" novalidate>${field('New password',`<input class="input" id="lg-p" type="password" autocomplete="new-password">`)}${field('Repeat password',`<input class="input" id="lg-p2" type="password" autocomplete="new-password">`)}${auth.err?callout(esc(auth.err),'bad','alert'):''}<button class="btn pri" style="justify-content:center;padding:11px" type="submit">Save password</button></form>`;
  else if(auth.mode==='forgot')form=`<h2>Reset your password</h2><p class="muted" style="margin:6px 0 18px">Enter your work email and we will send a reset link.</p>
   <form id="lf" class="stack" novalidate>${field('Email',`<input class="input" id="lg-e" type="email" autocomplete="username" placeholder="you@salon.co.za">`)}
   ${auth.err?callout(esc(auth.err),'bad','alert'):''}${auth.msg?callout(esc(auth.msg),'good','check'):''}
   <button class="btn pri" style="justify-content:center;padding:11px" type="submit">Send reset link</button><button type="button" class="btn ghost" data-a="login_mode" data-m="in">Back to sign in</button></form>`;
  else if(auth.mode==='2fa')form=`<h2>Enter your code</h2><p class="muted" style="margin:6px 0 18px">Open your authenticator app and type the 6-digit code for BeautyBusiness. Lost your phone? Use one of your recovery codes instead.</p>
   <form id="lf" class="stack" novalidate>${field('Code',`<input class="input" id="lg-c" inputmode="text" autocomplete="one-time-code" maxlength="14" placeholder="123456" style="letter-spacing:.15em;font-size:1.2em">`)}
   ${auth.err?callout(esc(auth.err),'bad','alert'):''}${auth.msg?callout(esc(auth.msg),'good','check'):''}<button class="btn pri" style="justify-content:center;padding:11px" type="submit">Verify and sign in</button><button type="button" class="btn ghost" data-a="tf_lost">Lost your phone and codes? Email me a reset link</button><button type="button" class="btn ghost" data-a="login_mode" data-m="in">Start again</button></form>`;
  else if(auth.mode==='2fa-reset')form=`<h2>Remove two-factor</h2><p class="muted" style="margin:6px 0 18px">Enter your password to remove two-factor from your account. You can set it up again at your next sign-in.</p>
   <form id="lf" class="stack" novalidate>${field('Password',`<input class="input" id="lg-p" type="password" autocomplete="current-password">`)}${auth.err?callout(esc(auth.err),'bad','alert'):''}<button class="btn pri" style="justify-content:center;padding:11px" type="submit">Remove two-factor</button><button type="button" class="btn ghost" data-a="login_mode" data-m="in">Back to sign in</button></form>`;
  else if(auth.mode==='2fa-setup'){const s=(auth.tf&&auth.tf.setup)||{};form=`<h2>Protect this account</h2><p class="muted" style="margin:6px 0 14px">The platform administrator account controls every business, so it needs a second step. Use an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password).</p>
   <ol class="sm" style="margin:0 0 12px 18px;padding:0;display:grid;gap:4px"><li>Scan the picture, or type the key into your app.</li><li>Type the 6-digit code the app shows.</li></ol>
   <div style="display:flex;justify-content:center;margin:8px 0"><div style="width:190px;height:190px;background:#fff;padding:6px;border-radius:8px" role="img" aria-label="QR code for your authenticator app">${s.qr||''}</div></div>
   <p class="xs muted" style="text-align:center;margin:0 0 12px">Or type this key: <code style="user-select:all;word-break:break-all">${esc(s.secret||'')}</code></p>
   <form id="lf" class="stack" novalidate>${field('6-digit code',`<input class="input" id="lg-c" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" style="letter-spacing:.15em;font-size:1.2em">`)}
   ${auth.err?callout(esc(auth.err),'bad','alert'):''}<button class="btn pri" style="justify-content:center;padding:11px" type="submit">Turn on and sign in</button></form>`}
  else if(auth.mode==='2fa-codes')form=`<h2>Save your recovery codes</h2><p class="muted" style="margin:6px 0 14px">Two-factor is on. If you lose your phone, each code below signs you in <b>once</b>. They are shown only now. Store them somewhere safe, such as a password manager.</p>
   <pre id="rc" style="background:var(--soft,#f4f1ee);padding:14px;border-radius:10px;columns:2;margin:0 0 12px;font-size:1.05em;user-select:all">${(auth.recovery||[]).map(esc).join('\n')}</pre>
   <div class="stack"><button type="button" class="btn" data-a="tf_copy">Copy codes</button><button type="button" class="btn pri" style="justify-content:center;padding:11px" data-a="tf_done">I have saved them, continue</button></div>`;
  else form=`<h2>Welcome back</h2><p class="muted" style="margin:6px 0 18px">Sign in to manage your salon.</p>
   <form id="lf" class="stack" novalidate>${field('Email',`<input class="input" id="lg-e" type="email" autocomplete="username" placeholder="you@salon.co.za">`)}
   ${field('Password',`<div class="row nw"><input class="input" id="lg-p" type="password" autocomplete="current-password" placeholder="Your password"><button type="button" class="btn" data-a="login_peek" aria-label="Show password">${ico('eye')}</button></div>`)}
   ${auth.err?callout(esc(auth.err),'bad','alert'):''}${auth.msg?callout(esc(auth.msg),'good','check'):''}
   <button class="btn pri" style="justify-content:center;padding:11px" type="submit">Sign in</button>
   <button type="button" class="btn ghost" data-a="login_mode" data-m="forgot">Forgot password?</button></form>`;
  el.innerHTML=`<div class="login-art"><div class="brand" style="padding:0"><div class="logo">B</div><div><b>BeautyBusiness</b><small>Salon management</small></div></div>
    <div><h1>Everything the salon does, in one place.</h1><p>Bookings, clients, checkout, stock, payroll, accounting and client care. Secure, mobile-friendly and built for how salons really run.</p></div>
    <small>${ico('shield').replace('<svg','<svg width="14" height="14" style="vertical-align:-2px"')} Business and branch data are kept separate. Every change is logged.</small></div>
   <div class="login-form"><div class="login-card"><button type="button" class="btn ghost sm" data-a="land_back" style="margin:0 0 14px -8px">← Back to website</button>${form}
    ${API.on?`<p class="xs muted" style="margin-top:16px">By signing in you agree to the <a href="/legal/terms" target="_blank" rel="noopener">Terms</a> and <a href="/legal/privacy" target="_blank" rel="noopener">Privacy policy</a>.</p>`:`<div class="divider"></div><div class="lbl" style="margin-bottom:6px">Preview with sample data</div><p class="xs muted" style="margin:0 0 8px">This is a demonstration with made-up clients, nothing is saved. Choose a role to look around.</p><div class="chips">${demo}</div>`}</div></div>`;
  const f=$('#lf');if(f)f.addEventListener('submit',e=>{e.preventDefault();loginSubmit()});
  const first=$('#lg-e')||$('#lg-c');if(first)first.focus();
}
async function loginSubmit(){
  if(API.on){
    if(auth.mode==='2fa'||auth.mode==='2fa-setup'){const c=($('#lg-c').value||'').trim();if(!c){auth.err='Enter the code.';return showLogin(auth.mode)}return tfFinish(auth.mode==='2fa'?'/api/auth/2fa':'/api/auth/2fa/enable',c)}
    if(auth.mode==='2fa-reset'){const r=await apiFetch('POST','/api/auth/2fa/reset',{token:API.tfResetTok,password:$('#lg-p').value});if(!r.ok){auth.err=r.data.error;return showLogin('2fa-reset')}
      history.replaceState(null,'',location.pathname);API.tfResetTok=null;auth.err='';auth.msg='Two-factor removed. Sign in again; you will set it up afresh.';return showLogin('in')}
    if(auth.mode==='reset'){const p=$('#lg-p').value,p2=$('#lg-p2').value;if(p!==p2){auth.err='The two passwords don\'t match.';return showLogin('reset')}
      const r=await apiFetch('POST','/api/auth/reset',{token:API.resetTok,password:p});if(!r.ok){auth.err=r.data.error;return showLogin('reset')}
      history.replaceState(null,'',location.pathname);auth.err='';auth.msg='Password updated. Sign in with your new password.';return showLogin('in')}
    const email=($('#lg-e').value||'').trim().toLowerCase(),pw=$('#lg-p')?$('#lg-p').value:null;auth.err='';auth.msg='';
    if(auth.mode==='forgot'){const r=await apiFetch('POST','/api/auth/forgot',{email});auth.msg=r.ok?r.data.message:(r.data.error||'Try again.');if(r.ok&&r.data.devToken)auth.msg+=' (Development mode: open /?reset='+r.data.devToken+')';showLogin('forgot');$('#lg-e').value=email;return}
    if(!email||!pw){auth.err='Enter your email and password.';return showLogin('in')}
    return apiLogin(email,pw);
  }
  const email=($('#lg-e').value||'').trim().toLowerCase(),pw=$('#lg-p')?$('#lg-p').value:null;auth.err='';auth.msg='';
  const acc=ACCOUNTS.find(a=>a.email===email);
  if(auth.mode==='forgot'){
    if(!/^\S+@\S+\.\S+$/.test(email))auth.err='Enter a valid email address.';
    else auth.msg='If that email belongs to an account, a reset link has been sent. It expires in 30 minutes. (Demo: no email is actually sent. Use the password shown below.)';
    return showLogin('forgot'),$('#lg-e').value=email;
  }
  if(Date.now()<auth.lockUntil){auth.err=`Too many attempts. Try again in ${Math.ceil((auth.lockUntil-Date.now())/1000)} seconds.`;return showLogin('in')}
  if(!email||!pw){auth.err='Enter your email and password.';return showLogin('in')}
  if(!acc||pw!==DEMO_PASSWORD){
    auth.fails++;
    if(auth.fails>=5){auth.lockUntil=Date.now()+30000;auth.fails=0;auth.err='Too many attempts. Sign-in is locked for 30 seconds.'}
    else auth.err=`Email or password is incorrect. ${5-auth.fails} attempt${5-auth.fails>1?'s':''} left.`;
    showLogin('in');$('#lg-e').value=email;return;
  }
  auth.fails=0;enterApp(acc);
}
function enterApp(acc){
  ui.role=acc.role;pref('role',ui.role);ui.branch=(ui.role==='stylist'||ui.role==='reception')?((API.on&&API.user&&API.user.branch)||homeBranch()):'all';ui.tab={};ui.f={};ui.sel={};
  auth.on=true;$('#login').hidden=true;$('#login').innerHTML='';document.body.classList.remove('locked');
  ui.view=S.perms[ui.role][0];if(!API.on)log('Signed in',`${ROLES[ui.role].who} (${acc.email})`);
  history.replaceState(null,'','#'+ui.view);renderTop();renderRail();renderMain();window.scrollTo(0,0);toast(`Welcome, ${ROLES[ui.role].who.split(' ')[0]}`);
}
ACT.preview_as=el=>{if(API.on)return;enterApp(ACCOUNTS.find(a=>a.role===el.dataset.r))};
ACT.login_fill=el=>{showLogin('in');$('#lg-e').value=el.dataset.e;$('#lg-p').value=DEMO_PASSWORD;$('#lg-p').focus()};
ACT.login_mode=el=>{auth.err='';auth.msg='';showLogin(el.dataset.m)};
ACT.login_peek=()=>{const p=$('#lg-p');p.type=p.type==='password'?'text':'password'};
ACT.logout=async()=>{if(API.on){await apiSync();await apiLogout()}else log('Signed out',ROLES[ui.role].who);auth.err='';auth.msg='You have been signed out.';showLogin('in')};

ACT.land_back=()=>{$('#login').hidden=true;showLanding()};
