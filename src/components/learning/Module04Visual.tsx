import React,{useEffect,useState}from'react';
import{AnimatePresence,motion,useReducedMotion}from'motion/react';
import{Check,Monitor,Play,RefreshCw,Router,Server,StepForward,Terminal}from'lucide-react';
import{LearningVisualShell,NetworkDevice}from'./Module01VisualPrimitives';

type Props={index:number;language:'th'|'en'};
type Language=Props['language'];
const tr=(language:Language,th:string,en:string)=>language==='th'?th:en;

function useSequence(max:number,initial=max){
 const reduce=useReducedMotion();
 const[step,setStep]=useState(initial);const[running,setRunning]=useState(false);
 useEffect(()=>{if(!running)return;if(reduce){setStep(max);setRunning(false);return}if(step>=max){setRunning(false);return}const timer=window.setTimeout(()=>setStep(value=>value+1),430);return()=>window.clearTimeout(timer)},[max,reduce,running,step]);
 const replay=()=>{setStep(0);setRunning(true)};
 const advance=()=>{setRunning(false);setStep(value=>value>=max?0:value+1)};
 return{step,setStep,running,replay,advance,reduce:Boolean(reduce)};
}

const Label=({children}:{children:React.ReactNode})=><span className="module04-label">{children}</span>;
const Code=({children}:{children:React.ReactNode})=><code className="module04-code">{children}</code>;
const Control=({children,onClick,active=false,label}:{children:React.ReactNode;onClick:()=>void;active?:boolean;label?:string;key?:React.Key})=><motion.button type="button" whileTap={{scale:.97}} onClick={onClick} aria-pressed={active||undefined} aria-label={label} className={`module04-control ${active?'is-selected':''}`}>{children}</motion.button>;
const TerminalBox=({language,children}:{language:Language;children:React.ReactNode})=><div className="module04-terminal"><div><Terminal size={14}/><Label>{tr(language,'เทอร์มินัล IOS','IOS TERMINAL')}</Label></div><pre><code>{children}</code></pre></div>;

const PacketLink=({runKey=0,reverse=false,failed=false,reduce=false,delay=0}:{runKey?:number;reverse?:boolean;failed?:boolean;reduce?:boolean;delay?:number})=><div className={`module04-network-link ${failed?'is-failed':''}`} aria-hidden="true"><AnimatePresence mode="popLayout">{runKey>0&&<motion.span key={`${runKey}-${reverse}`} initial={reduce?false:{left:reverse?'88%':'5%',opacity:0}} animate={{left:failed?'52%':reverse?'5%':'88%',opacity:1}} transition={{duration:reduce?0:.65,delay:reduce?0:delay,ease:'easeInOut'}}/>}</AnimatePresence></div>;

function RoutingDecision({language}:Pick<Props,'language'>){
 const{step,setStep,running,replay,advance}=useSequence(6);
 const routes=[['C','192.168.1.0/24','G0/0'],['S','192.168.0.0/16','via 10.0.0.6'],['S','192.168.2.0/24','via 10.0.0.2'],['S*','0.0.0.0/0','via 10.0.0.2']];
 const evaluated=(index:number)=>step>=2&&((step===2&&index===1)||(step===3&&index===2)||(step===4&&index===3)||(step>=5&&index===2));
 return <LearningVisualShell className="module04-visual" title={tr(language,'การตัดสินใจเลือกเส้นทาง','ROUTING DECISION')}>
  <div className="module04-lookup-grid"><motion.div className="module04-packet" animate={{opacity:step>=1?1:.38,x:step>=1?0:-12}}><Label>{tr(language,'แพ็กเก็ตขาเข้า','INGRESS PACKET')}</Label><span>{tr(language,'ปลายทาง','Destination')}</span><b>192.168.2.10</b></motion.div>
   <div className="module04-route-table"><header><b>R1# show ip route</b><small>{tr(language,'กำลังค้นหา','LOOKUP')}</small></header>{routes.map(([code,prefix,hop],index)=><button type="button" key={prefix} onClick={()=>setStep(index===2?5:Math.max(2,index+1))} className={`${evaluated(index)?'is-inspected':''} ${step>=5&&index===2?'is-winning':''}`}><b>{code}</b><span>{prefix}</span><span>{hop}</span>{step>=5&&index===2&&<em>{tr(language,'เลือกแล้ว','SELECTED')}</em>}</button>)}</div>
   <motion.div className="module04-forward" animate={{opacity:step>=6?1:.35,x:step>=6?0:10}}><Label>{tr(language,'ส่งต่อ','EGRESS')}</Label><b>G0/1</b><span>Next Hop <Code>10.0.0.2</Code></span>{step>=5&&<small>Longest Prefix Match<br/><strong>/24 &gt; /16 &gt; /0</strong></small>}</motion.div>
  </div><div className="module04-controls"><Control onClick={replay} label={tr(language,'เล่นการค้นหาเส้นทางอีกครั้ง','Replay route lookup')}><RefreshCw size={14}/>{tr(language,'เล่นอีกครั้ง','Replay')}</Control><Control onClick={advance} label={tr(language,'แสดงทีละขั้น','Step through route lookup')}><StepForward size={14}/>{tr(language,'ทีละขั้น','Step Through')}</Control>{running&&<span>{tr(language,'กำลังประเมินเส้นทาง…','Evaluating routes…')}</span>}</div>
 </LearningVisualShell>;
}

