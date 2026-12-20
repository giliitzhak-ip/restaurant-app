import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {BRAND} from '../config';
import {NvrScreen} from '../components/Cctv';
import {Phone} from '../components/Phone';
import {ease, Logo} from '../components/ui';

export const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const sweep = (f * 9) % 1800 - 400;
  const t = (a: number) => ({opacity: ease(f, a, a + 12), transform: `translateY(${(1 - ease(f, a, a + 12)) * 30}px)`});
  return (
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 30%, #0b2550 0%, #04070d 55%, #000 100%)', fontFamily: 'Heebo', color: '#fff'}}>
      <AbsoluteFill style={{background: `linear-gradient(115deg, transparent ${sweep / 18}%, rgba(47,140,255,.18) ${sweep / 18 + 6}%, transparent ${sweep / 18 + 12}%)`}} />
      <div style={{position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'linear-gradient(90deg,transparent,#2F8CFF,transparent)'}} />
      <Logo width={380} style={{position: 'absolute', top: 110, left: 350, ...t(0)}} />
      <div dir="rtl" style={{position: 'absolute', top: 400, width: '100%', textAlign: 'center'}}>
        <div style={{fontSize: 104, fontWeight: 900, ...t(6), background: 'linear-gradient(#F3D77A,#C9A13A)', WebkitBackgroundClip: 'text', color: 'transparent'}}>{BRAND.name}</div>
        <div style={{fontSize: 58, fontWeight: 700, marginTop: 4, ...t(12)}}>{BRAND.tagline}</div>
        <div style={{fontSize: 36, color: '#c7d3e6', marginTop: 18, ...t(18)}}>{BRAND.services}</div>
      </div>
      {/* live devices */}
      <div style={{position: 'absolute', top: 780, left: 60, width: 620, height: 349, borderRadius: 12, overflow: 'hidden', boxShadow: '0 0 0 3px #1d2430, 0 0 50px rgba(47,140,255,.4)', ...t(10)}}>
        <div style={{transform: `scale(${620 / 1920})`, transformOrigin: 'top left', width: 1920, height: 1080}}>
          <NvrScreen state={{focus: 0, focusIndex: 1, ai: 1, playback: 0, tab: 0, cursor: null}} />
        </div>
      </div>
      <div style={{position: 'absolute', top: 700, left: 730, ...t(14)}}>
        <Phone width={250} state={{open: 0, zoom: 1, notify: 0, tap: null, ai: 1}} />
      </div>
      <div dir="rtl" style={{position: 'absolute', top: 1270, width: '100%', textAlign: 'center', ...t(24)}}>
        <div style={{display: 'inline-block', fontSize: 62, fontWeight: 900, color: '#111', padding: '14px 56px', borderRadius: 60, background: 'linear-gradient(#F3D77A,#C9A13A)', boxShadow: '0 0 40px rgba(212,175,55,.45)'}}>{BRAND.cta}</div>
        <div style={{fontSize: 40, fontWeight: 700, marginTop: 26, direction: 'rtl'}}>
          משרד: <span dir="ltr">{BRAND.office}</span>  |  נייד: <span dir="ltr">{BRAND.mobile}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
