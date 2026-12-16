import { Router } from 'express';
import { db } from './db.ts';
import { getAuthenticatedUser } from './auth.ts';
import { logActivity } from './activity.ts';
import { deleteStoredLabFile, runUpload, sendStoredFile } from './adminPacketTracer.ts';
import { FlagConfigError, hashFlag, isValidFlagFormat, normalizeFlag } from './flags.ts';
import { parseDriveUrl, parseJson } from './variants.ts';

// Admin management of mission variants (migration 010). Flags are stored only as
// hashFlag() digests; no response contains flag_hash or a raw flag.
export const adminVariantsRouter = Router();

const submissionResults = new Set(['correct', 'incorrect', 'other_variant']);

const variantSelect = `v.id,v.mission_id AS missionId,m.title AS missionTitle,v.name,v.description,v.scenario_text AS scenarioText,
  v.topology_json AS topologyJson,v.checklists_json AS checklistsJson,v.is_active AS isActive,
  CASE WHEN v.flag_hash IS NOT NULL AND v.flag_hash<>'' THEN 1 ELSE 0 END AS hasFlag,
  v.pka_original_filename AS pkaFilename,v.pka_file_size AS pkaFileSize,v.pka_uploaded_at AS pkaUploadedAt,v.pka_drive_url AS driveUrl,
  (SELECT COUNT(*) FROM variant_assignments a WHERE a.variant_id=v.id) AS assignmentCount,
  v.created_at AS createdAt,v.updated_at AS updatedAt`;

function formatVariant(row: any) {
  if (!row) return null;
  const { topologyJson, checklistsJson, ...rest } = row;
  const checklists = parseJson<unknown>(checklistsJson, []);
  return {
    ...rest,
    topology: parseJson<unknown>(topologyJson, null),
    checklists: Array.isArray(checklists) ? checklists : [],
    isActive: Boolean(Number(rest.isActive)),
    hasFlag: Boolean(Number(rest.hasFlag)),
    assignmentCount: Number(rest.assignmentCount),
  };
}

function variantById(id: number) {
  return formatVariant(db.prepare(`SELECT ${variantSelect} FROM variants v JOIN missions m ON m.id=v.mission_id WHERE v.id=?`).get(id));
}

interface VariantInput {
  name: string; description: string; scenarioText: string; topologyJson: string; checklistsJson: string; isActive: boolean; flag: string | null;
  // undefined = not sent (PUT keeps the stored link), null = no link.
  driveUrl: string | null | undefined;
}

function parseVariantBody(body: any, requireFlag: boolean): { value?: VariantInput; error?: string } {
  const name = String(body?.name ?? '').trim();
  if (!name || name.length > 120) return { error: 'Name must contain 1-120 characters' };
  const description = String(body?.description ?? '').trim();
  const scenarioText = String(body?.scenarioText ?? '').trim();
  if (description.length > 2000 || scenarioText.length > 10000) return { error: 'Description or scenario is too long' };
  let topology = body?.topology ?? {};
  if (typeof topology === 'string') { try { topology = JSON.parse(topology); } catch { return { error: 'Topology must be valid JSON' }; } }
  if (!topology || typeof topology !== 'object' || Array.isArray(topology)) return { error: 'Topology must be a JSON object' };
  let checklists = body?.checklists ?? [];
  if (typeof checklists === 'string') { try { checklists = JSON.parse(checklists); } catch { return { error: 'Checklists must be valid JSON' }; } }
  if (!Array.isArray(checklists)) return { error: 'Checklists must be an array' };
  if (body?.isActive !== undefined && typeof body.isActive !== 'boolean') return { error: 'isActive must be boolean' };
  const rawFlag = body?.flag === undefined || body?.flag === null || body?.flag === '' ? null : String(body.flag);
  if (requireFlag && rawFlag === null) return { error: 'Flag is required' };
  if (rawFlag !== null && !isValidFlagFormat(rawFlag)) return { error: 'Flag must use the FLAG{...} format' };
  let driveUrl: string | null | undefined;
  if (body?.driveUrl === undefined) driveUrl = undefined;
  else if (body.driveUrl === null || body.driveUrl === '') driveUrl = null;
  else {
    driveUrl = parseDriveUrl(body.driveUrl);
    if (!driveUrl) return { error: 'Drive link must be an https://drive.google.com or https://docs.google.com URL' };
  }
  return { value: { name, description, scenarioText, topologyJson: JSON.stringify(topology), checklistsJson: JSON.stringify(checklists), isActive: body?.isActive !== false, flag: rawFlag, driveUrl } };
}

