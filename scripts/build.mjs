import {cp,readFile,rm,writeFile} from 'node:fs/promises';
const front=new URL('../web/',import.meta.url),out=new URL('../dist/',import.meta.url),data=new URL('../data/',import.meta.url);
const market=JSON.parse(await readFile(new URL('market.json',data),'utf8')),ipo=JSON.parse(await readFile(new URL('ipo.json',data),'utf8')),report=JSON.parse(await readFile(new URL('update.json',data),'utf8'));
if(!market.snapshot?.overview?.complete||market.snapshot.overview.industryCount!==31||!market.snapshot.macro?.snapshot||!ipo.snapshot?.stocks.length||market.dailyCheck?.checkedAt!==report.checkedAt||ipo.dailyCheck?.checkedAt!==report.checkedAt)throw Error('数据快照不一致，停止发布。');
await rm(out,{force:true,recursive:true});await cp(front,out,{recursive:true});
for(const [file,marker,obj] of [['index.html','closing-snapshot',market],['ipo/index.html','ipo-snapshot',ipo]]){
 const html=await readFile(new URL(file,front),'utf8'),key='<!-- '+marker+' -->';if(!html.includes(key))throw Error('缺少入口 '+marker);const json=JSON.stringify(obj).replaceAll('<','\\u003c');await writeFile(new URL(file,out),html.replace(key,()=>'<script id="'+marker+'" type="application/json">'+json+'</script>'));
}
for(const [file,obj] of [['market.json',market],['ipo.json',ipo],['update.json',report],['macro.json',market.snapshot.macro],['overview.json',{snapshot:market.snapshot.overview,status:market.overviewStatus,checkedFor:market.checkedFor}]])await writeFile(new URL(file,out),JSON.stringify(obj)+'\n');
await writeFile(new URL('.nojekyll',out),'');console.log('GitHub Pages 构建成功：收盘日期 '+market.snapshot.date+'，宏观检查 '+report.checkedFor+'，新股 '+ipo.snapshot.checkedFor);
