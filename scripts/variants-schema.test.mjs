import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const originalDirectory=process.cwd();
const projectRoot=path.resolve(import.meta.dirname,'..');
const directory=mkdtempSync(path.join(tmpdir(),'network-variants-tests-'));
process.env.DATABASE_URL='';process.env.SUPABASE_DATABASE_URL='';
process.chdir(directory);
const {db,initDatabase}=await import('../server/db.ts');initDatabase();
const {hashFlag,normalizeFlag,verifyFlagHash,isValidFlagFormat,classifyFlagSubmission}=await import('../server/flags.ts');

// translateSql/withConflictAndReturning are private to the worker (which connects on import),
// so load their source text and evaluate them standalone.
function loadTranslator(){
 const source=readFileSync(path.join(projectRoot,'server','postgres-worker.ts'),'utf8');
 const pick=(start,end)=>{const from=source.indexOf(start),to=source.indexOf(end,from);assert(from>=0&&to>from,`missing ${start}`);return source.slice(from,to);};
 const code=[pick('const serialTables','// Import only'),pick('function translateSql','async function initialize')].join('\n');
 return new Function(`${stripTypeScriptTypes(code)}\nreturn {translateSql,withConflictAndReturning};`)();
}
const {translateSql,withConflictAndReturning}=loadTranslator();
function toPostgres(sql,mode='all'){const t=translateSql(sql);return mode==='run'?withConflictAndReturning(t.sql,t.ignoredInsert):t.sql;}
const columns=table=>db.prepare(`PRAGMA table_info(${table})`).all().map(column=>column.name);
const now=()=>new Date().toISOString();

const user=Number(db.prepare('INSERT INTO users(username,email,password_hash,created_at) VALUES(?,?,?,?)').run('variant-test','variant@example.test','unused',now()).lastInsertRowid);
const mission=db.prepare('SELECT id FROM missions ORDER BY id LIMIT 1').get().id;
const room=Number(db.prepare("INSERT INTO competition_rooms(code,mission_id,host_user_id,created_at) VALUES('VARTEST',?,?,?)").run(mission,user,now()).lastInsertRowid);

// Statements runtime code is expected to use (see docs/api-contract.md "planned").
const statements={
 insertVariant:['run',`INSERT INTO variants(mission_id,name,description,scenario_text,flag_hash,topology_json,checklists_json,is_active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,1,?,?)`],
 updateVariantFlag:['run','UPDATE variants SET flag_hash=?,updated_at=? WHERE id=?'],
 updateVariantFile:['run','UPDATE variants SET pka_original_filename=?,pka_stored_filename=?,pka_mime_type=?,pka_file_size=?,pka_uploaded_at=?,updated_at=? WHERE id=?'],
 listVariants:['all',`SELECT id,mission_id AS missionId,name,description,is_active AS isActive,pka_original_filename AS pkaFilename,pka_file_size AS pkaFileSize,
  created_at AS createdAt,updated_at AS updatedAt,(SELECT COUNT(*) FROM variant_assignments a WHERE a.variant_id=variants.id) AS assignmentCount FROM variants WHERE mission_id=? ORDER BY id`],
 pickRandomVariant:['get','SELECT id FROM variants WHERE mission_id=? AND is_active=1 ORDER BY RANDOM() LIMIT 1'],
 assign:['run','INSERT OR IGNORE INTO variant_assignments(user_id,mission_id,variant_id,room_id,assigned_at) VALUES(?,?,?,?,?)'],
 practiceAssignment:['get','SELECT id,variant_id AS variantId,assigned_at AS assignedAt FROM variant_assignments WHERE user_id=? AND mission_id=? AND room_id IS NULL'],
 roomAssignment:['get','SELECT id,variant_id AS variantId,assigned_at AS assignedAt FROM variant_assignments WHERE user_id=? AND mission_id=? AND room_id=?'],
 variantByHash:['get','SELECT id,mission_id AS missionId FROM variants WHERE flag_hash=?'],
 logSubmission:['run',`INSERT INTO flags(user_id,mission_id,variant_id,room_id,submitted_flag_hash,is_correct,result,matched_variant_id,submitted_at) VALUES(?,?,?,?,?,?,?,?,?)`],
 disqualify:['run',`INSERT OR IGNORE INTO competition_disqualifications(room_id,user_id,mission_id,assigned_variant_id,submitted_variant_id,flag_submission_id,reason,created_at) VALUES(?,?,?,?,?,?,'other_variant_flag',?)`],
 isDisqualified:['get','SELECT id FROM competition_disqualifications WHERE room_id=? AND user_id=?'],
 adminSubmissions:['all',`SELECT f.id,user.username,f.mission_id AS missionId,f.variant_id AS variantId,f.matched_variant_id AS matchedVariantId,f.room_id AS roomId,
  f.result,f.submitted_at AS submittedAt FROM flags f JOIN users user ON user.id=f.user_id WHERE f.room_id=? ORDER BY f.submitted_at DESC,f.id DESC LIMIT 100`],
 adminDisqualified:['all',`SELECT d.id,d.room_id AS roomId,room.code AS roomCode,user.username,d.mission_id AS missionId,d.assigned_variant_id AS assignedVariantId,
  d.submitted_variant_id AS submittedVariantId,d.reason,d.created_at AS createdAt FROM competition_disqualifications d JOIN users user ON user.id=d.user_id
  JOIN competition_rooms room ON room.id=d.room_id ORDER BY d.created_at DESC`],
 moduleAssessment:['get','SELECT id,title,assessment_type AS assessmentType,module_id AS moduleId FROM assessments WHERE module_id=? AND assessment_type=? AND is_active=1'],
 insertModuleAssessment:['run',`INSERT OR IGNORE INTO assessments(title,slug,assessment_type,description,is_active,module_id,created_at,updated_at) VALUES(?,?,?,?,1,?,?,?)`],
 moduleQuestions:['all',`SELECT question.id,question.category,question.question,question.option_a,question.option_b,question.option_c,question.option_d
  FROM assessment_question_assignments map JOIN assessment_questions question ON question.id=map.question_id WHERE map.assessment_id=? ORDER BY map.order_index,question.id`],
 insertModuleResult:['run',`INSERT INTO assessment_results(user_id,assessment_id,assessment_type,module_id,score,total_questions,correct_answers,completed_at) VALUES(?,?,?,?,?,?,?,?)`],
 moduleResults:['all',`SELECT result.id,user.username,result.module_id AS moduleId,result.assessment_type AS assessmentType,result.score AS percentage,result.completed_at AS completedAt
  FROM assessment_results result JOIN users user ON user.id=result.user_id WHERE result.module_id=? ORDER BY result.completed_at DESC`],
};
const run=(name,...params)=>{const [mode,sql]=statements[name];return db.prepare(sql)[mode](...params);};

