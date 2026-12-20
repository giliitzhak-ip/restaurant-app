import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import {sec, TRANSITION} from '../config';

/** Cross-fade + subtle scale so neighbouring overlapping scenes blend cinematically. */
export const SceneWrap: React.FC<{children: React.ReactNode; fadeIn?: boolean; fadeOut?: boolean}> = ({
  children,
  fadeIn = true,
  fadeOut = true,
}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const t = sec(TRANSITION);
  const inO = fadeIn ? interpolate(frame, [0, t], [0, 1], {extrapolateRight: 'clamp'}) : 1;
  const outO = fadeOut
    ? interpolate(frame, [durationInFrames - t, durationInFrames], [1, 0], {extrapolateLeft: 'clamp'})
    : 1;
  const scale = fadeIn
    ? interpolate(frame, [0, t], [1.04, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)})
    : 1;
  return <AbsoluteFill style={{opacity: Math.min(inO, outO), transform: `scale(${scale})`}}>{children}</AbsoluteFill>;
};
