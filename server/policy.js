'use strict';
/* Role policy enforced on the SERVER (the browser's own checks are only for convenience). */
const ROLES=['owner','manager','reception','stylist','finance','stock','admin'];
const ARR_KEYS=['appts','invoices','journals','expenses','payables','pos','stockLog','leaves','attendance','msgs','tasks','notes','complaints','waitlist','approvals','campaigns','statements','integrations','services','suppliers','stock','staff','clients','autos','pkgs','members','pkgDefs','memDefs'];
const OBJ_KEYS=['seq','settings','branchesCfg','perms','payruns','drafts'];
// keys a role may NOT read at all (they receive empty defaults)
const NO_READ={
  stylist:['journals','payruns','expenses','payables','statements','pos','campaigns','autos','integrations','stockLog'],
  reception:['journals','payruns','expenses','payables','statements','pos','integrations'],
  stock:['journals','payruns','payables','statements','campaigns','autos','invoices','appts','msgs','clients','pkgs','members'],
  manager:['payruns','statements'],
  finance:[], owner:[], admin:ARR_KEYS.concat(OBJ_KEYS),
};
// keys a role may write
const WRITE={
  appts:['owner','manager','reception','stylist'], clients:['owner','manager','reception','stylist'], notes:['owner','manager','reception','stylist'],
  complaints:['owner','manager','reception'], waitlist:['owner','manager','reception'], tasks:['owner','manager','reception','stylist','finance','stock'],
  invoices:['owner','manager','reception','finance'], journals:['owner','manager','reception','finance','stock'], drafts:['owner','manager','reception','finance'],
  pkgs:['owner','manager','reception','finance'], members:['owner','manager','reception','finance'], pkgDefs:['owner','manager'], memDefs:['owner','manager'],
  approvals:['owner','manager','reception','finance'], msgs:['owner','manager','reception'], campaigns:['owner','manager','reception'], autos:['owner','manager'],
  expenses:['owner','finance'], payables:['owner','finance','stock'], statements:['owner','finance'], payruns:['owner','finance'], pos:['owner','manager','stock'],
  stock:['owner','manager','stock','reception','stylist','finance'], stockLog:['owner','manager','stock','reception','finance'], suppliers:['owner','manager','stock'],
  services:['owner','manager'], staff:['owner','manager','finance'], leaves:['owner','manager','stylist','reception'], attendance:['owner','manager','reception','stylist'],
  settings:['owner'], perms:['owner'], branchesCfg:['owner'], integrations:['owner'], seq:['owner','manager','reception','stylist','finance','stock'],
};
// roles allowed to enter a manual journal
const MANUAL_JOURNAL=['owner','finance'];
// roles whose data is limited to their branch
const BRANCH_LOCKED=['reception','stylist'];
module.exports={ROLES,ARR_KEYS,OBJ_KEYS,NO_READ,WRITE,MANUAL_JOURNAL,BRANCH_LOCKED};
