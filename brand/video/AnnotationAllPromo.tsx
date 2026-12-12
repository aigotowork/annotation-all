import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

// ---------------------------------------------------------------------------
// Brand Tokens (mirrored from products/annotation-all/brand/design-tokens.json)
// ---------------------------------------------------------------------------
export const PROMO_FPS = 30;
export const PROMO_WIDTH = 1920;
export const PROMO_HEIGHT = 1080;

export const SCENES = {
  reveal: {start: 0, duration: 135},
  painCollapse: {start: 135, duration: 150},
  liveDemo: {start: 285, duration: 225},
  mcpLoop: {start: 510, duration: 210},
  endCard: {start: 720, duration: 180},
} as const;

export const PROMO_DURATION_FRAMES =
  SCENES.reveal.duration +
  SCENES.painCollapse.duration +
  SCENES.liveDemo.duration +
  SCENES.mcpLoop.duration +
  SCENES.endCard.duration; // 900 frames = 30.0s @ 30fps

const T = {
  canvas: '#0f1013',
  surfaceDeep: '#14151a',
  surfaceSubtle: '#16171a',
  surfaceBase: '#1e1f22',
  surfaceElevated: '#282a2e',
  surfaceGlass: 'rgba(30, 31, 34, 0.86)',
  inkPrimary: '#f5f6f8',
  inkSecondary: 'rgba(245, 246, 248, 0.78)',
  inkMuted: 'rgba(245, 246, 248, 0.64)',
  inkSubtle: 'rgba(245, 246, 248, 0.44)',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderDefault: 'rgba(255, 255, 255, 0.12)',
  borderStrong: 'rgba(255, 255, 255, 0.22)',
  cobalt300: '#93c5fd',
  cobalt400: '#60a5fa',
  cobalt500: '#3c82f7',
  cobalt600: '#2563eb',
  cobaltSoft: 'rgba(60, 130, 247, 0.14)',
  emerald: '#4ade80',
  emeraldSoft: 'rgba(74, 222, 128, 0.14)',
  codeViolet: '#c792ea',
  codeVioletSoft: 'rgba(199, 146, 234, 0.14)',
  amber: '#f59e0b',
  amberSoft: 'rgba(245, 158, 11, 0.16)',
  coral: '#ff6b6b',
  coralSoft: 'rgba(255, 107, 107, 0.16)',
  sans: '"Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Segoe UI", Roboto, sans-serif',
  mono: '"JetBrains Mono", "SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
} as const;

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_SNAPPY = Easing.bezier(0.2, 0.8, 0.2, 1);

const CLAMP = {
  extrapolateLeft: 'clamp',
  extrapolateRight: 'clamp',
} as const;

const lerp = (
  value: number,
  input: [number, number],
  output: [number, number],
  easing?: (t: number) => number,
) =>
  interpolate(value, input, output, {
    ...CLAMP,
    easing,
  });

// ---------------------------------------------------------------------------
// Locked Brand Vector Marks (verbatim geometry from brand/logo/*.svg)
// ---------------------------------------------------------------------------
const LogoMarkDark: React.FC<{
  size?: number;
  drawProgress?: number;
  nodeScale?: number;
  glyphOpacity?: number;
}> = ({size = 128, drawProgress = 1, nodeScale = 1, glyphOpacity = 1}) => {
  // Approximate path length of the open-corner viewfinder frame
  const pathLength = 340;
  const dashOffset = pathLength * (1 - drawProgress);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      role="img"
      aria-label="Annotation All Logo Mark"
    >
      <defs>
        <linearGradient
          id="aa-promo-dark-node"
          x1="92"
          y1="14"
          x2="112"
          y2="38"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#3c82f7" />
        </linearGradient>
      </defs>
      <path
        d="M 74 18 H 38 C 26.954 18 18 26.954 18 38 V 90 C 18 101.046 26.954 110 38 110 H 90 C 101.046 110 110 101.046 110 90 V 54"
        stroke="#f5f6f8"
        strokeOpacity="0.92"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={pathLength}
        strokeDashoffset={dashOffset}
      />
      <g
        transform={`translate(102 26) scale(${nodeScale}) translate(-102 -26)`}
      >
        <circle cx="102" cy="26" r="12" fill="url(#aa-promo-dark-node)" />
      </g>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M 57 38 H 67 L 88 90 H 77.5 L 73.1 79 H 50.9 L 46.5 90 H 36 L 57 38 Z M 62 50.5 L 54.1 70 H 69.9 L 62 50.5 Z"
        fill="#f5f6f8"
        opacity={glyphOpacity}
      />
    </svg>
  );
};

const LogoBadgeLocked: React.FC<{size?: number}> = ({size = 128}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 128 128"
    fill="none"
    role="img"
    aria-label="Annotation All App Badge"
  >
    <defs>
      <linearGradient
        id="aa-promo-badge-bg"
        x1="12"
        y1="8"
        x2="116"
        y2="120"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stopColor="#25272d" />
        <stop offset="55%" stopColor="#1b1c20" />
        <stop offset="100%" stopColor="#131417" />
      </linearGradient>
      <radialGradient id="aa-promo-badge-glow" cx="0.78" cy="0.22" r="0.58">
        <stop offset="0%" stopColor="#3c82f7" stopOpacity="0.34" />
        <stop offset="60%" stopColor="#3c82f7" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#3c82f7" stopOpacity="0" />
      </radialGradient>
      <linearGradient
        id="aa-promo-badge-stroke"
        x1="64"
        y1="4"
        x2="64"
        y2="124"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#ffffff" stopOpacity="0.04" />
      </linearGradient>
      <linearGradient
        id="aa-promo-badge-node"
        x1="92"
        y1="14"
        x2="112"
        y2="38"
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0%" stopColor="#60a5fa" />
        <stop offset="100%" stopColor="#2563eb" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#aa-promo-badge-bg)" />
    <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#aa-promo-badge-glow)" />
    <rect
      x="4.75"
      y="4.75"
      width="118.5"
      height="118.5"
      rx="27.25"
      stroke="url(#aa-promo-badge-stroke)"
      strokeWidth="1.5"
    />
    <g transform="translate(14 14) scale(0.78125)">
      <path
        d="M 74 18 H 38 C 26.954 18 18 26.954 18 38 V 90 C 18 101.046 26.954 110 38 110 H 90 C 101.046 110 110 101.046 110 90 V 54"
        stroke="#f5f6f8"
        strokeOpacity="0.9"
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="102" cy="26" r="12.5" fill="url(#aa-promo-badge-node)" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M 57 38 H 67 L 88 90 H 77.5 L 73.1 79 H 50.9 L 46.5 90 H 36 L 57 38 Z M 62 50.5 L 54.1 70 H 69.9 L 62 50.5 Z"
        fill="#f5f6f8"
      />
    </g>
  </svg>
);

