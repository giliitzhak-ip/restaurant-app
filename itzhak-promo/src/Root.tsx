import React from 'react';
import {Composition} from 'remotion';
import {Promo} from './Promo';
import {DURATION_SEC, FPS, HEIGHT, WIDTH} from './config';

export const RemotionRoot: React.FC = () => (
  <Composition id="Promo" component={Promo} durationInFrames={DURATION_SEC * FPS} fps={FPS} width={WIDTH} height={HEIGHT} />
);