test('migrations 010/011 add tables, columns and ids, and initDatabase is idempotent',()=>{
 initDatabase();initDatabase();
 for(const column of ['updated_at','pka_original_filename','pka_stored_filename','pka_mime_type','pka_file_size','pka_uploaded_at'])assert(columns('variants').includes(column),column);
 for(const column of ['room_id','result','matched_variant_id'])assert(columns('flags').includes(column),column);
 assert.deepEqual(columns('variant_assignments'),['id','user_id','mission_id','variant_id','room_id','assigned_at']);
 assert.deepEqual(columns('competition_disqualifications'),['id','room_id','user_id','mission_id','assigned_variant_id','submitted_variant_id','flag_submission_id','reason','created_at']);
 for(const table of ['assessments','assessment_questions','assessment_results'])assert(columns(table).includes('module_id'),table);
 assert(columns('learning_module_progress').includes('module_id'));
 const ids=db.prepare("SELECT id FROM schema_migrations WHERE id IN ('010_mission_variants_anti_cheat','011_module_pre_post_tests')").all();
 assert.equal(ids.length,2);
});

test('flag helpers normalize, hash without plaintext, and honour the pepper',()=>{
 assert.equal(normalizeFlag('  FLAG{Abc_1}  '),'flag{abc_1}');
 assert.equal(normalizeFlag(42),'');
 assert.equal(hashFlag(' FLAG{abc} ',''),hashFlag('flag{ABC}',''));
 assert.match(hashFlag('FLAG{x}',''),/^[0-9a-f]{64}$/);
 assert.notEqual(hashFlag('FLAG{x}','pepper-a'),hashFlag('FLAG{x}',''));
 assert.notEqual(hashFlag('FLAG{x}','pepper-a'),hashFlag('FLAG{x}','pepper-b'));
 assert(verifyFlagHash('flag{X}',hashFlag('FLAG{x}','p'),'p'));
 assert(!verifyFlagHash('FLAG{y}',hashFlag('FLAG{x}','p'),'p'));
 assert(!verifyFlagHash('',hashFlag('','p'),'p'));
 assert(!verifyFlagHash('FLAG{x}','not-a-hash','p'));
 assert(isValidFlagFormat(' flag{a-b_c} '));assert(!isValidFlagFormat('FLAG{}'));assert(!isValidFlagFormat('FLAG{a b}'));
 assert.equal(classifyFlagSubmission(3,3),'correct');assert.equal(classifyFlagSubmission(3,4),'other_variant');assert.equal(classifyFlagSubmission(3,null),'incorrect');
});

