// 2026 closures from Shanghai Stock Exchange annual announcement; future years
// are loaded from the official calendar when published, never guessed.
export const calendarSource='https://www.sse.com.cn/disclosure/dealinstruc/closed/';
const fixed2026=[[1,1,1,3],[2,15,2,23],[4,4,4,6],[5,1,5,5],[6,19,6,21],[9,25,9,27],[10,1,10,7]];
function range(year,m,d,m2,d2){const a=new Date(Date.UTC(year,m-1,d)),z=new Date(Date.UTC(year,m2-1,d2));if(a.getUTCMonth()!==m-1||z.getUTCMonth()!==m2-1||z<a||z-a>16*864e5)return [];const out=[];for(let t=a.getTime();t<=z.getTime();t+=864e5)out.push(new Date(t).toISOString().slice(0,10));return out;}
export function parseCalendar(html,year){const t=String(html).replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,'');const pos=t.indexOf(`${year}年休市安排`);if(pos<0)return null;const relevant=t.slice(pos,pos+10000).split('相关公告')[0];const matches=[...relevant.matchAll(/(\d{1,2})月(\d{1,2})日[（(][^）)]{1,12}[）)]至(\d{1,2})月(\d{1,2})日[（(][^）)]{1,12}[）)]休市/g)];if(matches.length<5)return null;const days=matches.flatMap(m=>range(year,...m.slice(1).map(Number)));return days.length?[...new Set(days)].sort():null;}
export async function getCalendar(day,fetcher){const year=Number(day.slice(0,4));let days=year===2026?fixed2026.flatMap(r=>range(year,...r)):[],verified=year===2026;try{const r=await fetcher(calendarSource);if(r.ok){const current=parseCalendar(await r.text(),year);if(current){days=current;verified=true;}}}catch(e){console.warn('Exchange calendar source unavailable:',e.message);}
  return {year,dates:days,verified,source:calendarSource};}
