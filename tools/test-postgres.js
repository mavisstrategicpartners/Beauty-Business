#!/usr/bin/env node
'use strict';
/* Run the whole server test suite against a real PostgreSQL database (each test gets its own throw-away schema).
     Windows PowerShell:  $env:BB_TEST_PG="postgres://user:pass@localhost:5432/dbname"; npm run test:postgres
   Use a scratch database, never the live one. */
const cp=require('node:child_process'),path=require('node:path');
const url=process.env.BB_TEST_PG||process.argv[2];
if(!url){console.error('Set BB_TEST_PG to a scratch PostgreSQL database address first.');process.exit(2)}
const files=require('../package.json').scripts.test.replace(/^node --test /,'').split(/\s+/);
const r=cp.spawnSync(process.execPath,['--test',...files],{stdio:'inherit',cwd:path.join(__dirname,'..'),env:{...process.env,BB_TEST_PG:url}});
process.exit(r.status===null?1:r.status);
