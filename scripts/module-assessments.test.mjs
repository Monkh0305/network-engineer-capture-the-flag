import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

// Per-module pre/post-tests with a small fake bank (never the private one).
// Default: fresh SQLite DB in a temp directory. Optional: MODULE_TEST_DATABASE_URL=<empty
// throwaway PostgreSQL database> runs the same checks on PG (run from the project root).
const originalDirectory=process.cwd();
const directory=mkdtempSync(path.join(tmpdir(),'network-module-tests-'));
const postgresUrl=process.env.MODULE_TEST_DATABASE_URL||'';
// The test deletes module '02' assessment data, so only throwaway PG databases are allowed.
if(postgresUrl&&!/test/i.test(new URL(postgresUrl).pathname))throw new Error('MODULE_TEST_DATABASE_URL must point at a throwaway database whose name contains "test"');
process.env.DATABASE_URL=postgresUrl;process.env.SUPABASE_DATABASE_URL='';
if(!postgresUrl)process.chdir(directory);
const {db,initDatabase}=await import('../server/db.ts');initDatabase();
const {apiRouter}=await import('../server/api.ts');
const {createSession}=await import('../server/auth.ts');
const {importAssessmentBank}=await import('./import-assessment-bank.mjs');
const {resetRateLimits}=await import('../server/rate-limit.ts');
// Independent of seed data: on a fresh PG the worker copies assessment content from the
// project's network_ctf.db (which may already hold the real module bank), so start from
// an empty module '02'.
db.prepare("DELETE FROM assessment_results WHERE module_id='02'").run();
db.prepare("DELETE FROM assessment_question_assignments WHERE assessment_id IN (SELECT id FROM assessments WHERE module_id='02')").run();
db.prepare("DELETE FROM assessment_questions WHERE module_id='02'").run();
db.prepare("DELETE FROM assessments WHERE module_id='02'").run();

