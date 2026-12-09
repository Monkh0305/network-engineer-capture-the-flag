import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

const originalDirectory=process.cwd();
const directory=mkdtempSync(path.join(tmpdir(),'network-learning-tests-'));
process.env.DATABASE_URL='';process.env.SUPABASE_DATABASE_URL='';
process.chdir(directory);
const {db,initDatabase}=await import('../server/db.ts');initDatabase();
const {apiRouter}=await import('../server/api.ts');
const {createSession}=await import('../server/auth.ts');
const cookies=[0,1,2].map(index=>{
 const result=db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)').run(`course-test-${index}`,`course-${index}@example.test`,'unused',new Date().toISOString());
 if(index===2)db.prepare("UPDATE users SET role='admin' WHERE id=?").run(Number(result.lastInsertRowid));
 return `network_ctf_session=${createSession(Number(result.lastInsertRowid))}`;
});
const app=express();app.use(express.json(),apiRouter);
const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
async function request(user,route,body){const response=await fetch(base+route,{method:body?'PUT':'GET',headers:{Cookie:cookies[user], 'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:response.status,data:await response.json()};}

test('original and extension progress persist without overwriting each other',async()=>{
 for(const id of ['01','04','11','12','17']){
  const result=await request(0,`/api/learning/modules/${id}/progress`,{progressPercent:100});
  assert.equal(result.status,200);assert.equal(result.data.status,'completed');
 }
 const saved=(await request(0,'/api/learning/modules/progress')).data.progress;
 assert.deepEqual(saved.map(row=>row.moduleId),['01','04','11','12','17']);
 assert(saved.every(row=>row.progressPercent===100&&row.completedAt));
});
test('progress remains private and invalid module ids are rejected',async()=>{
 assert.deepEqual((await request(1,'/api/learning/modules/progress')).data.progress,[]);
 for(const id of ['00','18','abc'])assert.equal((await request(0,`/api/learning/modules/${id}/progress`,{progressPercent:100})).status,400);
 assert.equal((await fetch(base+'/api/learning/modules/progress')).status,401);
});
async function uploadLab(user,id,bytes,name='exercise.pkt',type='application/octet-stream'){
 const form=new FormData();form.append('file',new Blob([bytes],{type}),name);
 return fetch(`${base}/api/learning/labs/${id}/file`,{method:'PUT',headers:{Cookie:cookies[user]},body:form});
}
test('lesson files require an admin and downloads return exactly the uploaded bytes',async()=>{
 // Binary transport fixture only; this test does not claim the bytes are a Packet Tracer project.
 const binary=Buffer.from([0,255,2,128,7,61,92,1,5,0,33]);
 assert.equal((await uploadLab(0,'11',binary)).status,403);
 assert.equal((await uploadLab(2,'18',binary)).status,400);
 assert.equal((await uploadLab(2,'11','<?xml version="1.0"?><PACKET_TRACER_ACTIVITY/>')).status,400);
 assert.equal((await uploadLab(2,'11',Buffer.alloc(0))).status,400);
 const upload=await uploadLab(2,'11',binary);assert.equal(upload.status,200);
 const saved=await upload.json();assert.equal(saved.lab.moduleId,'11');assert.equal(saved.lab.filename,'exercise.pkt');
 const download=await fetch(base+saved.lab.downloadUrl,{headers:{Cookie:cookies[0]}});assert.equal(download.status,200);
 assert.match(download.headers.get('content-disposition'),/attachment.*exercise\.pkt/);
 assert.deepEqual(Buffer.from(await download.arrayBuffer()),binary);
 const listed=(await request(0,'/api/learning/labs')).data.labs;assert.equal(listed.length,1);assert.equal(listed[0].moduleId,'11');
 assert.equal((await fetch(base+saved.lab.downloadUrl)).status,401);
 assert.equal((await fetch(base+'/api/learning/labs/10/download',{headers:{Cookie:cookies[0]}})).status,404);
 const changed=Buffer.from([255,0,55,12,189,33]);assert.equal((await uploadLab(2,'11',changed,'replacement.pka')).status,200);
 const replacement=await fetch(base+saved.lab.downloadUrl,{headers:{Cookie:cookies[0]}});assert.deepEqual(Buffer.from(await replacement.arrayBuffer()),changed);
 assert.equal(db.prepare('SELECT COUNT(*) AS count FROM learning_module_labs').get().count,1);
});
after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();process.chdir(originalDirectory);assert(directory.startsWith(path.join(tmpdir(),'network-learning-tests-')));await rm(directory,{recursive:true,force:true,maxRetries:10,retryDelay:100});});