function RoutingTable({language}:Pick<Props,'language'>){
 const[row,setRow]=useState(2);
 const rows=[['C','192.168.1.0/24','directly','G0/0','Connected'],['L','192.168.1.1/32','local','G0/0','Local'],['S','192.168.2.0/24','10.0.0.2','G0/1','Static'],['S*','0.0.0.0/0','10.0.0.2','G0/1','Candidate Default']];
 const select=(index:number)=>setRow(index);
 return <LearningVisualShell className="module04-visual" title={tr(language,'ตารางกำหนดเส้นทางของ R1','R1 ROUTING TABLE')}><div className="module04-console-grid"><div className="module04-route-table overflow-x-auto"><header><b>R1# show ip route</b></header><table><thead><tr><th>{tr(language,'รหัส','CODE')}</th><th>{tr(language,'เครือข่าย','NETWORK')}</th><th>NEXT HOP</th><th>INTERFACE</th></tr></thead><tbody>{rows.map((item,index)=><tr key={item[1]} className={row===index?'is-inspected':''} tabIndex={0} onClick={()=>select(index)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select(index)}}}><td>{item[0]}</td><td>{item[1]}</td><td>{item[2]}</td><td>{item[3]}</td></tr>)}</tbody></table><footer>{[['C','Connected'],['L','Local'],['S','Static'],['S*','Default']].map(item=><span key={item[0]}>{item[0]} = {item[1]}</span>)}</footer></div>
   <AnimatePresence mode="wait"><motion.aside key={row} className="module04-detail" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-5}}><Label>{tr(language,'รายละเอียดเส้นทาง','ROUTE DETAIL')}</Label><h3>{rows[row][0]} · {rows[row][4]}</h3><p>{tr(language,`เส้นทาง ${rows[row][4]} สำหรับ ${rows[row][1]}`,`${rows[row][4]} route for ${rows[row][1]}.`)}</p><dl><div><dt>Next Hop</dt><dd>{rows[row][2]}</dd></div><div><dt>Exit Interface</dt><dd>{rows[row][3]}</dd></div></dl></motion.aside></AnimatePresence></div></LearningVisualShell>;
}

function ConnectedRoutes({language}:Pick<Props,'language'>){
 const[status,setStatus]=useState<'up'|'down'>('up');const up=status==='up';
 return <LearningVisualShell className="module04-visual" title={tr(language,'อินเทอร์เฟซและเส้นทางที่สร้างอัตโนมัติ','INTERFACES & AUTOMATIC ROUTES')}><div className="module04-control-row"><p>{tr(language,'เปลี่ยนสถานะ G0/0 เพื่อดูผลใน Routing Table','Change G0/0 state to see its routing-table effect.')}</p><div><Control onClick={()=>setStatus('up')} active={up}>● UP</Control><Control onClick={()=>setStatus('down')} active={!up}>● DOWN</Control></div></div><div className="module04-connected-grid"><div className="module04-router-face"><div className={`module04-port ${up?'is-up':'is-down'}`}><i/><b>G0/0</b><code>192.168.1.1/24</code><span>● {up?'UP / UP':'DOWN / DOWN'}</span></div><motion.div animate={{scale:up?1:.96,opacity:up?1:.65}}><NetworkDevice type="router" label="R1" selected={up}/></motion.div><div className="module04-port is-up"><i/><b>G0/1</b><code>10.0.0.1/30</code><span>● UP / UP</span></div></div><div className="module04-generated"><Label>{tr(language,'เส้นทางอัตโนมัติ','AUTOMATIC ROUTES')}</Label><AnimatePresence>{up?<motion.div key="routes" initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-8}}><code>C&nbsp;&nbsp;192.168.1.0/24</code><code>L&nbsp;&nbsp;192.168.1.1/32</code></motion.div>:<motion.p key="empty" initial={{opacity:0}} animate={{opacity:1}}>{tr(language,'G0/0 หยุดทำงาน: C และ L route ถูกลบออก','G0/0 is down: its C and L routes are removed.')}</motion.p>}</AnimatePresence></div></div></LearningVisualShell>;
}

