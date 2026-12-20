import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import {SHOTS, sec} from '../config';
import {Footage} from '../components/media';
import {ease, Logo} from '../components/ui';

export const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <AbsoluteFill style={{transform: `scale(${1 + f / 900})`}}>
        <Footage {...SHOTS.houseWide} />
      </AbsoluteFill>
      <Sequence from={sec(2.6)}>
        <AbsoluteFill style={{opacity: ease(f, sec(2.6), sec(3.2)), transform: `scale(${1.15 - ease(f, sec(2.6), sec(5.5)) * 0.15})`}}>
          <Footage {...SHOTS.lensCloseup} />
        </AbsoluteFill>
      </Sequence>
      <AbsoluteFill style={{background: 'linear-gradient(rgba(0,0,0,.55),transparent 25%,transparent 70%,rgba(0,0,0,.6))'}} />
      <Logo width={260} style={{position: 'absolute', top: 70, left: 410, opacity: ease(f, 6, 24)}} />
    </AbsoluteFill>
  );
};
