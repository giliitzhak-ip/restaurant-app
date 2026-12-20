import React from 'react';
import {staticFile} from 'remotion';

const face = (w: number, subset: string, range: string) => `
@font-face{font-family:'Heebo';font-weight:${w};font-style:normal;
src:url('${staticFile(`brand/heebo-${subset}-${w}-normal.woff2`)}') format('woff2');unicode-range:${range};}`;

const HE = 'U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F';
const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

export const Fonts: React.FC = () => (
  <style>
    {[400, 700, 900].map((w) => face(w, 'hebrew', HE) + face(w, 'latin', LAT)).join('\n')}
  </style>
);
