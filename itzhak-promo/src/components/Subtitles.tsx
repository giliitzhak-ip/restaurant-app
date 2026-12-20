import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {SUBTITLES, sec} from '../config';

export const Subtitles: React.FC = () => {
  const frame = useCurrentFrame();
  const line = SUBTITLES.find((s) => frame >= sec(s.from) && frame < sec(s.to));
  if (!line) return null;
  const local = frame - sec(line.from);
  const end = sec(line.to) - frame;
  const o = Math.min(interpolate(local, [0, 6], [0, 1], {extrapolateRight: 'clamp'}), interpolate(end, [0, 6], [0, 1], {extrapolateRight: 'clamp'}));
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 250, pointerEvents: 'none'}}>
      <div
        dir="rtl"
        lang="he"
        style={{
          opacity: o,
          transform: `translateY(${(1 - o) * 12}px)`,
          maxWidth: 940,
          textAlign: 'center',
          fontFamily: 'Heebo',
          fontWeight: 700,
          fontSize: 52,
          lineHeight: 1.3,
          color: '#fff',
          background: 'rgba(0,0,0,0.62)',
          padding: '16px 30px',
          borderRadius: 18,
          textShadow: '0 2px 6px rgba(0,0,0,0.8)',
          borderBottom: '3px solid #D4AF37',
        }}
      >
        {line.text}
      </div>
    </AbsoluteFill>
  );
};
