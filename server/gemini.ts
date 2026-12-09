import { GoogleGenAI } from '@google/genai';
import { Router } from 'express';
import { db } from './db.ts';

export const geminiRouter = Router();

const recentRequests = new Map<string, number>();
const minimumIntervalMs = 4_000;

geminiRouter.get('/status', (_req, res) => {
  res.json({ enabled: Boolean(process.env.GEMINI_API_KEY), model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' });
});

geminiRouter.post('/tutor', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'Gemini tutor is not configured' });

  const missionId = Number(req.body?.missionId);
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  const language = req.body?.language === 'en' ? 'en' : 'th';
  if (!Number.isInteger(missionId) || missionId <= 0 || question.length < 3 || question.length > 800) {
    return res.status(400).json({ error: 'A valid missionId and a question of 3-800 characters are required' });
  }

  const key = `${req.ip}:${missionId}`;
  const previous = recentRequests.get(key) || 0;
  if (Date.now() - previous < minimumIntervalMs) {
    return res.status(429).json({ error: 'Please wait a few seconds before asking again' });
  }
  recentRequests.set(key, Date.now());

  const mission = db.prepare(`
    SELECT title, description, category, difficulty, scenario_text, topology_json, checklists_json
    FROM missions WHERE id = ? AND status = 'published'
  `).get(missionId) as Record<string, unknown> | undefined;
  if (!mission) return res.status(404).json({ error: 'Mission not found' });

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      contents: `Mission context:\n${JSON.stringify(mission)}\n\nLearner question:\n${question}`,
      config: {
        systemInstruction: language === 'th'
          ? 'คุณเป็นผู้ช่วยสอนด้านเครือข่ายคอมพิวเตอร์ ให้คำแนะนำเป็นภาษาไทยแบบกระชับ ชี้แนวทางตรวจสอบทีละขั้น แต่อย่าเปิดเผยรหัสธง คำตอบสุดท้าย หรืออ้างว่าคุณได้สั่งงานอุปกรณ์จริง หากข้อมูลไม่พอให้บอกสิ่งที่ควรตรวจสอบเพิ่ม'
          : 'You are a concise computer-networking tutor. Guide the learner through diagnostic steps without revealing the flag or final answer, and never claim that you executed commands on a real device.',
        temperature: 0.3,
        maxOutputTokens: 500,
      },
    });
    const answer = response.text?.trim();
    if (!answer) throw new Error('Gemini returned an empty response');
    return res.json({ answer });
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : 'Gemini request failed' });
  }
});
