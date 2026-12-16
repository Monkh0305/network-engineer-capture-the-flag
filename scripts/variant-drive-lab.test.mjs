import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

// Google Drive lab links per variant (migration 018) and the Packet Tracer download achievement.
// Fresh SQLite DB in a temp directory; never touches network_ctf.db.
// Optional: DRIVE_LAB_TEST_DATABASE_URL=<empty throwaway PostgreSQL database> runs the same flow on PG
// (run from the project root; the PG worker applies supabase/schema.sql).
const originalDirectory=process.cwd();
const directory=mkdtempSync(path.join(tmpdir(),'network-drive-lab-'));
const postgresUrl=process.env.DRIVE_LAB_TEST_DATABASE_URL||'';
process.env.DATABASE_URL=postgresUrl;process.env.SUPABASE_DATABASE_URL='';process.env.FLAG_HASH_PEPPER='test-pepper';
if(!postgresUrl)process.chdir(directory);
const {db,initDatabase}=await import('../server/db.ts');initDatabase();
const {apiRouter}=await import('../server/api.ts');
const {createSession}=await import('../server/auth.ts');

const names=['learner-a','learner-b','admin-c','learner-d','host-e'];
const userIds=[];
const cookies=names.map((name,index)=>{
 const id=Number(db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)').run(`dl-${name}`,`dl-${name}@example.test`,'unused',new Date().toISOString()).lastInsertRowid);
 if(index===2)db.prepare("UPDATE users SET role='admin' WHERE id=?").run(id);
 userIds.push(id);
 return `network_ctf_session=${createSession(id)}`;
});
const [A,B,ADMIN,D,HOST]=[0,1,2,3,4];
const app=express();app.use(express.json(),apiRouter);
const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
async function request(user,route,method='GET',body){
 const response=await fetch(base+route,{method,redirect:'manual',headers:{Cookie:cookies[user],'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 return {status:response.status,data,text,headers:response.headers};
}
const missions=db.prepare("SELECT id FROM missions WHERE status='published' ORDER BY order_index,id LIMIT 3").all().map(row=>Number(row.id));
const [driveMission,mixedMission,plainMission]=missions;
const links={one:'https://drive.google.com/file/d/variant-one/view',two:'https://docs.google.com/uc?export=download&id=variant-two',mixed:'https://drive.google.com/file/d/mixed/view'};
const variantLink=new Map();
const flagFor=(key)=>`FLAG{drive_lab_${key}}`;
const assignedVariant=(user,missionId,roomId=null)=>Number(db.prepare(`SELECT variant_id AS id FROM variant_assignments WHERE user_id=? AND mission_id=? AND ${roomId===null?'room_id IS NULL':'room_id=?'}`)
 .get(...(roomId===null?[userIds[user],missionId]:[userIds[user],missionId,roomId]))?.id);

test('admin driveUrl: strict https Google Drive validation, PUT keeps/clears, learners cannot manage',async()=>{
 const hostile=['http://drive.google.com/file/d/x','https://drive.google.com.evil.example/x','https://evil.example/?u=drive.google.com',
  'https://user@drive.google.com/x','https://drive.google.com:8443/x','javascript:alert(1)','drive.google.com/file/d/x',
  `https://drive.google.com/${'a'.repeat(500)}`,'https://drive.google.com/file d/x','https://sites.google.com/x',123];
 for(const driveUrl of hostile){
  const response=await request(ADMIN,'/api/admin/variants','POST',{missionId:driveMission,name:'Hostile',flag:flagFor('hostile'),driveUrl});
  assert.equal(response.status,400,`accepted ${driveUrl}`);
 }
 for(const [key,driveUrl] of [['one',links.one],['two',links.two]]){
  const created=await request(ADMIN,'/api/admin/variants','POST',{missionId:driveMission,name:`Drive ${key}`,flag:flagFor(key),driveUrl});
  assert.equal(created.status,201,created.text);
  assert.equal(created.data.variant.driveUrl,driveUrl);
  assert.doesNotMatch(created.text,/flag_hash|FLAG\{/);
  variantLink.set(created.data.variant.id,driveUrl);
 }
 const [firstId]=[...variantLink.keys()];
 const kept=await request(ADMIN,`/api/admin/variants/${firstId}`,'PUT',{name:'Drive one'});
 assert.equal(kept.status,200,kept.text);
 assert.equal(kept.data.variant.driveUrl,links.one,'omitted driveUrl keeps the stored link');
 assert.equal((await request(ADMIN,`/api/admin/variants/${firstId}`,'PUT',{name:'Drive one',driveUrl:'https://evil.example/x'})).status,400);
 assert.equal((await request(ADMIN,`/api/admin/variants/${firstId}`,'PUT',{name:'Drive one',driveUrl:null})).data.variant.driveUrl,null);
 assert.equal((await request(ADMIN,`/api/admin/variants/${firstId}`,'PUT',{name:'Drive one',driveUrl:links.one})).data.variant.driveUrl,links.one);
 assert.equal((await request(A,'/api/admin/variants','POST',{missionId:driveMission,name:'x',flag:flagFor('x'),driveUrl:links.one})).status,403);
 assert.equal((await request(A,`/api/admin/variants/${firstId}`)).status,403);
});

test('practice: each learner is redirected to the Drive link of their own variant; the link is not in mission JSON',async()=>{
 for(const user of [A,B]){
  const detail=await request(user,`/api/missions/${driveMission}`);
  assert.equal(detail.status,200);
  assert.equal(detail.data.variant.hasLabFile,true);
  for(const link of Object.values(links))assert.ok(!detail.text.includes(link),'drive link leaked in mission JSON');
  assert.doesNotMatch(detail.text,/pka_drive_url|driveUrl/);
  const lab=await request(user,`/api/download/lab/mission/${driveMission}`);
  assert.equal(lab.status,302);
  assert.equal(lab.headers.get('cache-control'),'no-store');
  assert.equal(lab.headers.get('location'),variantLink.get(assignedVariant(user,driveMission)));
 }
 const logs=db.prepare("SELECT metadata FROM activity_logs WHERE user_id=? AND event_type='PACKET_TRACER_DOWNLOADED'").all(userIds[A]);
 assert.equal(logs.length,1);
 assert.equal(JSON.parse(logs[0].metadata).source,'drive');
 for(const link of Object.values(links))assert.ok(!logs[0].metadata.includes(link),'drive link stored in activity log');
});

test('a variant without its own lab never falls back to the mission lab when other variants have one',async()=>{
 const withLink=await request(ADMIN,'/api/admin/variants','POST',{missionId:mixedMission,name:'Mixed linked',flag:flagFor('mixed_a'),driveUrl:links.mixed});
 const without=await request(ADMIN,'/api/admin/variants','POST',{missionId:mixedMission,name:'Mixed plain',flag:flagFor('mixed_b')});
 assert.equal(without.status,201);
 db.prepare('INSERT INTO variant_assignments(user_id,mission_id,variant_id,room_id,assigned_at) VALUES(?,?,?,NULL,?)').run(userIds[D],mixedMission,without.data.variant.id,new Date().toISOString());
 db.prepare('INSERT INTO variant_assignments(user_id,mission_id,variant_id,room_id,assigned_at) VALUES(?,?,?,NULL,?)').run(userIds[B],mixedMission,withLink.data.variant.id,new Date().toISOString());
 const missing=await request(D,`/api/download/lab/mission/${mixedMission}`);
 assert.equal(missing.status,404);
 assert.equal(missing.data.code,'VARIANT_LAB_MISSING');
 const plainVariant=(await request(D,`/api/missions/${mixedMission}`)).data.variant;
 assert.equal(plainVariant.hasLabFile,false);
 assert.equal(plainVariant.labUnavailable,true);
 assert.equal((await request(B,`/api/missions/${mixedMission}`)).data.variant.labUnavailable,false);
 const linked=await request(B,`/api/download/lab/mission/${mixedMission}`);
 assert.equal(linked.status,302);
 assert.equal(linked.headers.get('location'),links.mixed);
 // Missions without variant labs keep the previous behavior.
 assert.equal((await request(D,`/api/download/lab/mission/${plainMission}`)).status,200);
});

test('room: members get only their own room variant link; practice and room links stay separate; no link in state',async()=>{
 const created=await request(HOST,'/api/competitions/rooms','POST',{missionIds:[driveMission],durationMinutes:10});
 assert.equal(created.status,201,created.text);
 const code=created.data.room.code;const roomId=Number(created.data.room.id);
 for(const user of [A,B])assert.equal((await request(user,`/api/competitions/rooms/${code}/join`,'POST')).status,200);
 assert.equal((await request(HOST,`/api/competitions/rooms/${code}/start`,'POST')).status,200);
 db.prepare("UPDATE competition_rooms SET status='running',started_at=? WHERE id=?").run(new Date(Date.now()-1000).toISOString(),roomId);
 for(const user of [A,B]){
  const lab=await request(user,`/api/competitions/rooms/${code}/missions/${driveMission}/lab`);
  assert.equal(lab.status,302);
  const roomVariant=assignedVariant(user,driveMission,roomId);
  assert.equal(lab.headers.get('location'),variantLink.get(roomVariant));
  // Room assignment avoids the practice variant, so the practice link is not the room link.
  assert.notEqual(roomVariant,assignedVariant(user,driveMission));
  assert.equal((await request(user,`/api/download/lab/mission/${driveMission}`)).headers.get('location'),variantLink.get(assignedVariant(user,driveMission)));
  const state=await request(user,`/api/competitions/rooms/${code}`);
  for(const link of Object.values(links))assert.ok(!state.text.includes(link),'drive link leaked in room state');
 }
 assert.equal((await request(HOST,`/api/competitions/rooms/${code}/missions/${driveMission}/lab`)).status,409);
 assert.equal((await request(D,`/api/competitions/rooms/${code}/missions/${driveMission}/lab`)).status,403);
 const roomLog=db.prepare("SELECT metadata FROM activity_logs WHERE user_id=? AND event_type='PACKET_TRACER_DOWNLOADED' ORDER BY id").all(userIds[A])
  .map(row=>JSON.parse(row.metadata)).find(meta=>meta.roomId===roomId);
 assert.equal(roomLog?.source,'drive');
});

test('packet_tracer_download_count: admin can choose it, counts distinct labs (not clicks) across practice and rooms',async()=>{
 const types=await request(ADMIN,'/api/admin/achievements');
 assert.ok(types.data.conditionTypes.includes('packet_tracer_download_count'));
 assert.equal((await request(ADMIN,'/api/admin/achievements','POST',{name:'Bad type',description:'x',icon:'Terminal',conditionType:'download_total',conditionValue:2})).status,400);
 const custom=await request(ADMIN,'/api/admin/achievements','POST',{name:'Lab Collector',description:'Download 4 different labs',icon:'Terminal',conditionType:'packet_tracer_download_count',conditionValue:4});
 assert.equal(custom.status,201);
 const unlocked=async(user,slug)=>(await request(user,'/api/achievements')).data.achievements.find(item=>item.slug===slug)?.is_unlocked;
 // Seeded example: packet_tracer_pro = 3 distinct labs.
 assert.ok(db.prepare("SELECT id FROM achievements WHERE slug='packet_tracer_pro' AND condition_type='packet_tracer_download_count' AND condition_value=3").get());
 // Learner A downloaded the same mission lab 3+ times above (practice, room, practice): still 1 lab, not awarded.
 const clicks=(user)=>Number(db.prepare("SELECT COUNT(*) AS count FROM activity_logs WHERE user_id=? AND event_type='PACKET_TRACER_DOWNLOADED'").get(userIds[user]).count);
 assert.ok(clicks(A)>=3);
 assert.ok(!(await unlocked(A,'packet_tracer_pro')));
 // Other published missions without variant labs (stub download, 200).
 const extraMissions=db.prepare("SELECT id FROM missions WHERE status='published' AND id NOT IN (?,?,?) ORDER BY order_index,id LIMIT 2").all(driveMission,mixedMission,plainMission).map(row=>Number(row.id));
 assert.equal(extraMissions.length,2);
 assert.equal(clicks(HOST),0);
 // Repeated downloads of the same lab never increase the count.
 for(let index=0;index<5;index++)assert.equal((await request(HOST,`/api/download/lab/mission/${driveMission}`)).status,302);
 assert.equal(clicks(HOST),5);
 assert.ok(!(await unlocked(HOST,'packet_tracer_pro')));
 assert.equal((await request(HOST,`/api/download/lab/mission/${plainMission}`)).status,200);
 for(let index=0;index<3;index++)await request(HOST,`/api/download/lab/mission/${plainMission}`);
 assert.ok(!(await unlocked(HOST,'packet_tracer_pro')));
 // Third different lab awards it.
 assert.equal((await request(HOST,`/api/download/lab/mission/${extraMissions[0]}`)).status,200);
 assert.ok(await unlocked(HOST,'packet_tracer_pro'));
 assert.ok(!(await unlocked(HOST,custom.data.achievement.slug)));
 for(let index=0;index<3;index++)await request(HOST,`/api/download/lab/mission/${extraMissions[0]}`);
 assert.ok(!(await unlocked(HOST,custom.data.achievement.slug)));
 assert.equal((await request(HOST,`/api/download/lab/mission/${extraMissions[1]}`)).status,200);
 assert.ok(await unlocked(HOST,custom.data.achievement.slug));
 // A rejected download (404) does not count.
 const before=clicks(D);
 assert.equal((await request(D,`/api/download/lab/mission/${mixedMission}`)).status,404);
 assert.equal(clicks(D),before);
});

after(async()=>{
 await new Promise(resolve=>server.close(resolve));
 db.close();
 if(!postgresUrl){process.chdir(originalDirectory);await rm(directory,{recursive:true,force:true});}
});