// ---------------------------------------------------------------------------
// Persistent World Backdrop & Global Chrome
// ---------------------------------------------------------------------------
const WorldBackdrop: React.FC<{frame: number}> = ({frame}) => {
  // Subtle ambient focal drift across acts (kept restrained <= 0.14 opacity)
  const glowX = interpolate(
    frame,
    [0, 135, 285, 510, 720, 900],
    [50, 50, 50, 36, 72, 50],
    CLAMP,
  );
  const glowY = interpolate(
    frame,
    [0, 135, 285, 510, 720, 900],
    [38, 48, 46, 46, 52, 44],
    CLAMP,
  );
  const emeraldBloom = lerp(frame, [625, 665], [0, 1], EASE_OUT) * lerp(frame, [715, 745], [1, 0]);

  return (
    <AbsoluteFill style={{backgroundColor: T.canvas, overflow: 'hidden'}}>
      {/* Architectural 48px hairline grid */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `
            linear-gradient(to right, rgba(255,255,255,0.032) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.032) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }}
      />
      {/* Subtle cobalt spatial depth wash */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(960px 640px at ${glowX}% ${glowY}%, rgba(60, 130, 247, 0.13) 0%, rgba(37, 99, 235, 0.04) 42%, transparent 72%)`,
        }}
      />
      {/* Emerald resolution bloom during Scene 4 success state */}
      {emeraldBloom > 0.001 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: emeraldBloom,
            background:
              'radial-gradient(720px 520px at 78% 58%, rgba(74, 222, 128, 0.12) 0%, transparent 68%)',
          }}
        />
      )}
      {/* Soft edge vignette to keep focus centered */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(120% 110% at 50% 50%, transparent 56%, rgba(9, 10, 13, 0.65) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};

const GlobalChrome: React.FC<{frame: number}> = ({frame}) => {
  const actIndex =
    frame < SCENES.painCollapse.start
      ? 1
      : frame < SCENES.liveDemo.start
        ? 2
        : frame < SCENES.mcpLoop.start
          ? 3
          : frame < SCENES.endCard.start
            ? 4
            : 5;

  const actNames = [
    '01 · REVEAL',
    '02 · COORDINATE',
    '03 · SPATIAL CAPTURE',
    '04 · MCP LOOP',
    '05 · ANNOTATION ALL',
  ];

  const seconds = (frame / PROMO_FPS).toFixed(1).padStart(4, '0');
  const progressPct = (frame / (PROMO_DURATION_FRAMES - 1)) * 100;
  // Fade chrome cleanly on the final lockup hold so the end card breathes
  const chromeOpacity =
    lerp(frame, [0, 18], [0, 1], EASE_OUT) * lerp(frame, [790, 820], [1, 0.35], EASE_OUT);

  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {/* Top left minimal identity */}
      <div
        style={{
          position: 'absolute',
          top: 32,
          left: 56,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          opacity: chromeOpacity,
          fontFamily: T.mono,
          fontSize: 14,
          letterSpacing: '0.08em',
          color: T.inkSubtle,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 9999,
            backgroundColor: T.cobalt500,
            boxShadow: '0 0 0 3px rgba(60,130,247,0.22)',
          }}
        />
        <span style={{color: T.inkSecondary, fontWeight: 600}}>ANNOTATION ALL</span>
      </div>

      {/* Top right act indicator + timecode */}
      <div
        style={{
          position: 'absolute',
          top: 32,
          right: 56,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          opacity: chromeOpacity,
          fontFamily: T.mono,
          fontSize: 14,
          fontVariantNumeric: 'tabular-nums',
          letterSpacing: '0.06em',
          color: T.inkSubtle,
        }}
      >
        <span style={{color: T.inkMuted}}>{actNames[actIndex - 1]}</span>
        <span
          style={{
            padding: '3px 10px',
            borderRadius: 6,
            border: `1px solid ${T.borderSubtle}`,
            backgroundColor: 'rgba(22, 23, 26, 0.72)',
            color: T.inkSecondary,
          }}
        >
          00:{seconds}
        </span>
      </div>

      {/* Bottom 3px progress rail */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 3,
          backgroundColor: 'rgba(255,255,255,0.06)',
          opacity: lerp(frame, [810, 845], [1, 0]),
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            background: `linear-gradient(90deg, ${T.cobalt600}, ${T.cobalt400})`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

// Reusable bottom bilingual caption bar (fixed slot, never covers UI)
const BottomCaption: React.FC<{
  cn: string;
  en: string;
  opacity: number;
  translateY?: number;
}> = ({cn, en, opacity, translateY = 0}) => (
  <div
    style={{
      position: 'absolute',
      left: 96,
      right: 96,
      bottom: 34,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 6,
      opacity,
      transform: `translateY(${translateY}px)`,
      textAlign: 'center',
    }}
  >
    <div
      style={{
        fontFamily: T.sans,
        fontSize: 28,
        fontWeight: 600,
        letterSpacing: '-0.02em',
        color: T.inkPrimary,
      }}
    >
      {cn}
    </div>
    <div
      style={{
        fontFamily: T.sans,
        fontSize: 18,
        fontWeight: 400,
        letterSpacing: '0.005em',
        color: T.inkMuted,
      }}
    >
      {en}
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Scene 1: Brand Reveal (0 – 135f / 0.0 – 4.5s)
// ---------------------------------------------------------------------------
const Scene1Reveal: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Contracting optical viewfinder reticle
  const reticleScale = lerp(frame, [0, 34], [1.7, 1], EASE_OUT);
  const reticleOpacity = lerp(frame, [0, 14], [0, 1]) * lerp(frame, [38, 62], [1, 0]);

  // Logo draw-on and lock
  const drawProgress = lerp(frame, [10, 42], [0, 1], EASE_OUT);
  const nodeSpring = spring({
    frame: frame - 26,
    fps,
    config: {damping: 20, stiffness: 220},
  });
  const glyphOpacity = lerp(frame, [28, 46], [0, 1], EASE_OUT);

  // Smooth upward shift as typography enters
  const logoShiftY = lerp(frame, [42, 74], [60, -10], EASE_OUT);
  const eyebrowOpacity = lerp(frame, [52, 72], [0, 1], EASE_OUT);
  const eyebrowY = lerp(frame, [52, 72], [14, 0], EASE_OUT);

  const titleOpacity = lerp(frame, [60, 82], [0, 1], EASE_OUT);
  const titleY = lerp(frame, [60, 82], [20, 0], EASE_OUT);

  const subOpacity = lerp(frame, [72, 94], [0, 1], EASE_OUT);
  const subY = lerp(frame, [72, 94], [16, 0], EASE_OUT);

  // Exit fade
  const sceneExit = lerp(frame, [120, 134], [1, 0], EASE_OUT);

  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        opacity: sceneExit,
        overflow: 'hidden',
      }}
    >
      {/* Contracting Optical Viewfinder Reticle */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            width: 300,
            height: 300,
            transform: `translateY(${logoShiftY - 82}px) scale(${reticleScale})`,
            opacity: reticleOpacity,
            border: `1.5px solid ${T.cobalt500}`,
            borderRadius: 36,
            position: 'relative',
            boxShadow: 'inset 0 0 40px rgba(60, 130, 247, 0.08)',
          }}
        >
          {/* 4 corner micro-anchors */}
          {[
            {top: -5, left: -5},
            {top: -5, right: -5},
            {bottom: -5, left: -5},
            {bottom: -5, right: -5},
          ].map((pos, idx) => (
            <div
              key={idx}
              style={{
                position: 'absolute',
                width: 9,
                height: 9,
                borderRadius: 2,
                backgroundColor: T.cobalt400,
                ...pos,
              }}
            />
          ))}
          {/* Coordinate readout on reticle */}
          <div
            style={{
              position: 'absolute',
              top: -30,
              left: 0,
              fontFamily: T.mono,
              fontSize: 13,
              color: T.cobalt400,
              letterSpacing: '0.06em',
            }}
          >
            LOCK · X:960 Y:540
          </div>
        </div>
      </div>

      {/* Main Centered Reveal Stack */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          maxWidth: 1440,
          padding: '0 80px',
        }}
      >
        <div
          style={{
            transform: `translateY(${logoShiftY}px)`,
            marginBottom: 34,
          }}
        >
          <LogoMarkDark
            size={148}
            drawProgress={drawProgress}
            nodeScale={nodeSpring}
            glyphOpacity={glyphOpacity}
          />
        </div>

        {/* Eyebrow pill */}
        <div
          style={{
            opacity: eyebrowOpacity,
            transform: `translateY(${eyebrowY}px)`,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 18px',
            borderRadius: 9999,
            border: `1px solid ${T.borderDefault}`,
            backgroundColor: 'rgba(22, 23, 26, 0.78)',
            fontFamily: T.mono,
            fontSize: 15,
            fontWeight: 600,
            letterSpacing: '0.12em',
            color: T.cobalt400,
            marginBottom: 28,
          }}
        >
          <span>LOCAL-FIRST WEB FEEDBACK</span>
          <span style={{color: T.inkSubtle}}>·</span>
          <span>MCP-READY</span>
        </div>

        {/* Primary CN Headline */}
        <div
          style={{
            opacity: titleOpacity,
            transform: `translateY(${titleY}px)`,
            fontFamily: T.sans,
            fontSize: 78,
            fontWeight: 600,
            lineHeight: 1.12,
            letterSpacing: '-0.035em',
            color: T.inkPrimary,
            marginBottom: 20,
          }}
        >
          把网页反馈，交给你的{' '}
          <span style={{color: T.cobalt400}}>Agent</span>。
        </div>

        {/* Secondary EN Slogan */}
        <div
          style={{
            opacity: subOpacity,
            transform: `translateY(${subY}px)`,
            fontFamily: T.sans,
            fontSize: 34,
            fontWeight: 400,
            lineHeight: 1.3,
            letterSpacing: '-0.015em',
            color: T.inkSecondary,
          }}
        >
          Web feedback, handed to your agent.
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2: Pain Points Collapse -> #100.1 Spatial Anchor (135 – 285f / 4.5 – 9.5s)
// ---------------------------------------------------------------------------
const NOISE_CARDS = [
  {
    id: 'n1',
    tag: 'IMAGE',
    title: 'screenshot_final_v3.png',
    sub: '2.4 MB · 圈了红框但不知道是哪页',
    x: -440,
    y: -175,
    rot: -4.5,
    delay: 6,
  },
  {
    id: 'n2',
    tag: 'CHAT',
    title: '「你说的是哪个按钮？」',
    sub: 'Which button do you mean?',
    x: 410,
    y: -155,
    rot: 3.8,
    delay: 14,
  },
  {
    id: 'n3',
    tag: 'ISSUE',
    title: '「复现步骤呢？」',
    sub: 'Missing DOM selector & state',
    x: -475,
    y: 125,
    rot: 3.2,
    delay: 22,
  },
  {
    id: 'n4',
    tag: 'SLACK',
    title: '「这是哪个 React 组件？」',
    sub: 'Which component renders this badge?',
    x: 430,
    y: 135,
    rot: -3.5,
    delay: 30,
  },
  {
    id: 'n5',
    tag: 'THREAD',
    title: '「改 padding 还是 margin？」',
    sub: '6 messages back and forth…',
    x: 0,
    y: -250,
    rot: 1.4,
    delay: 38,
  },
] as const;

