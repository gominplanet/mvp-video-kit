import {Composition} from 'remotion';
import {BrollEdit, brollDefaults, calculateBrollMetadata} from './broll/BrollEdit';
import {Watermark, watermarkDefaults, calculateWatermarkMetadata} from './watermark/Watermark';

// Two compositions: BrollEdit renders every edit (B-roll ads, talking heads, overlays on your own cut) from its
// edit.json; Watermark makes "PREVIEW · NOT FOR POSTING" copies of a finished video.
export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="BrollEdit" component={BrollEdit} defaultProps={brollDefaults} calculateMetadata={calculateBrollMetadata} durationInFrames={30} fps={30} width={1080} height={1920} />
    <Composition id="Watermark" component={Watermark} defaultProps={watermarkDefaults} calculateMetadata={calculateWatermarkMetadata} durationInFrames={30} fps={30} width={1920} height={1080} />
  </>
);
