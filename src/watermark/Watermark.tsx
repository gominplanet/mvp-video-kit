// A finished video with one big diagonal watermark across it (for preview copies sent to a brand before approval),
// rendered as a new copy next to the original. The video plays untouched underneath, with its sound;
// the text runs from the bottom-left corner towards the top-right, semi-transparent white with a faint dark edge so it
// reads on light and dark footage. Rendered by scripts/watermark-render.mjs, which sets the size, frame rate and length
// from the source file.
import React from 'react';
import {AbsoluteFill, OffthreadVideo, staticFile, type CalculateMetadataFunction} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Montserrat';

const {fontFamily} = loadFont('normal', {weights: ['800'], subsets: ['latin']});

export type WatermarkProps = {
  src: string; // path inside public/
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  text?: string;
  opacity?: number; // of the white text, 0-1
};

export const watermarkDefaults: WatermarkProps = {src: '', width: 1920, height: 1080, fps: 30, durationInFrames: 30};

export const calculateWatermarkMetadata: CalculateMetadataFunction<WatermarkProps> = ({props}) => ({
  width: props.width,
  height: props.height,
  fps: props.fps,
  durationInFrames: Math.max(1, props.durationInFrames),
});

export const Watermark: React.FC<WatermarkProps> = ({src, width, height, text = 'PREVIEW · NOT FOR POSTING', opacity = 0.34}) => {
  const angle = (-Math.atan2(height, width) * 180) / Math.PI; // along the diagonal, bottom-left to top-right
  const diag = Math.hypot(width, height);
  // Montserrat ExtraBold capitals with this spacing run about 0.8 em a letter: the line spans about 80 % of the diagonal.
  const fontSize = Math.round((diag * 0.8) / (text.length * 0.8));
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      {src ? <OffthreadVideo src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'contain'}} /> : null}
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center'}}>
        <div
          style={{
            transform: `rotate(${angle}deg)`,
            whiteSpace: 'nowrap',
            fontFamily,
            fontWeight: 800,
            fontSize,
            letterSpacing: Math.round(fontSize * 0.08),
            color: `rgba(255,255,255,${opacity})`,
            WebkitTextStroke: `${Math.max(2, Math.round(fontSize * 0.03))}px rgba(0,0,0,${opacity * 0.55})`,
            paintOrder: 'stroke fill',
          }}
        >
          {text}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
