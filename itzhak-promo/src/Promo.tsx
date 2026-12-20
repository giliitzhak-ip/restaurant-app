import React from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, staticFile} from 'remotion';
import {AUDIO, SCENES, TRANSITION, sec, SHOTS, FEEDS, DURATION_SEC} from './config';
import {Fonts} from './components/Fonts';
import {SceneWrap} from './components/SceneWrap';
import {Subtitles} from './components/Subtitles';
import {hasAsset} from './components/media';
import {Opening} from './scenes/Opening';
import {Install} from './scenes/Install';
import {Presenter} from './scenes/Presenter';
import {PhoneScene} from './scenes/PhoneScene';
import {Tech} from './scenes/Tech';
import {Outro} from './scenes/Outro';

const list: [keyof typeof SCENES, React.FC][] = [
  ['opening', Opening],
  ['install', Install],
  ['presenter', Presenter],
  ['phone', PhoneScene],
  ['tech', Tech],
  ['outro', Outro],
];

const missing = [...Object.values(SHOTS).map((s) => s.file), ...FEEDS.map((f) => f.file), AUDIO.voiceover, AUDIO.music].filter((f) => !hasAsset(f));

export const Promo: React.FC = () => (
  <AbsoluteFill style={{background: '#000', fontFamily: 'Heebo'}}>
    <Fonts />
    {list.map(([key, Scene], i) => {
      const s = SCENES[key];
      const last = i === list.length - 1;
      return (
        <Sequence key={key} name={key} from={sec(s.from)} durationInFrames={sec(s.to - s.from + (last ? 0 : TRANSITION))}>
          <SceneWrap fadeIn={i > 0} fadeOut={!last}>
            <Scene />
          </SceneWrap>
        </Sequence>
      );
    })}
    <Subtitles />
    {hasAsset(AUDIO.voiceover) && <Audio src={staticFile(AUDIO.voiceover)} />}
    {hasAsset(AUDIO.music) && (
      <Audio
        src={staticFile(AUDIO.music)}
        volume={(f) => interpolate(f, [0, 15, sec(DURATION_SEC) - 30, sec(DURATION_SEC)], [0, hasAsset(AUDIO.voiceover) ? 0.22 : 0.8, hasAsset(AUDIO.voiceover) ? 0.22 : 0.8, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}
      />
    )}
    {missing.length > 0 && (
      <div dir="rtl" style={{position: 'absolute', top: 24, right: 24, fontSize: 22, color: '#e8b64c', background: 'rgba(0,0,0,.6)', padding: '4px 14px', borderRadius: 8, fontWeight: 700}}>
        טיוטה · חסרים {missing.length} קבצי מדיה
      </div>
    )}
  </AbsoluteFill>
);
