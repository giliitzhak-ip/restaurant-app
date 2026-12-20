import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {CctvTile, stamp} from './Cctv';

export type PhoneState = {
  open: number; // 0..1 gate camera opened full screen
  zoom: number; // 1.. pinch zoom inside live view
  notify: number; // 0..1 notification banner
  tap: {x: number; y: number; t: number} | null; // tap ripple (t 0..1)
  ai: number;
};

const W = 430, H = 932; // iPhone logical size, scaled by parent

/** iPhone-style device with a live CCTV app (same feeds as the NVR). */
export const Phone: React.FC<{state: PhoneState; width?: number}> = ({state, width = 560}) => {
  const frame = useCurrentFrame();
  const s = width / W;
  const tiles = [1, 0, 2, 3, 4, 7];
  return (
    <div style={{width: W * s, height: H * s, position: 'relative'}}>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${s})`, transformOrigin: 'top left', width: W, height: H}}>
        {/* body */}
        <div style={{position: 'absolute', inset: -12, borderRadius: 68, background: 'linear-gradient(145deg,#3a3d44,#16171a 40%,#2b2d33)', boxShadow: '0 40px 90px rgba(0,0,0,.7), inset 0 0 0 2px #55585f'}} />
        <div style={{position: 'absolute', inset: 0, borderRadius: 56, overflow: 'hidden', background: '#05070b', fontFamily: 'Heebo', color: '#fff'}}>
          {/* status bar */}
          <div style={{height: 54, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 34px 0', fontSize: 16, fontWeight: 700}}>
            <span>14:32</span>
            <span style={{letterSpacing: 2}}>5G ▮▮▮</span>
          </div>
          <div style={{position: 'absolute', top: 11, left: W / 2 - 62, width: 124, height: 36, borderRadius: 20, background: '#000'}} />
          {/* app header */}
          <div dir="rtl" style={{padding: '8px 20px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{fontSize: 24, fontWeight: 900}}>המצלמות שלי</div>
            <div style={{fontSize: 13, background: '#1f7a43', borderRadius: 12, padding: '3px 10px'}}>● 9 מחוברות</div>
          </div>
          {/* grid */}
          <div style={{position: 'absolute', top: 110, left: 12, right: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, direction: 'rtl'}}>
            {tiles.map((i) => (
              <div key={i} style={{height: 150, borderRadius: 12, overflow: 'hidden', position: 'relative'}}>
                <CctvTile index={i} scale={0.75} />
              </div>
            ))}
          </div>
          {/* tab bar */}
          <div dir="rtl" style={{position: 'absolute', bottom: 0, left: 0, right: 0, height: 84, background: '#0d1118', borderTop: '1px solid #1f2633', display: 'flex', justifyContent: 'space-around', alignItems: 'center', fontSize: 14, color: '#8b94a5', paddingBottom: 18}}>
            <span style={{color: '#2F8CFF', fontWeight: 700}}>חי</span><span>הקלטות</span><span>התראות</span><span>הגדרות</span>
          </div>
          {/* full-screen live view */}
          {state.open > 0 && (
            <div style={{position: 'absolute', inset: 0, background: '#000', opacity: state.open, transform: `scale(${interpolate(state.open, [0, 1], [0.6, 1])})`}}>
              <div dir="rtl" style={{position: 'absolute', top: 62, left: 0, right: 0, textAlign: 'center', fontSize: 20, fontWeight: 700, zIndex: 3}}>
                שער כניסה · <span style={{color: '#ff4a4a'}}>● LIVE</span>
              </div>
              <div style={{position: 'absolute', top: 110, left: 0, right: 0, height: 560, overflow: 'hidden'}}>
                <div style={{position: 'absolute', inset: 0, transform: `scale(${state.zoom})`, transformOrigin: '50% 45%'}}>
                  <CctvTile index={1} scale={1.1} detection={{x: 40, y: 28, w: 18, h: 52, label: 'אדם 97%', show: state.ai}} />
                </div>
              </div>
              <div dir="rtl" style={{position: 'absolute', top: 690, left: 20, right: 20, display: 'flex', justifyContent: 'space-between', fontSize: 15, color: '#b7bfcc'}}>
                <span>זום ×{state.zoom.toFixed(1)}</span>
                <span style={{direction: 'ltr', fontFamily: 'monospace'}}>{stamp(frame)}</span>
              </div>
              <div dir="rtl" style={{position: 'absolute', top: 740, left: 20, right: 20, display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, textAlign: 'center', fontSize: 14}}>
                {['הקלטה', 'צילום', 'דיבור', 'הקלטות'].map((b) => (
                  <div key={b} style={{background: '#141a24', borderRadius: 14, padding: '16px 0'}}>{b}</div>
                ))}
              </div>
            </div>
          )}
          {/* push notification */}
          <div dir="rtl" style={{position: 'absolute', top: 14, left: 10, right: 10, zIndex: 10, transform: `translateY(${interpolate(state.notify, [0, 1], [-140, 0])}px)`, opacity: state.notify, background: 'rgba(40,44,52,0.92)', borderRadius: 22, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'center', boxShadow: '0 10px 30px rgba(0,0,0,.5)'}}>
            <div style={{width: 42, height: 42, borderRadius: 10, background: '#111', border: '1px solid #D4AF37', color: '#D4AF37', fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18}}>ip</div>
            <div style={{flex: 1}}>
              <div style={{fontSize: 15, fontWeight: 900}}>זוהה אדם בשער הכניסה</div>
              <div style={{fontSize: 13, color: '#c7ccd6'}}>CAM 02 · זיהוי חכם · עכשיו</div>
            </div>
          </div>
          {state.tap && state.tap.t > 0 && state.tap.t < 1 && (
            <div style={{position: 'absolute', left: state.tap.x - 40, top: state.tap.y - 40, width: 80, height: 80, borderRadius: '50%', border: '3px solid rgba(255,255,255,.85)', background: 'rgba(255,255,255,.18)', transform: `scale(${0.4 + state.tap.t})`, opacity: 1 - state.tap.t, zIndex: 20}} />
          )}
        </div>
      </div>
    </div>
  );
};