function conflictError(missionId: number, name: string, flagHash: string | null, excludeId: number | null, rawFlag: string | null = null): string | null {
  const exclude = excludeId ? ' AND id<>?' : '';
  if (db.prepare(`SELECT id FROM variants WHERE mission_id=? AND name=?${exclude}`).get(...(excludeId ? [missionId, name, excludeId] : [missionId, name]))) {
    return 'A variant with this name already exists for the mission';
  }
  if (flagHash) {
    if (db.prepare(`SELECT id FROM variants WHERE flag_hash=?${exclude}`).get(...(excludeId ? [flagHash, excludeId] : [flagHash]))) return 'This flag is already used by another variant';
  }
  // The legacy mission flag was sent to learners in the past, so it must not become a variant flag.
  if (rawFlag !== null) {
    const mission = db.prepare('SELECT target_flag FROM missions WHERE id=?').get(missionId) as { target_flag: string } | undefined;
    if (mission && normalizeFlag(mission.target_flag) === normalizeFlag(rawFlag)) return 'Variant flag must differ from the mission legacy flag';
  }
  return null;
}

adminVariantsRouter.get('/', (req, res) => {
  try {
    const missionId = req.query.missionId ? Number(req.query.missionId) : null;
    if (missionId !== null && (!Number.isInteger(missionId) || missionId <= 0)) return res.status(400).json({ error: 'Invalid mission id' });
    const rows = db.prepare(`SELECT ${variantSelect} FROM variants v JOIN missions m ON m.id=v.mission_id
      ${missionId ? 'WHERE v.mission_id=?' : ''} ORDER BY m.order_index,v.mission_id,v.id`).all(...(missionId ? [missionId] : []));
    res.json({ variants: (rows as any[]).map(formatVariant) });
  } catch (error: any) {
    console.error('Admin variants list failed', error);
    res.status(500).json({ error: 'Unable to load variants' });
  }
});

