'use strict';
// Run sequentially to avoid interference between timed searches.
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const cases=[
  ['duel-time'],['duel-rules'],['thinking'],['search-safety'],
  ['differential','--suite','core'],
  ['differential','--suite','random','--games','4','--plies','40','--seed','42'],
  ['workers']
];
for(const [name,...args] of cases) {
  const child=spawnSync(process.execPath,[path.join(__dirname,name+'.cjs'),...args],{stdio:'inherit'});
  if(child.error)throw child.error;
  if(child.status!==0)process.exit(child.status ?? 1);
}
