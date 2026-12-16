import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

// Fresh SQLite DB in a temp directory; never touches network_ctf.db.
// Optional: VARIANTS_TEST_DATABASE_URL=<empty throwaway PostgreSQL database> runs the same flow on PG
// (run from the project root; the PG worker applies supabase/schema.sql).
const originalDirectory=process.cwd();
const directory=mkdtempSync(path.join(tmpdir(),'network-variants-flow-'));
const postgresUrl=process.env.VARIANTS_TEST_DATABASE_URL||'';
process.env.DATABASE_URL=postgresUrl;process.env.SUPABASE_DATABASE_URL='';process.env.FLAG_HASH_PEPPER='test-pepper';
if(!postgresUrl)process.chdir(directory);
const {db,initDatabase}=await import('../server/db.ts');initDatabase();
const {apiRouter}=await import('../server/api.ts');
const {createSession}=await import('../server/auth.ts');
const {resetRateLimits}=await import('../server/rate-limit.ts');

// HOST only manages competition rooms; hosts never compete (api-contract 7).
const names=['learner-a','learner-b','admin-c','learner-d','host-e'];
const cookies=names.map((name,index)=>{
 const id=Number(db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)').run(`vf-${name}`,`vf-${name}@example.test`,'unused',new Date().toISOString()).lastInsertRowid);
 if(index===2)db.prepare("UPDATE users SET role='admin' WHERE id=?").run(id);
 return `network_ctf_session=${createSession(id)}`;
});
const [A,B,ADMIN,D,HOST]=[0,1,2,3,4];
const app=express();app.use(express.json(),apiRouter);
const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
async function request(user,route,method='GET',body){
 const response=await fetch(base+route,{method,headers:{Cookie:cookies[user],'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 return {status:response.status,data,text};
}
const missions=db.prepare("SELECT id,target_flag FROM missions WHERE status='published' ORDER BY order_index LIMIT 2").all();
const variantMission=missions[0];const legacyMission=missions[1];
const flags={one:'FLAG{variant_one_test}',two:'FLAG{variant_two_test}'};
const variantFlag={};
async function answerAll(user,missionId){
 for(const question of db.prepare('SELECT id,correct_answer FROM questions WHERE mission_id=?').all(missionId)){
  assert.equal((await request(user,`/api/missions/${missionId}/answer`,'POST',{questionId:question.id,selectedAnswer:question.correct_answer})).status,200);
 }
}
function noSecrets(text){
 assert.doesNotMatch(text,/flag_hash|target_flag|submitted_flag_hash|correct_?answer/i);
 for(const value of [...Object.values(flags),variantMission.target_flag,legacyMission.target_flag])assert(!text.toLowerCase().includes(String(value).toLowerCase()),'flag value leaked');
}

test('admin creates variants with hashed flags, rejects duplicates and never returns hashes',async()=>{
 for(const [key,flag] of Object.entries(flags)){
  const created=await request(ADMIN,'/api/admin/variants','POST',{missionId:variantMission.id,name:`Variant ${key}`,scenarioText:`Scenario ${key}`,topology:{nodes:[]},checklists:['check'],flag});
  assert.equal(created.status,201,created.text);
  assert.equal(created.data.variant.hasFlag,true);
  noSecrets(created.text);
  variantFlag[created.data.variant.id]=flag;
 }
 const stored=db.prepare('SELECT flag_hash FROM variants WHERE mission_id=?').all(variantMission.id);
 assert(stored.every(row=>/^[0-9a-f]{64}$/.test(row.flag_hash)));
 assert.equal((await request(ADMIN,'/api/admin/variants','POST',{missionId:variantMission.id,name:'Dup',flag:'flag{VARIANT_ONE_TEST}'})).status,409);
 assert.equal((await request(ADMIN,'/api/admin/variants','POST',{missionId:variantMission.id,name:'Legacy',flag:variantMission.target_flag})).status,409);
 assert.equal((await request(A,'/api/admin/variants')).status,403);
 const list=await request(ADMIN,`/api/admin/variants?missionId=${variantMission.id}`);
 assert.equal(list.status,200);assert.equal(list.data.variants.length,2);noSecrets(list.text);
});

test('practice assignment is stable and missions never expose target_flag',async()=>{
 const [first,second]=await Promise.all([request(A,`/api/missions/${variantMission.id}`),request(A,`/api/missions/${variantMission.id}`)]);
 assert.equal(first.status,200);
 assert.ok(first.data.variant);assert.equal(first.data.variant.id,second.data.variant.id);
 assert.equal((await request(A,`/api/missions/${variantMission.id}`)).data.variant.id,first.data.variant.id);
 assert.equal(db.prepare('SELECT COUNT(*) AS count FROM variant_assignments WHERE mission_id=? AND room_id IS NULL').get(variantMission.id).count,1);
 noSecrets(first.text);
 const legacy=await request(A,`/api/missions/${legacyMission.id}`);
 assert.equal(legacy.data.variant,null);
});

test('practice complete: incorrect, other_variant and legacy flag rejected; own variant accepted without echoing the flag',async()=>{
 resetRateLimits();
 await answerAll(A,variantMission.id);
 const own=db.prepare('SELECT variant_id FROM variant_assignments WHERE user_id=(SELECT id FROM users WHERE username=?) AND mission_id=? AND room_id IS NULL').get('vf-learner-a',variantMission.id).variant_id;
 const other=Object.keys(variantFlag).map(Number).find(id=>id!==Number(own));
 const route=`/api/missions/${variantMission.id}/complete`;
 assert.equal((await request(A,route,'POST',{submittedFlag:'not-a-flag'})).status,400); // malformed: not logged
 assert.equal((await request(A,route,'POST',{submittedFlag:'FLAG{nope}'})).status,400);
 assert.equal((await request(A,route,'POST',{submittedFlag:variantFlag[other]})).status,400);
 assert.equal((await request(A,route,'POST',{submittedFlag:variantMission.target_flag})).status,400);
 const ok=await request(A,route,'POST',{submittedFlag:`  ${variantFlag[own].toUpperCase()} `});
 assert.equal(ok.status,200,ok.text);assert.equal(ok.data.success,true);assert.equal('flag' in ok.data,false);noSecrets(ok.text);
 const results=db.prepare('SELECT result FROM flags WHERE mission_id=? AND room_id IS NULL ORDER BY id').all(variantMission.id).map(row=>row.result);
 assert.deepEqual(results,['incorrect','other_variant','incorrect','correct']);
 const list=await request(A,'/api/missions');noSecrets(list.text);
 const detail=await request(A,`/api/missions/${variantMission.id}`);assert.equal(detail.data.mission.status,'completed');noSecrets(detail.text);
});

test('missions without variants keep the legacy flag check and log submissions',async()=>{
 resetRateLimits();
 await answerAll(D,legacyMission.id);
 const route=`/api/missions/${legacyMission.id}/complete`;
 assert.equal((await request(D,route,'POST',{submittedFlag:'FLAG{wrong}'})).status,400);
 const ok=await request(D,route,'POST',{submittedFlag:legacyMission.target_flag});
 assert.equal(ok.status,200);noSecrets(ok.text);
 const rows=db.prepare('SELECT result,variant_id FROM flags WHERE mission_id=? ORDER BY id').all(legacyMission.id);
 assert.deepEqual(rows.map(row=>row.result),['incorrect','correct']);assert(rows.every(row=>row.variant_id===null));
});

test('flag submissions are rate limited per user',async()=>{
 resetRateLimits();
 const route=`/api/missions/${legacyMission.id}/complete`;
 const statuses=[];
 for(let index=0;index<11;index+=1)statuses.push((await request(D,route,'POST',{submittedFlag:'FLAG{guess}'})).status);
 assert.equal(statuses.filter(status=>status===429).length,1);
 assert.equal(statuses[10],429);
 resetRateLimits();
});

test('competition rooms require at least 2 active variants per mission',async()=>{
 const refused=await request(A,'/api/competitions/rooms','POST',{missionIds:[legacyMission.id],durationMinutes:10});
 assert.equal(refused.status,409);assert.equal(refused.data.code,'INSUFFICIENT_VARIANTS');assert.deepEqual(refused.data.missionIds,[legacyMission.id]);
 const listed=await request(A,'/api/competitions/missions');
 assert.equal(listed.data.missions.find(mission=>mission.id===variantMission.id).activeVariantCount,2);
});

test('competition: own variant scores, legacy flag is incorrect, any other variant flag (even own practice) disqualifies, admin can revoke',async()=>{
 resetRateLimits();
 const created=await request(HOST,'/api/competitions/rooms','POST',{missionIds:[variantMission.id],durationMinutes:10});
 assert.equal(created.status,201,created.text);const code=created.data.room.code;const roomId=created.data.room.id;
 for(const user of [A,B,D])assert.equal((await request(user,`/api/competitions/rooms/${code}/join`,'POST')).status,200);
 db.prepare("UPDATE competition_rooms SET status='running',started_at=? WHERE code=?").run(new Date(Date.now()-1000).toISOString(),code);
 const practiceA=Number(db.prepare('SELECT variant_id FROM variant_assignments WHERE user_id=(SELECT id FROM users WHERE username=?) AND mission_id=? AND room_id IS NULL').get('vf-learner-a',variantMission.id).variant_id);
 const variantA=await request(A,`/api/competitions/rooms/${code}/missions/${variantMission.id}/variant`);
 assert.equal(variantA.status,200);noSecrets(variantA.text);
 assert.notEqual(variantA.data.variant.id,practiceA,'room variant must avoid the practice variant');
 assert.equal((await request(A,`/api/competitions/rooms/${code}/missions/${variantMission.id}/variant`)).data.variant.id,variantA.data.variant.id);
 const variantB=await request(B,`/api/competitions/rooms/${code}/missions/${variantMission.id}/variant`);
 const otherForB=Object.keys(variantFlag).map(Number).find(id=>id!==variantB.data.variant.id);
 const flagRoute=`/api/competitions/rooms/${code}/flag`;
 const legacy=await request(A,flagRoute,'POST',{missionId:variantMission.id,flag:variantMission.target_flag});
 assert.equal(legacy.status,200);assert.equal(legacy.data.success,false);
 const own=await request(A,flagRoute,'POST',{missionId:variantMission.id,flag:variantFlag[variantA.data.variant.id]});
 assert.equal(own.status,200);assert.equal(own.data.success,true);
 const cheat=await request(B,flagRoute,'POST',{missionId:variantMission.id,flag:variantFlag[otherForB]});
 assert.equal(cheat.status,403);assert.equal(cheat.data.error,'COMPETITION_DISQUALIFIED');
 const again=await request(B,flagRoute,'POST',{missionId:variantMission.id,flag:variantFlag[variantB.data.variant.id]});
 assert.equal(again.status,403);assert.equal(again.data.error,'COMPETITION_DISQUALIFIED');
 assert.equal(Number(db.prepare('SELECT COUNT(*) AS count FROM competition_disqualifications WHERE room_id=?').get(roomId).count),1);
 const state=await request(HOST,`/api/competitions/rooms/${code}`); // live member statuses are host-only
 assert.equal(state.data.members.find(member=>member.username==='vf-learner-b').status,'disqualified');
 assert.equal(state.data.members.find(member=>member.username==='vf-learner-a').status,'finished');
 const dq=await request(ADMIN,`/api/admin/variants/disqualifications?roomId=${roomId}`);
 assert.equal(dq.status,200);assert.equal(dq.data.disqualifications.length,1);
 const roomResults=db.prepare('SELECT result FROM flags WHERE room_id=? ORDER BY id').all(roomId).map(row=>row.result);
 assert.deepEqual(roomResults.slice(-3),['incorrect','correct','other_variant']);
 const history=await request(ADMIN,`/api/admin/variants/submissions?roomId=${roomId}&pageSize=500`);
 assert.equal(history.status,200);assert.equal(history.data.pageSize,200);assert.equal(history.data.total,roomResults.length);noSecrets(history.text);
 assert.equal((await request(ADMIN,'/api/admin/variants/submissions?result=other_variant')).data.total,2);
 assert.equal((await request(B,`/api/admin/variants/disqualifications/${dq.data.disqualifications[0].id}`,'DELETE')).status,403);
 const revoked=await request(ADMIN,`/api/admin/variants/disqualifications/${dq.data.disqualifications[0].id}`,'DELETE');
 assert.equal(revoked.status,200);assert.equal(revoked.data.memberStatus,'active');
 const afterRevoke=await request(B,flagRoute,'POST',{missionId:variantMission.id,flag:variantFlag[variantB.data.variant.id]});
 assert.equal(afterRevoke.status,200,afterRevoke.text);assert.equal(afterRevoke.data.success,true);
 assert.equal((await request(ADMIN,`/api/admin/variants/${variantA.data.variant.id}`,'DELETE')).status,409);
 // PM rule: a flag from the user's own earlier (practice) variant is still cheating in a room.
 const practiceD=await request(D,`/api/missions/${variantMission.id}`);assert.equal(practiceD.status,200,practiceD.text);
 const roomD=await request(D,`/api/competitions/rooms/${code}/missions/${variantMission.id}/variant`);
 assert.notEqual(roomD.data.variant.id,practiceD.data.variant.id);
 const heldCheat=await request(D,flagRoute,'POST',{missionId:variantMission.id,flag:variantFlag[practiceD.data.variant.id]});
 assert.equal(heldCheat.status,403,heldCheat.text);assert.equal(heldCheat.data.error,'COMPETITION_DISQUALIFIED');
});

test('revoking the last active member reopens an all_finished room only while time remains',async()=>{
 resetRateLimits();
 const addUser=(name)=>{
  const id=Number(db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)').run(`vf-${name}`,`vf-${name}@example.test`,'unused',new Date().toISOString()).lastInsertRowid);
  cookies.push(`network_ctf_session=${createSession(id)}`);return cookies.length-1;
 };
 async function soloDisqualified(user){
  const created=await request(HOST,'/api/competitions/rooms','POST',{missionIds:[variantMission.id],durationMinutes:10});
  assert.equal(created.status,201,created.text);const code=created.data.room.code;const roomId=created.data.room.id;
  assert.equal((await request(user,`/api/competitions/rooms/${code}/join`,'POST')).status,200);
  db.prepare("UPDATE competition_rooms SET status='running',started_at=? WHERE id=?").run(new Date(Date.now()-1000).toISOString(),roomId);
  const mine=(await request(user,`/api/competitions/rooms/${code}/missions/${variantMission.id}/variant`)).data.variant.id;
  const other=Object.keys(variantFlag).map(Number).find(id=>id!==mine);
  const cheat=await request(user,`/api/competitions/rooms/${code}/flag`,'POST',{missionId:variantMission.id,flag:variantFlag[other]});
  assert.equal(cheat.status,403);
  const room=db.prepare('SELECT status,end_reason FROM competition_rooms WHERE id=?').get(roomId);
  assert.deepEqual([room.status,room.end_reason],['finished','all_finished']);
  const dq=db.prepare('SELECT id FROM competition_disqualifications WHERE room_id=?').get(roomId);
  return {code,roomId,mine,dqId:Number(dq.id)};
 }
 const solo=addUser('solo-e');
 const open=await soloDisqualified(solo);
 const revoked=await request(ADMIN,`/api/admin/variants/disqualifications/${open.dqId}`,'DELETE');
 assert.equal(revoked.status,200);assert.equal(revoked.data.roomReopened,true);assert.equal(revoked.data.memberStatus,'active');
 assert.equal(db.prepare('SELECT status FROM competition_rooms WHERE id=?').get(open.roomId).status,'running');
 const solved=await request(solo,`/api/competitions/rooms/${open.code}/flag`,'POST',{missionId:variantMission.id,flag:variantFlag[open.mine]});
 assert.equal(solved.status,200,solved.text);assert.equal(solved.data.success,true);
 const late=addUser('solo-f');
 const expired=await soloDisqualified(late);
 db.prepare('UPDATE competition_rooms SET started_at=? WHERE id=?').run(new Date(Date.now()-11*60*1000).toISOString(),expired.roomId);
 const notReopened=await request(ADMIN,`/api/admin/variants/disqualifications/${expired.dqId}`,'DELETE');
 assert.equal(notReopened.status,200);assert.equal(notReopened.data.roomReopened,false);
 assert.equal(db.prepare('SELECT status FROM competition_rooms WHERE id=?').get(expired.roomId).status,'finished');
});

test('production without FLAG_HASH_PEPPER refuses to create or verify variant flags (503)',async()=>{
 const saved={pepper:process.env.FLAG_HASH_PEPPER,nodeEnv:process.env.NODE_ENV};
 delete process.env.FLAG_HASH_PEPPER;process.env.NODE_ENV='production';
 try{
  const created=await request(ADMIN,'/api/admin/variants','POST',{missionId:variantMission.id,name:'No pepper',flag:'FLAG{no_pepper_test}'});
  assert.equal(created.status,503);assert.doesNotMatch(created.text,/PEPPER/);
  resetRateLimits();
  const complete=await request(A,`/api/missions/${variantMission.id}/complete`,'POST',{submittedFlag:'FLAG{anything}'});
  assert.equal(complete.status,503);assert.doesNotMatch(complete.text,/PEPPER/);
 }finally{
  process.env.FLAG_HASH_PEPPER=saved.pepper;
  if(saved.nodeEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=saved.nodeEnv;
 }
});

after(async()=>{await new Promise(r=>server.close(r));db.close();process.chdir(originalDirectory);await rm(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100});});