adminVariantsRouter.get('/submissions', (req, res) => {
  try {
    const page = Math.min(10000, Math.max(1, Math.floor(Number(req.query.page) || 1)));
    const pageSize = Math.min(200, Math.max(1, Math.floor(Number(req.query.pageSize) || 50)));
    const clauses: string[] = []; const params: Array<string | number> = [];
    for (const [key, column] of [['missionId', 'f.mission_id'], ['roomId', 'f.room_id'], ['userId', 'f.user_id']] as const) {
      if (req.query[key] === undefined || req.query[key] === '') continue;
      const value = Number(req.query[key]);
      if (!Number.isInteger(value) || value <= 0) return res.status(400).json({ error: `Invalid ${key}` });
      clauses.push(`${column}=?`); params.push(value);
    }
    if (req.query.result) {
      const result = String(req.query.result);
      if (!submissionResults.has(result)) return res.status(400).json({ error: 'Invalid result filter' });
      clauses.push('f.result=?'); params.push(result);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const total = Number((db.prepare(`SELECT COUNT(*) AS count FROM flags f ${where}`).get(...params) as { count: number }).count);
    const submissions = db.prepare(`SELECT f.id,f.user_id AS userId,u.username,f.mission_id AS missionId,m.title AS missionTitle,
      f.variant_id AS variantId,v.name AS variantName,f.matched_variant_id AS matchedVariantId,mv.name AS matchedVariantName,
      f.room_id AS roomId,r.code AS roomCode,f.result,f.submitted_at AS submittedAt
      FROM flags f JOIN users u ON u.id=f.user_id JOIN missions m ON m.id=f.mission_id
      LEFT JOIN variants v ON v.id=f.variant_id LEFT JOIN variants mv ON mv.id=f.matched_variant_id
      LEFT JOIN competition_rooms r ON r.id=f.room_id
      ${where} ORDER BY f.submitted_at DESC,f.id DESC LIMIT ? OFFSET ?`).all(...params, pageSize, (page - 1) * pageSize);
    res.json({ submissions, total, page, pageSize });
  } catch (error: any) {
    console.error('Admin flag submissions failed', error);
    res.status(500).json({ error: 'Unable to load flag submissions' });
  }
});

adminVariantsRouter.get('/disqualifications', (req, res) => {
  try {
    const roomId = req.query.roomId ? Number(req.query.roomId) : null;
    if (roomId !== null && (!Number.isInteger(roomId) || roomId <= 0)) return res.status(400).json({ error: 'Invalid room id' });
    const disqualifications = db.prepare(`SELECT d.id,d.room_id AS roomId,r.code AS roomCode,d.user_id AS userId,u.username,
      d.mission_id AS missionId,m.title AS missionTitle,d.assigned_variant_id AS assignedVariantId,d.submitted_variant_id AS submittedVariantId,
      d.reason,d.created_at AS createdAt
      FROM competition_disqualifications d JOIN users u ON u.id=d.user_id JOIN competition_rooms r ON r.id=d.room_id
      LEFT JOIN missions m ON m.id=d.mission_id ${roomId ? 'WHERE d.room_id=?' : ''}
      ORDER BY d.created_at DESC,d.id DESC LIMIT 500`).all(...(roomId ? [roomId] : []));
    res.json({ disqualifications });
  } catch (error: any) {
    console.error('Admin disqualifications failed', error);
    res.status(500).json({ error: 'Unable to load disqualifications' });
  }
});

// Undo a disqualification: the row is deleted (so a later one can be recorded again)
// and the member returns to active, or finished if every challenge is already solved.
// A room that ended only because everyone left 'active' (end_reason 'all_finished', e.g. the
// disqualified player was the last active member) is reopened while its time limit has not
// expired. Rooms ended by timeout, host or cancel are never reopened.
adminVariantsRouter.delete('/disqualifications/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT id,room_id,user_id,mission_id FROM competition_disqualifications WHERE id=?').get(id) as { id: number; room_id: number; user_id: number; mission_id: number | null } | undefined;
    if (!row) return res.status(404).json({ error: 'Disqualification not found' });
    const solved = Number((db.prepare('SELECT COUNT(*) AS count FROM competition_mission_solves WHERE room_id=? AND user_id=?').get(row.room_id, row.user_id) as { count: number }).count);
    const total = Number((db.prepare('SELECT COUNT(*) AS count FROM competition_room_missions WHERE room_id=?').get(row.room_id) as { count: number }).count);
    const memberStatus = total > 0 && solved >= total ? 'finished' : 'active';
    const room = db.prepare('SELECT status,end_reason,started_at,duration_seconds FROM competition_rooms WHERE id=?').get(row.room_id) as { status: string; end_reason: string | null; started_at: string | null; duration_seconds: number } | undefined;
    const reopen = memberStatus === 'active' && room?.status === 'finished' && room.end_reason === 'all_finished' && Boolean(room.started_at)
      && Date.now() < Date.parse(String(room.started_at)) + Number(room.duration_seconds) * 1000;
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM competition_disqualifications WHERE id=?').run(id);
      if (memberStatus === 'active') {
        db.prepare("UPDATE competition_members SET status='active',finished_at=NULL WHERE room_id=? AND user_id=? AND status<>'left'").run(row.room_id, row.user_id);
      }
      if (reopen) {
        db.prepare("UPDATE competition_rooms SET status='running',ended_at=NULL,end_reason=NULL WHERE id=? AND status='finished' AND end_reason='all_finished'").run(row.room_id);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    logActivity(getAuthenticatedUser(req).id, 'COMPETITION_DISQUALIFICATION_REVOKED', 'competition_room', Number(row.room_id), { userId: Number(row.user_id), missionId: row.mission_id === null ? null : Number(row.mission_id), roomReopened: reopen });
    res.json({ success: true, memberStatus, roomReopened: reopen });
  } catch (error: any) {
    console.error('Admin disqualification revoke failed', error);
    res.status(500).json({ error: 'Unable to revoke disqualification' });
  }
});

adminVariantsRouter.get('/:id', (req, res) => {
  try {
    const variant = variantById(Number(req.params.id));
    if (!variant) return res.status(404).json({ error: 'Variant not found' });
    res.json({ variant });
  } catch (error: any) {
    console.error('Admin variant load failed', error);
    res.status(500).json({ error: 'Unable to load variant' });
  }
});

