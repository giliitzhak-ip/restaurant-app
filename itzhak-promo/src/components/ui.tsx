import React from 'react';
import {Img, interpolate, staticFile, useCurrentFrame, Easing} from 'remotion';

export const ease = (f: number, a: number, b: number, from = 0, to = 1) =>
  interpolate(f, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});

export const Logo: React.FC<{width: number; style?: React.CSSProperties}> = ({width, style}) => (
  <Img src={staticFile('brand/logo.png')} style={{width, mixBlendMode: 'lighten', ...style}} />
);

/** Gold lower-third label used across scenes. */
export const LowerThird: React.FC<{text: string; start?: number; top?: number}> = ({text, start = 0, top = 150}) => {
  const f = useCurrentFrame() - start;
  const p = ease(f, 0, 14);
  return (
    <div dir="rtl" style={{position: 'absolute', top, right: 60, display: 'flex', alignItems: 'center', gap: 16, opacity: p, transform: `translateX(${(1 - p) * 60}px)`}}>
      <div style={{width: 8, height: 64, background: 'linear-gradient(#F3D77A,#B8902A)', borderRadius: 4}} />
      <div style={{fontFamily: 'Heebo', fontWeight: 900, fontSize: 56, color: '#fff', textShadow: '0 3px 12px rgba(0,0,0,.8)'}}>{text}</div>
    </div>
  );
};
