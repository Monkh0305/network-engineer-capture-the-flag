import React from'react';
import{Check}from'lucide-react';
import{motion,useReducedMotion}from'motion/react';
import type{LearningModuleMeta}from'../../content/learning/curriculum';
import{module01ExpandedSections,module01SectionFraming}from'../../content/learning/module01ExpandedContent';
import{Module01Visual}from'./Module01Visual';
import{Module01CommonMistake,Module01ProvenanceBadge,Module01Remember,Module01SourceFooter}from'./Module01Pedagogy';

const anchors=['network-concepts','network-devices','interfaces-ports','network-media','ethernet-cabling','straight-crossover','t568','link-status','connectivity-check','summary'];

export const Module01Section:React.FC<{module:LearningModuleMeta;index:number;language:'th'|'en'}>=({module,index,language})=>{
 const reduce=useReducedMotion();const framing=module01SectionFraming[index];const expanded=module01ExpandedSections[index];
 return <motion.section id={anchors[index]} className="learning-section module01-expanded-section scroll-mt-28" initial={reduce?false:{opacity:0,y:10}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.04}} transition={{duration:.35,ease:'easeOut'}}>
  <div className="learning-section-heading"><span className="learning-section-number">01.{index+1}</span><div className="min-w-0"><h2 className="learning-section-title">{module.sections[index][language]}</h2><p className="learning-section-intro">{framing.intro[language]}</p></div></div>
  <div className="module01-reading-blocks">{expanded.blocks.map((block,blockIndex)=><article key={block.heading.en}>{!(index===4&&blockIndex>0&&expanded.blocks[blockIndex-1]?.kind===block.kind)&&<Module01ProvenanceBadge kind={block.kind} language={language}/>}<h3>{block.heading[language]}</h3><p>{block.body[language]}</p>{block.points&&<ul>{block.points.map(point=><li key={point.en}><Check aria-hidden="true"/>{point[language]}</li>)}</ul>}</article>)}</div>
  <motion.div initial={reduce?false:{opacity:0,y:8}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.12}} transition={{duration:.35,delay:.08}}><Module01Visual index={index} language={language}/></motion.div>
  <Module01CommonMistake language={language}>{framing.mistake[language]}</Module01CommonMistake>
  <Module01Remember language={language} items={expanded.remember}/>
  <Module01SourceFooter language={language} sources={expanded.sources}/>
 </motion.section>;
};
