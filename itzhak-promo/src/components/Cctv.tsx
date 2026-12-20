import React from 'react';
import {AbsoluteFill, useCurrentFrame, interpolate} from 'remotion';
import {FEEDS, FPS} from '../config';
import {Footage, hasAsset} from './media';

const BASE = new Date('2026-12-20T14:32:05');
export const stamp = (frame: number, offsetSec = 0) => {
  const d = new Date(BASE.getTime() + (frame / FPS + offsetSec) * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/** One live camera tile: real footage + realistic OSD (camera id, name, time, REC). */
export const CctvTile: React.FC<{index: number; scale?: number; detection?: {x: number; y: number; w: number; h: number; label: string; color?: string; show: number}}> = ({
  index,
  scale = 1,
  detection,
}) => {
  const frame = useCurrentFrame();
  const feed = FEEDS[index];
  const rec = Math.floor(frame / 15) % 2 === 0;
  const fs = 15 * scale;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <Footage file={feed.file} need={feed.label} compact startFrom={index * 37} />
      {detection && hasAsset(feed.file) && detection.show > 0 && (
        <div
          style={{
            position: 'absolute',
            left: `${detection.x}%`,
            top: `${detection.y}%`,
            width: `${detection.w}%`,
            height: `${detection.h}%`,
            border: `${2.5 * scale}px solid ${detection.color ?? '#33ff88'}`,
            opacity: detection.show,
            boxShadow: `0 0 ${10 * scale}px ${detection.color ?? '#33ff88'}`,
          }}
        >
          <div style={{position: 'absolute', top: -fs * 1.7, left: -2, background: detection.color ?? '#33ff88', color: '#000', fontSize: fs, fontWeight: 700, padding: `0 ${5 * scale}px`, fontFamily: 'Heebo', whiteSpace: 'nowrap'}}>
            {detection.label}
          </div>
        </div>
      )}
      <div style={{position: 'absolute', top: 6 * scale, left: 8 * scale, color: '#fff', fontFamily: 'monospace', fontSize: fs, textShadow: '0 0 3px #000', direction: 'ltr'}}>
        {stamp(frame)}
      </div>
      <div style={{position: 'absolute', bottom: 6 * scale, right: 8 * scale, color: '#fff', fontFamily: 'Heebo', fontWeight: 700, fontSize: fs * 1.05, textShadow: '0 0 3px #000', direction: 'rtl'}}>
        {feed.label}
      </div>
      <div style={{position: 'absolute', bottom: 6 * scale, left: 8 * scale, color: '#fff', fontFamily: 'monospace', fontSize: fs, display: 'flex', alignItems: 'center', gap: 5 * scale, textShadow: '0 0 3px #000'}}>
        <span style={{width: 9 * scale, height: 9 * scale, borderRadius: '50%', background: rec ? '#ff3030' : 'transparent', display: 'inline-block'}} />
        {feed.cam}
      </div>
    </AbsoluteFill>
  );
};

const Cursor: React.FC<{x: number; y: number; down: boolean}> = ({x, y, down}) => (
  <svg width={34} height={48} viewBox="0 0 17 24" style={{position: 'absolute', left: x, top: y, transform: `scale(${down ? 0.9 : 1})`, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.6))', zIndex: 50}}>
    <path d="M1 1 L1 19 L5.5 14.5 L8.5 22 L11.5 20.8 L8.5 13.5 L15 13.5 Z" fill="#fff" stroke="#000" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

export type NvrState = {
  focus: number; // 0..1 how much the selected tile is enlarged
  focusIndex: number;
  ai: number; // 0..1 smart detection on
  playback: number; // 0..1 playback panel visible
  cursor: {x: number; y: number; down: boolean} | null;
  tab: number;
};

const TABS = ['תצוגה חיה', 'הקלטות', 'זיהוי חכם', 'הגדרות'];

/** Realistic VMS / NVR client UI designed at 1920x1080. */
export const NvrScreen: React.FC<{state: NvrState}> = ({state}) => {
  const frame = useCurrentFrame();
  const gx = 20, gy = 90, gw = 1460, gh = 970, gap = 6;
  const cw = (gw - gap * 2) / 3, ch = (gh - gap * 2) / 3;
  const events = [
    {t: 0, txt: 'אדם זוהה', where: 'שער כניסה', c: '#33ff88'},
    {t: -42, txt: 'רכב זוהה', where: 'חניה', c: '#4fb3ff'},
    {t: -130, txt: 'תנועה', where: 'חצר', c: '#ffc940'},
    {t: -305, txt: 'אדם זוהה', where: 'מחסן', c: '#33ff88'},
    {t: -611, txt: 'רכב זוהה', where: 'רחוב', c: '#4fb3ff'},
  ];
  return (
    <AbsoluteFill style={{width: 1920, height: 1080, background: '#0b0e14', fontFamily: 'Heebo', color: '#e6e9ef'}}>
      {/* top bar */}
      <div dir="rtl" style={{position: 'absolute', top: 0, left: 0, right: 0, height: 70, background: '#121722', borderBottom: '1px solid #222a38', display: 'flex', alignItems: 'center', padding: '0 28px', gap: 36}}>
        <div style={{fontWeight: 900, fontSize: 28, color: '#D4AF37'}}>IP Vision</div>
        {TABS.map((t, i) => (
          <div key={t} style={{fontSize: 22, fontWeight: 700, color: i === state.tab ? '#fff' : '#7f8898', borderBottom: i === state.tab ? '3px solid #2F8CFF' : '3px solid transparent', padding: '20px 4px'}}>
            {t}
          </div>
        ))}
        <div style={{marginRight: 'auto', direction: 'ltr', fontFamily: 'monospace', fontSize: 20, color: '#9aa3b2'}}>{stamp(frame)}</div>
      </div>
      {/* grid */}
      {FEEDS.map((_, i) => {
        const col = 2 - (i % 3); // RTL ordering
        const row = Math.floor(i / 3);
        let x = gx + col * (cw + gap), y = gy + row * (ch + gap), w = cw, h = ch;
        const isF = i === state.focusIndex;
        if (isF) {
          x = interpolate(state.focus, [0, 1], [x, gx]);
          y = interpolate(state.focus, [0, 1], [y, gy]);
          w = interpolate(state.focus, [0, 1], [w, gw]);
          h = interpolate(state.focus, [0, 1], [h, gh]);
        }
        return (
          <div key={i} style={{position: 'absolute', left: x, top: y, width: w, height: h, zIndex: isF ? 5 : 1, outline: isF && state.focus > 0 ? '2px solid #2F8CFF' : '1px solid #1d2430'}}>
            <CctvTile
              index={i}
              scale={isF ? 1 + state.focus * 1.4 : 1}
              detection={isF ? {x: 42, y: 30, w: 16, h: 50, label: 'אדם 97%', show: state.ai} : i === 0 ? {x: 20, y: 45, w: 35, h: 30, label: 'רכב 94%', color: '#4fb3ff', show: state.ai} : undefined}
            />
          </div>
        );
      })}
      {/* playback timeline */}
      <div style={{position: 'absolute', left: gx, width: gw, bottom: 20, height: 120, zIndex: 8, background: 'rgba(14,18,26,0.94)', border: '1px solid #263045', borderRadius: 8, opacity: state.playback, transform: `translateY(${(1 - state.playback) * 40}px)`, padding: '14px 22px'}}>
        <div dir="rtl" style={{display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700}}>
          <span>הקלטה · שער כניסה</span>
          <span style={{color: '#9aa3b2', direction: 'ltr', fontFamily: 'monospace'}}>{stamp(frame, -3600)}</span>
        </div>
        <div style={{position: 'relative', height: 34, marginTop: 18, background: '#1b2333', borderRadius: 4}}>
          {[0.08, 0.22, 0.31, 0.55, 0.71, 0.86].map((p) => (
            <div key={p} style={{position: 'absolute', left: `${p * 100}%`, width: '4%', top: 0, bottom: 0, background: p > 0.5 ? '#2f8cff88' : '#33ff8866'}} />
          ))}
          <div style={{position: 'absolute', left: `${interpolate(frame % 300, [0, 300], [20, 80])}%`, top: -6, bottom: -6, width: 3, background: '#ff4444'}} />
        </div>
      </div>
      {/* event sidebar */}
      <div dir="rtl" style={{position: 'absolute', right: 0, top: 70, bottom: 0, width: 420, background: '#0f131c', borderLeft: '1px solid #222a38', padding: 22}}>
        <div style={{fontSize: 24, fontWeight: 900, marginBottom: 14, display: 'flex', justifyContent: 'space-between'}}>
          <span>התראות חכמות</span>
          <span style={{fontSize: 18, padding: '2px 12px', borderRadius: 20, background: state.ai > 0.5 ? '#1f7a43' : '#2a3140', color: '#fff'}}>{state.ai > 0.5 ? 'AI פעיל' : 'AI כבוי'}</span>
        </div>
        {events.map((e, i) => (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0', borderBottom: '1px solid #1d2430', opacity: i === 0 ? state.ai : 1}}>
            <span style={{width: 12, height: 12, borderRadius: '50%', background: e.c}} />
            <div style={{flex: 1}}>
              <div style={{fontSize: 21, fontWeight: 700}}>{e.txt}</div>
              <div style={{fontSize: 18, color: '#8b94a5'}}>{e.where}</div>
            </div>
            <div style={{fontFamily: 'monospace', fontSize: 17, color: '#8b94a5', direction: 'ltr'}}>{stamp(frame, e.t).slice(11)}</div>
          </div>
        ))}
        <div style={{marginTop: 22, fontSize: 18, color: '#8b94a5'}}>מצלמות מחוברות: 9/9 · דיסק: 1TB</div>
      </div>
      {state.cursor && <Cursor {...state.cursor} />}
    </AbsoluteFill>
  );
};
