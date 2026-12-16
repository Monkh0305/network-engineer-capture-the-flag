import { Router } from 'express';
import multer, { MulterError } from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { db } from './db.ts';
import { requireAdmin, getAuthenticatedUser } from './auth.ts';
import { logActivity } from './activity.ts';
import { checkAndAwardAchievements } from './adminAchievements.ts';

export const learningLabsRouter=Router();
const isServerlessRuntime=Boolean(process.env.LAMBDA_TASK_ROOT||process.env.NETLIFY);
export const learningLabDirectory=isServerlessRuntime?path.join(os.tmpdir(),'network-ctf-learning-labs'):path.resolve('storage','learning-labs');
const maxBytes=25*1024*1024;
const validId=(id:string)=>/^(0[1-9]|1[0-7])$/.test(id);
interface LabRow { module_id:string;original_filename:string;stored_filename:string;file_size:number;updated_at:string }
const resolveFile=(name:string)=>/^[a-f0-9-]{36}\.(pkt|pka)$/.test(name)?path.join(learningLabDirectory,name):null;
const metadata=(row:LabRow)=>({moduleId:row.module_id,filename:row.original_filename,size:row.file_size,updatedAt:row.updated_at,downloadUrl:`/api/learning/labs/${row.module_id}/download`});
// Only these messages are safe to show; anything else could expose server paths.
const fileFilterMessages=new Set(['Only safe .pkt or .pka filenames are allowed','Unsupported Packet Tracer file type']);
const upload=multer({storage:multer.diskStorage({destination:learningLabDirectory,filename:(_,file,done)=>done(null,`${randomUUID()}${path.extname(file.originalname).toLowerCase()}`)}),limits:{fileSize:maxBytes,files:1,fields:0},fileFilter:(_,file,done)=>{
 const name=file.originalname;
 if(name.length>180||/^[. ]|[. ]$|[\\/\x00-\x1f<>:"|?*]/.test(name)||!['.pkt','.pka'].includes(path.extname(name).toLowerCase()))return done(new Error('Only safe .pkt or .pka filenames are allowed'));
 if(!['application/octet-stream','application/x-cisco-packet-tracer','application/vnd.cisco.packet-tracer','application/vnd.cisco.packet-tracer-activity'].includes(file.mimetype))return done(new Error('Unsupported Packet Tracer file type'));
 done(null,true);
}}).single('file');

learningLabsRouter.get('/',(_,res)=>{
 try{
  const rows=db.prepare('SELECT * FROM learning_module_labs ORDER BY module_id').all() as LabRow[];
  res.json({labs:rows.filter(row=>{const file=resolveFile(row.stored_filename);return file&&fs.existsSync(file);}).map(metadata)});
 }catch(err){console.error('Learning labs list failed',err);res.status(500).json({error:'Unable to load lesson files'});}
});
learningLabsRouter.get('/:moduleId/download',(req,res)=>{
 try{
  const id=String(req.params.moduleId);
  if(!validId(id))return res.status(400).json({error:'Invalid learning module'});
  const row=db.prepare('SELECT * FROM learning_module_labs WHERE module_id=?').get(id) as LabRow|undefined;
  const file=row&&resolveFile(row.stored_filename);
  if(!row||!file||!fs.existsSync(file))return res.status(404).json({error:'No Packet Tracer file is attached to this module'});
  const userId=getAuthenticatedUser(req).id;
  logActivity(userId,'PACKET_TRACER_DOWNLOADED','learning_module',Number(id),{filename:row.original_filename});
  checkAndAwardAchievements(userId);
  res.download(file,row.original_filename);
 }catch(err){console.error('Learning lab download failed',err);if(!res.headersSent)res.status(500).json({error:'Unable to download the lesson file'});}
});
learningLabsRouter.put('/:moduleId/file',requireAdmin,(req,res)=>{
 const id=String(req.params.moduleId);
 if(!validId(id))return res.status(400).json({error:'Invalid learning module'});
 upload(req,res,error=>{
  // Once the DB row points at the uploaded file it is the live lesson file and must be kept.
  let committed=false;
  try{
  if(error){
   const safe=error instanceof MulterError||(error instanceof Error&&fileFilterMessages.has(error.message));
   if(!safe)console.error('Learning lab upload failed',error);
   return res.status(error instanceof MulterError&&error.code==='LIMIT_FILE_SIZE'?413:400).json({error:safe?error.message:'Upload failed'});
  }
  if(!req.file)return res.status(400).json({error:'Choose a .pkt or .pka file'});
  if(!req.file.size){fs.unlinkSync(req.file.path);return res.status(400).json({error:'The file is empty'});}
  // Reject text/XML disguised as a native file; successful upload does not certify device compatibility.
  const handle=fs.openSync(req.file.path,'r');const head=Buffer.alloc(256);const count=fs.readSync(handle,head,0,head.length,0);fs.closeSync(handle);
  if(/^\s*(<\?xml|<PACKET_TRACER|<html|\{)/i.test(head.subarray(0,count).toString('utf8'))){fs.unlinkSync(req.file.path);return res.status(400).json({error:'This is text content, not a native Packet Tracer file'});}
  const previous=db.prepare('SELECT * FROM learning_module_labs WHERE module_id=?').get(id) as LabRow|undefined;
  try{
   db.prepare(`INSERT INTO learning_module_labs(module_id,original_filename,stored_filename,file_size,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(module_id) DO UPDATE SET original_filename=excluded.original_filename,stored_filename=excluded.stored_filename,file_size=excluded.file_size,updated_at=excluded.updated_at`).run(id,req.file.originalname,req.file.filename,req.file.size,new Date().toISOString());
   committed=true;
  }catch{fs.unlinkSync(req.file.path);return res.status(500).json({error:'Unable to save the lesson file'});}
  if(previous){const old=resolveFile(previous.stored_filename);if(old&&fs.existsSync(old))fs.unlinkSync(old);}
  const saved=db.prepare('SELECT * FROM learning_module_labs WHERE module_id=?').get(id) as LabRow;
  logActivity(getAuthenticatedUser(req).id,previous?'PACKET_TRACER_REPLACED':'PACKET_TRACER_UPLOADED','learning_module',Number(id),{filename:req.file.originalname});
  res.json({lab:metadata(saved)});
  }catch(err){
   // A sync throw here (fs or DB) must not crash the process or leave an orphan upload.
   console.error('Learning lab save failed',err);
   if(req.file&&!committed)fs.rmSync(req.file.path,{force:true});
   if(!res.headersSent)res.status(500).json({error:'Unable to save the lesson file'});
  }
 });
});
