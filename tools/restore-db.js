#!/usr/bin/env node
'use strict';
/* Restore the whole database from a backup file. Stop the server first.
   node tools/restore-db.js <backup-file.db> [--to path/to/beautybusiness.db]
   It verifies the backup first (checksum, SQLite integrity, every ledger, every audit chain) and refuses a bad one.
   The current database is kept next to it as *.before-restore-<time>, never overwritten. */
const fs=require('node:fs'),path=require('node:path');
const B=require('../server/backup');
const a=process.argv.slice(2),src=a.find(x=>!x.startsWith('--')),ti=a.indexOf('--to');
const dest=path.resolve(ti>=0?a[ti+1]:(process.env.BB_DB||path.join(__dirname,'..','server','data','beautybusiness.db')));
if(!src){console.error('Usage: node tools/restore-db.js <backup-file.db> [--to <database file>]');process.exit(2)}
if(/\.pgdump$/.test(src)){   // PostgreSQL backup
  const url=process.env.DATABASE_URL;if(!url){console.error('Set DATABASE_URL to the PostgreSQL database to restore into.');process.exit(2)}
  const {connect}=require('../server/pgsync'),live=connect(url);const file=path.resolve(src);
  const rep=B.verifyFile(file,live);
  for(const t of rep.tenants)console.log(`  ${t.name}: ledger ${t.ledgerErrors?t.ledgerErrors+' problems':'balanced'}, audit trail ${t.auditOk?'intact ('+t.auditRows+' entries)':'BROKEN'}`);
  if(rep.note)console.log('  note: '+rep.note);
  if(!rep.ok){console.error('\nRefusing to restore. Problems found:\n - '+rep.problems.join('\n - '));process.exit(1)}
  const keep=path.join(path.dirname(file),'before-restore-'+new Date().toISOString().replace(/[:.]/g,'-')+'.pgdump');
  B.pgTool('pg_dump',['--format=custom','--no-owner','--file',keep,...B.dumpSchemaArgs(live)],B.pgEnv(url));console.log('Current database kept as '+keep);
  live.close();
  const ra=B.restoreArgs(file,B.pgEnv(url));try{B.pgTool('pg_restore',['--clean','--if-exists',...ra.args,'--dbname',new URL(url).pathname.slice(1),file],B.pgEnv(url))}finally{ra.cleanup()}
  console.log('\nRestored. Start the server again and check the audit log (Settings).');process.exit(0)
}
const rep=B.verifyFile(path.resolve(src));
for(const t of rep.tenants)console.log(`  ${t.name}: ledger ${t.ledgerErrors?t.ledgerErrors+' problems':'balanced'}, audit trail ${t.auditOk?'intact ('+t.auditRows+' entries)':'BROKEN'}`);
if(!rep.ok){console.error('\nRefusing to restore. Problems found:\n - '+rep.problems.join('\n - '));process.exit(1)}
fs.mkdirSync(path.dirname(dest),{recursive:true});
if(fs.existsSync(dest)){const keep=dest+'.before-restore-'+new Date().toISOString().replace(/[:.]/g,'-');fs.renameSync(dest,keep);console.log('Current database kept as '+keep)}
for(const x of ['-wal','-shm'])try{fs.unlinkSync(dest+x)}catch{}
fs.copyFileSync(path.resolve(src),dest);
console.log('\nRestored '+dest+'. Start the server again and check the audit log (Settings).');
