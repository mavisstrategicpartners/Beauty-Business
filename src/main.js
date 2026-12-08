/* ============ boot ============ */
const VIEWMAP={dashboard:viewDashboard,calendar:viewCalendar,clients:viewClients,services:viewServices,staff:viewStaff,checkout:viewCheckout,stock:viewStock,payroll:viewPayroll,accounting:viewAccounting,packages:viewPackages,care:viewCare,reports:viewReports,setup:viewSetup,platform:()=>API.on?viewAdmin():viewPlatform()};
async function boot(){
  API.on=await apiDetect();
  const th=pref('theme');if(th==='dark'||th==='light')document.documentElement.setAttribute('data-theme',th);
  document.body.appendChild(tipEl);
  window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(VIEWMAP[h]&&allowed(h)&&h!==ui.view){ui.view=h;renderRail();renderMain()}});
  if(API.on){
    try{API.demo=(await (await fetch('/api/health')).json()).demo!==false}catch(e){}
    adminSkeleton();
    const rt=new URLSearchParams(location.search).get('reset');
    if(rt){API.resetTok=rt;return showLogin('reset')}
    const tr=new URLSearchParams(location.search).get('tfreset');if(tr){API.tfResetTok=tr;return showLogin('2fa-reset')}
    if(await apiRestore())return;
    return showLanding();
  }
  seed();
  const r=pref('role');if(r&&ROLES[r])ui.role=r;
  if(ui.role==='stylist'||ui.role==='reception')ui.branch=homeBranch();
  const h=location.hash.slice(1);ui.view=VIEWMAP[h]&&allowed(h)?h:S.perms[ui.role][0];
  renderTop();renderRail();renderMain();
  showLanding();
}
boot();
