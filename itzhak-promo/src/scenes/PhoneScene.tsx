import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {SHOTS, sec} from '../config';
import {Footage} from '../components/media';
import {NvrScreen} from '../components/Cctv';
import {Phone} from '../components/Phone';
import {ease} from '../components/ui';

export const PhoneScene: React.FC = () => {
  const f = useCurrentFrame();
  // 0-0.9s: desktop grid shrinks into the phone (remote control metaphor)
  const morph = ease(f, 0, sec(0.9));
  const tapT = (f - sec(2.2)) / 14;
  const state = {
    open: ease(f, sec(2.4), sec(2.9)),
    zoom: 1 + ease(f, sec(3.4), sec(4.6)) * 0.8,
    notify: ease(f, sec(5.0), sec(5.4)) * (1 - ease(f, sec(7.6), sec(8))),
    ai: ease(f, sec(5.0), sec(5.3)),
    tap: {x: 318, y: 185, t: tapT},
  };
  const phoneW = 540;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <AbsoluteFill style={{filter: 'blur(10px) brightness(.45)'}}>
        <Footage {...SHOTS.phoneHand} />
      </AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 45%, rgba(47,140,255,.25), transparent 60%)'}} />
      {/* shrinking desktop */}
      {morph < 1 && (
        <div style={{position: 'absolute', left: 540 - (1020 - morph * 600) / 2, top: 400 + morph * 100, width: 1020 - morph * 600, height: (1020 - morph * 600) * 0.5625, opacity: 1 - morph, overflow: 'hidden', borderRadius: 14}}>
          <div style={{transform: `scale(${(1020 - morph * 600) / 1920})`, transformOrigin: 'top left', width: 1920, height: 1080}}>
            <NvrScreen state={{focus: 0, focusIndex: 1, ai: 1, playback: 0, tab: 0, cursor: null}} />
          </div>
        </div>
      )}
      <div style={{position: 'absolute', left: 540 - phoneW / 2, top: 190, opacity: morph, transform: `translateY(${(1 - morph) * 120}px) rotate(${(1 - morph) * -4}deg)`}}>
        <Phone state={state} width={phoneW} />
      </div>
    </AbsoluteFill>
  );
};
