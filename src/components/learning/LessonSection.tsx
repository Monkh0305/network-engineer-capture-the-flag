import React from 'react';
import type { LearningModuleMeta } from '../../content/learning/curriculum';
import { InteractiveLearningTopology } from '../topology/InteractiveLearningTopology';
import { Module03SummaryVisual } from './Module03SummaryVisual';
import { AdaptiveLearningVisual } from './AdaptiveLearningVisual';
import { module01Sections, module02Sections } from '../../content/learning/sectionContent';
import { Module01Visual } from './Module01Visual';
import { Module02Visual } from './Module02Visual';
import { module04Sections } from '../../content/learning/module04Content';
import { Module04Visual } from './Module04Visual';
import { module03Sections } from '../../content/learning/module03Content';
import { Module03Visual } from './Module03Visual';
import { motion, useReducedMotion } from 'motion/react';

const profiles:Record<string,{th:string;en:string;nodes:string[][]}>={
 '01':{th:'ชั้นกายภาพเป็นฐานของการสื่อสาร ข้อมูลต้องผ่าน NIC พอร์ต สาย และอุปกรณ์กลางตามลำดับ',en:'The physical layer is the foundation of communication; data crosses the NIC, port, medium, and intermediate device in order.',nodes:[['END DEVICE','NIC / PORT','MEDIA'],['PC','SWITCH','ROUTER'],['568A / 568B','CABLE TEST','LINK UP']]},
 '02':{th:'การวิเคราะห์ Address ต้องแยก Network bits และ Host bits จาก Prefix ก่อนคำนวณช่วงที่ใช้งานได้',en:'Address analysis starts by separating network and host bits from the prefix before calculating the usable range.',nodes:[['IPv4 ADDRESS','SUBNET MASK','BINARY AND'],['NETWORK','HOST RANGE','BROADCAST'],['HOST NEEDS','PREFIX SIZE','VLSM BLOCK']]},
 '03':{th:'Switch ตัดสินใจจาก Ethernet frame และ MAC Table ส่วนการตั้งค่าอุปกรณ์ต้องทำใน IOS mode ที่ถูกต้อง',en:'A switch makes forwarding decisions from Ethernet frames and its MAC table; configuration must be entered in the correct IOS mode.',nodes:[['SOURCE MAC','MAC TABLE','EGRESS PORT'],['USER EXEC','PRIVILEGED','CONFIG MODE'],['CONFIGURE','SHOW / VERIFY','SAVE']]},
 '04':{th:'Router เปรียบเทียบ Destination Prefix กับ Routing Table แล้วเลือกเส้นทางที่เฉพาะเจาะจงที่สุดและ Next Hop ที่เข้าถึงได้',en:'A router compares the destination prefix with its routing table and selects the most specific route with a reachable next hop.',nodes:[['DESTINATION','ROUTE LOOKUP','NEXT HOP'],['LAN A','R1 → R2','LAN B'],['IPv6 PREFIX','STATIC ROUTE','RETURN PATH']]},
 '05':{th:'Dynamic routing สร้างเพื่อนบ้าน แลกเปลี่ยนข้อมูล และคำนวณเส้นทางตามกลไกของแต่ละ Protocol',en:'Dynamic routing forms neighbors, exchanges information, and calculates paths according to each protocol.',nodes:[['NETWORK','ADVERTISEMENT','ROUTE TABLE'],['ROUTER A','NEIGHBORSHIP','ROUTER B'],['AREA 1','AREA 0','AREA 2']]},
 '06':{th:'Troubleshooting ที่ดีเริ่มจากหลักฐาน แบ่งขอบเขต ทดสอบสมมติฐานทีละข้อ แล้วตรวจยืนยันหลังแก้ไข',en:'Effective troubleshooting gathers evidence, narrows scope, tests one hypothesis at a time, and verifies after remediation.',nodes:[['SYMPTOM','EVIDENCE','SCOPE'],['PHYSICAL','IP / SWITCHING','ROUTING'],['TEST CAUSE','FIX','VERIFY']]},
};

