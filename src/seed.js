/* ============ demo data (deterministic) ============ */
function seed(){
  const rnd=rng(20261113);
  S={_seeding:true,seq:{},pkgs:[],members:[],pkgDefs:[],memDefs:[],settings:{salon:'Ubuhle Hair & Beauty',legal:'Ubuhle Beauty (Pty) Ltd',vatOn:true,vatRate:.15,vatNo:'4890 123 456',depositPct:.3,depositMinPrice:800,cancelHours:24,noShowKeep:true,
      ptPerR:.1,redeemPer100:50,tiers:[['Silver',0],['Gold',500],['Platinum',1500]],reviewLink:'g.page/r/ubuhle-demo/review',discLimit:10,hoursNote:'Mon–Fri 08:00–18:00 · Sat 08:00–16:00 · Closed Sundays'},
    branchesCfg:{},perms:JSON.parse(JSON.stringify(DEFAULT_PERMS)),
    appts:[],invoices:[],journals:[],expenses:[],payables:[],pos:[],stockLog:[],leaves:[],attendance:[],payruns:{},msgs:[],tasks:[],notes:[],complaints:[],waitlist:[],approvals:[],audit:[],drafts:{},campaigns:[],statements:[],
    integrations:[
      {id:'wa',name:'WhatsApp Business',desc:'Reminders, confirmations and client care messages',status:'setup',health:'Awaiting verified business account'},
      {id:'mail',name:'Email (SMTP)',desc:'Receipts, statements and campaigns',status:'connected',health:'Last send 12 min ago'},
      {id:'pay',name:'Card payments provider',desc:'Deposits and in-salon card acceptance',status:'setup',health:'Choose an approved provider'},
      {id:'bank',name:'Bank feed',desc:'Statement lines for reconciliation',status:'connected',health:'Synced today 06:10'},
      {id:'rev',name:'Google review link',desc:'Post-visit review requests',status:'connected',health:'Link verified'},
      {id:'acc',name:'Accounting export',desc:'CSV / journal export for your external accountant',status:'connected',health:'Ready'},
    ]};
  /* services */
  const sv=(id,name,cat,dur,price,skill,res,uses,br,w,extra)=>({id,name,cat,dur,price,skill,res,uses:uses||[],branches:br||['rb','sd'],w:w||1,active:true,...extra});
  S.services=[
   sv('sv_blow','Wash & Blow-dry','hair',45,180,'blow','basin',[['c4',.02],['c5',.02]],null,3),
   sv('sv_cutl','Ladies Cut & Style','hair',60,320,'cut','chair',[['c4',.02]],null,3),
   sv('sv_cutg','Gents Cut','hair',30,160,'cut','chair',[],null,2),
   sv('sv_cutk','Kids Cut','hair',30,120,'cut','chair',[],null,1),
   sv('sv_silk','Silk Press','hair',90,550,'blow','chair',[['c4',.03],['c5',.03]],null,2),
   sv('sv_relax','Relaxer Retouch','hair',90,480,'blow','chair',[['c4',.03]],null,1),
   sv('sv_treat','Deep Conditioning Treatment','hair',45,280,'blow','basin',[['c5',.04]],null,1),
   sv('sv_root','Root Touch-up','colour',90,650,'colour','chair',[['c1',1.5],['c2',.08]],null,2),
   sv('sv_full','Full Colour','colour',120,950,'colour','chair',[['c1',3],['c2',.15]],null,2),
   sv('sv_bal','Balayage','colour',180,1850,'colour','chair',[['c3',.18],['c2',.2],['c1',1],['c11',.04]],null,1),
   sv('sv_knot','Knotless Braids (medium)','braids',240,1200,'braid','chair',[['c10',6]],['rb'],2),
   sv('sv_cornr','Cornrows','braids',120,450,'braid','chair',[['c10',3]],['rb'],2),
   sv('sv_twist','Twists','braids',150,650,'braid','chair',[['c10',4]],['rb'],1),
   sv('sv_man','Manicure','nails',45,220,'nails','nail',[['c6',.1],['c12',.05]],null,3),
   sv('sv_gel','Gel Overlay','nails',60,320,'nails','nail',[['c6',.2]],null,3),
   sv('sv_ped','Pedicure','nails',60,280,'nails','nail',[['c12',.1]],null,2),
   sv('sv_acr','Acrylic Full Set','nails',90,480,'nails','nail',[['c7',.3]],null,2),
   sv('sv_lift','Lash Lift','lash',60,380,'lash','room',[['c9',.05]],['rb'],2),
   sv('sv_lset','Classic Lash Set','lash',90,550,'lash','room',[['c9',.2]],['rb'],2),
   sv('sv_brow','Brow Shape & Tint','lash',30,210,'lash','room',[],['rb'],2),
   sv('sv_fac','Signature Facial','skin',60,520,'skin','room',[['c13',.2]],['sd'],3),
   sv('sv_wax','Full Leg Wax','skin',45,260,'skin','room',[['c8',.15]],['sd'],2),
   sv('sv_mu','Event Makeup','skin',60,650,'skin','room',[],['sd'],1),
   sv('ad_scalp','Scalp massage (add-on)','hair',10,80,'cut','chair',[],null,0,{addon:true}),
   sv('ad_cond','Express conditioning (add-on)','hair',15,120,'cut','chair',[['c5',.02]],null,0,{addon:true}),
   sv('ad_rem','Gel removal (add-on)','nails',15,60,'nails','nail',[],null,0,{addon:true}),
   sv('ad_tint','Brow tint (add-on)','lash',15,70,'lash','room',[],['rb'],0,{addon:true}),
  ];
  /* stock */
  const sk=(id,name,type,unit,rb,sd,min,par,cost,price,sup)=>({id,name,type,unit,qty:{rb,sd},min,par,cost,price:price||0,sup});
  S.suppliers=[{id:'s1',name:'Salon Pro Wholesale',contact:'orders@salonpro.example',phone:'+27 11 555 0141',terms:'30 days'},{id:'s2',name:'Beauty Depot SA',contact:'sales@beautydepot.example',phone:'+27 11 555 0187',terms:'30 days'},{id:'s3',name:'LashLab Distribution',contact:'hello@lashlab.example',phone:'+27 21 555 0112',terms:'EFT upfront'}];
  S.stock=[
   sk('c1','Colour tube – assorted (60ml)','consumable','tube',34,22,15,40,48,0,'s1'),
   sk('c2','Developer 20 vol (1L)','consumable','bottle',9,6,4,10,95,0,'s1'),
   sk('c3','Bleach powder (500g)','consumable','tub',1,4,3,8,210,0,'s1'),
   sk('c4','Backwash shampoo (5L)','consumable','5L',3.4,2.6,1,4,320,0,'s1'),
   sk('c5','Backwash conditioner (5L)','consumable','5L',2.9,2.2,1,4,340,0,'s1'),
   sk('c6','Gel polish – assorted','consumable','bottle',48,31,20,60,85,0,'s2'),
   sk('c7','Acrylic powder (100g)','consumable','jar',5,0,3,8,150,0,'s2'),
   sk('c8','Hot wax (1kg)','consumable','tin',0,3.2,1,4,180,0,'s2'),
   sk('c9','Lash adhesive (5ml)','consumable','bottle',2,0,3,6,190,0,'s3'),
   sk('c10','Braiding hair','consumable','pack',58,0,30,90,35,0,'s2'),
   sk('c11','Foil (100m roll)','consumable','roll',5,3,2,6,95,0,'s1'),
   sk('c12','Cuticle prep kit','consumable','kit',14,9,6,16,60,0,'s2'),
   sk('c13','Facial cleanser (1L)','consumable','1L',0,2.6,1,3,260,0,'s2'),
   sk('r1','Curl Cream 250ml','retail','unit',14,10,6,18,95,189,'s1'),
   sk('r2','Argan Hair Oil 100ml','retail','unit',9,12,6,18,110,229,'s1'),
   sk('r3','Bond Repair Treatment','retail','unit',2,8,4,10,210,420,'s1'),
   sk('r4','Sulphate-free Shampoo 300ml','retail','unit',16,11,8,20,85,179,'s1'),
   sk('r5','Cuticle Oil','retail','unit',22,13,8,24,30,75,'s2'),
   sk('r6','Silk Pillowcase','retail','unit',6,4,3,8,140,299,'s2'),
   sk('r7','Brow Gel','retail','unit',7,0,4,10,40,110,'s3'),
  ];
  /* staff */
  const rates=(h,c,b,n,l,s,r)=>({hair:h,colour:c,braids:b,nails:n,lash:l,skin:s,retail:r});
  S.staff=[
   {id:'st1',name:'Thandi Mokoena',title:'Senior Stylist',branch:'rb',skills:['cut','blow'],emp:'employee',base:9000,paye:.13,rates:rates(.35,.3,.35,.35,.35,.35,.1),color:'#B83A66',days:[1,2,3,4,5,6],bookable:true,phone:'+27 82 555 0101'},
   {id:'st2',name:'Lerato Dlamini',title:'Colourist',branch:'rb',skills:['colour','cut','blow'],emp:'employee',base:8500,paye:.12,rates:rates(.3,.32,.3,.3,.3,.3,.1),color:'#D08A1E',days:[1,2,3,4,5,6],bookable:true,phone:'+27 82 555 0102'},
   {id:'st3',name:'Naledi Khumalo',title:'Braiding Specialist',branch:'rb',skills:['braid'],emp:'contractor',base:0,paye:0,rates:rates(.6,.6,.6,.6,.6,.6,.1),color:'#7B5CC4',days:[2,3,4,5,6],bookable:true,phone:'+27 82 555 0103'},
   {id:'st4',name:'Ayesha Patel',title:'Nail Technician',branch:'rb',skills:['nails'],emp:'employee',base:7000,paye:.09,rates:rates(.35,.35,.35,.4,.35,.35,.1),color:'#2F7FB8',days:[1,2,3,4,5,6],bookable:true,phone:'+27 82 555 0104'},
   {id:'st5',name:'Zanele Mthembu',title:'Lash & Brow Artist',branch:'rb',skills:['lash'],emp:'contractor',base:0,paye:0,rates:rates(.55,.55,.55,.55,.55,.55,.1),color:'#1E8F9A',days:[1,2,3,4,5,6],bookable:true,phone:'+27 82 555 0105'},
   {id:'st6',name:'Sipho Nkosi',title:'Barber & Stylist',branch:'sd',skills:['cut'],emp:'employee',base:8000,paye:.11,rates:rates(.35,.3,.35,.35,.35,.35,.1),color:'#D2562E',days:[1,2,4,5,6],bookable:true,phone:'+27 82 555 0106'},
   {id:'st7',name:'Refilwe Molefe',title:'Skin Therapist',branch:'sd',skills:['skin'],emp:'employee',base:8200,paye:.11,rates:rates(.35,.35,.35,.35,.35,.38,.1),color:'#2E9A74',days:[1,2,3,4,5],bookable:true,phone:'+27 82 555 0107'},
   {id:'st8',name:'Megan van der Merwe',title:'Stylist',branch:'sd',skills:['cut','blow','colour'],emp:'employee',base:8800,paye:.12,rates:rates(.35,.3,.35,.35,.35,.35,.1),color:'#8C6B4F',days:[1,2,3,4,5,6],bookable:true,phone:'+27 82 555 0108'},
   {id:'st9',name:'Palesa Radebe',title:'Nail Technician',branch:'sd',skills:['nails'],emp:'contractor',base:0,paye:0,rates:rates(.55,.55,.55,.55,.55,.55,.1),color:'#C2457E',days:[1,2,3,4,5,6],bookable:true,phone:'+27 82 555 0109'},
   {id:'st10',name:'Busisiwe Ndlovu',title:'Salon Manager',branch:'rb',skills:[],emp:'employee',base:16000,paye:.19,rates:rates(0,0,0,0,0,0,.03),color:'#6B6370',days:[1,2,3,4,5,6],bookable:false,phone:'+27 82 555 0110'},
   {id:'st11',name:'Nomsa Zulu',title:'Receptionist',branch:'rb',skills:[],emp:'employee',base:7500,paye:.07,rates:rates(0,0,0,0,0,0,.05),color:'#6B6370',days:[1,2,3,4,5,6],bookable:false,phone:'+27 82 555 0111'},
   {id:'st12',name:'Kagiso Tau',title:'Stock Controller',branch:'rb',skills:[],emp:'employee',base:7500,paye:.07,rates:rates(0,0,0,0,0,0,0),color:'#6B6370',days:[1,2,3,4,5],bookable:false,phone:'+27 82 555 0112'},
  ];
  const DOBS={"st1": ["1988-04-12", 1], "st2": ["1992-09-03", 0], "st3": ["1985-01-22", 0], "st4": ["1996-07-30", 0], "st5": ["1990-11-15", 0], "st6": ["1984-02-09", 2], "st7": ["1994-06-18", 0], "st8": ["1989-12-01", 1], "st9": ["1997-03-27", 0], "st10": ["1981-08-14", 3], "st11": ["1993-05-05", 0], "st12": ["1987-10-10", 1]};S.staff.forEach(x=>{x.dob=DOBS[x.id][0];x.med=DOBS[x.id][1]});
  /* leave */
  S.leaves=[
   {id:'L1',staffId:'st5',from:TODAY,to:TODAY,type:'Sick leave',status:'approved',note:'Doctor note supplied'},
   {id:'L2',staffId:'st2',from:addD(TODAY,9),to:addD(TODAY,11),type:'Annual leave',status:'pending',note:'Family event'},
   {id:'L3',staffId:'st8',from:addD(TODAY,3),to:addD(TODAY,3),type:'Family responsibility',status:'pending',note:''},
   {id:'L4',staffId:'st6',from:addD(TODAY,14),to:addD(TODAY,18),type:'Annual leave',status:'approved',note:''},
   {id:'L5',staffId:'st3',from:addD(TODAY,-20),to:addD(TODAY,-18),type:'Sick leave',status:'approved',note:''},
  ];
  /* clients */
  const names='Lindiwe Zulu,Candice Jacobs,Fatima Essop,Nandi Mabaso,Karabo Sebola,Chantel Botha,Thabo Mahlangu,Priya Naidoo,Amahle Ndlovu,Tebogo Molefe,Jessica Smit,Zodwa Cele,Anele Dube,Michelle Pretorius,Nokuthula Mkhize,Sizwe Radebe,Reshma Singh,Lebo Maseko,Ayanda Gumede,Bianca Fourie,Tumi Kgosi,Shanice Williams,Mpho Letsoalo,Yusra Cassim,Khanyi Mthethwa,Dineo Phiri,Hannah Louw,Olwethu Jali,Rethabile Mokwena,Samantha Govender,Vuyo Tshabalala,Nthabiseng Moloi'.split(',');
  const allergies=[null,null,null,null,{t:'PPD sensitivity – patch test required before colour',cats:['colour']},null,null,{t:'Latex allergy – nitrile gloves only',cats:['nails','skin','lash','hair','colour','braids']},null,null,{t:'Acrylic monomer sensitivity – use gel systems',cats:['nails']},null,null,null,{t:'Sensitive scalp – avoid bleach on scalp',cats:['colour']},null,null,{t:'Adhesive reaction (lashes) – patch test required',cats:['lash']},null,null,null,null,null,null,null,null,null,null,null,null,null,null];
  const bd=[...Array(names.length)].map((_,i)=>pad(1+Math.floor(rnd()*12))+'-'+pad(1+Math.floor(rnd()*28)));
  const bdN=pd(TODAY); [[2,3],[7,6],[16,9]].forEach(([i,off])=>{const d=pd(addD(TODAY,off));bd[i]=pad(d.getMonth()+1)+'-'+pad(d.getDate())});
  const srcs=['Instagram','Referral','Walk-in','Google','Referral','Instagram','Facebook'];
  S.clients=names.map((n,i)=>({id:'C'+pad(i+1)+'0',name:n,phone:'+27 8'+(1+(i%4))+' 555 0'+pad(200+i*7).slice(-3),email:n.toLowerCase().replace(/[^a-z ]/g,'').replace(' ','.')+'@example.com',bday:bd[i],joined:null,
    allergy:allergies[i],branch:i%5===3?'sd':i%7===2?'sd':'rb',src:srcs[i%srcs.length],w:.3+rnd()*2.4,pref:i%3===0?'Prefers quiet appointments':i%4===1?'Likes a coffee on arrival':'',
    prefStaff:null,consent:{popia:i!==9,whatsapp:i!==9&&i%6!==5,email:i%3!==2&&i!==9,sms:i%2===0&&i!==9,marketing:i!==9&&i%5!==4},ptsAdj:0,vip:false}));
  S.clients[9].phone='';
  {const F='Sandile,Lindelwa,Megan,Kagiso,Zinhle,Alicia,Themba,Naledi,Ruth,Carla,Siyabonga,Precious,Jade,Lwazi,Asanda,Ingrid,Mandla,Keabetswe,Fiona,Bongani,Tshepiso,Leigh,Nomvula,Pieter,Gugu,Taryn,Sbu,Lerato,Chanel,Mthunzi,Palesa,Ashleigh,Vusi,Refilwe,Jolene,Ntombi,Kabelo,Aaliyah,Thandeka,Cheryl'.split(','),L='Khoza,Pillay,Adams,Sithole,Naicker,Mokoena,Van Wyk,Dlamini,Maluleke,Steyn,Abrahams,Ngcobo,Motaung,Joubert,Zwane,Moodley,Tshabalala,Kruger,Mabuza,Hendricks,Nel,Mthembu,Ramaphosa,Booysen,Ntuli,Chetty,Lekota,Sibiya,Coetzee,Mahlaba,Daniels,Zondo,Mashaba,Petersen,Ndaba,Naidu,Baloyi,Visser,Msimang,Fortuin'.split(',');
   const have=new Set(S.clients.map(c=>c.name));let i=0;
   while(S.clients.length<320){const n=F[i%40]+' '+L[(i*7+Math.floor(i/40)*3)%40];i++;if(have.has(n))continue;have.add(n);const k=S.clients.length;
     S.clients.push({id:'C'+pad(k+1)+'0',name:n,phone:'+27 8'+(1+(k%4))+' 555 '+String(1000+k*13).slice(-4),email:n.toLowerCase().replace(/[^a-z ]/g,'').replace(' ','.')+'@example.com',bday:pad(1+Math.floor(rnd()*12))+'-'+pad(1+Math.floor(rnd()*28)),joined:null,
      allergy:rnd()<.06?pick(rnd,[{t:'PPD sensitivity – patch test required before colour',cats:['colour']},{t:'Latex allergy – nitrile gloves only',cats:['nails','skin','lash','hair','colour','braids']},{t:'Sensitive scalp – avoid bleach on scalp',cats:['colour']}]):null,branch:k%3===1?'sd':'rb',src:srcs[k%srcs.length],w:rnd()<.12?1.6+rnd()*1.4:.25+rnd()*.8,pref:'',prefStaff:null,
      consent:{popia:true,whatsapp:rnd()<.85,email:rnd()<.6,sms:rnd()<.4,marketing:rnd()<.78},ptsAdj:0})}}
  /* generate appointments */
  const prac=S.staff.filter(s=>s.bookable);
  const pickSvc=(st)=>wpick(rnd,S.services.filter(s=>!s.addon&&st.skills.includes(s.skill)&&s.branches.includes(st.branch)),s=>s.w);
  const pickClient=()=>wpick(rnd,S.clients,c=>c.w);
  for(let off=-45;off<=14;off++){
    const d=addD(TODAY,off); if(dow(d)===0)continue;
    for(const st of prac){
      const h=shiftFor(st,d); if(!h)continue;
      let t=h[0]+(rnd()<.5?0:15*Math.floor(rnd()*4));
      const fill=off<0?.82:off===0?.78:Math.max(.12,.6-off*.04);
      let guard=0;
      while(t<h[1]-30&&guard++<60){
        if(rnd()>fill){t+=30+15*Math.floor(rnd()*3);continue}
        const svc=pickSvc(st);if(!svc)break;
        const lines=[{svcId:svc.id}];
        if(svc.cat==='hair'&&svc.dur>=60&&rnd()<.15){const ad=S.services.find(x=>x.id==='ad_scalp');lines.push({svcId:ad.id})}
        if(svc.cat==='nails'&&svc.id!=='sv_acr'&&rnd()<.15){lines.push({svcId:'ad_rem'})}
        const a={id:'',type:'appt',branch:st.branch,date:d,start:t,staffId:st.id,clientId:pickClient().id,lines,status:'booked',src:wpick(rnd,['online','phone','walkin','whatsapp'],x=>({online:45,phone:28,walkin:10,whatsapp:17}[x])),notes:'',depositDue:0,depositPaid:false,created:0};
        a.dur=apptDur(a); if(t+a.dur>h[1]){t+=30;continue}
        if(findConflict(a)){t+=15;continue}
        a.depositDue=depositFor(apptPrice(a));
        S.seq.A=(S.seq.A||0)+1;a.id='A'+String(S.seq.A).padStart(5,'0');
        if(rnd()<.1&&svc.dur>=120&&rnd()<.5){a.assistId=pick(rnd,prac.filter(x=>x.branch===st.branch&&x.id!==st.id)).id;a.assistPct=20}
        // status
        const end=a.start+a.dur;
        if(off<0){const r=rnd();a.status=r<.05?'no_show':r<.11?'cancelled':'paid'}
        else if(off===0){
          if(end<=CLOCK-60)a.status='paid';else if(end<=CLOCK)a.status='completed';else if(a.start<=CLOCK)a.status='in_service';else if(a.start-35<=CLOCK)a.status='checked_in';else a.status=rnd()<.8?'confirmed':'booked';
        }else a.status=rnd()<(off<=1?.62:.8)?'confirmed':'booked';
        if(a.depositDue&&a.status!=='cancelled'&&a.status!=='no_show'){a.depositPaid=a.status==='booked'?rnd()<.3:true;a.depM='card'}
        else a.depositDue=a.status==='cancelled'||a.status==='no_show'?0:a.depositDue;
        S.appts.push(a);
        t+=a.dur+(rnd()<.35?15:0);
      }
    }
  }
  // joined date from first appt
  for(const c of S.clients){const f=S.appts.filter(a=>a.clientId===c.id).map(a=>a.date).sort()[0];c.joined=f?(f>addD(TODAY,-30)?addD(f,-Math.floor(rnd()*3)):addD(f,-Math.floor(rnd()*400)-5)):addD(TODAY,-300)}
  
  /* opening balances */
  post(addD(TODAY,-60),'Opening balances',[{a:'1000',dr:185000},{a:'1010',dr:6500},{a:'1200',dr:52000},{a:'3000',cr:243500}],'opening','OB');
  /* deposits + invoices */
  const retail=S.stock.filter(s=>s.type==='retail');
  const sorted=[...S.appts].sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
  for(const a of sorted){
    if(a.depositPaid&&a.depositDue){const dd=addD(a.date,-3);post(dd>TODAY?TODAY:dd,`Deposit – ${clientOf(a.clientId).name} (${a.id})`,[{a:'1000',dr:a.depositDue,m:'card'},{a:'2200',cr:a.depositDue}],'deposit',a.id,a.branch)}
    if(a.status!=='paid')continue;
    const lines=apptLines(a).map(s=>({kind:'svc',id:s.id,name:s.name,qty:1,price:priceFor(s,a.branch),cat:s.cat}));
    if(rnd()<.18){const r=pick(rnd,retail);lines.push({kind:'retail',id:r.id,name:r.name,qty:1,price:r.price,cat:'retail'})}
    const t={apptId:a.id,clientId:a.clientId,branch:a.branch,staffId:a.staffId,assistId:a.assistId,assistPct:a.assistPct,lines,discPct:rnd()<.08?10:0,pays:[],tip:rnd()<.28?pick(rnd,[20,30,40,50]):0,dep:a.depositPaid?a.depositDue:0};
    const tt=ticketTotals(t);t.dep=tt.dep;
    let owe=r2(tt.total-tt.dep+t.tip);
    const m=wpick(rnd,['card','cash','eft'],x=>({card:55,cash:20,eft:25}[x]));
    if(owe>0){
      if(rnd()<.004&&a.date<addD(TODAY,-3)){t.pays=[{m:'card',amt:r2(owe*.5)}]}
      else if(rnd()<.08&&owe>200){const half=Math.round(owe/2);t.pays=[{m:'cash',amt:half},{m:'card',amt:r2(owe-half)}]}
      else t.pays=[{m,amt:owe}];
    }
    const inv=createInvoice(t,{date:a.date,time:a.start+a.dur,noStock:true});a.invId=inv.id;
  }
  {const V=sum(S.stock,it=>sum(Object.values(it.qty))*it.cost),B=balance('1200'),gap=r2(V-B);if(gap>0){const net=r2(gap/3);[-40,-27,-13].forEach((o,i)=>{const n=i===2?r2(gap-net*2):net,vat=r2(n*.15);post(addD(TODAY,o),'Stock replenishment – supplier orders',[{a:'1200',dr:n},{a:'1300',dr:vat},{a:'1000',cr:r2(n+vat),m:'eft'}],'purchase','STK',i%2?'sd':'rb')})}}
  /* purchases, expenses, bills */
  const ym=monthOf(TODAY), pm=addM(ym,-1);
  [[pm,'rb',28000,'Rosebank rent – Cradock Ave Holdings'],[pm,'sd',32000,'Sandton rent – Maude Street Properties'],[ym,'rb',28000,'Rosebank rent – Cradock Ave Holdings'],[ym,'sd',32000,'Sandton rent – Maude Street Properties']].forEach(([m,b,amt,p])=>{
    const d=m+'-01'; if(d<=TODAY)addExpense({date:d,payee:p,acct:'6000',amt,vat:true,pay:'bank',branch:b})});
  [[pm,5],[ym,5]].forEach(([m,dd])=>{const d=m+'-'+pad(dd);if(d<=TODAY){addExpense({date:d,payee:'City Power & Water',acct:'6100',amt:5420+Math.round(rnd()*900),vat:true,pay:'bank',branch:'rb'});addExpense({date:d,payee:'Sandton Utilities',acct:'6100',amt:4180+Math.round(rnd()*700),vat:true,pay:'bank',branch:'sd'})}});
  [[pm,10],[ym,10]].forEach(([m,dd])=>{const d=m+'-'+pad(dd);if(d<=TODAY)addExpense({date:d,payee:'Instagram & Meta Ads',acct:'6200',amt:2500,vat:false,pay:'bank'})});
  addExpense({date:addD(TODAY,-17),payee:'SecureLock Armed Response',acct:'6500',amt:1150,vat:true,pay:'bank',branch:'rb'});
  addExpense({date:addD(TODAY,-12),payee:'Chair hydraulic repair',acct:'6600',amt:860,vat:true,pay:'cash',branch:'rb'});
  addExpense({date:addD(TODAY,-4),payee:'Cleaning supplies',acct:'6400',amt:395,vat:true,pay:'cash',branch:'sd'});
  const b1=addExpense({date:addD(TODAY,-24),payee:'Salon Pro Wholesale',acct:'6400',amt:6840,vat:true,pay:'unpaid',ref:'SP-88213',due:addD(TODAY,6),branch:'rb',note:'Colour & developer'});
  const b2=addExpense({date:addD(TODAY,-35),payee:'Beauty Depot SA',acct:'6400',amt:3210,vat:true,pay:'unpaid',ref:'BD-40771',due:addD(TODAY,-4),branch:'sd',note:'Nail supplies'});
  const b3=addExpense({date:addD(TODAY,-40),payee:'LashLab Distribution',acct:'6400',amt:2260,vat:true,pay:'unpaid',ref:'LL-1190',due:addD(TODAY,-10),branch:'rb',note:'Lash supplies'});
  payBill(S.payables.find(p=>p.ref==='LL-1190'),'eft');S.payables.find(p=>p.ref==='LL-1190').paidOn=addD(TODAY,-9);
  S.journals.filter(j=>j.src==='payment').forEach(j=>j.date=addD(TODAY,-9));
  S.pos=[{id:'PO-0001',branch:'rb',supId:'s1',date:addD(TODAY,-30),status:'received',receivedOn:addD(TODAY,-27),lines:[{stockId:'c1',qty:20,cost:48},{stockId:'c2',qty:4,cost:95}],total:1340},
         {id:'PO-0002',branch:'rb',supId:'s1',date:addD(TODAY,-2),status:'sent',lines:[{stockId:'c3',qty:6,cost:210},{stockId:'c1',qty:12,cost:48}],total:1836},
         {id:'PO-0003',branch:'sd',supId:'s2',date:TODAY,status:'draft',lines:[{stockId:'c7',qty:6,cost:150},{stockId:'c8',qty:2,cost:180}],total:1260}];S.seq.PO=3;
  /* last month payroll posted (use real payroll engine) */
  postPayroll(pm);
  const d0=lastDayOf(pm);S.journals.filter(j=>j.src==='payroll'&&j.ref===pm).forEach(j=>j.date=d0);S.payruns[pm].date=d0;
  /* bank statement */
  const from=addD(TODAY,-21), card={}, eftd={}, lines=[];
  for(const j of S.journals){ if(j.date<from)continue;
    for(const l of j.lines){ if(l.a!=='1000')continue;
      if(l.m==='card'&&l.dr>0){(card[j.date]=card[j.date]||{amt:0,ids:[]}).amt+=l.dr;card[j.date].ids.push(j.id)}
      else if(l.m==='eft'&&l.dr>0){(eftd[j.date]=eftd[j.date]||{amt:0,ids:[]}).amt+=l.dr;eftd[j.date].ids.push(j.id)}
      else if(l.dr>0)lines.push({date:j.date,desc:(j.memo||'EFT deposit').slice(0,46),amt:l.dr,type:'eft',ids:[j.id]});
      else if(l.cr>0)lines.push({date:j.date,desc:j.memo.slice(0,46),amt:-l.cr,type:'out',ids:[j.id]});
    }}
  for(const d in card){ if(d>=addD(TODAY,-1))continue; lines.push({date:addD(d,1),desc:'Card settlement – '+shortD(d),amt:r2(card[d].amt*.985),type:'settle',ids:card[d].ids,fee:r2(card[d].amt*.015)})}
  for(const d in eftd){lines.push({date:d,desc:'EFT deposits – '+shortD(d),amt:r2(eftd[d].amt),type:'eft',ids:eftd[d].ids})}
  lines.push({date:addD(TODAY,-3),desc:'Monthly account fee',amt:-185,type:'fee',ids:[]},{date:addD(TODAY,-5),desc:'Interest received',amt:41.2,type:'interest',ids:[]},{date:addD(TODAY,-2),desc:'EFT deposit – ref Z NKOSI',amt:450,type:'unknown',ids:[]});
  S.statements=lines.filter(l=>l.date<=TODAY).sort((a,b)=>a.date.localeCompare(b.date)).map((l,i)=>({id:'BS'+(i+1),...l,rec:l.date<addD(TODAY,-1)&&l.type!=='fee'&&l.type!=='unknown'}));
  for(const l of S.statements){if(l.rec&&l.fee){addExpense({date:l.date,payee:'Card processing fees',acct:'6300',amt:l.fee,vat:false,pay:'bank',note:'Settlement'});l.feePosted=true}}
  /* attendance */
  for(let off=-14;off<=0;off++){const d=addD(TODAY,off);for(const st of S.staff){const h=shiftFor(st,d);if(!h)continue;
    if(off===0){if(h[0]+20>CLOCK)continue;const li=h[0]+Math.floor(rnd()*10)-3;S.attendance.push({id:'AT'+S.attendance.length,staffId:st.id,date:d,in:li,out:null,status:li>h[0]+5?'late':'ok'});continue}
    const li=h[0]+Math.floor(rnd()*22)-6,lo=h[1]+Math.floor(rnd()*30)-10;S.attendance.push({id:'AT'+S.attendance.length,staffId:st.id,date:d,in:li,out:lo,status:li>h[0]+10?'late':'ok',approved:off<-3||rnd()<.5})}}
  /* notes, complaints, tasks, waitlist */
  S.notes=[
   {id:'N1',clientId:S.clients[0].id,date:addD(TODAY,-40),staffId:'st2',kind:'formula',text:'Root: 6.0 + 7.3 (1:1) with 20 vol, 35 min. Gloss 7.1 for 10 min. Great result, wants slightly warmer next time.'},
   {id:'N2',clientId:S.clients[1].id,date:addD(TODAY,-22),staffId:'st1',kind:'consult',text:'Fine, low-density hair. Prefers layered cut with face-framing. Avoid heavy heat.'},
   {id:'N3',clientId:S.clients[4].id,date:addD(TODAY,-18),staffId:'st2',kind:'formula',text:'Patch test done, no reaction after 48h. Cleared for colour. Use 9 vol developer on scalp area.'},
   {id:'N4',clientId:S.clients[7].id,date:addD(TODAY,-9),staffId:'st4',kind:'note',text:'Asked for shorter almond shape. Nitrile gloves only (latex allergy).'},
  ];
  S.complaints=[{id:'CP1',clientId:S.clients[5].id,date:addD(TODAY,-3),text:'Colour came out lighter than the reference photo. Asked for a correction.',status:'open',owner:'st10'},{id:'CP2',clientId:S.clients[12].id,date:addD(TODAY,-16),text:'Waited 25 minutes past booking time. Apology and 10% discount given.',status:'resolved',owner:'st10'}];
  S.tasks=[
   {id:'T1',type:'complaint',clientId:S.clients[5].id,text:'Call Chantel about colour correction and offer a free toner',due:addD(TODAY,0),status:'open',assignee:'st10'},
   {id:'T2',type:'followup',clientId:S.clients[0].id,text:'Check in after balayage (day 7 aftercare)',due:addD(TODAY,1),status:'open',assignee:'st2'},
   {id:'T3',type:'rebook',clientId:S.clients[9].id,text:'No WhatsApp consent on file. Ask to update preferences at next visit',due:addD(TODAY,2),status:'open',assignee:'st11'},
   {id:'T4',type:'followup',clientId:S.clients[22].id,text:'Offer Lash Lift trial (mentioned interest in March)',due:addD(TODAY,4),status:'open',assignee:'st11'},
  ];
  S.waitlist=[
   {id:'W1',clientId:S.clients[2].id,svcId:'sv_full',staffId:'st2',date:addD(TODAY,2),note:'Any time after 14:00',status:'waiting'},
   {id:'W2',clientId:S.clients[10].id,svcId:'sv_gel',staffId:'any',date:addD(TODAY,1),note:'Rosebank, mornings',status:'waiting',branch:'rb'},
   {id:'W3',clientId:S.clients[18].id,svcId:'sv_fac',staffId:'st7',date:addD(TODAY,3),note:'Wedding next month',status:'waiting',branch:'sd'},
  ];
  /* automations + campaigns */
  S.autos=[
   {id:'reminder24',name:'Appointment reminder',trigger:'24 hours before',channel:'whatsapp',on:true,tpl:'Hi {first_name}, this is a reminder of your {service} at {salon} {branch} on {date} at {time}. Reply 1 to confirm or 2 to reschedule.',sent:412,note:'Skips clients who have not opted in to WhatsApp.'},
   {id:'reminder2',name:'Same-day nudge',trigger:'2 hours before',channel:'whatsapp',on:false,tpl:'See you soon, {first_name}! {stylist} is ready for you at {time}.',sent:0,note:'Off by default to avoid message fatigue.'},
   {id:'thanks',name:'Post-visit thank you',trigger:'2 hours after checkout',channel:'whatsapp',on:true,tpl:'Thank you for visiting {salon}, {first_name}. We loved having you in. Tell us how it went and rebook anytime.',sent:366,note:''},
   {id:'review',name:'Review request',trigger:'1 day after, 4+ star visits',channel:'whatsapp',on:true,tpl:'Hi {first_name}, would you share a quick review of your {service}? It helps other clients find us: {review_link}',sent:241,note:'Sent once per client every 90 days.'},
   {id:'birthday',name:'Birthday greeting',trigger:'09:00 on the day',channel:'whatsapp',on:true,tpl:'Happy birthday {first_name}! 🎂 Enjoy R50 off any service at {salon} this month, our gift to you.',sent:28,note:'Needs marketing consent.'},
   {id:'anniv',name:'Client anniversary',trigger:'1 year after first visit',channel:'whatsapp',on:false,tpl:'It has been a year since your first visit, {first_name}. Thank you for trusting us with your hair and beauty.',sent:0,note:''},
   {id:'rebook',name:'Rebooking nudge',trigger:'6 weeks after last visit',channel:'whatsapp',on:true,tpl:'Hi {first_name}, it has been a while! Your usual slot with {stylist} is open this week. Book here or reply YES.',sent:97,note:'Only clients without an upcoming booking.'},
   {id:'noshow',name:'No-show follow-up',trigger:'1 hour after missed visit',channel:'whatsapp',on:true,tpl:'Hi {first_name}, we missed you today. Would you like to reschedule? Please note our 24-hour cancellation policy.',sent:14,note:''},
  ];
  S.campaigns=[
   {id:'CM1',name:'Spring colour refresh',seg:'colour',date:addD(TODAY,-24),reach:12,sent:12,booked:3,revenue:3250,tpl:'Spring is here, {first_name}! Book a Gloss or Balayage this month and receive a free deep conditioning add-on.'},
   {id:'CM2',name:'Win-back: 60+ days',seg:'risk',date:addD(TODAY,-10),reach:5,sent:5,booked:2,revenue:1180,tpl:'We miss you at {salon}, {first_name}. Come back this month for 10% off your next visit.'},
  ];
  S.approvals=[
   {id:'AP1',type:'discount',text:'25% goodwill discount on colour correction for Chantel Botha',by:'Nomsa Zulu',at:Date.now()-3600e3*2,status:'pending',clientId:S.clients[5].id,pct:25},
   {id:'AP2',type:'refund',text:'Refund R320 – Ladies Cut & Style (client unhappy with length)',by:'Nomsa Zulu',at:Date.now()-3600e3*20,status:'pending',amt:320,invId:null},
  ];
  {const iv=S.invoices.filter(i=>i.date<TODAY&&i.lines.some(l=>l.id==='sv_cutl')&&!i.bal).slice(-1)[0];if(iv){const l=iv.lines.find(x=>x.id==='sv_cutl');S.approvals[1].invId=iv.id;S.approvals[1].amt=l.total;S.approvals[1].text=`Refund ${R2(l.total)} on ${iv.no}: Ladies Cut & Style (client unhappy with length)`}}
  S.audit=[
   {ts:Date.now()-3600e3*1,who:'Nomsa Zulu',role:'Reception',action:'Booking created',detail:'Fatima Essop · Gel Overlay · tomorrow 10:30'},
   {ts:Date.now()-3600e3*3,who:'Busisiwe Ndlovu',role:'Salon Manager',action:'Price changed',detail:'Gents Cut R150 → R160'},
   {ts:Date.now()-3600e3*8,who:'Ruth Naidoo',role:'Finance / Accountant',action:'Bank line reconciled',detail:'Card settlement – 9 Nov'},
   {ts:Date.now()-3600e3*26,who:'Kagiso Tau',role:'Stock Controller',action:'Goods received',detail:'PO-0001 · Salon Pro Wholesale'},
   {ts:Date.now()-3600e3*30,who:'Naomi Sithole',role:'Business Owner',action:'Permissions updated',detail:'Reception can no longer view reports'},
  ];
  /* messages (history) */
  const hist=S.appts.filter(a=>a.date>=addD(TODAY,-2)&&a.date<=addD(TODAY,1)&&a.status!=='cancelled');
  for(const a of hist){const c=clientOf(a.clientId);const r=queueMsg({kind:'reminder24',client:c,appt:a,text:fillTpl(S.autos[0].tpl,c,a)});if(r.msg){r.msg.ts=Date.now()-rnd()*3600e3*48}}
  S.msgs.sort((a,b)=>b.ts-a.ts);
  /* packages & memberships */
  S.pkgDefs=[
   {id:'PD001',name:'Blow-dry Bundle (6 for the price of 5)',svcIds:['sv_blow'],sessions:6,price:900,validDays:180,active:true},
   {id:'PD002',name:'Gel Manicure Club (5 visits)',svcIds:['sv_gel'],sessions:5,price:1400,validDays:150,active:true},
   {id:'PD003',name:'Cut & Style Pass (4 visits)',svcIds:['sv_cutl'],sessions:4,price:1150,validDays:120,active:true},
   {id:'PD004',name:'Spa Facial Course (3 sessions)',svcIds:['sv_fac'],sessions:3,price:1400,validDays:90,active:true}];
  S.memDefs=[
   {id:'MD001',name:'Glow Club',fee:399,discPct:10,autoCard:true,active:true},
   {id:'MD002',name:'VIP Plus',fee:799,discPct:20,autoCard:true,active:true},
   {id:'MD003',name:'Corporate Invoice Plan',fee:599,discPct:15,autoCard:false,active:true}];
  S.pkgs=[];S.members=[];S.seq.PK=0;S.seq.MB=0;S.seq.PD=4;S.seq.MD=3;
  {const mk=(ci,defId,daysAgo)=>{const c=S.clients[ci],d=S.pkgDefs.find(x=>x.id===defId),dt=addD(TODAY,-daysAgo);
     createInvoice({key:'s',branch:c.branch||'rb',clientId:c.id,staffId:practitioners(c.branch||'rb')[0].id,lines:[{kind:'pkg',id:d.id,name:d.name,qty:1,price:d.price,cat:'member'}],discPct:0,redeemPts:0,tip:0,dep:0,pays:[{m:'card',amt:d.price}]},{date:dt,noStock:true})};
   mk(3,'PD001',40);mk(7,'PD002',20);mk(12,'PD003',60);mk(15,'PD004',85);mk(21,'PD001',10);
   // some used sessions
   const use=(p,n,ago)=>{for(let k=0;k<n;k++){const c=clientOf(p.clientId),sv=svcOf(p.svcIds[0]);createInvoice({key:'s',branch:c.branch||'rb',clientId:c.id,staffId:practitioners(c.branch||'rb')[0].id,lines:[{kind:'svc',id:sv.id,name:sv.name,qty:1,price:0,credit:p.id,cat:sv.cat}],discPct:0,redeemPts:0,tip:0,dep:0,pays:[]},{date:addD(TODAY,-ago+k*3)})}};
   use(S.pkgs[0],2,30);use(S.pkgs[1],1,12);use(S.pkgs[2],3,40);
   const mm=(ci,defId,daysAgo,pay)=>{const c=S.clients[ci],d=S.memDefs.find(x=>x.id===defId);
     createInvoice({key:'s',branch:c.branch||'rb',clientId:c.id,staffId:practitioners(c.branch||'rb')[0].id,lines:[{kind:'mem',id:d.id,name:d.name+' – first month',qty:1,price:d.fee,cat:'member'}],discPct:0,redeemPts:0,tip:0,dep:0,pays:pay?[{m:'card',amt:d.fee}]:[]},{date:addD(TODAY,-daysAgo),noStock:true})};
   mm(5,'MD001',45,true);mm(9,'MD002',20,true);mm(14,'MD003',70,false);mm(18,'MD001',5,true);
  }
  S.tenants=[
   {id:'t1',name:'Ubuhle Hair & Beauty',plan:'Growth',branches:2,users:12,mrr:1490,status:'active',last:'Today',health:'ok',since:'Nov 2026'},
   {id:'t2',name:'Crown & Co Barbers',plan:'Starter',branches:1,users:5,mrr:590,status:'active',last:'Today',health:'ok',since:'Sep 2026'},
   {id:'t3',name:'Glow Lab Studio',plan:'Growth',branches:3,users:16,mrr:1990,status:'active',last:'Yesterday',health:'warn',since:'Aug 2026'},
   {id:'t4',name:'Naturally Yours Salon',plan:'Starter',branches:1,users:4,mrr:590,status:'trial',last:'2 days ago',health:'ok',since:'Nov 2026'},
   {id:'t5',name:'Kasi Kuts & Colour',plan:'Starter',branches:1,users:3,mrr:590,status:'past_due',last:'9 days ago',health:'bad',since:'Jun 2026'},
  ];
  delete S._seeding;loadBranches();
  // reset live sequence anchors
  return S;
}
