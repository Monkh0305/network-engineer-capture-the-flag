import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, existsSync } from 'node:fs';
import { curriculum } from '../src/content/learning/curriculum.ts';
import { learningModules } from '../src/content/learning/modules.ts';
import { courseSections, coursePractices } from '../src/content/learning/expandedCourse.ts';
import { conceptFlows } from '../src/content/learning/conceptFlows.ts';
import { packetTracerExercises } from '../src/content/learning/packetTracerExercises.ts';

test('every supplied PDF is attached to a lesson and exists on disk',()=>{
 const references=new Set(curriculum.flatMap(module=>module.materials));
 const supplied=readdirSync(new URL('../public/learning-materials/',import.meta.url)).filter(file=>file.endsWith('.pdf'));
 for(const file of supplied)assert(references.has(file),`Uncovered source: ${file}`);
 for(const file of references)assert(existsSync(new URL(`../public/learning-materials/${file}`,import.meta.url)),`Missing PDF: ${file}`);
});
test('identities remain unique and established routes are preserved',()=>{
 assert.equal(new Set(curriculum.map(module=>module.id)).size,curriculum.length);
 assert.equal(new Set(curriculum.map(module=>module.slug)).size,curriculum.length);
 assert.deepEqual(curriculum.slice(0,4).map(module=>module.slug),['network-fundamentals','ip-subnetting-vlsm','switching-ios','static-routing-ipv6']);
 assert.equal(curriculum.find(module=>module.id==='11').slug,'dhcpv4');
 assert.equal(curriculum.at(-1).slug,'advanced-bgp');
});
test('long-form sections have matching diagrams, bilingual explanations, and verification guidance',()=>{
 for(const [id,sections] of Object.entries(courseSections)){
  const meta=curriculum.find(module=>module.id===id);
  assert.equal(meta.sections.length,sections.length,`${id}: contents drift`);
  assert.equal(conceptFlows[id].length,sections.length,`${id}: diagram drift`);
  for(const section of sections)for(const language of ['th','en']){
   assert(section.body[language].length>50,`${id}: missing explanation`);
   assert(section.check[language].length>10,`${id}: missing verification`);
   assert(section.pitfall[language].length>10,`${id}: missing fault guidance`);
  }
  assert(coursePractices[id].cases.some(example=>example.healthy),`${id}: no healthy example`);
  assert(coursePractices[id].cases.some(example=>!example.healthy),`${id}: no fault example`);
 }
});
test('quizzes exist for every module and have valid bilingual answers',()=>{
 for(const meta of curriculum){
  const content=learningModules.find(module=>module.id===meta.id);
  assert(content,`No content for ${meta.id}`);
  assert(content.quiz.length>=2,`No quiz for ${meta.id}`);
  for(const question of content.quiz){
   assert(Number.isInteger(question.answer)&&question.answer>=0&&question.answer<question.choices.length);
   for(const language of ['th','en'])assert(question.question[language]&&question.explanation[language]&&question.choices.every(choice=>choice[language]));
  }
 }
 assert(learningModules.find(module=>module.id==='05').quiz.some(question=>question.question.en.includes('OSPF')));
 assert(learningModules.find(module=>module.id==='11').quiz.some(question=>question.question.en.includes('DORA')));
});
test('every module has a complete exercise pack with valid topology endpoints',()=>{
 for(const meta of curriculum){
  const exercise=packetTracerExercises[meta.id];assert(exercise,`Missing exercise ${meta.id}`);
  const devices=new Set(exercise.devices.map(entry=>entry.name));assert.equal(devices.size,exercise.devices.length);
  for(const link of exercise.links)for(const endpoint of link.split(' ↔ '))assert(devices.has(endpoint.split(' ')[0]),`${meta.id}: ${link}`);
  assert(exercise.tasks.length>=3);assert(exercise.acceptance.length>=2);
  assert(existsSync(new URL(`../public/learning-labs/module-${meta.id}-exercise.zip`,import.meta.url)),`Missing ZIP for ${meta.id}`);
 }
});