const Scene2PainCollapse: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Collapse starts at f68, completes around f96
  const collapseProgress = lerp(frame, [68, 96], [0, 1], EASE_SNAPPY);

  // Shockwave / calibration ring at f88
  const ringScale = lerp(frame, [84, 118], [0.35, 2.2], EASE_OUT);
  const ringOpacity = lerp(frame, [84, 92], [0, 0.7]) * lerp(frame, [96, 122], [1, 0]);

  // #100.1 Spatial Anchor lock-in
  const pinSpring = spring({
    frame: frame - 88,
    fps,
    config: {damping: 22, stiffness: 210},
  });
  const pinOpacity = lerp(frame, [84, 94], [0, 1], EASE_OUT);

  // Headline transitions
  const beforeTitleOpacity =
    lerp(frame, [0, 18], [0, 1], EASE_OUT) * lerp(frame, [64, 80], [1, 0]);
  const afterCaptionOpacity = lerp(frame, [98, 116], [0, 1], EASE_OUT);
  const afterCaptionY = lerp(frame, [98, 116], [14, 0], EASE_OUT);

  const sceneExit = lerp(frame, [136, 149], [1, 0], EASE_OUT);

  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        opacity: sceneExit,
        overflow: 'hidden',
      }}
    >
      {/* Center BEFORE prompt while bubbles appear */}
      <div
        style={{
          position: 'absolute',
          textAlign: 'center',
          opacity: beforeTitleOpacity,
          zIndex: 2,
        }}
      >
        <div
          style={{
            fontFamily: T.mono,
            fontSize: 15,
            letterSpacing: '0.12em',
            color: T.coral,
            marginBottom: 12,
          }}
        >
          FRAGMENTED FEEDBACK
        </div>
        <div
          style={{
            fontFamily: T.sans,
            fontSize: 44,
            fontWeight: 600,
            color: T.inkPrimary,
            letterSpacing: '-0.025em',
          }}
        >
          截图、群聊与猜测，正在消耗上下文
        </div>
      </div>

      {/* Chaotic feedback bubbles that collapse into center */}
      {NOISE_CARDS.map((card) => {
        const enter = spring({
          frame: frame - card.delay,
          fps,
          config: {damping: 22, stiffness: 180},
        });
        const curX = interpolate(collapseProgress, [0, 1], [card.x, 0], CLAMP);
        const curY = interpolate(collapseProgress, [0, 1], [card.y, 0], CLAMP);
        const curScale =
          interpolate(enter, [0, 1], [0.82, 1], CLAMP) *
          interpolate(collapseProgress, [0, 1], [1, 0.2], CLAMP);
        const curOpacity =
          lerp(frame, [card.delay, card.delay + 12], [0, 1]) *
          lerp(collapseProgress, [0.45, 0.95], [1, 0]);

        return (
          <div
            key={card.id}
            style={{
              position: 'absolute',
              width: 380,
              padding: '20px 24px',
              borderRadius: 14,
              backgroundColor: T.surfaceBase,
              border: `1px solid ${T.borderDefault}`,
              boxShadow: '0 16px 40px rgba(0,0,0,0.42)',
              opacity: curOpacity,
              transform: `translate(${curX}px, ${curY}px) rotate(${card.rot * (1 - collapseProgress)}deg) scale(${curScale})`,
            }}
          >
            <div
              style={{
                display: 'inline-block',
                fontFamily: T.mono,
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: '0.08em',
                color: T.amber,
                backgroundColor: T.amberSoft,
                padding: '3px 8px',
                borderRadius: 4,
                marginBottom: 10,
              }}
            >
              {card.tag}
            </div>
            <div
              style={{
                fontFamily: T.sans,
                fontSize: 22,
                fontWeight: 600,
                color: T.inkPrimary,
                marginBottom: 6,
              }}
            >
              {card.title}
            </div>
            <div
              style={{
                fontFamily: T.sans,
                fontSize: 15,
                color: T.inkMuted,
              }}
            >
              {card.sub}
            </div>
          </div>
        );
      })}

      {/* Cobalt calibration pulse ring */}
      <div
        style={{
          position: 'absolute',
          width: 240,
          height: 240,
          borderRadius: 9999,
          border: `2px solid ${T.cobalt500}`,
          opacity: ringOpacity,
          transform: `scale(${ringScale})`,
          pointerEvents: 'none',
        }}
      />

      {/* Resolved Razor-Sharp #100.1 Spatial Anchor inside Hairline Reticle */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          opacity: pinOpacity,
          transform: `scale(${interpolate(pinSpring, [0, 1], [0.72, 1], CLAMP)})`,
        }}
      >
        <div
          style={{
            position: 'relative',
            width: 520,
            height: 170,
            borderRadius: 14,
            border: `2px solid ${T.cobalt500}`,
            backgroundColor: 'rgba(60, 130, 247, 0.10)',
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(60,130,247,0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 24,
            padding: '0 28px',
          }}
        >
          {/* 4 corner micro-anchors */}
          {[
            {top: -5, left: -5},
            {top: -5, right: -5},
            {bottom: -5, left: -5},
            {bottom: -5, right: -5},
          ].map((pos, idx) => (
            <div
              key={idx}
              style={{
                position: 'absolute',
                width: 10,
                height: 10,
                borderRadius: 2,
                backgroundColor: T.cobalt500,
                border: '1.5px solid #ffffff',
                ...pos,
              }}
            />
          ))}

          {/* Pin Badge #100.1 */}
          <div
            style={{
              padding: '12px 26px',
              borderRadius: 9999,
              backgroundColor: T.cobalt600,
              color: '#ffffff',
              fontFamily: T.mono,
              fontSize: 34,
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '0.02em',
              boxShadow: '0 0 0 6px rgba(60, 130, 247, 0.30)',
            }}
          >
            #100.1
          </div>

          <div style={{textAlign: 'left'}}>
            <div
              style={{
                fontFamily: T.mono,
                fontSize: 14,
                color: T.cobalt400,
                marginBottom: 4,
              }}
            >
              SPATIAL COORDINATE
            </div>
            <div
              style={{
                fontFamily: T.mono,
                fontSize: 18,
                color: T.inkPrimary,
                fontWeight: 500,
              }}
            >
              OrderStatus · DOM + Fiber
            </div>
          </div>
        </div>
      </div>

      <BottomCaption
        cn="告别模糊截图。把问题钉在精准坐标上。"
        en="Leave vague screenshots behind. Pin one exact coordinate."
        opacity={afterCaptionOpacity}
        translateY={afterCaptionY}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3: Live Spatial Annotation + React Tree + Wireframe (285 – 510f / 9.5 – 17.0s)
// ---------------------------------------------------------------------------
const ORDER_ROWS = [
  {id: '#ORD-4821', customer: 'Lin Studio', amount: '$1,280.00', status: 'Shipped', color: T.emerald, soft: T.emeraldSoft},
  {id: '#ORD-4822', customer: 'Kite Labs', amount: '$840.00', status: 'Delayed', color: T.amber, soft: T.amberSoft, target: true},
  {id: '#ORD-4823', customer: 'Nordic Co.', amount: '$2,150.00', status: 'Pending', color: T.cobalt400, soft: T.cobaltSoft},
] as const;

const REACT_TREE = [
  {name: 'OrdersPage', meta: 'OrdersPage.tsx:18', depth: 0},
  {name: 'OrderTable', meta: 'rows={24}', depth: 1},
  {name: 'OrderRow', meta: 'orderId="ORD-4822"', depth: 2},
  {name: 'OrderStatus', meta: 'OrderStatus.tsx:42', depth: 3, active: true},
] as const;

const Scene3LiveDemo: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Browser canvas enters cleanly
  const stageEnter = spring({
    frame,
    fps,
    config: {damping: 24, stiffness: 170},
  });
  const stageOpacity = lerp(frame, [0, 18], [0, 1], EASE_OUT);

  // Cursor glides onto the Delayed OrderStatus badge at row 2 (click at f66)
  const cursorT = lerp(frame, [20, 62], [0, 1], EASE_OUT);
  const cursorX = interpolate(cursorT, [0, 1], [320, 745], CLAMP);
  const cursorY = interpolate(cursorT, [0, 1], [540, 396], CLAMP);
  const cursorOpacity = lerp(frame, [14, 24], [0, 1]) * lerp(frame, [95, 112], [1, 0]);
  const clickPress = frame >= 63 && frame <= 70 ? 0.86 : 1;

  // Click ripple + #100.1 reticle lock at f66
  const rippleScale = lerp(frame, [66, 92], [0.2, 2.4], EASE_OUT);
  const rippleOpacity = lerp(frame, [66, 72], [0, 0.85]) * lerp(frame, [74, 94], [1, 0]);
  const pinLocked = spring({
    frame: frame - 66,
    fps,
    config: {damping: 20, stiffness: 240},
  });

  // Right frosted glass HUD slides in at f74
  const hudSpring = spring({
    frame: frame - 74,
    fps,
    config: {damping: 24, stiffness: 190},
  });
  const hudX = interpolate(hudSpring, [0, 1], [70, 0], CLAMP);
  const hudOpacity = lerp(frame, [74, 92], [0, 1], EASE_OUT);

  // Wireframe layout overlay toggles on at f135
  const wireframeProgress = lerp(frame, [135, 158], [0, 1], EASE_OUT);

  const captionOpacity = lerp(frame, [16, 34], [0, 1], EASE_OUT);
  const sceneExit = lerp(frame, [212, 224], [1, 0], EASE_OUT);

  return (
    <AbsoluteFill
      style={{
        opacity: sceneExit,
        overflow: 'hidden',
      }}
    >
      {/* Main Stage Safe Area: 1728 x 780 */}
      <div
        style={{
          position: 'absolute',
          top: 96,
          left: 96,
          right: 96,
          height: 780,
          display: 'flex',
          gap: 28,
          alignItems: 'stretch',
          opacity: stageOpacity,
          transform: `translateY(${interpolate(stageEnter, [0, 1], [22, 0], CLAMP)}px)`,
        }}
      >
        {/* LEFT: Simulated Dark-Mode OrdersPage Browser Canvas */}
        <div
          style={{
            flex: 1,
            position: 'relative',
            borderRadius: 16,
            backgroundColor: T.surfaceSubtle,
            border: `1px solid ${T.borderDefault}`,
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.5)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Browser Chrome Header */}
          <div
            style={{
              height: 48,
              padding: '0 20px',
              backgroundColor: T.surfaceDeep,
              borderBottom: `1px solid ${T.borderSubtle}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
              <span style={{width: 11, height: 11, borderRadius: 9999, backgroundColor: '#3a3d45'}} />
              <span style={{width: 11, height: 11, borderRadius: 9999, backgroundColor: '#3a3d45'}} />
              <span style={{width: 11, height: 11, borderRadius: 9999, backgroundColor: '#3a3d45'}} />
            </div>
            <div
              style={{
                padding: '5px 22px',
                borderRadius: 8,
                backgroundColor: T.surfaceBase,
                border: `1px solid ${T.borderSubtle}`,
                fontFamily: T.mono,
                fontSize: 14,
                color: T.inkMuted,
              }}
            >
              https://app.local/orders
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '4px 12px',
                borderRadius: 8,
                backgroundColor: wireframeProgress > 0.5 ? T.cobaltSoft : T.surfaceBase,
                border: `1px solid ${wireframeProgress > 0.5 ? T.cobalt500 : T.borderSubtle}`,
                fontFamily: T.mono,
                fontSize: 12,
                fontWeight: 600,
                color: wireframeProgress > 0.5 ? T.cobalt400 : T.inkMuted,
              }}
            >
              {wireframeProgress > 0.5 ? 'WIREFRAME DRAFT' : 'ANNOTATION ACTIVE'}
            </div>
          </div>

          {/* OrdersPage Interior */}
          <div style={{flex: 1, display: 'flex', position: 'relative'}}>
            {/* Sidebar */}
            <div
              style={{
                width: 210,
                padding: '24px 18px',
                borderRight: `1px solid ${T.borderSubtle}`,
                backgroundColor: 'rgba(20, 21, 26, 0.72)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  fontFamily: T.sans,
                  fontSize: 16,
                  fontWeight: 600,
                  color: T.inkPrimary,
                  padding: '6px 12px',
                  marginBottom: 10,
                }}
              >
                Acme Ops
              </div>
              {['Overview', 'Orders', 'Shipments', 'Customers', 'Settings'].map((item) => (
                <div
                  key={item}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 8,
                    fontFamily: T.sans,
                    fontSize: 15,
                    fontWeight: item === 'Orders' ? 600 : 400,
                    color: item === 'Orders' ? T.inkPrimary : T.inkMuted,
                    backgroundColor: item === 'Orders' ? T.surfaceElevated : 'transparent',
                  }}
                >
                  {item}
                </div>
              ))}
            </div>

            {/* Main Orders Content */}
            <div
              style={{
                flex: 1,
                padding: '28px 34px',
                display: 'flex',
                flexDirection: 'column',
                gap: 24,
                position: 'relative',
              }}
            >
              {/* Page Title & Action */}
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <div>
                  <div
                    style={{
                      fontFamily: T.sans,
                      fontSize: 28,
                      fontWeight: 600,
                      color: T.inkPrimary,
                      letterSpacing: '-0.02em',
                    }}
                  >
                    Orders
                  </div>
                  <div style={{fontFamily: T.sans, fontSize: 15, color: T.inkMuted, marginTop: 4}}>
                    Real-time fulfillment & sync queue
                  </div>
                </div>
                <div
                  style={{
                    padding: '10px 18px',
                    borderRadius: 8,
                    backgroundColor: T.surfaceElevated,
                    border: `1px solid ${T.borderDefault}`,
                    fontFamily: T.sans,
                    fontSize: 14,
                    fontWeight: 500,
                    color: T.inkPrimary,
                  }}
                >
                  Export CSV
                </div>
              </div>

              {/* KPI Strip */}
              <div style={{display: 'flex', gap: 16}}>
                {[
                  {label: 'Active Orders', val: '128'},
                  {label: 'Delayed Sync', val: '4', accent: T.amber},
                  {label: 'Fulfilled Today', val: '94'},
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    style={{
                      flex: 1,
                      padding: '16px 20px',
                      borderRadius: 10,
                      backgroundColor: T.surfaceBase,
                      border: `1px solid ${T.borderSubtle}`,
                    }}
                  >
                    <div style={{fontFamily: T.sans, fontSize: 13, color: T.inkMuted}}>
                      {kpi.label}
                    </div>
                    <div
                      style={{
                        fontFamily: T.mono,
                        fontSize: 26,
                        fontWeight: 600,
                        color: kpi.accent ?? T.inkPrimary,
                        marginTop: 6,
                      }}
                    >
                      {kpi.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Orders Table */}
              <div
                style={{
                  borderRadius: 12,
                  backgroundColor: T.surfaceBase,
                  border: `1px solid ${T.borderDefault}`,
                  overflow: 'visible',
                  position: 'relative',
                }}
              >
                {/* Table Header */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '150px 1fr 140px 190px',
                    padding: '14px 20px',
                    borderBottom: `1px solid ${T.borderSubtle}`,
                    fontFamily: T.mono,
                    fontSize: 12,
                    letterSpacing: '0.06em',
                    color: T.inkSubtle,
                  }}
                >
                  <span>ORDER ID</span>
                  <span>CUSTOMER</span>
                  <span>AMOUNT</span>
                  <span>STATUS</span>
                </div>

                {/* Rows */}
                {ORDER_ROWS.map((row) => {
                  const isTarget = 'target' in row && row.target;
                  return (
                    <div
                      key={row.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '150px 1fr 140px 190px',
                        alignItems: 'center',
                        padding: '18px 20px',
                        borderBottom: `1px solid ${T.borderSubtle}`,
                        backgroundColor: isTarget ? 'rgba(60, 130, 247, 0.04)' : 'transparent',
                        position: 'relative',
                      }}
                    >
                      <span style={{fontFamily: T.mono, fontSize: 15, color: T.inkPrimary}}>
                        {row.id}
                      </span>
                      <span style={{fontFamily: T.sans, fontSize: 16, color: T.inkSecondary}}>
                        {row.customer}
                      </span>
                      <span style={{fontFamily: T.mono, fontSize: 15, color: T.inkPrimary}}>
                        {row.amount}
                      </span>
                      <div style={{position: 'relative', display: 'inline-flex', alignItems: 'center'}}>
                        {/* Target element with Precision Hairline Reticle */}
                        <div
                          style={{
                            position: 'relative',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 14px',
                            borderRadius: 9999,
                            backgroundColor: row.soft,
                            color: row.color,
                            fontFamily: T.mono,
                            fontSize: 14,
                            fontWeight: 600,
                          }}
                        >
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: 9999,
                              backgroundColor: row.color,
                            }}
                          />
                          {row.status}

                          {/* Locked Reticle Box + #100.1 Pin Badge */}
                          {isTarget && frame >= 66 && (
                            <>
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: -8,
                                  borderRadius: 10,
                                  border: `2px solid ${T.cobalt500}`,
                                  backgroundColor: 'rgba(60, 130, 247, 0.10)',
                                  opacity: pinLocked,
                                  pointerEvents: 'none',
                                }}
                              >
                                {[
                                  {top: -4, left: -4},
                                  {top: -4, right: -4},
                                  {bottom: -4, left: -4},
                                  {bottom: -4, right: -4},
                                ].map((pos, idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      position: 'absolute',
                                      width: 7,
                                      height: 7,
                                      borderRadius: 1.5,
                                      backgroundColor: T.cobalt500,
                                      border: '1px solid #fff',
                                      ...pos,
                                    }}
                                  />
                                ))}
                              </div>
                              <div
                                style={{
                                  position: 'absolute',
                                  top: -34,
                                  right: -24,
                                  padding: '4px 12px',
                                  borderRadius: 9999,
                                  backgroundColor: T.cobalt600,
                                  color: '#ffffff',
                                  fontFamily: T.mono,
                                  fontSize: 14,
                                  fontWeight: 700,
                                  fontVariantNumeric: 'tabular-nums',
                                  boxShadow: '0 0 0 3px rgba(60,130,247,0.35)',
                                  transform: `scale(${pinLocked})`,
                                }}
                              >
                                #100.1
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* WIREFRAME LAYOUT OVERLAY (f135+) */}
              {wireframeProgress > 0.01 && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 14,
                    borderRadius: 12,
                    border: `1.5px dashed ${T.cobalt400}`,
                    backgroundColor: `rgba(15, 16, 19, ${0.28 * wireframeProgress})`,
                    opacity: wireframeProgress,
                    pointerEvents: 'none',
                    padding: 18,
                  }}
                >
                  {/* Top-right Wireframe Mode pill (leaves Orders title uncovered) */}
                  <div
                    style={{
                      position: 'absolute',
                      top: 16,
                      right: 146,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '5px 12px',
                      borderRadius: 6,
                      backgroundColor: T.cobalt600,
                      color: '#ffffff',
                      fontFamily: T.mono,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <span>LayoutDraft · Wireframe</span>
                    <span style={{opacity: 0.78}}>gap: 12px</span>
                  </div>

                  {/* Highlighted wireframe guide around OrderRow (positioned cleanly below status pin) */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 20,
                      right: 20,
                      top: 304,
                      height: 68,
                      borderRadius: 10,
                      border: `1.5px dashed ${T.cobalt400}`,
                      backgroundColor: 'rgba(60, 130, 247, 0.06)',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        left: 16,
                        bottom: -26,
                        fontFamily: T.mono,
                        fontSize: 12,
                        color: T.cobalt300,
                        backgroundColor: 'rgba(15,16,19,0.92)',
                        border: `1px solid ${T.borderSubtle}`,
                        padding: '3px 9px',
                        borderRadius: 5,
                      }}
                    >
                      OrderRow · Flex · align-items: center
                    </span>
                    <span
                      style={{
                        position: 'absolute',
                        right: 16,
                        bottom: -26,
                        fontFamily: T.mono,
                        fontSize: 12,
                        color: T.emerald,
                        backgroundColor: 'rgba(15,16,19,0.92)',
                        border: `1px solid rgba(74,222,128,0.35)`,
                        padding: '3px 9px',
                        borderRadius: 5,
                      }}
                    >
                      + Tooltip Slot (180×32)
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Click Ripple */}
          {rippleOpacity > 0.01 && (
            <div
              style={{
                position: 'absolute',
                left: 745 - 24,
                top: 396 - 24,
                width: 48,
                height: 48,
                borderRadius: 9999,
                border: `2px solid ${T.cobalt400}`,
                opacity: rippleOpacity,
                transform: `scale(${rippleScale})`,
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Vector Pointer Cursor */}
          {cursorOpacity > 0.01 && (
            <div
              style={{
                position: 'absolute',
                left: cursorX,
                top: cursorY,
                opacity: cursorOpacity,
                transform: `scale(${clickPress})`,
                pointerEvents: 'none',
                zIndex: 20,
              }}
            >
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                <path
                  d="M4 3L23 12.5L14.5 15L11.5 23.5L4 3Z"
                  fill="#ffffff"
                  stroke="#0f1013"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}
        </div>

        {/* RIGHT: Frosted Glass Annotation HUD */}
        <div
          style={{
            width: 560,
            borderRadius: 16,
            backgroundColor: T.surfaceGlass,
            border: `1px solid ${T.borderStrong}`,
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.56)',
            padding: 26,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            opacity: hudOpacity,
            transform: `translateX(${hudX}px)`,
          }}
        >
          {/* HUD Header */}
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
            <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
              <span
                style={{
                  padding: '5px 14px',
                  borderRadius: 9999,
                  backgroundColor: T.cobalt600,
                  color: '#ffffff',
                  fontFamily: T.mono,
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                #100.1
              </span>
              <span style={{fontFamily: T.mono, fontSize: 14, color: T.inkMuted}}>
                pinned
              </span>
            </div>
            <div style={{display: 'flex', gap: 6}}>
              {['Comment', 'React', 'Wireframe'].map((tab) => {
                const active =
                  (tab === 'Wireframe' && wireframeProgress > 0.5) ||
                  (tab === 'React' && wireframeProgress <= 0.5);
                return (
                  <span
                    key={tab}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontFamily: T.mono,
                      fontSize: 12,
                      fontWeight: 600,
                      backgroundColor: active ? T.cobaltSoft : 'transparent',
                      color: active ? T.cobalt400 : T.inkSubtle,
                      border: `1px solid ${active ? T.cobalt500 : T.borderSubtle}`,
                    }}
                  >
                    {tab}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Comment Card */}
          <div
            style={{
              padding: '16px 18px',
              borderRadius: 10,
              backgroundColor: T.surfaceSubtle,
              border: `1px solid ${T.borderSubtle}`,
            }}
          >
            <div style={{fontFamily: T.sans, fontSize: 18, fontWeight: 600, color: T.inkPrimary}}>
              对齐状态胶囊并补充失败原因提示
            </div>
            <div style={{fontFamily: T.sans, fontSize: 14, color: T.inkMuted, marginTop: 6}}>
              Align status badge with row baseline and expose retry reason tooltip.
            </div>
          </div>

          {/* React Component Tree Diagnostics */}
          <div
            style={{
              flex: 1,
              padding: '18px 20px',
              borderRadius: 12,
              backgroundColor: T.surfaceDeep,
              border: `1px solid ${T.borderSubtle}`,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              <span
                style={{
                  fontFamily: T.mono,
                  fontSize: 13,
                  fontWeight: 600,
                  letterSpacing: '0.08em',
                  color: T.codeViolet,
                }}
              >
                REACT COMPONENT TREE
              </span>
              <span style={{fontFamily: T.mono, fontSize: 12, color: T.inkSubtle}}>
                Fiber Diagnostics JSON
              </span>
            </div>

            <div style={{display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4}}>
              {REACT_TREE.map((node, idx) => {
                const nodeOp = lerp(frame, [90 + idx * 9, 104 + idx * 9], [0, 1], EASE_OUT);
                const isActive = 'active' in node && node.active;
                return (
                  <div
                    key={node.name}
                    style={{
                      opacity: nodeOp,
                      marginLeft: node.depth * 14,
                      padding: '9px 14px',
                      borderRadius: 8,
                      backgroundColor: isActive ? T.cobaltSoft : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${isActive ? T.cobalt500 : T.borderSubtle}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: T.mono,
                        fontSize: 15,
                        fontWeight: isActive ? 700 : 500,
                        color: isActive ? T.cobalt300 : T.inkPrimary,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {node.depth > 0 ? '└ ' : ''}
                      &lt;{node.name} /&gt;
                    </span>
                    <span
                      style={{
                        fontFamily: T.mono,
                        fontSize: 12,
                        color: isActive ? T.codeViolet : T.inkSubtle,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {node.meta}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Props & Styles Snapshot */}
            <div
              style={{
                marginTop: 'auto',
                padding: '12px 14px',
                borderRadius: 8,
                backgroundColor: 'rgba(199, 146, 234, 0.07)',
                border: `1px solid rgba(199, 146, 234, 0.22)`,
                fontFamily: T.mono,
                fontSize: 13,
                lineHeight: 1.6,
                color: T.inkSecondary,
              }}
            >
              <div>
                <span style={{color: T.codeViolet}}>props</span>: {'{ '}status:{' '}
                <span style={{color: T.amber}}>&quot;delayed&quot;</span>, retryable:{' '}
                <span style={{color: T.emerald}}>true</span>
                {' }'}
              </div>
              <div>
                <span style={{color: T.codeViolet}}>layout</span>: {'{ '}display:{' '}
                <span style={{color: T.cobalt400}}>&quot;flex&quot;</span>, gap:{' '}
                <span style={{color: T.cobalt400}}>&quot;12px&quot;</span>
                {' }'}
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div style={{display: 'flex', gap: 10}}>
            <div
              style={{
                flex: 1,
                padding: '11px 0',
                borderRadius: 8,
                backgroundColor: T.surfaceBase,
                border: `1px solid ${T.borderDefault}`,
                textAlign: 'center',
                fontFamily: T.sans,
                fontSize: 14,
                fontWeight: 500,
                color: T.inkSecondary,
              }}
            >
              Copy Markdown
            </div>
            <div
              style={{
                flex: 1.3,
                padding: '11px 0',
                borderRadius: 8,
                backgroundColor: T.cobalt600,
                textAlign: 'center',
                fontFamily: T.sans,
                fontSize: 14,
                fontWeight: 600,
                color: '#ffffff',
              }}
            >
              Send to Agent →
            </div>
          </div>
        </div>
      </div>

      <BottomCaption
        cn="点选元素落点 #100.1 · 同步采集 React 组件树与线框布局"
        en="Pin #100.1 on the element · Capture React component tree & wireframe layout"
        opacity={captionOpacity}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4: Addressable Resource Graph -> Local SQLite -> MCP Agent (510 – 720f / 17.0 – 24.0s)
// ---------------------------------------------------------------------------
const RESOURCE_NODES = [
  {addr: '[100]', label: 'OrdersPage Feedback', type: 'root', depth: 0},
  {addr: '[100.1]', label: 'OrderStatus Target', type: 'dom-element', depth: 1, highlight: true},
  {addr: '[100.1.1]', label: 'React Fiber & Wireframe', type: 'diagnostics', depth: 2, pulse: true},
  {addr: '[100.1.2]', label: 'Annotated Screenshot', type: 'image', depth: 2},
] as const;

const Scene4McpLoop: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const panelEnter = spring({frame, fps, config: {damping: 24, stiffness: 170}});
  const panelOpacity = lerp(frame, [0, 18], [0, 1], EASE_OUT);

  // Flow pulses along conduits
  const pulse1 = lerp(frame, [42, 80], [0, 1], EASE_OUT);
  const pulse2 = lerp(frame, [74, 114], [0, 1], EASE_OUT);

  // Agent Terminal log reveal
  const step1 = lerp(frame, [84, 96], [0, 1], EASE_OUT);
  const step2 = lerp(frame, [100, 112], [0, 1], EASE_OUT);
  const step3 = lerp(frame, [116, 128], [0, 1], EASE_OUT);
  const step4 = lerp(frame, [132, 144], [0, 1], EASE_OUT);

  // Final state demonstrates local queueing and a separate, conceptual agent workflow.
  const fixedSpring = spring({
    frame: frame - 144,
    fps,
    config: {damping: 20, stiffness: 220},
  });
  const fixedActive = frame >= 144;

  const captionOpacity = lerp(frame, [14, 30], [0, 1], EASE_OUT);
  const sceneExit = lerp(frame, [196, 209], [1, 0], EASE_OUT);

  return (
    <AbsoluteFill style={{opacity: sceneExit, overflow: 'hidden'}}>
      {/* 3-Column Engineering Pipeline */}
      <div
        style={{
          position: 'absolute',
          top: 112,
          left: 88,
          right: 88,
          height: 740,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          opacity: panelOpacity,
          transform: `translateY(${interpolate(panelEnter, [0, 1], [18, 0], CLAMP)}px)`,
        }}
      >
        {/* COLUMN 1: Addressable Resource Graph */}
        <div
          style={{
            width: 500,
            height: 580,
            borderRadius: 16,
            backgroundColor: T.surfaceBase,
            border: `1px solid ${T.borderDefault}`,
            boxShadow: '0 24px 60px rgba(0,0,0,0.48)',
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <span
              style={{
                fontFamily: T.mono,
                fontSize: 13,
                fontWeight: 600,
                letterSpacing: '0.10em',
                color: T.cobalt400,
              }}
            >
              01 · RESOURCE GRAPH
            </span>
            <span
              style={{
                fontFamily: T.mono,
                fontSize: 12,
                color: fixedActive ? T.emerald : T.inkSubtle,
              }}
            >
              {fixedActive ? 'Frozen · queued for Agent' : 'Stable Addresses'}
            </span>
          </div>

          <div
            style={{
              fontFamily: T.sans,
              fontSize: 24,
              fontWeight: 600,
              color: T.inkPrimary,
              letterSpacing: '-0.02em',
            }}
          >
            可寻址资源节点树
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8}}>
            {RESOURCE_NODES.map((node, idx) => {
              const nodeOp = lerp(frame, [10 + idx * 9, 24 + idx * 9], [0, 1], EASE_OUT);
              const isPulse = 'pulse' in node && node.pulse;
              return (
                <div
                  key={node.addr}
                  style={{
                    opacity: nodeOp,
                    marginLeft: node.depth * 24,
                    padding: '14px 16px',
                    borderRadius: 10,
                    backgroundColor: isPulse ? T.cobaltSoft : T.surfaceSubtle,
                    border: `1px solid ${isPulse ? T.cobalt500 : T.borderSubtle}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        backgroundColor: isPulse ? T.cobalt600 : T.surfaceElevated,
                        color: isPulse ? '#ffffff' : T.cobalt400,
                        fontFamily: T.mono,
                        fontSize: 14,
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {node.addr}
                    </span>
                    <span style={{fontFamily: T.sans, fontSize: 16, fontWeight: 500, color: T.inkPrimary}}>
                      {node.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 'auto',
              padding: '12px 16px',
              borderRadius: 10,
              backgroundColor: T.surfaceDeep,
              border: `1px solid ${T.borderSubtle}`,
              fontFamily: T.mono,
              fontSize: 13,
              color: T.inkMuted,
            }}
          >
            relations: <span style={{color: T.codeViolet}}>owns</span> ·{' '}
            <span style={{color: T.codeViolet}}>annotates</span> ·{' '}
            <span style={{color: T.codeViolet}}>references</span>
          </div>
        </div>

        {/* CONDUIT 1: Graph -> Local SQLite */}
        <svg width="110" height="80" viewBox="0 0 110 80" fill="none">
          <line
            x1="0"
            y1="40"
            x2="110"
            y2="40"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <line
            x1="0"
            y1="40"
            x2={110 * pulse1}
            y2="40"
            stroke={T.cobalt500}
            strokeWidth="3"
          />
          {pulse1 > 0.05 && pulse1 < 0.98 && (
            <circle cx={110 * pulse1} cy="40" r="7" fill={T.cobalt300} />
          )}
        </svg>

        {/* COLUMN 2: Local-First Sync Hub (IndexedDB -> SQLite) */}
        <div
          style={{
            width: 340,
            height: 440,
            borderRadius: 16,
            backgroundColor: T.surfaceBase,
            border: `1px solid ${pulse1 > 0.85 ? T.cobalt500 : T.borderDefault}`,
            boxShadow: '0 24px 60px rgba(0,0,0,0.48)',
            padding: 26,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div
              style={{
                fontFamily: T.mono,
                fontSize: 13,
                fontWeight: 600,
                letterSpacing: '0.10em',
                color: T.cobalt400,
                marginBottom: 12,
              }}
            >
              02 · LOCAL SERVICE
            </div>
            <div style={{fontFamily: T.sans, fontSize: 24, fontWeight: 600, color: T.inkPrimary}}>
              本地 SQLite 同步
            </div>
            <div style={{fontFamily: T.mono, fontSize: 14, color: T.inkMuted, marginTop: 8}}>
              127.0.0.1:4400
            </div>
          </div>

          {/* Storage Stack */}
          <div style={{display: 'flex', flexDirection: 'column', gap: 12}}>
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 10,
                backgroundColor: T.surfaceSubtle,
                border: `1px solid ${T.borderSubtle}`,
              }}
            >
              <div style={{fontFamily: T.mono, fontSize: 13, color: T.inkPrimary, fontWeight: 600}}>
                Browser IndexedDB
              </div>
              <div style={{fontFamily: T.sans, fontSize: 13, color: T.inkMuted, marginTop: 4}}>
                Offline-ready drafts & attachments
              </div>
            </div>
            <div style={{textAlign: 'center', fontFamily: T.mono, fontSize: 14, color: T.cobalt400}}>
              ↓ idempotent sync
            </div>
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 10,
                backgroundColor: T.surfaceSubtle,
                border: `1px solid ${T.borderSubtle}`,
              }}
            >
              <div style={{fontFamily: T.mono, fontSize: 13, color: T.inkPrimary, fontWeight: 600}}>
                node:sqlite · Single Workspace
              </div>
              <div style={{fontFamily: T.sans, fontSize: 13, color: T.inkMuted, marginTop: 4}}>
                Frozen submission snapshots
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '8px 14px',
              borderRadius: 9999,
              backgroundColor: pulse1 > 0.85 ? T.emeraldSoft : T.surfaceSubtle,
              border: `1px solid ${pulse1 > 0.85 ? T.emerald : T.borderSubtle}`,
              fontFamily: T.mono,
              fontSize: 13,
              fontWeight: 600,
              color: pulse1 > 0.85 ? T.emerald : T.inkMuted,
            }}
          >
            <span>●</span>
            <span>{pulse1 > 0.85 ? 'Synced · /mcp Ready' : 'Waiting Sync'}</span>
          </div>
        </div>

        {/* CONDUIT 2: SQLite -> MCP Agent Terminal */}
        <svg width="110" height="80" viewBox="0 0 110 80" fill="none">
          <line
            x1="0"
            y1="40"
            x2="110"
            y2="40"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <line
            x1="0"
            y1="40"
            x2={110 * pulse2}
            y2="40"
            stroke={fixedActive ? T.emerald : T.cobalt500}
            strokeWidth="3"
          />
          {pulse2 > 0.05 && pulse2 < 0.98 && (
            <circle cx={110 * pulse2} cy="40" r="7" fill={T.cobalt300} />
          )}
        </svg>

        {/* COLUMN 3: AI Coding Agent Terminal (Streamable HTTP MCP) */}
        <div
          style={{
            width: 640,
            height: 580,
            borderRadius: 16,
            backgroundColor: T.surfaceDeep,
            border: `1px solid ${fixedActive ? T.emerald : T.borderStrong}`,
            boxShadow: fixedActive
              ? '0 24px 64px rgba(0,0,0,0.55), 0 0 0 1px rgba(74, 222, 128, 0.32)'
              : '0 24px 64px rgba(0,0,0,0.55)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Terminal Top Bar */}
          <div
            style={{
              height: 48,
              padding: '0 20px',
              backgroundColor: T.surfaceBase,
              borderBottom: `1px solid ${T.borderSubtle}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{fontFamily: T.mono, fontSize: 13, fontWeight: 600, color: T.inkSecondary}}>
              03 · AI CODING AGENT · STREAMABLE HTTP MCP
            </span>
            <span
              style={{
                fontFamily: T.mono,
                fontSize: 12,
                color: T.codeViolet,
                backgroundColor: T.codeVioletSoft,
                padding: '3px 10px',
                borderRadius: 6,
              }}
            >
              POST /mcp
            </span>
          </div>

          {/* Terminal Body */}
          <div
            style={{
              flex: 1,
              padding: '24px 26px',
              fontFamily: T.mono,
              fontSize: 15,
              lineHeight: 1.7,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            {/* Call 1: get_submission */}
            <div style={{opacity: step1}}>
              <div style={{color: T.cobalt400}}>
                → tool <span style={{color: T.codeViolet}}>get_submission</span>(&quot;100.1&quot;)
              </div>
              <div style={{color: T.inkMuted, paddingLeft: 18, fontSize: 14}}>
                200 OK · loaded [100.1.1] OrderStatus.tsx:42 + LayoutDraft
              </div>
            </div>

            {/* Illustrative downstream work; Annotation All does not run this agent. */}
            <div
              style={{
                opacity: step2,
                padding: '12px 16px',
                borderRadius: 8,
                backgroundColor: 'rgba(255,255,255,0.03)',
                border: `1px solid ${T.borderSubtle}`,
                fontSize: 14,
              }}
            >
                <div style={{color: T.inkSubtle, marginBottom: 4}}>Illustrative · user-configured agent</div>
                <div style={{color: T.inkMuted}}>Reads the authorized frozen submission</div>
                <div style={{color: T.inkMuted}}>Any code changes happen in that agent&apos;s workflow</div>
            </div>

            {/* The user's separately configured agent controls any implementation and tests. */}
            <div style={{opacity: step3, color: T.inkSecondary, fontSize: 14}}>
              <span style={{color: T.cobalt400}}>Annotation All</span> · frozen submission queued
            </div>

            {/* Call 4: reply_to_feedback */}
            <div style={{opacity: step4}}>
              <div style={{color: T.cobalt400}}>
                → tool <span style={{color: T.codeViolet}}>reply_to_feedback</span>(&quot;100.1&quot;)
              </div>
              <div style={{color: T.inkMuted, paddingLeft: 18, fontSize: 14}}>
                200 OK · agent reply is a separate workflow step
              </div>
            </div>

            {/* Emerald Completion Banner */}
            <div
              style={{
                marginTop: 'auto',
                padding: '16px 20px',
                borderRadius: 12,
                backgroundColor: T.emeraldSoft,
                border: `1.5px solid ${T.emerald}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                opacity: fixedActive ? fixedSpring : 0,
                transform: `scale(${interpolate(fixedSpring, [0, 1], [0.94, 1], CLAMP)})`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  fontFamily: T.mono,
                  fontSize: 22,
                  fontWeight: 700,
                  color: T.emerald,
                }}
              >
                <span>✓ Submission Queued</span>
              </div>
              <span style={{fontFamily: T.mono, fontSize: 14, color: T.inkPrimary}}>
                #100.1 · awaiting agent
              </span>
            </div>
          </div>
        </div>
      </div>

      <BottomCaption
        cn="[100.1.1] 可寻址资源图 · 本地 SQLite · 将固定提交交给已配置的 MCP Agent"
        en="Addressable [100.1.1] graph · Local SQLite · frozen handoff to a configured MCP agent"
        opacity={captionOpacity}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 5: Feature Flash + Brand End Card (720 – 900f / 24.0 – 30.0s)
// ---------------------------------------------------------------------------
const CAPABILITIES = [
  {
    badge: '01',
    title: 'Local-First',
    desc: 'IndexedDB + 127.0.0.1 SQLite · Zero Cloud Lock-in',
    accent: T.cobalt400,
    start: 2,
  },
  {
    badge: '02',
    title: 'Chrome MV3',
    desc: 'Standalone Extension · ActiveTab & Shadow DOM Overlay',
    accent: T.cobalt400,
    start: 12,
  },
  {
    badge: '03',
    title: 'Open Shadow DOM',
    desc: 'Same-Origin Iframe · React Fiber & Wireframe Drafts',
    accent: T.codeViolet,
    start: 22,
  },
  {
    badge: '04',
    title: 'MCP Native',
    desc: 'Streamable HTTP /mcp · SSE Stream · Webhook Events',
    accent: T.emerald,
    start: 32,
  },
] as const;

const Scene5EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Phase A (0 – 75f): 4-card architectural cadence
  const gridExit = lerp(frame, [62, 78], [1, 0], EASE_OUT);
  const gridScale = lerp(frame, [62, 78], [1, 0.94], EASE_OUT);

  // Phase B (74 – 180f): Locked Brand End Card (holds steady from f112 to f180 = 2.27s)
  const badgeSpring = spring({
    frame: frame - 76,
    fps,
    config: {damping: 24, stiffness: 180}, // <= 4% overshoot
  });
  const endOpacity = lerp(frame, [74, 92], [0, 1], EASE_OUT);
  const sloganOpacity = lerp(frame, [88, 106], [0, 1], EASE_OUT);
  const sloganY = lerp(frame, [88, 106], [16, 0], EASE_OUT);
  const repoOpacity = lerp(frame, [98, 114], [0, 1], EASE_OUT);
  const repoY = lerp(frame, [98, 114], [12, 0], EASE_OUT);

  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Phase A: 2x2 Capability Grid */}
      {gridExit > 0.01 && (
        <div
          style={{
            position: 'absolute',
            width: 1360,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 28,
            opacity: gridExit,
            transform: `scale(${gridScale})`,
          }}
        >
          {CAPABILITIES.map((cap) => {
            const s = spring({
              frame: frame - cap.start,
              fps,
              config: {damping: 22, stiffness: 220},
            });
            const op = lerp(frame, [cap.start, cap.start + 10], [0, 1], EASE_OUT);
            return (
              <div
                key={cap.title}
                style={{
                  opacity: op,
                  transform: `translateY(${interpolate(s, [0, 1], [24, 0], CLAMP)}px)`,
                  padding: '34px 36px',
                  borderRadius: 16,
                  backgroundColor: T.surfaceBase,
                  border: `1px solid ${T.borderDefault}`,
                  boxShadow: '0 20px 50px rgba(0,0,0,0.44)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                }}
              >
                <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
                  <span
                    style={{
                      fontFamily: T.mono,
                      fontSize: 14,
                      fontWeight: 700,
                      color: cap.accent,
                      padding: '4px 10px',
                      borderRadius: 6,
                      backgroundColor: 'rgba(255,255,255,0.05)',
                      border: `1px solid ${T.borderSubtle}`,
                    }}
                  >
                    {cap.badge}
                  </span>
                  <span
                    style={{
                      fontFamily: T.sans,
                      fontSize: 34,
                      fontWeight: 600,
                      color: T.inkPrimary,
                      letterSpacing: '-0.025em',
                    }}
                  >
                    {cap.title}
                  </span>
                </div>
                <div
                  style={{
                    fontFamily: T.mono,
                    fontSize: 17,
                    color: T.inkMuted,
                    lineHeight: 1.5,
                  }}
                >
                  {cap.desc}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Phase B: Canonical End Card Lockup */}
      {endOpacity > 0.005 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            opacity: endOpacity,
            padding: '0 96px',
          }}
        >
          {/* Locked App Badge + Brand Wordmark */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 32,
              transform: `scale(${interpolate(badgeSpring, [0, 1], [0.92, 1], CLAMP)})`,
              marginBottom: 40,
            }}
          >
            <LogoBadgeLocked size={136} />
            <div style={{textAlign: 'left'}}>
              <div
                style={{
                  fontFamily: T.sans,
                  fontSize: 66,
                  fontWeight: 600,
                  letterSpacing: '-0.035em',
                  color: T.inkPrimary,
                  lineHeight: 1.05,
                }}
              >
                Annotation All
              </div>
              <div
                style={{
                  fontFamily: T.mono,
                  fontSize: 16,
                  letterSpacing: '0.10em',
                  color: T.cobalt400,
                  marginTop: 10,
                }}
              >
                PRECISION SPATIAL FEEDBACK
              </div>
            </div>
          </div>

          {/* Primary Bilingual Slogan */}
          <div
            style={{
              opacity: sloganOpacity,
              transform: `translateY(${sloganY}px)`,
              marginBottom: 38,
            }}
          >
            <div
              style={{
                fontFamily: T.sans,
                fontSize: 52,
                fontWeight: 600,
                letterSpacing: '-0.03em',
                color: T.inkPrimary,
                marginBottom: 14,
              }}
            >
              把网页反馈，交给你的{' '}
              <span style={{color: T.cobalt400}}>Agent</span>。
            </div>
            <div
              style={{
                fontFamily: T.sans,
                fontSize: 28,
                fontWeight: 400,
                color: T.inkSecondary,
                letterSpacing: '-0.01em',
              }}
            >
              Web feedback, handed to your agent.
            </div>
          </div>

          {/* Repository Pill */}
          <div
            style={{
              opacity: repoOpacity,
              transform: `translateY(${repoY}px)`,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 14,
              padding: '14px 28px',
              borderRadius: 9999,
              backgroundColor: T.surfaceBase,
              border: `1px solid ${T.borderStrong}`,
              boxShadow: '0 12px 36px rgba(0, 0, 0, 0.44)',
              fontFamily: T.mono,
              fontSize: 22,
              fontWeight: 500,
              color: T.inkPrimary,
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 9999,
                backgroundColor: T.cobalt500,
              }}
            />
            <span>annotation-all.aigotowork.work</span>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Root Composition
// ---------------------------------------------------------------------------
export const AnnotationAllPromo: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill style={{backgroundColor: T.canvas, overflow: 'hidden'}}>
      <WorldBackdrop frame={frame} />

      <Sequence from={SCENES.reveal.start} durationInFrames={SCENES.reveal.duration}>
        <Scene1Reveal />
      </Sequence>

      <Sequence from={SCENES.painCollapse.start} durationInFrames={SCENES.painCollapse.duration}>
        <Scene2PainCollapse />
      </Sequence>

      <Sequence from={SCENES.liveDemo.start} durationInFrames={SCENES.liveDemo.duration}>
        <Scene3LiveDemo />
      </Sequence>

      <Sequence from={SCENES.mcpLoop.start} durationInFrames={SCENES.mcpLoop.duration}>
        <Scene4McpLoop />
      </Sequence>

      <Sequence from={SCENES.endCard.start} durationInFrames={SCENES.endCard.duration}>
        <Scene5EndCard />
      </Sequence>

      <GlobalChrome frame={frame} />
    </AbsoluteFill>
  );
};
