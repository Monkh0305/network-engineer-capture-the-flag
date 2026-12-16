import React from 'react';
import { ExternalLink, PlayCircle } from 'lucide-react';
import type { LearningVideo } from '../../content/learning/modules';

// Accepts only real YouTube watch/short/embed links; anything else is shown as a plain external link.
const youtubeId = (value: string): string | null => {
 try {
  const url = new URL(value);
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.replace(/^www\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1) : ['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host) ? (url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.split('/').filter(Boolean).slice(-1)[0]) : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
 } catch { return null; }
};

// Renders nothing while a module has no verified videos (see module07to17Videos in module07to17Content.ts).
export const LessonVideos: React.FC<{ videos?: LearningVideo[]; language: 'th' | 'en' }> = ({ videos, language }) => {
 const th = language === 'th';
 if (!videos?.length) return null;
 return <section id="lesson-videos" className="module-end-section"><h2 className="flex items-center gap-2"><PlayCircle />{th ? 'วิดีโอประกอบบทเรียน' : 'Lesson videos'}</h2><div className="mt-3 grid gap-4 md:grid-cols-2">{videos.filter(video => video.url.startsWith('https://')).map(video => { const id = youtubeId(video.url); return <figure key={video.url} className="overflow-hidden rounded-xl border border-slate-700">{id ? <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${id}`} title={video.title[language]} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture" allowFullScreen /> : null}<figcaption className="flex items-center justify-between gap-2 p-3 text-sm"><span>{video.title[language]}</span><a href={video.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan-300 hover:underline" aria-label={`${video.title[language]} (${th ? 'เปิดในแท็บใหม่' : 'opens in a new tab'})`}><ExternalLink size={14} />{th ? 'เปิดบน YouTube' : 'Open on YouTube'}</a></figcaption></figure>; })}</div></section>;
};