export const LessonSection:React.FC<{module:LearningModuleMeta;index:number;language:'th'|'en'}>=({module,index,language})=>{
 const title=module.sections[index][language], p=profiles[module.id]??{th:module.description.th,en:module.description.en,nodes:[[module.title.th,module.title.en]]}, specific=module.id==='01'?module01Sections[index]:module.id==='02'?module02Sections[index]:module.id==='04'?module04Sections[index]:undefined, nodes=specific?.nodes??p.nodes[index%p.nodes.length];
 const reduceMotion=useReducedMotion();
 const th=language==='th';
 const isModule01=module.id==='01';
 const isModule02=module.id==='02';
 const isModule04=module.id==='04';
 const topologySections:Record<string,number[]>={};
 const useTopology=topologySections[module.id]?.includes(index);
 const isModule03Summary=module.id==='03'&&module.sections[index].en.toLowerCase()==='summary';
 const actions=specific?specific.actions.map(x=>x[language]):th
  ? [`อธิบายความหมายของ ${title} และตำแหน่งของแนวคิดนี้ในกระบวนการทำงานจริง`, `เชื่อมโยง ${title} กับค่าหรือสถานะที่ตรวจสอบได้บน Host, Switch หรือ Router`, `ทดสอบจากขอบเขตใกล้ที่สุดไปไกลที่สุดและบันทึกผลก่อนเปลี่ยน Configuration`]
  : [`Explain ${title} and where it belongs in the real workflow.`, `Relate ${title} to observable values or states on a host, switch, or router.`, `Test from the nearest boundary outward and record evidence before changing configuration.`];
 if(module.id==='01'){
  const anchors=['network-concepts','network-devices','interfaces-ports','network-media','ethernet-cabling','straight-crossover','t568','link-status','connectivity-check','summary'];
  const showWarning=[2,4,7,8].includes(index);
  return <section id={anchors[index]} className="module-long-section learning-section scroll-mt-28">
   <div className="learning-section-heading"><span className="learning-section-number">01.{index+1}</span><div className="min-w-0"><h2 className="learning-section-title">{title}</h2><p className="learning-section-intro">{specific?.overview[language]}</p></div></div>
   <Module01Visual index={index} language={language}/>
   {showWarning&&<aside className="module01-note mt-4 rounded-xl border p-4 text-sm"><b>{th?'ข้อควรระวัง: ':'Caution: '}</b>{specific?.pitfall[language]}</aside>}
  </section>;
 }
 if(module.id==='03'){
  const content=module03Sections[index];
  const anchors=['switch-operation','ethernet-mac','mac-learning','ios-modes','hostname-interfaces','interface-status','save-configuration','ssh-management','access-security','password-recovery','summary'];
  return <section id={anchors[index]} className="module-long-section learning-section scroll-mt-28">
   <div className="learning-section-heading"><span className="learning-section-number">03.{index+1}</span><div className="min-w-0"><h2 className="learning-section-title">{title}</h2><p className="learning-section-intro">{content.overview[language]}</p></div></div>
   <Module03Visual index={index} language={language}/>
   {content.pitfall&&<Module04Pitfall pitfall={content.pitfall[language]} language={language}/>}
   {content.example&&<pre className="mt-4 overflow-x-auto rounded-xl border border-slate-700 bg-[#050b11] p-4 text-sm text-emerald-300"><code>{content.example}</code></pre>}
  </section>;
 }
 if(module.id==='02'){
  const anchors=['ipv4-address','network-host','subnet-mask-cidr','network-broadcast','usable-host-range','default-gateway','binary-and','subnet-calculation','vlsm','summary'];
  const showWarning=[0,2,5,8].includes(index);
  return <section id={anchors[index]} className="module-long-section learning-section scroll-mt-28">
   <div className="learning-section-heading"><span className="learning-section-number">02.{index+1}</span><div className="min-w-0"><h2 className="learning-section-title">{title}</h2><p className="learning-section-intro">{specific?.overview[language]}</p></div></div>
   <Module02Visual index={index} language={language}/>
   {index===5&&<pre className="mt-4 overflow-x-auto rounded-xl bg-slate-950 p-4 font-mono text-sm text-emerald-200"><code>ipconfig /all{`\n`}ping 192.168.10.1</code></pre>}
   {showWarning&&<aside className="module01-note mt-4 rounded-xl border p-4 text-sm"><b>{th?'ข้อควรระวัง: ':'Caution: '}</b>{specific?.pitfall[language]}</aside>}
  </section>;
 }
 if(module.id==='04'){
  return <motion.section id={`section-${index}`} className="module04-section learning-section scroll-mt-28" initial={reduceMotion?false:{opacity:0,y:10}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.08}} transition={{duration:.35,ease:'easeOut'}}>
   <div className="learning-section-heading"><span className="learning-section-number">04.{index+1}</span><div className="min-w-0"><h2 className="learning-section-title">{title}</h2><p className="learning-section-intro">{specific?.overview[language]}</p></div></div>
   <motion.div initial={reduceMotion?false:{opacity:0,y:8}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.1}} transition={{duration:.35,delay:.08}}><Module04Visual index={index} language={language}/></motion.div>
   <Module04Pitfall pitfall={specific?.pitfall[language]} language={language}/>
  </motion.section>;
 }
 return <section id={`section-${index}`} className="scroll-mt-28 rounded-xl border border-slate-700 bg-[#101b27] p-5 sm:p-6">
  <div className="flex gap-3"><span className="font-mono text-sm font-black text-cyan-400">{module.id}.{index+1}</span><div><h2 className="text-lg font-bold text-slate-100">{title}</h2><p className="mt-3 leading-7 text-slate-400">{specific?specific.overview[language]:<>{p[language]} {th?`ในหัวข้อ ${title} ผู้เรียนควรแยกให้ออกว่าอะไรคือข้อมูลนำเข้า กระบวนการตัดสินใจ และผลลัพธ์ที่ควรเกิดขึ้น เพื่อใช้ตรวจความถูกต้องได้อย่างเป็นระบบ`:`For ${title}, distinguish inputs, the decision process, and expected outputs so correctness can be verified systematically.`}</>}</p></div></div>
  {isModule01&&<Module01Visual index={index} language={language}/>} 
  {isModule02&&<Module02Visual index={index} language={language}/>} 
  {isModule04&&<Module04Visual index={index} language={language}/>} 
  {useTopology&&<div className="mt-5"><InteractiveLearningTopology moduleId={module.id} language={language}/></div>}
  {isModule03Summary&&<Module03SummaryVisual language={language}/>} 
  {!isModule01&&!isModule02&&!isModule04&&!useTopology&&!isModule03Summary&&<AdaptiveLearningVisual module={module} index={index} language={language}/>} 
  {!isModule01&&!isModule02&&!isModule04&&!useTopology&&!isModule03Summary&&<><svg viewBox="0 0 720 150" role="img" aria-label={th?`แผนภาพ ${title}`:`${title} diagram`} className="mt-5 w-full rounded-xl border border-slate-700 bg-[#071019]">
   <defs><marker id={`arrow-${module.id}-${index}`} markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L0,6 L8,3 z" fill="#22d3ee"/></marker></defs>
   {nodes.map((n,i)=><g key={n}><rect x={30+i*235} y="42" width="190" height="66" rx="13" fill="#111f2d" stroke={i===1?'#22d3ee':'#475569'} strokeWidth="2"/><text x={125+i*235} y="81" textAnchor="middle" fill="#f8fafc" fontSize="14" fontWeight="700">{n}</text>{i<2&&<line x1={220+i*235} y1="75" x2={258+i*235} y2="75" stroke="#22d3ee" strokeWidth="2" markerEnd={`url(#arrow-${module.id}-${index})`}/>}</g>)}
  </svg><p className="mt-2 text-center text-xs text-slate-500">{th?'ภาพประกอบจัดทำขึ้นสำหรับระบบ Network CTF':'Diagram created for the Network CTF platform'}</p></>}
  <div className="mt-5 grid gap-3 sm:grid-cols-3">{actions.map((a,i)=><div key={i} className="rounded-xl border border-slate-700 bg-black/20 p-3"><b className="text-xs text-cyan-400">{th?['ทำความเข้าใจ','ลงมือสังเกต','ตรวจยืนยัน'][i]:['Understand','Observe','Verify'][i]}</b><p className="mt-1 text-sm leading-6 text-slate-400">{a}</p></div>)}</div>
  <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[.06] p-3 text-sm"><b className="text-amber-400">{th?'จุดที่มักพลาด: ':'Common pitfall: '}</b><span className="text-slate-400">{specific?specific.pitfall[language]:(th?'อย่าสรุปสาเหตุจากอาการเพียงอย่างเดียว ให้เทียบค่าจริงกับผลลัพธ์ที่คาดหวังและตรวจเส้นทางย้อนกลับด้วย':'Do not infer a cause from symptoms alone; compare observed values with expected results and verify the return path.')}</span></div>
 </section>;
};

const Module04Pitfall:React.FC<{pitfall?:string;language:'th'|'en'}>=({pitfall,language})=>pitfall?<aside className="mt-4 flex gap-2 border-l-2 border-amber-400 bg-amber-400/[.06] px-3 py-2 text-sm text-slate-400"><span className="font-bold text-amber-300">{language==='th'?'จุดที่มักพลาด: ':'Common pitfall: '}</span>{pitfall}</aside>:null;