function NextHop({language}:Pick<Props,'language'>){
 const{step,replay,advance,reduce}=useSequence(3);
 const stages=[[tr(language,'เส้นทางปลายทาง','Destination route'),'192.168.2.0/24'],['Next Hop','10.0.0.2'],[tr(language,'เครือข่ายที่เชื่อมต่อโดยตรง','Connected network'),'10.0.0.0/30'],['Exit Interface','G0/1']];
 return <LearningVisualShell className="module04-visual" title={tr(language,'การค้นหา Next Hop แบบ Recursive','RECURSIVE NEXT-HOP LOOKUP')}><div className="module04-next-grid"><div className="module04-topology"><NetworkDevice type="router" label="R1 · 10.0.0.1" selected={step>=2}/><PacketLink runKey={step>=3?step:0} reduce={reduce}/><NetworkDevice type="router" label="R2 · 10.0.0.2" selected={step>=1}/><small>G0/1&nbsp;&nbsp; 10.0.0.0/30 &nbsp;&nbsp;G0/0</small></div><div className="module04-resolution">{stages.map((item,index)=><motion.button type="button" key={item[0]} onClick={()=>advance()} animate={{opacity:index<=step?1:.38,x:index===step?4:0}} className={index===step?'is-active':''}><span>{item[0]}</span><code>{item[1]}</code>{index<stages.length-1&&<i>↓</i>}</motion.button>)}</div></div><div className="module04-controls"><Control onClick={replay}><Play size={14}/>{tr(language,'ดู Recursive Lookup','Show Recursive Lookup')}</Control><Control onClick={advance}><StepForward size={14}/>{tr(language,'ขั้นถัดไป','Next Step')}</Control></div></LearningVisualShell>;
}

function StaticTypes({language}:Pick<Props,'language'>){
 const[type,setType]=useState<'recursive'|'interface'|'specified'>('recursive');
 const types={recursive:{label:'Recursive',command:'ip route 192.168.2.0 255.255.255.0 10.0.0.2',focus:'NEXT HOP = 10.0.0.2'},interface:{label:'Exit Interface',command:'ip route 192.168.2.0 255.255.255.0 g0/1',focus:'EXIT INTERFACE = G0/1'},specified:{label:'Fully Specified',command:'ip route 192.168.2.0 255.255.255.0 g0/1 10.0.0.2',focus:'G0/1 + NEXT HOP = 10.0.0.2'}};
 const current=types[type];
 return <LearningVisualShell className="module04-visual" title={tr(language,'เปรียบเทียบชนิด Static Route','STATIC ROUTE TYPES')}><div className="module04-tabs">{(Object.keys(types)as Array<keyof typeof types>).map(key=><Control key={key} onClick={()=>setType(key)} active={type===key}>{types[key].label}</Control>)}</div><AnimatePresence mode="wait"><motion.div key={type} className="module04-command-grid" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-5}}><TerminalBox language={language}>{current.command}</TerminalBox><aside><Label>{tr(language,'ค่าที่ระบุ','ACTIVE TOKENS')}</Label><strong>{current.focus}</strong><div><Router size={18}/> R1 <span/> R2</div></aside></motion.div></AnimatePresence></LearningVisualShell>;
}

function DefaultRoute({language}:Pick<Props,'language'>){
 const[destination,setDestination]=useState<'specific'|'fallback'>('specific');const fallback=destination==='fallback';
 return <LearningVisualShell className="module04-visual" title={tr(language,'การค้นหาเส้นทางเฉพาะและเส้นทางปริยาย','SPECIFIC VS DEFAULT LOOKUP')}><div className="module04-tabs"><Control onClick={()=>setDestination('specific')} active={!fallback}>192.168.2.10</Control><Control onClick={()=>setDestination('fallback')} active={fallback}>172.16.1.100</Control></div><AnimatePresence mode="wait"><motion.div key={destination} className="module04-default-grid" initial={{opacity:0,x:8}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-8}}><div><Label>{tr(language,'ปลายทาง','DESTINATION')}</Label><strong>{fallback?'172.16.1.100':'192.168.2.10'}</strong></div><div className={fallback?'is-muted':'is-match'}><small>{tr(language,'ตรวจเส้นทางเฉพาะก่อน','CHECK SPECIFIC FIRST')}</small><code>192.168.2.0/24</code><span>{fallback?'✕ NO MATCH':'✓ MATCH'}</span></div><div className={fallback?'is-match':'is-muted'}><small>{tr(language,'เส้นทางสำรองลำดับสุดท้าย','DEFAULT LAST')}</small><code>S* 0.0.0.0/0</code><span>{fallback?'✓ FALLBACK':'STANDBY'}</span></div></motion.div></AnimatePresence><div className="module04-default-path"><span>{tr(language,'แพ็กเก็ต','PACKET')}</span><PacketLink runKey={fallback?2:1}/><code>{fallback?'10.0.0.2 · DEFAULT':'10.0.0.2 · /24'}</code></div></LearningVisualShell>;
}

