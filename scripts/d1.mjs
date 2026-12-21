import {DatabaseSync} from 'node:sqlite';
// Small in-memory adapter to reuse the verified hosted update/rotation code.
// Durable records are the JSON files in data/, not the temporary SQL database.
export function openState(market,ipo){
  const sql=new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE overview_snapshot (id INTEGER PRIMARY KEY,trade_date TEXT NOT NULL DEFAULT '',payload TEXT,attempted_for TEXT NOT NULL DEFAULT '',attempted_at INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'waiting');
  CREATE TABLE ipo_snapshot (id INTEGER PRIMARY KEY,payload TEXT,attempted_for TEXT NOT NULL DEFAULT '',attempted_at INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'waiting');
  CREATE TABLE macro_snapshot (id INTEGER PRIMARY KEY,payload TEXT,attempted_at INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'seed',checks TEXT);`);
  const ov=market.snapshot.overview,macro=market.snapshot.macro;
  if(ov)sql.prepare('INSERT INTO overview_snapshot (id,trade_date,payload,status) VALUES (1,?,?,?)').run(ov.date,JSON.stringify(ov),market.overviewStatus||'waiting');
  if(ipo?.snapshot)sql.prepare('INSERT INTO ipo_snapshot (id,payload,status) VALUES (1,?,?)').run(JSON.stringify(ipo.snapshot),ipo.status||'waiting');
  if(macro?.snapshot)sql.prepare('INSERT INTO macro_snapshot (id,payload,status,checks) VALUES (1,?,?,?)').run(JSON.stringify(macro.snapshot),macro.status||'seed',JSON.stringify(macro.checks||{}));
  return {prepare(query){const stmt=sql.prepare(query);const wrap=(params=[])=>({bind(...p){return wrap(p)},async first(){return stmt.get(...params)||null;},async run(){const x=stmt.run(...params);return {meta:{changes:Number(x.changes)}};}});return wrap();},close:()=>sql.close()};
}
