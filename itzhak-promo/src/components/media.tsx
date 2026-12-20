import React from 'react';
import {AbsoluteFill, OffthreadVideo, staticFile} from 'remotion';
import available from '../assets.generated.json';

const present = new Set<string>(available as string[]);
export const hasAsset = (file: string) => present.has(file);

const hatch =
  'repeating-linear-gradient(135deg, rgba(255,255,255,0.035) 0 14px, transparent 14px 28px)';

/**
 * Plays a real clip if it exists in /public, otherwise shows a clearly
 * labelled "missing footage" slate (never a drawn/cartoon substitute).
 */
export const Footage: React.FC<{
  file: string;
  need: string;
  startFrom?: number;
  style?: React.CSSProperties;
  compact?: boolean;
}> = ({file, need, startFrom = 0, style, compact}) => {
  if (hasAsset(file)) {
    return (
      <AbsoluteFill style={style}>
        <OffthreadVideo
          src={staticFile(file)}
          startFrom={startFrom}
          muted
          style={{width: '100%', height: '100%', objectFit: 'cover'}}
        />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill
      style={{
        background: `${hatch}, #15171c`,
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        direction: 'rtl',
        padding: compact ? 8 : 60,
        color: '#9aa3b2',
        ...style,
      }}
    >
      <div style={{fontSize: compact ? 22 : 46, fontWeight: 900, color: '#e8b64c'}}>
        {compact ? 'אין וידאו' : '⚠ חסר קטע וידאו'}
      </div>
      {!compact && (
        <>
          <div style={{fontSize: 38, marginTop: 24, color: '#d7dbe3', lineHeight: 1.35}}>{need}</div>
          <div style={{fontSize: 26, marginTop: 24, direction: 'ltr', fontFamily: 'monospace'}}>
            public/{file}
          </div>
        </>
      )}
    </AbsoluteFill>
  );
};