function Troubleshooting({language}:Pick<Props,'language'>){
 const[mode,setMode]=useState<'success'|'missing-return'>('success');const[runKey,setRunKey]=useState(1);const failed=mode==='missing-return';const reduce=Boolean(useReducedMotion());
 const choose=(value:typeof mode)=>{setMode(value);setRunKey(key=>key+1)};
 return <LearningVisualShell className="module04-visual" title={tr(language,'เส้นทางไปและเส้นทางตอบกลับ','FORWARD & RETURN PATH')}><div className="module04-tabs"><Control onClick={()=>choose('success')} active={!failed}>{tr(language,'เส้นทางปกติ','Successful Path')}</Control><Control onClick={()=>choose('missing-return')} active={failed}>{tr(language,'ไม่มี Return Route','Missing Return Route')}</Control></div><div className="module04-path"><NetworkDevice type="pc" label="PC-A"/><PacketLink runKey={runKey} reduce={reduce} delay={0}/><NetworkDevice type="router" label="R1"/><PacketLink runKey={runKey} reduce={reduce} delay={.55}/><NetworkDevice type="router" label="R2" selected={failed}/><PacketLink runKey={runKey} reduce={reduce} delay={1.1}/><NetworkDevice type="server" label="PC-B"/></div><div className="module04-return"><span>{tr(language,'ขาไป','FORWARD')} ✓ PC-A → R1 → R2 → PC-B</span><motion.span key={`${mode}-${runKey}`} initial={{opacity:0}} animate={{opacity:1}} transition={{delay:reduce?0:1.7}} className={failed?'is-failed':''}>{failed?'✕ PC-B → R2 → X · NO RETURN ROUTE 192.168.1.0/24':`${tr(language,'ขากลับ','RETURN')} ✓ PC-B → R2 → R1 → PC-A`}</motion.span></div><div className="module04-controls"><Control onClick={()=>setRunKey(key=>key+1)}><RefreshCw size={14}/>{tr(language,'เล่นอีกครั้ง','Replay')}</Control></div></LearningVisualShell>;
}

function IPv6Fundamentals({language}:Pick<Props,'language'>){
 const[segment,setSegment]=useState(0);const[compressed,setCompressed]=useState(false);
 const segments=[['2001:DB8:1::/64',tr(language,'ส่วนเครือข่าย','Network Prefix')],['::10',tr(language,'รหัสอินเทอร์เฟซ','Interface ID')],['/64',tr(language,'ความยาว Prefix','Prefix Length')]];
 return <LearningVisualShell className="module04-visual" title={tr(language,'ตัววิเคราะห์ที่อยู่ IPv6','IPv6 ADDRESS INSPECTOR')}><motion.button layout type="button" onClick={()=>setCompressed(value=>!value)} className="module04-ipv6-address">{compressed?'2001:DB8::10':'2001:0DB8:0000:0000:0000:0000:0000:0010'}</motion.button><div className="module04-segments">{segments.map((item,index)=><Control key={item[1]} onClick={()=>setSegment(index)} active={segment===index}><code>{item[0]}</code><span>{item[1]}</span></Control>)}</div><div className="module04-ipv6-meta"><span><Code>FE80::1</Code> · Link-local</span><span><Code>2001:DB8:1::10</Code> · Global Unicast</span><button type="button" onClick={()=>setCompressed(value=>!value)}>{tr(language,'สลับ Zero Compression','Toggle Zero Compression')}</button></div></LearningVisualShell>;
}