test('variant assignment, submission log and disqualification work on SQLite',()=>{
 const pepper='test-only-pepper';
 const hashes=['FLAG{test_variant_a}','FLAG{test_variant_b}'].map(flag=>hashFlag(flag,pepper));
 const variants=hashes.map((hash,index)=>Number(run('insertVariant',mission,`Variant ${index+1}`,'','',hash,'{}','[]',now(),now()).lastInsertRowid));
 assert.throws(()=>run('insertVariant',mission,'Duplicate flag','','',hashes[0],'{}','[]',now(),now()),/UNIQUE/);
 run('updateVariantFile','lab.pka','stored-a.pka','application/octet-stream',10,now(),now(),variants[0]);
 assert.equal(run('listVariants',mission).length,2);
 assert(variants.includes(run('pickRandomVariant',mission).id));

 run('assign',user,mission,variants[0],null,now());run('assign',user,mission,variants[1],null,now());
 assert.equal(run('practiceAssignment',user,mission).variantId,variants[0]);
 run('assign',user,mission,variants[1],room,now());run('assign',user,mission,variants[0],room,now());
 assert.equal(run('roomAssignment',user,mission,room).variantId,variants[1]);
 assert.equal(db.prepare('SELECT COUNT(*) AS count FROM variant_assignments').get().count,2);

 const submitted=run('variantByHash',hashFlag(' flag{TEST_VARIANT_A} ',pepper));
 const result=classifyFlagSubmission(variants[1],submitted?.id);assert.equal(result,'other_variant');
 const flagRow=Number(run('logSubmission',user,mission,variants[1],room,hashFlag('flag{test_variant_a}',pepper),0,result,submitted.id,now()).lastInsertRowid);
 run('disqualify',room,user,mission,variants[1],submitted.id,flagRow,now());run('disqualify',room,user,mission,variants[1],submitted.id,flagRow,now());
 assert(run('isDisqualified',room,user));
 assert.equal(run('adminDisqualified').length,1);
 assert.equal(run('adminSubmissions',room)[0].result,'other_variant');
 assert.throws(()=>db.prepare("INSERT INTO flags(user_id,mission_id,submitted_flag_hash,is_correct,result,submitted_at) VALUES(?,?,?,0,'bogus',?)").run(user,mission,'x',now()),/CHECK/);
 const stored=JSON.stringify(db.prepare('SELECT * FROM variants').all())+JSON.stringify(db.prepare('SELECT * FROM flags').all());
 assert(!/test_variant/i.test(stored),'raw flags must never be stored');
});

test('module pre/post-test rows coexist with the global assessment',()=>{
 const before=db.prepare("SELECT id FROM assessments WHERE assessment_type='pretest' AND is_active=1 ORDER BY updated_at DESC,id DESC LIMIT 1").get();
 run('insertModuleAssessment','Module 01 pre-test','module-01-pretest','module_pretest','',`01`,now(),now());
 run('insertModuleAssessment','Module 01 pre-test again','module-01-pretest-2','module_pretest','','01',now(),now());
 assert.equal(db.prepare("SELECT COUNT(*) AS count FROM assessments WHERE module_id='01'").get().count,1);
 const moduleTest=run('moduleAssessment','01','module_pretest');assert.equal(moduleTest.moduleId,'01');
 assert.deepEqual(db.prepare("SELECT id FROM assessments WHERE assessment_type='pretest' AND is_active=1 ORDER BY updated_at DESC,id DESC LIMIT 1").get(),before);
 assert.deepEqual(run('moduleQuestions',moduleTest.id),[]);
 run('insertModuleResult',user,moduleTest.id,'module_pretest','01',80,5,4,now());
 assert.equal(run('moduleResults','01')[0].moduleId,'01');
});

