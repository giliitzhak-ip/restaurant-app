import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import {SHOTS, sec} from '../config';
import {Footage} from '../components/media';
import {ease} from '../components/ui';

const items = [
  {shot: SHOTS.tech4k, title: 'איכות תמונה 4K'},
  {shot: SHOTS.techPtz, title: 'מצלמת PTZ מסתובבת'},
  {shot: SHOTS.techNight, title: 'ראיית לילה צבעונית'},
  {shot: SHOTS.techAi, title: 'זיהוי חכם – אנשים ורכבים'},
  {shot: SHOTS.techNvr, title: 'מערכת הקלטה מקצועית'},
  {shot: SHOTS.techAlert, title: 'התראות בזמן אמת'},
];

export const Tech: React.FC = () => {
  const f = useCurrentFrame();
  const len = Math.round(sec(7.5) / items.length);
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {items.map((it, i) => (
        <Sequence key={it.title} from={i * len} durationInFrames={len + 6}>
          <AbsoluteFill style={{opacity: i === 0 ? 1 : ease(f, i * len, i * len + 6), transform: `scale(${1.08 - ((f - i * len) / len) * 0.08})`}}>
            <Footage {...it.shot} />
            <AbsoluteFill style={{background: 'linear-gradient(transparent 55%, rgba(0,0,0,.75))'}} />
            <div dir="rtl" style={{position: 'absolute', top: 1180, left: 0, right: 0, textAlign: 'center', fontFamily: 'Heebo', fontWeight: 900, fontSize: 70, color: '#fff', textShadow: '0 4px 14px #000', opacity: ease(f - i * len, 3, 12), transform: `translateY(${(1 - ease(f - i * len, 3, 12)) * 30}px)`}}>
              {it.title}
              <div style={{width: 160, height: 6, margin: '18px auto 0', background: 'linear-gradient(90deg,#B8902A,#F3D77A,#B8902A)', borderRadius: 3}} />
            </div>
          </AbsoluteFill>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
