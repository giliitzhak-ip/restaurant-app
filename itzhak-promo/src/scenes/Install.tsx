import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import {SHOTS, sec} from '../config';
import {Footage} from '../components/media';
import {ease, LowerThird} from '../components/ui';

const shots = [SHOTS.installCamera, SHOTS.installCable, SHOTS.installNvr];

export const Install: React.FC = () => {
  const f = useCurrentFrame();
  const len = sec(5.5) / 3;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {shots.map((s, i) => (
        <Sequence key={s.file} from={Math.round(i * len)} durationInFrames={Math.round(len + 8)}>
          <AbsoluteFill style={{opacity: i === 0 ? 1 : ease(f, i * len, i * len + 8), transform: `scale(${1.06 - ((f - i * len) / len) * 0.06})`}}>
            <Footage {...s} />
          </AbsoluteFill>
        </Sequence>
      ))}
      <AbsoluteFill style={{background: 'linear-gradient(rgba(0,0,0,.5),transparent 22%)'}} />
      <LowerThird text="התקנה מקצועית" start={8} />
    </AbsoluteFill>
  );
};