test('every new runtime statement translates to PostgreSQL',()=>{
 for(const [name,[mode,sql]] of Object.entries(statements)){
  const pg=toPostgres(sql,mode);
  assert(!/\?/.test(pg),`${name}: unconverted placeholder`);
  assert(!/INSERT\s+OR\s+IGNORE/i.test(pg),`${name}: INSERT OR IGNORE left`);
  const count=(sql.match(/\?/g)||[]).length;
  if(count)assert(pg.includes(`$${count}`)&&!pg.includes(`$${count+1}`),`${name}: placeholder numbering`);
  for(const alias of sql.matchAll(/\bAS ([a-z]+[A-Z]\w*)/g))assert(pg.includes(`AS "${alias[1]}"`),`${name}: alias ${alias[1]} not quoted`);
  assert(!/\?\s+IS\s+NULL/i.test(sql),`${name}: untyped '? IS NULL' fails on PostgreSQL`);
  if(/\busers user\b/.test(sql))assert(/users app_user/.test(pg)&&!/\buser\./.test(pg),`${name}: user alias`);
 }
 assert.match(toPostgres(statements.assign[1],'run'),/ON CONFLICT DO NOTHING RETURNING id$/);
 assert.match(toPostgres(statements.disqualify[1],'run'),/ON CONFLICT DO NOTHING RETURNING id$/);
 assert.match(toPostgres(statements.logSubmission[1],'run'),/RETURNING id$/);
 assert.match(toPostgres(statements.insertModuleResult[1],'run'),/RETURNING id$/);
 assert.doesNotMatch(toPostgres(statements.updateVariantFlag[1],'run'),/RETURNING/);
});

const bankUpsert=`INSERT INTO assessment_questions(module_id,external_id,category,question,option_a,option_b,option_c,option_d,correct_answer,explanation,question_en,option_a_en,option_b_en,option_c_en,option_d_en,explanation_en,objective,difficulty)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(module_id,external_id) WHERE external_id IS NOT NULL DO UPDATE SET question=excluded.question,question_en=excluded.question_en,correct_answer=excluded.correct_answer,difficulty=excluded.difficulty`;
const bankRow=(moduleId,externalId,question)=>[moduleId,externalId,'module',question,'ก','ข','ค','ง','A','อธิบาย',`${question} (EN)`,'a','b','c','d','why','obj','easy'];

test('migration 013 adds bilingual bank columns, bank_version and a per-module external_id unique index',()=>{
 initDatabase();initDatabase();
 for(const column of ['external_id','question_en','option_a_en','option_b_en','option_c_en','option_d_en','explanation_en','objective','difficulty'])assert(columns('assessment_questions').includes(column),column);
 for(const column of ['question','option_a','option_b','option_c','option_d','explanation'])assert(columns('assessment_questions').includes(column),column);
 assert(columns('assessment_results').includes('bank_version'));
 assert(db.prepare("SELECT id FROM schema_migrations WHERE id='013_assessment_bilingual_bank'").get());
 const index=db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name='uq_assessment_questions_module_external'").get();
 assert.match(index.sql,/UNIQUE INDEX .*\(module_id,external_id\) WHERE external_id IS NOT NULL/);
 const first=Number(db.prepare(bankUpsert).run(...bankRow('02','m02-pre-q1','คำถามเดิม')).lastInsertRowid);
 db.prepare(bankUpsert).run(...bankRow('02','m02-pre-q1','คำถามใหม่'));
 const rows=db.prepare("SELECT id,question,question_en AS questionEn FROM assessment_questions WHERE module_id='02' AND external_id='m02-pre-q1'").all();
 assert.equal(rows.length,1);assert.equal(rows[0].id,first);assert.equal(rows[0].question,'คำถามใหม่');assert.equal(rows[0].questionEn,'คำถามใหม่ (EN)');
 db.prepare(bankUpsert).run(...bankRow('03','m02-pre-q1','อีกบท'));
 const insertPlain='INSERT INTO assessment_questions(module_id,category,question,option_a,option_b,option_c,option_d,correct_answer,explanation) VALUES(?,?,?,?,?,?,?,?,?)';
 db.prepare(insertPlain).run('02','module','no external 1','a','b','c','d','A','x');db.prepare(insertPlain).run('02','module','no external 2','a','b','c','d','A','x');
 assert.throws(()=>db.prepare("INSERT INTO assessment_questions(module_id,external_id,category,question,option_a,option_b,option_c,option_d,correct_answer,explanation) VALUES('02','m02-pre-q1','m','q','a','b','c','d','A','x')").run(),/UNIQUE/);
 const pg=toPostgres(bankUpsert,'run');
 assert.match(pg,/ON CONFLICT\(module_id,external_id\) WHERE external_id IS NOT NULL DO UPDATE/);assert.match(pg,/RETURNING id$/);assert(pg.includes('$18')&&!pg.includes('$19'));
});

test('competition_rooms inserts return the serial id on PostgreSQL',()=>{
 assert.match(toPostgres("INSERT INTO competition_rooms(code,mission_id,host_user_id,status,created_at) VALUES(?,?,?,'lobby',?)",'run'),/RETURNING id$/);
});

