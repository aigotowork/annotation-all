import React from 'react';
import {Audio, Composition, registerRoot, staticFile} from 'remotion';
import {AnnotationAllPromo, PROMO_DURATION_FRAMES, PROMO_FPS, PROMO_HEIGHT, PROMO_WIDTH} from './AnnotationAllPromo';

function Film() {
  return <>
    <AnnotationAllPromo />
    <Audio src={staticFile('promo-soundtrack.wav')} />
  </>;
}

registerRoot(() => <Composition
  id="Promo"
  component={Film}
  durationInFrames={PROMO_DURATION_FRAMES}
  fps={PROMO_FPS}
  width={PROMO_WIDTH}
  height={PROMO_HEIGHT}
/>);
