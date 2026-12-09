import React, { useEffect, useState } from 'react';
import { Download, FileArchive, FileCheck2, RotateCcw } from 'lucide-react';
import { api, apiUrl } from '../../services/api';
import type { LearningLabFile } from '../../types';
import { exercisePackUrl, packetTracerExercises } from '../../content/learning/packetTracerExercises';
import './LabDownloads.css';

export const LabDownloads:React.FC<{moduleId:string;language:'th'|'en'}>=({moduleId,language})=>{
 const th=language==='th';const [lab,setLab]=useState<LearningLabFile|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState(false);const [retry,setRetry]=useState(0);
 useEffect(()=>{let cancelled=false;setLoading(true);setLab(null);setError(false);void api.getLearningLabs().then(response=>{if(!cancelled)setLab(response.labs.find(file=>file.moduleId===moduleId)||null);}).catch(()=>{if(!cancelled)setError(true);}).finally(()=>{if(!cancelled)setLoading(false);});return()=>{cancelled=true;};},[moduleId,retry]);
 const exercise=packetTracerExercises[moduleId];
 return <div className="learning-lab-downloads">
  {lab&&<div className="learning-native-file"><FileCheck2 size={22}/><div><b>{th?'ไฟล์เปิดทำใน Packet Tracer':'Open in Packet Tracer'}</b><p>{lab.filename} · {(lab.size/1024/1024).toFixed(2)} MB</p></div><a href={apiUrl(lab.downloadUrl)} download={lab.filename}><Download size={16}/>{th?'ดาวน์โหลดไฟล์':'Download file'}</a></div>}
  <div className="learning-exercise-pack"><FileArchive size={22}/><div><b>{th?'ชุดแบบฝึกหัดประจำบท':'Module exercise pack'}</b><p>{th?'ZIP · โจทย์ แผนผัง ตาราง IP ใบงาน และ PDF ประกอบ':'ZIP · tasks, topology, addressing, worksheet, and source PDFs'}</p></div><a href={exercisePackUrl(moduleId)} download={`module-${moduleId}-exercise.zip`}><Download size={16}/>{th?'ดาวน์โหลดชุดฝึก':'Download pack'}</a></div>
  <p className="learning-lab-instructions">{th?'ชุด ZIP ให้สร้าง topology เอง: แตกไฟล์ เปิด lab-guide.html แล้วทำตามโจทย์ใน Packet Tracer ก่อนบันทึกงานเป็น .pkt':'Build your own topology with the ZIP: extract it, open lab-guide.html, complete the tasks in Packet Tracer, and save your work as .pkt.'}</p>
  {exercise.platformNote&&<p className="learning-lab-instructions">{th?exercise.platformNote:'Device commands and advanced features depend on the selected platform. Follow the compatibility notes in the lab guide.'}</p>}
  {loading?<small>{th?'กำลังตรวจไฟล์ .pkt/.pka ที่แนบ…':'Checking attached .pkt/.pka files…'}</small>:error?<small className="learning-lab-load-error">{th?'ตรวจไฟล์ที่แนบไม่สำเร็จ':'Unable to check attached files'} <button onClick={()=>setRetry(value=>value+1)}><RotateCcw size={13}/>{th?'ลองใหม่':'Retry'}</button></small>:!lab&&<small>{th?'ยังไม่มีไฟล์ .pkt/.pka สำเร็จรูปแนบในบทนี้ แอดมินสามารถเพิ่มได้ในหน้าจัดการการเรียนรู้':'No ready-made .pkt/.pka is attached yet. An administrator can add it under learning content management.'}</small>}
 </div>;
};