function IPv6Static({language}:Pick<Props,'language'>){
 const{step,replay,advance}=useSequence(2);const lines=['R1(config)# ipv6 unicast-routing','R1(config)# ipv6 route 2001:DB8:ACAD:C::/64 2001:DB8:ACAD:2::2','R1# show ipv6 route'];
 return <LearningVisualShell className="module04-visual" title="IPv6 STATIC ROUTE"><div className="module04-command-grid"><div className="module04-topology vertical"><NetworkDevice type="router" label={step>=0?'R1 · FORWARDING ON':'R1' } selected={step>=0}/><span/><code>2001:DB8:ACAD:2::/64</code><span/><NetworkDevice type="router" label="R2 · 2001:DB8:ACAD:2::2" selected={step>=1}/></div><TerminalBox language={language}>{lines.slice(0,step+1).join('\n')}{step>=2?'\nS   2001:DB8:ACAD:C::/64 [1/0]\n    via 2001:DB8:ACAD:2::2':''}</TerminalBox></div><div className="module04-controls"><Control onClick={replay}><Play size={14}/>{tr(language,'เล่นตัวอย่าง','Run Example')}</Control><Control onClick={advance}><StepForward size={14}/>{tr(language,'ขั้นถัดไป','Next Step')}</Control></div></LearningVisualShell>;
}

function Slaac({language}:Pick<Props,'language'>){
 const{step,replay,advance,reduce}=useSequence(5);const labels=['RS','RA',tr(language,'รับ Prefix','PREFIX'),tr(language,'สร้างที่อยู่','ADDRESS'), 'DAD'];
 return <LearningVisualShell className="module04-visual" title={tr(language,'ลำดับการทำงานของ SLAAC','SLAAC PACKET EXCHANGE')}><div className="module04-slaac"><div><Monitor/><b>HOST</b></div><div className="module04-slaac-lanes"><div className={step===0?'is-active':''}>RS <span>────────→</span>{step===0&&<motion.i initial={reduce?false:{left:'5%'}} animate={{left:'92%'}} transition={{duration:.7}}/>}</div><div className={step===1?'is-active':''}><span>←────────</span> RA{step===1&&<motion.i initial={reduce?false:{left:'92%'}} animate={{left:'5%'}} transition={{duration:.7}}/>}</div><AnimatePresence mode="wait"><motion.p key={step} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>{step>=2?`${labels[Math.min(step,4)]}: ${step===2?'2001:DB8:1::/64':step===3?'2001:DB8:1::10':step>=4?'✓ COMPLETE':''}`:tr(language,'แลกเปลี่ยน ICMPv6 ระหว่าง Host และ Router','ICMPv6 exchange between host and router')}</motion.p></AnimatePresence></div><div><Router/><b>ROUTER</b></div></div><div className="module04-controls"><Control onClick={replay}><RefreshCw size={14}/>{tr(language,'เล่นใหม่','Replay')}</Control><Control onClick={advance}><StepForward size={14}/>{tr(language,'ทีละขั้น','Step Through')}</Control></div></LearningVisualShell>;
}

function Summary({language}:Pick<Props,'language'>){
 const[active,setActive]=useState(0);const items=language==='th'?['Interface','เส้นทางปลายทาง','Next Hop','Default Route','Return Path','IPv6']:['Interface','Destination Route','Next Hop','Default Route','Return Path','IPv6'];
 return <LearningVisualShell className="module04-visual" title={tr(language,'รายการตรวจสอบการกำหนดเส้นทาง','ROUTING CHECKLIST')}><div className="module04-path"><NetworkDevice type="pc" label="PC-A" selected={active===0}/><div className="module04-network-link"/><NetworkDevice type="router" label="R1" selected={[1,3].includes(active)}/><div className="module04-network-link"/><NetworkDevice type="router" label={active===2?'R2 · 10.0.0.2':'R2'} selected={active===2}/><div className="module04-network-link"/><NetworkDevice type="server" label={active===5?'PC-B · 2001:DB8::10':'PC-B'} selected={[4,5].includes(active)}/></div><div className="module04-checks">{items.map((item,index)=><Control key={item} onClick={()=>setActive(index)} active={active===index}><Check size={14}/>{item}</Control>)}</div><p className="module04-summary-result">{active===4?`${tr(language,'เส้นทางตอบกลับ','Return Path')}: PC-B → R2 → R1 → PC-A`:active===5?'IPv6: Link-local · /64 · ipv6 unicast-routing':`${items[active]} ✓`}</p></LearningVisualShell>;
}

export const Module04Visual=({index,language}:Props)=>{
 const visuals=[<RoutingDecision language={language}/>,<RoutingTable language={language}/>,<ConnectedRoutes language={language}/>,<NextHop language={language}/>,<StaticTypes language={language}/>,<DefaultRoute language={language}/>,<Troubleshooting language={language}/>,<IPv6Fundamentals language={language}/>,<IPv6Static language={language}/>,<Slaac language={language}/>,<Summary language={language}/>];
 return visuals[index]??null;
};
