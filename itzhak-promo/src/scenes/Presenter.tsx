import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {SHOTS, sec} from '../config';
import {Footage} from '../components/media';
import {NvrScreen} from '../components/Cctv';
import {ease} from '../components/ui';

// Gate tile centre in NVR coordinates (top row, middle column).
const GATE = {x: 20 + 486 + 6 + 243, y: 90 + 160};

export const Presenter: React.FC = () => {
  const f = useCurrentFrame();
  // cursor path: rest -> gate tile -> click -> AI toggle (sidebar badge) -> playback
  const cx = ease(f, sec(1.5), sec(3), 1100, GATE.x) + ease(f, sec(5.2), sec(6), 0, 1800 - GATE.x - 20);
  const cy = ease(f, sec(1.5), sec(3), 700, GATE.y) + ease(f, sec(5.2), sec(6), 0, 110 - GATE.y);
  const down = (f > sec(3.1) && f < sec(3.35)) || (f > sec(6.1) && f < sec(6.35));
  const state = {
    focus: ease(f, sec(3.3), sec(4.1)),
    focusIndex: 1,
    ai: ease(f, sec(6.2), sec(6.6)),
    playback: ease(f, sec(7.6), sec(8.2)),
    tab: f > sec(7.6) ? 1 : f > sec(6.2) ? 2 : 0,
    cursor: {x: cx, y: cy, down},
  };
  const screenW = 1020;
  const scale = screenW / 1920;
  return (
    <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 70%, #0d1a2e, #000 70%)'}}>
      {/* presenter talking to camera (lip-synced clip) */}
      <div style={{position: 'absolute', top: 0, left: 0, width: 1080, height: 860, overflow: 'hidden'}}>
        <Footage {...SHOTS.presenter} />
        <AbsoluteFill style={{background: 'linear-gradient(transparent 75%, #000)'}} />
      </div>
      {/* screen recording of the monitor */}
      <div style={{position: 'absolute', top: 880, left: 30, width: screenW, height: 1080 * scale, borderRadius: 14, overflow: 'hidden', boxShadow: '0 0 0 3px #222, 0 0 60px rgba(47,140,255,.35)', transform: `translateY(${(1 - ease(f, 0, 18)) * 80}px)`}}>
        <div style={{transform: `scale(${scale})`, transformOrigin: 'top left', width: 1920, height: 1080, position: 'relative'}}>
          <NvrScreen state={state} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
