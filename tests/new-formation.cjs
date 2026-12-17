'use strict';
// A three-action win under the current rules. The ship breaks the HQ at f5,
// the infantry removes the gun at d5, and the jet can take the commander.
const layout={
  rN:[2,4],rJ:[2,4,'rN'],rI:[2,4,'rN'],rC:[6,0],
  bC:[5,4,'bH'],bH:[5,4],bG:[3,4],bI:[9,9]
};
const pieces=Object.entries(layout).map(([id,[x,y,parentId=null]])=>({
  id,team:id[0]==='r'?'red':'blue',type:id[1],x,y,hero:false,parentId
}));
const triple={id:'triple',turn:'red',pending:null,pieces,goal:'win1',minActions:3};
module.exports={triple};
