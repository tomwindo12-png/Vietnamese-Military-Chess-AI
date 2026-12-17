'use strict';
importScripts('engine.js','match.js','bot.js');
self.onmessage=({data})=>{
  try{
    const result=self.KyVuong.search(data,info=>self.postMessage(info));
    self.postMessage({type:'done',...result});
  }catch(error){
    self.postMessage({type:'error',message:error.message||'Chưa tính được nước đi.'});
  }
};