test('migration 014 adds the module pre-test unique index but never deletes duplicate results',()=>{
 const pretestIndex=()=>db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name='uq_assessment_results_module_pretest'").get();
 const recorded=()=>Boolean(db.prepare("SELECT id FROM schema_migrations WHERE id='014_module_pretest_unique'").get());
 initDatabase();
 assert.match(pretestIndex().sql,/\(user_id,module_id\) WHERE module_id IS NOT NULL AND assessment_type='module_pretest'/);assert(recorded());
 // Simulate a database that collected duplicate pre-tests before 014.
 db.exec("DROP INDEX uq_assessment_results_module_pretest");db.prepare("DELETE FROM schema_migrations WHERE id='014_module_pretest_unique'").run();
 const insertResult=`INSERT INTO assessment_results(user_id,assessment_type,module_id,score,total_questions,completed_at) VALUES(?,?,?,?,?,?)`;
 db.prepare(insertResult).run(user,'module_pretest','99',40,5,'2026-01-01T00:00:00.000Z');db.prepare(insertResult).run(user,'module_pretest','99',60,5,'2026-01-02T00:00:00.000Z');
 const warn=console.warn;const warnings=[];console.warn=(...args)=>warnings.push(args.join(' '));
 try{initDatabase();}finally{console.warn=warn;}
 assert(warnings.some(line=>/014_module_pretest_unique skipped/.test(line)));
 assert.equal(pretestIndex(),undefined);assert(!recorded());
 assert.equal(db.prepare("SELECT COUNT(*) AS count FROM assessment_results WHERE module_id='99'").get().count,2,'duplicates must be kept');
 // After a manual resolution the next init creates the index and records 014.
 db.prepare("DELETE FROM assessment_results WHERE module_id='99' AND score=60").run();
 initDatabase();
 assert(pretestIndex());assert(recorded());
 assert.throws(()=>db.prepare(insertResult).run(user,'module_pretest','99',70,5,now()),/UNIQUE/);
 assert.equal(db.prepare(`INSERT OR IGNORE INTO assessment_results(user_id,assessment_type,module_id,score,total_questions,completed_at) VALUES(?,?,?,?,?,?)`).run(user,'module_pretest','99',70,5,now()).changes,0);
 db.prepare(insertResult).run(user,'module_posttest','99',80,5,now());db.prepare(insertResult).run(user,'module_posttest','99',90,5,now());
 db.prepare(insertResult).run(user,'pretest',null,50,5,now());db.prepare(insertResult).run(user,'pretest',null,55,5,now());
});

test('supabase/schema.sql declares the new objects idempotently with RLS on new tables',()=>{
 const schema=readFileSync(path.join(projectRoot,'supabase','schema.sql'),'utf8');
 for(const table of ['variant_assignments','competition_disqualifications','learning_module_progress','learning_module_labs','user_profiles']){
  assert.match(schema,new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(`));
  assert.match(schema,new RegExp(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`));
 }
 assert.match(schema,/-- 013_assessment_bilingual_bank[\s\S]*CREATE UNIQUE INDEX IF NOT EXISTS uq_assessment_questions_module_external ON assessment_questions\(module_id, external_id\) WHERE external_id IS NOT NULL;/);
 assert.match(schema,/ALTER TABLE assessment_results ADD COLUMN IF NOT EXISTS bank_version INTEGER;/);
 const block014=schema.slice(schema.indexOf('-- 014_module_pretest_unique'),schema.indexOf('-- 015_learning_module_labs'));
 assert.match(block014,/CREATE UNIQUE INDEX IF NOT EXISTS uq_assessment_results_module_pretest ON assessment_results\(user_id, module_id\) WHERE module_id IS NOT NULL AND assessment_type = ''module_pretest''/);
 assert.match(block014,/HAVING COUNT\(\*\) > 1/);assert.doesNotMatch(block014,/\b(DELETE|TRUNCATE|DROP)\b/);
 const appended=schema.slice(schema.indexOf('-- 010_mission_variants_anti_cheat'));
 for(const line of appended.split('\n').filter(line=>/^(CREATE|ALTER TABLE \w+ ADD)/.test(line)))assert.match(line,/IF NOT EXISTS|ENABLE ROW LEVEL SECURITY/,line);
});

after(async()=>{db.close();process.chdir(originalDirectory);assert(directory.startsWith(path.join(tmpdir(),'network-variants-tests-')));await rm(directory,{recursive:true,force:true,maxRetries:10,retryDelay:100});});