adminVariantsRouter.post('/', (req, res) => {
  try {
    const missionId = Number(req.body?.missionId);
    if (!Number.isInteger(missionId) || missionId <= 0) return res.status(400).json({ error: 'A valid mission is required' });
    const parsed = parseVariantBody(req.body, true);
    if (!parsed.value) return res.status(400).json({ error: parsed.error });
    if (!db.prepare('SELECT id FROM missions WHERE id=?').get(missionId)) return res.status(404).json({ error: 'Mission not found' });
    const input = parsed.value;
    const flagHash = hashFlag(input.flag);
    const conflict = conflictError(missionId, input.name, flagHash, null, input.flag);
    if (conflict) return res.status(409).json({ error: conflict });
    const now = new Date().toISOString();
    const result = db.prepare(`INSERT INTO variants(mission_id,name,description,scenario_text,flag_hash,topology_json,checklists_json,is_active,pka_drive_url,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(missionId, input.name, input.description, input.scenarioText, flagHash, input.topologyJson, input.checklistsJson, input.isActive ? 1 : 0, input.driveUrl ?? null, now, now);
    const id = Number(result.lastInsertRowid);
    logActivity(getAuthenticatedUser(req).id, 'ADMIN_VARIANT_CREATED', 'variant', id, { missionId, hasDriveUrl: Boolean(input.driveUrl) });
    res.status(201).json({ variant: variantById(id) });
  } catch (error: any) {
    if (error instanceof FlagConfigError) { console.error('Variant flag refused:', error.message); return res.status(503).json({ error: 'Flag verification is not configured' }); }
    console.error('Admin variant create failed', error);
    res.status(500).json({ error: 'Unable to create variant' });
  }
});

adminVariantsRouter.put('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id,mission_id FROM variants WHERE id=?').get(id) as { id: number; mission_id: number } | undefined;
    if (!existing) return res.status(404).json({ error: 'Variant not found' });
    if (req.body?.missionId !== undefined && Number(req.body.missionId) !== Number(existing.mission_id)) return res.status(400).json({ error: 'A variant cannot move to another mission' });
    const parsed = parseVariantBody(req.body, false);
    if (!parsed.value) return res.status(400).json({ error: parsed.error });
    const input = parsed.value;
    const flagHash = input.flag === null ? null : hashFlag(input.flag);
    const conflict = conflictError(Number(existing.mission_id), input.name, flagHash, id, input.flag);
    if (conflict) return res.status(409).json({ error: conflict });
    const now = new Date().toISOString();
    db.prepare(`UPDATE variants SET name=?,description=?,scenario_text=?,topology_json=?,checklists_json=?,is_active=?,updated_at=? WHERE id=?`)
      .run(input.name, input.description, input.scenarioText, input.topologyJson, input.checklistsJson, input.isActive ? 1 : 0, now, id);
    if (flagHash) db.prepare('UPDATE variants SET flag_hash=?,updated_at=? WHERE id=?').run(flagHash, now, id);
    if (input.driveUrl !== undefined) db.prepare('UPDATE variants SET pka_drive_url=?,updated_at=? WHERE id=?').run(input.driveUrl, now, id);
    logActivity(getAuthenticatedUser(req).id, 'ADMIN_VARIANT_UPDATED', 'variant', id, { missionId: Number(existing.mission_id), flagChanged: Boolean(flagHash), driveUrlChanged: input.driveUrl !== undefined });
    res.json({ variant: variantById(id) });
  } catch (error: any) {
    if (error instanceof FlagConfigError) { console.error('Variant flag refused:', error.message); return res.status(503).json({ error: 'Flag verification is not configured' }); }
    console.error('Admin variant update failed', error);
    res.status(500).json({ error: 'Unable to update variant' });
  }
});

adminVariantsRouter.delete('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id,mission_id,pka_stored_filename FROM variants WHERE id=?').get(id) as { id: number; mission_id: number; pka_stored_filename: string | null } | undefined;
    if (!existing) return res.status(404).json({ error: 'Variant not found' });
    const assignments = Number((db.prepare('SELECT COUNT(*) AS count FROM variant_assignments WHERE variant_id=?').get(id) as { count: number }).count);
    if (assignments > 0) return res.status(409).json({ error: 'Learners already received this variant. Deactivate it instead (isActive: false).' });
    db.prepare('DELETE FROM variants WHERE id=?').run(id);
    deleteStoredLabFile(existing.pka_stored_filename);
    logActivity(getAuthenticatedUser(req).id, 'ADMIN_VARIANT_DELETED', 'variant', id, { missionId: Number(existing.mission_id) });
    res.json({ success: true });
  } catch (error: any) {
    console.error('Admin variant delete failed', error);
    res.status(500).json({ error: 'Unable to delete variant' });
  }
});

// Same validation, limits and storage as /api/admin/packet-tracer/upload.
adminVariantsRouter.post('/:id/pka', runUpload, (req, res) => {
  const file = req.file;
  const cleanupNewFile = () => deleteStoredLabFile(file?.filename);
  try {
    if (!file) return res.status(400).json({ error: 'Packet Tracer file is required' });
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id,mission_id,pka_stored_filename FROM variants WHERE id=?').get(id) as { id: number; mission_id: number; pka_stored_filename: string | null } | undefined;
    if (!existing) { cleanupNewFile(); return res.status(404).json({ error: 'Variant not found' }); }
    const now = new Date().toISOString();
    db.prepare('UPDATE variants SET pka_original_filename=?,pka_stored_filename=?,pka_mime_type=?,pka_file_size=?,pka_uploaded_at=?,updated_at=? WHERE id=?')
      .run(file.originalname, file.filename, file.mimetype, file.size, now, now, id);
    const replaced = Boolean(existing.pka_stored_filename);
    if (existing.pka_stored_filename && existing.pka_stored_filename !== file.filename) deleteStoredLabFile(existing.pka_stored_filename);
    const user = getAuthenticatedUser(req);
    logActivity(user.id, replaced ? 'PACKET_TRACER_REPLACED' : 'PACKET_TRACER_UPLOADED', 'variant', id, { missionId: Number(existing.mission_id), filename: file.originalname, fileSize: file.size });
    logActivity(user.id, 'ADMIN_FILE_UPLOADED', 'variant', id, { filename: file.originalname });
    res.status(replaced ? 200 : 201).json({ variant: variantById(id), replaced });
  } catch (error: any) {
    cleanupNewFile();
    console.error('Admin variant upload failed', error);
    res.status(500).json({ error: 'Unable to upload variant lab' });
  }
});

adminVariantsRouter.get('/:id/pka', (req, res) => {
  try {
    const row = db.prepare('SELECT pka_original_filename,pka_stored_filename FROM variants WHERE id=?').get(Number(req.params.id)) as { pka_original_filename: string | null; pka_stored_filename: string | null } | undefined;
    if (!row?.pka_stored_filename) return res.status(404).json({ error: 'Uploaded lab file not found' });
    if (!sendStoredFile(res, row.pka_stored_filename, row.pka_original_filename || 'lab.pka')) return res.status(410).json({ error: 'Stored lab file is missing' });
  } catch (error: any) {
    console.error('Admin variant download failed', error);
    if (!res.headersSent) res.status(500).json({ error: 'Unable to download variant lab' });
  }
});

adminVariantsRouter.delete('/:id/pka', (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT mission_id,pka_original_filename,pka_stored_filename FROM variants WHERE id=?').get(id) as { mission_id: number; pka_original_filename: string | null; pka_stored_filename: string | null } | undefined;
    if (!row?.pka_stored_filename) return res.status(404).json({ error: 'Uploaded lab file not found' });
    db.prepare('UPDATE variants SET pka_original_filename=NULL,pka_stored_filename=NULL,pka_mime_type=NULL,pka_file_size=NULL,pka_uploaded_at=NULL,updated_at=? WHERE id=?')
      .run(new Date().toISOString(), id);
    deleteStoredLabFile(row.pka_stored_filename);
    logActivity(getAuthenticatedUser(req).id, 'PACKET_TRACER_REMOVED', 'variant', id, { missionId: Number(row.mission_id), filename: row.pka_original_filename });
    res.json({ success: true });
  } catch (error: any) {
    console.error('Admin variant file delete failed', error);
    res.status(500).json({ error: 'Unable to delete variant lab' });
  }
});