const suffix=Date.now().toString(36);
const userIds=[];
const cookies=['a','b','admin'].map((name,index)=>{
 const id=Number(db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)').run(`mt-${name}-${suffix}`,`mt-${name}-${suffix}@example.test`,'unused',new Date().toISOString()).lastInsertRowid);
 if(index===2)db.prepare("UPDATE users SET role='admin' WHERE id=?").run(id);
 userIds.push(id);
 return `network_ctf_session=${createSession(id)}`;
});
const [A,B,ADMIN]=[0,1,2];
const app=express();app.use(express.json(),apiRouter);
const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
async function request(user,route,method='GET',body){
 const response=await fetch(base+route,{method,headers:{Cookie:cookies[user],'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 return {status:response.status,data,text};
}
const option=(letter)=>({th:`ตัวเลือก ${letter}`,en:`Option ${letter}`});
const makeQuestion=(phase,n,answer)=>({id:`02-${phase}-${n}`,objective:`Objective ${n}`,difficulty:'easy',
 question:{th:`คำถาม ${phase} ${n}`,en:`Question ${phase} ${n}`},options:{a:option('a'),b:option('b'),c:option('c'),d:option('d')},
 correctAnswer:answer,explanation:{th:`คำอธิบาย ${n}`,en:`Explanation ${n}`}});
const bank={version:3,modules:[{moduleId:'02',pretest:[1,2,3,4,5].map(n=>makeQuestion('pre',n,'b')),posttest:[1,2,3,4,5].map(n=>makeQuestion('post',n,'c'))}]};

test('importer converts old JSON rows, writes bilingual columns and is idempotent',()=>{
 // A row in the earlier JSON format (bank id in category, external_id NULL) must be converted in place.
 const legacyId=Number(db.prepare(`INSERT INTO assessment_questions(category,question,option_a,option_b,option_c,option_d,correct_answer,explanation,module_id)
  VALUES(?,?,?,?,?,?,?,?,?)`).run('02-pre-1','{"th":"x","en":"x"}','{}','{}','{}','{}','A','{}','02').lastInsertRowid);
 const first=importAssessmentBank(db,bank);
 assert.equal(first.questionsInserted,9);assert.equal(first.questionsUpdated,1);
 const converted=db.prepare('SELECT * FROM assessment_questions WHERE id=?').get(legacyId);
 assert.equal(converted.external_id,'02-pre-1');assert.equal(converted.question,'คำถาม pre 1');assert.equal(converted.question_en,'Question pre 1');
 assert.equal(converted.option_b_en,'Option b');assert.equal(converted.explanation_en,'Explanation 1');assert.equal(converted.objective,'Objective 1');
 assert.equal(converted.correct_answer,'B');assert.equal(converted.category,'Module 02');
 const second=importAssessmentBank(db,bank);
 assert.equal(second.questionsInserted,0);assert.equal(second.questionsUpdated,10);
 assert.equal(Number(db.prepare("SELECT COUNT(*) AS count FROM assessment_questions WHERE module_id='02'").get().count),10);
 assert.equal(Number(db.prepare("SELECT COUNT(*) AS count FROM assessment_questions WHERE module_id='02' AND question LIKE '{%'").get().count),0);
 assert.throws(()=>importAssessmentBank(db,{modules:[]}),/version/);
});

test('GET returns LocalizedText in both languages without answers or explanations',async()=>{
 const pre=await request(A,'/api/assessment/modules/02/pretest');
 assert.equal(pre.status,200);assert.equal(pre.data.questions.length,5);
 const first=pre.data.questions[0];
 assert.deepEqual(first.question,{th:'คำถาม pre 1',en:'Question pre 1'});
 assert.deepEqual(first.options.B,{th:'ตัวเลือก b',en:'Option b'});
 assert.equal(first.objective,'Objective 1');
 assert.doesNotMatch(pre.text,/correct|explanation|คำอธิบาย/i);
 const post=await request(A,'/api/assessment/modules/02/posttest');
 assert.equal(post.status,409);assert.equal(post.data.code,'PRETEST_REQUIRED');assert.equal('questions' in post.data,false);
});

test('order is pre-test -> lesson -> post-test; first post-test scores, retakes are review only',async()=>{
 resetRateLimits();
 const postIds=db.prepare("SELECT question_id AS id FROM assessment_question_assignments WHERE assessment_id=(SELECT id FROM assessments WHERE module_id='02' AND assessment_type='module_posttest')").all().map(row=>Number(row.id));
 const postAnswers=Object.fromEntries(postIds.map(id=>[id,'C']));
 // Prerequisites are checked before answers: incomplete answers still get 409.
 const early=await request(B,'/api/assessment/modules/02/posttest','POST',{answers:{}});
 assert.equal(early.status,409);assert.equal(early.data.code,'PRETEST_REQUIRED');
 assert.equal((await request(B,'/api/assessment/modules/02/posttest')).status,409);
 const pre=await request(B,'/api/assessment/modules/02/pretest');
 const preAnswers=Object.fromEntries(pre.data.questions.map((question,index)=>[question.id,index<2?'B':'A']));
 assert.equal((await request(B,'/api/assessment/modules/02/pretest','POST',{answers:{}})).status,400);
 const submitted=await request(B,'/api/assessment/modules/02/pretest','POST',{answers:preAnswers});
 assert.equal(submitted.status,200);assert.equal(submitted.data.score,40);
 assert.equal('results' in submitted.data,false);assert.doesNotMatch(submitted.text,/explanation|isCorrect|คำอธิบาย/);
 const repeat=await request(B,'/api/assessment/modules/02/pretest','POST',{answers:{}});
 assert.equal(repeat.status,409);assert.equal(repeat.data.code,'PRETEST_ALREADY_SUBMITTED');
 const notStudied=await request(B,'/api/assessment/modules/02/posttest');
 assert.equal(notStudied.status,409);assert.equal(notStudied.data.code,'LESSON_NOT_COMPLETED');
 assert.equal((await request(B,'/api/assessment/modules/02/posttest','POST',{answers:postAnswers})).status,409);
 const progress=await fetch(base+'/api/learning/modules/02/progress',{method:'PUT',headers:{Cookie:cookies[B],'Content-Type':'application/json'},body:JSON.stringify({progressPercent:100})});
 assert.equal(progress.status,200);
 assert.equal((await request(B,'/api/assessment/modules/02/posttest')).status,200);
 const firstPost=await request(B,'/api/assessment/modules/02/posttest','POST',{answers:{...postAnswers,[postIds[0]]:'A'}});
 assert.equal(firstPost.status,200);assert.equal(firstPost.data.score,80);assert.equal(firstPost.data.isScoring,true);
 assert.equal(firstPost.data.results.length,5);
 const wrong=firstPost.data.results.find(result=>result.questionId===postIds[0]);
 assert.equal(wrong.isCorrect,false);assert.equal(typeof wrong.explanation.th,'string');assert.equal(typeof wrong.explanation.en,'string');
 assert.doesNotMatch(firstPost.text,/correctAnswer|correct_answer/);
 const retake=await request(B,'/api/assessment/modules/02/posttest','POST',{answers:postAnswers});
 assert.equal(retake.status,200);assert.equal(retake.data.score,100);assert.equal(retake.data.isScoring,false);
 assert.equal('results' in retake.data,false);assert.doesNotMatch(retake.text,/explanation|isCorrect/);
 const versions=db.prepare("SELECT bank_version FROM assessment_results WHERE user_id=? AND module_id='02'").all(userIds[B]).map(row=>Number(row.bank_version));
 assert.deepEqual(versions,[3,3,3]);
 const own=await request(B,'/api/assessment/modules/02/results');
 assert.equal(own.data.pretest.score,40);assert.equal(own.data.posttest.score,80);assert.equal(own.data.posttestAttempts,2);
 assert.equal(own.data.normalizedGain,0.667);
 assert.equal((await request(B,'/api/assessment/modules/02/posttest')).data.submitted.score,80);
 const admin=await request(ADMIN,'/api/admin/assessments/modules/results?moduleId=02');
 assert.equal(admin.status,200);assert.equal(admin.data.modules[0].pairedParticipants,1);
 assert.equal(admin.data.modules[0].averagePostTest,80);assert.equal(admin.data.modules[0].normalizedGain,0.667);
 assert.equal((await request(A,'/api/admin/assessments/modules/results')).status,403);
});

test('status returns all 17 modules in one call without questions or answers',async()=>{
 const status=await request(B,'/api/assessment/modules/status');
 assert.equal(status.status,200);assert.equal(status.data.modules.length,17);
 assert.deepEqual(status.data.modules.map(module=>module.moduleId),Array.from({length:17},(_,index)=>String(index+1).padStart(2,'0')));
 const two=status.data.modules.find(module=>module.moduleId==='02');
 assert.deepEqual(two,{moduleId:'02',hasPretest:true,hasPosttest:true,pretest:{done:true,score:40},posttest:{done:true,firstScore:80,attempts:2}});
 assert.doesNotMatch(status.text,/question|correct|explanation/i);
 const fresh=(await request(A,'/api/assessment/modules/status')).data.modules.find(module=>module.moduleId==='02');
 assert.deepEqual(fresh.pretest,{done:false,score:null});
});

test('module submissions are rate limited per user and module',async()=>{
 resetRateLimits();
 const statuses=[];
 for(let index=0;index<11;index+=1)statuses.push((await request(A,'/api/assessment/modules/02/pretest','POST',{answers:{}})).status);
 assert.deepEqual([statuses[0],statuses[10]],[400,429]);
 resetRateLimits();
});

test('admin assessment endpoints show plain Thai text for module questions',async()=>{
 const assessment=db.prepare("SELECT id FROM assessments WHERE module_id='02' AND assessment_type='module_pretest'").get();
 const list=await request(ADMIN,`/api/admin/assessments/${assessment.id}/questions`);
 assert.equal(list.status,200);
 assert.equal(list.data.questions[0].question,'คำถาม pre 1');
 assert.doesNotMatch(list.text,/\{\\?"th\\?"/);
 const legacy=await request(A,'/api/assessment/questions?type=pretest');
 assert.equal(legacy.status,200);
});

after(async()=>{server.close();db.close();process.chdir(originalDirectory);await rm(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100});});
