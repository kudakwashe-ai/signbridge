"use client";

import { useEffect, useRef, useState } from "react";

export type GestureWord =
  | "idle"
  | "saya"
  | "maaf"
  | "terima kasih"
  | "rumah"
  | "makan"
  | "air"
  | "cari"
  | "pagi"
  | string;

export type AvatarVariant = "male" | "female";

interface HandState {
  x: number;
  y: number;
  rot: number;
  fingers: [number, number, number, number, number];
}

interface CharacterFrame {
  left: HandState;
  right: HandState;
  headTilt: number;
  headNod: number;
  breath: number;
  smile: number;
  browLift: number;
  gazeX: number;
  gazeY: number;
  label: string;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpFingers(
  a: [number, number, number, number, number],
  b: [number, number, number, number, number],
  t: number
): [number, number, number, number, number] {
  return [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
    lerp(a[3], b[3], t),
    lerp(a[4], b[4], t),
  ];
}

function computeTargetFrame(
  word: string,
  tSec: number,
  isSigning: boolean
): CharacterFrame {
  const key = (word || "idle").toLowerCase().trim();
  const breath = Math.sin(tSec * 1.85) * 1.9;
  const wave = 0.5 - 0.5 * Math.cos(tSec * 2.8);
  const fastWave = 0.5 - 0.5 * Math.cos(tSec * 4.0);

  if (key === "idle" || !isSigning) {
    const sway = Math.sin(tSec * 1.15) * 2.4;
    return {
      left: {
        x: -76 + sway * 0.4,
        y: 74 + breath,
        rot: -10 + sway * 0.5,
        fingers: [0.9, 0.92, 0.94, 0.9, 0.86],
      },
      right: {
        x: 76 - sway * 0.4,
        y: 74 + breath,
        rot: 10 - sway * 0.5,
        fingers: [0.9, 0.92, 0.94, 0.9, 0.86],
      },
      headTilt: Math.sin(tSec * 0.8) * 1.5,
      headNod: Math.sin(tSec * 1.85) * 1.0,
      breath,
      smile: 0.4,
      browLift: 0,
      gazeX: Math.sin(tSec * 0.6) * 0.8,
      gazeY: 0,
      label: "Ready to sign",
    };
  }

  switch (key) {
    case "saya":
      return {
        left: {
          x: -82,
          y: 74 + breath,
          rot: -12,
          fingers: [0.92, 0.96, 0.98, 0.94, 0.9],
        },
        right: {
          x: lerp(38, 12, wave),
          y: lerp(42, 32, wave) + breath * 0.4,
          rot: lerp(-22, -36, wave),
          fingers: [0.3, 1.0, 0.14, 0.12, 0.12],
        },
        headTilt: lerp(1, -2.2, wave),
        headNod: lerp(0, 2.5, wave),
        breath,
        smile: 0.7,
        browLift: 1.5,
        gazeX: 0.8,
        gazeY: 1.2,
        label: "Pointing to chest · Saya",
      };

    case "maaf":
      return {
        left: {
          x: lerp(-25, -14, wave),
          y: lerp(44, 34, wave) + breath * 0.4,
          rot: lerp(20, 12, wave),
          fingers: [0.9, 0.96, 0.98, 0.96, 0.92],
        },
        right: {
          x: lerp(25, 14, wave),
          y: lerp(44, 34, wave) + breath * 0.4,
          rot: lerp(-20, -12, wave),
          fingers: [0.9, 0.96, 0.98, 0.96, 0.92],
        },
        headTilt: lerp(-2, 2, wave),
        headNod: lerp(1, 4.5, wave),
        breath,
        smile: 0.2,
        browLift: 2.2,
        gazeX: 0,
        gazeY: 1.1,
        label: "Palms together · Maaf",
      };

    case "terima kasih":
      return {
        left: {
          x: -80,
          y: 74 + breath,
          rot: -12,
          fingers: [0.88, 0.92, 0.94, 0.9, 0.86],
        },
        right: {
          x: lerp(16, 52, wave),
          y: lerp(6, 38, wave) + breath * 0.4,
          rot: lerp(-18, 22, wave),
          fingers: [0.94, 0.98, 1.0, 0.98, 0.95],
        },
        headTilt: lerp(-1, 2.8, wave),
        headNod: lerp(0, 4.2, wave),
        breath,
        smile: 0.95,
        browLift: 2.0,
        gazeX: lerp(0.2, 1.4, wave),
        gazeY: 0.8,
        label: "Hand from chin · Terima kasih",
      };

    case "rumah":
      return {
        left: {
          x: lerp(-36, -58, wave),
          y: lerp(20, 54, wave) + breath * 0.35,
          rot: lerp(36, 0, wave),
          fingers: [0.9, 0.98, 1.0, 0.98, 0.95],
        },
        right: {
          x: lerp(36, 58, wave),
          y: lerp(20, 54, wave) + breath * 0.35,
          rot: lerp(-36, 0, wave),
          fingers: [0.9, 0.98, 1.0, 0.98, 0.95],
        },
        headTilt: Math.sin(tSec * 1.9) * 1.5,
        headNod: lerp(-1, 2, wave),
        breath,
        smile: 0.65,
        browLift: 1.2,
        gazeX: 0,
        gazeY: 0.6,
        label: "Roof & walls · Rumah",
      };

    case "makan":
      return {
        left: {
          x: -80,
          y: 74 + breath,
          rot: -12,
          fingers: [0.88, 0.92, 0.94, 0.9, 0.86],
        },
        right: {
          x: lerp(44, 18, fastWave),
          y: lerp(32, 4, fastWave) + breath * 0.35,
          rot: lerp(-10, -26, fastWave),
          fingers: lerpFingers(
            [0.6, 0.56, 0.56, 0.52, 0.48],
            [0.45, 0.36, 0.36, 0.34, 0.32],
            fastWave
          ),
        },
        headTilt: lerp(0, -1.8, fastWave),
        headNod: lerp(0, 2, fastWave),
        breath,
        smile: 0.75,
        browLift: 1.1,
        gazeX: 0.8,
        gazeY: 0.5,
        label: "Hand to mouth · Makan",
      };

    case "air":
      return {
        left: {
          x: -80,
          y: 74 + breath,
          rot: -12,
          fingers: [0.88, 0.92, 0.94, 0.9, 0.86],
        },
        right: {
          x: lerp(52, 26, wave),
          y: lerp(26, 4, wave) + breath * 0.35,
          rot: lerp(14, -34, wave),
          fingers: [0.55, 0.42, 0.4, 0.38, 0.36],
        },
        headTilt: lerp(1, -3.5, wave),
        headNod: lerp(0, -2.5, wave),
        breath,
        smile: 0.55,
        browLift: 1.2,
        gazeX: 1.0,
        gazeY: 0.4,
        label: "Cupped hand · Air",
      };

    case "cari": {
      const circleX = Math.cos(tSec * 4.2) * 11;
      const circleY = Math.sin(tSec * 4.2) * 7;
      return {
        left: {
          x: -74,
          y: 72 + breath,
          rot: -14,
          fingers: [0.88, 0.92, 0.94, 0.9, 0.86],
        },
        right: {
          x: 52 + circleX,
          y: 14 + circleY,
          rot: -8 + circleX * 1.1,
          fingers: [0.68, 0.65, 0.65, 0.62, 0.58],
        },
        headTilt: circleX * 0.22,
        headNod: circleY * 0.18,
        breath,
        smile: 0.45,
        browLift: 2.4,
        gazeX: 1.4 + circleX * 0.06,
        gazeY: circleY * 0.05,
        label: "Searching gesture · Cari",
      };
    }

    case "pagi":
      return {
        left: {
          x: lerp(-56, -80, wave),
          y: lerp(58, 10, wave) + breath * 0.35,
          rot: lerp(18, -22, wave),
          fingers: [0.95, 1.0, 1.0, 1.0, 0.98],
        },
        right: {
          x: lerp(56, 80, wave),
          y: lerp(58, 10, wave) + breath * 0.35,
          rot: lerp(-18, 22, wave),
          fingers: [0.95, 1.0, 1.0, 1.0, 0.98],
        },
        headTilt: Math.sin(tSec * 1.5) * 1.8,
        headNod: lerp(2, -2.5, wave),
        breath,
        smile: 0.95,
        browLift: 2.3,
        gazeX: 0,
        gazeY: -0.6,
        label: "Sunrise open hands · Pagi",
      };

    default:
      return {
        left: {
          x: lerp(-62, -40, wave),
          y: lerp(42, 24, wave) + breath * 0.4,
          rot: lerp(-16, 10, wave),
          fingers: [0.9, 0.95, 0.95, 0.92, 0.9],
        },
        right: {
          x: lerp(62, 40, wave),
          y: lerp(36, 18, wave) + breath * 0.4,
          rot: lerp(16, -10, wave),
          fingers: [0.9, 0.95, 0.95, 0.92, 0.9],
        },
        headTilt: Math.sin(tSec * 1.8) * 2.0,
        headNod: Math.sin(tSec * 2.8) * 1.6,
        breath,
        smile: 0.65,
        browLift: 1.2,
        gazeX: 0,
        gazeY: 0.5,
        label: `Signing · ${word}`,
      };
  }
}

function blendFrame(
  prev: CharacterFrame,
  target: CharacterFrame,
  alpha: number
): CharacterFrame {
  return {
    left: {
      x: lerp(prev.left.x, target.left.x, alpha),
      y: lerp(prev.left.y, target.left.y, alpha),
      rot: lerp(prev.left.rot, target.left.rot, alpha),
      fingers: lerpFingers(prev.left.fingers, target.left.fingers, alpha),
    },
    right: {
      x: lerp(prev.right.x, target.right.x, alpha),
      y: lerp(prev.right.y, target.right.y, alpha),
      rot: lerp(prev.right.rot, target.right.rot, alpha),
      fingers: lerpFingers(prev.right.fingers, target.right.fingers, alpha),
    },
    headTilt: lerp(prev.headTilt, target.headTilt, alpha),
    headNod: lerp(prev.headNod, target.headNod, alpha),
    breath: lerp(prev.breath, target.breath, alpha),
    smile: lerp(prev.smile, target.smile, alpha),
    browLift: lerp(prev.browLift, target.browLift, alpha),
    gazeX: lerp(prev.gazeX, target.gazeX, alpha),
    gazeY: lerp(prev.gazeY, target.gazeY, alpha),
    label: target.label,
  };
}

/**
 * Game-design-level sculpted tapered finger path (organic Bezier silhouette,
 * subtle joint creases, and warm specular fingertip).
 */
function TaperedFinger({
  x,
  len,
  baseW,
  tilt,
  ext,
}: {
  x: number;
  len: number;
  baseW: number;
  tilt: number;
  ext: number;
}) {
  const halfB = baseW / 2;
  const halfT = halfB * 0.76;
  const topY = -9 - len;

  const d = `
    M ${x - halfB} -7
    C ${x - halfB * 0.96} ${-9 - len * 0.45}, ${x - halfT} ${topY + 4}, ${x - halfT} ${topY + 2}
    C ${x - halfT} ${topY - 2.2}, ${x + halfT} ${topY - 2.2}, ${x + halfT} ${topY + 2}
    C ${x + halfT} ${topY + 4}, ${x + halfB * 0.96} ${-9 - len * 0.45}, ${x + halfB} -7
    Z
  `;

  return (
    <g transform={`rotate(${tilt} ${x} -8)`}>
      <path
        d={d}
        fill="url(#handSkinGrad)"
        stroke="#7F492D"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      {/* Warm subsurface rim along left edge */}
      <path
        d={`M ${x - halfB + 1.2} -9 L ${x - halfT + 1} ${topY + 3}`}
        stroke="#FFEAD6"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Joint creases */}
      {ext > 0.38 && (
        <>
          <path
            d={`M ${x - halfB * 0.58} ${topY + len * 0.42} Q ${x} ${topY + len * 0.44} ${x + halfB * 0.58} ${topY + len * 0.42}`}
            fill="none"
            stroke="#BF7B56"
            strokeWidth="0.85"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d={`M ${x - halfB * 0.5} ${topY + len * 0.72} Q ${x} ${topY + len * 0.74} ${x + halfB * 0.5} ${topY + len * 0.72}`}
            fill="none"
            stroke="#BF7B56"
            strokeWidth="0.8"
            strokeLinecap="round"
            opacity="0.45"
          />
        </>
      )}
      {/* Subtle fingertip specular */}
      <ellipse
        cx={x}
        cy={topY + 2.4}
        rx={halfT * 0.52}
        ry={1.7}
        fill="#FFF3E8"
        opacity="0.6"
      />
    </g>
  );
}

/**
 * Game-design-level connected forearm, sporty athletic wristband, and
 * organic sculpted hand with rim lighting & ambient occlusion shadow.
 */
function GameArmAndHand({
  side,
  hand,
  isFemale,
}: {
  side: "left" | "right";
  hand: HandState;
  isFemale: boolean;
}) {
  const dir = side === "left" ? -1 : 1;
  const mirror = side === "left";

  const sleeveX = dir * (isFemale ? 62 : 70);
  const sleeveY = isFemale ? 84 : 82;

  const rad = (hand.rot * Math.PI) / 180;
  const wristX = hand.x - Math.sin(rad) * 23;
  const wristY = hand.y + Math.cos(rad) * 23;

  const elbowX = (sleeveX + wristX) * 0.5 + dir * 22;
  const elbowY = Math.max(sleeveY + 32, (sleeveY + wristY) * 0.5 + 40);
  const armPath = `M ${sleeveX} ${sleeveY} Q ${elbowX} ${elbowY} ${wristX} ${wristY}`;

  const [thumbExt, idxExt, midExt, ringExt, pinkyExt] = hand.fingers;
  const fLen = (base: number, ext: number) => 11 + (base - 11) * ext;

  const fingers = [
    { x: -11.4, base: 31, ext: idxExt, w: 7.5, tilt: -4.2 },
    { x: -3.2, base: 35, ext: midExt, w: 7.8, tilt: -0.8 },
    { x: 5.0, base: 32, ext: ringExt, w: 7.4, tilt: 2.6 },
    { x: 12.2, base: 25, ext: pinkyExt, w: 6.5, tilt: 6.5 },
  ];

  const thumbLen = 15 + 13 * thumbExt;

  return (
    <g filter="url(#gameDropShadow)">
      {/* Arm Ambient Contour */}
      <path
        d={armPath}
        fill="none"
        stroke="#724026"
        strokeWidth={isFemale ? 21.5 : 24.5}
        strokeLinecap="round"
      />
      {/* Arm Shaded Skin */}
      <path
        d={armPath}
        fill="none"
        stroke="url(#armSkinGrad)"
        strokeWidth={isFemale ? 19.2 : 22.2}
        strokeLinecap="round"
      />
      {/* Cyan Game Rim Highlight along outer edge */}
      <path
        d={armPath}
        fill="none"
        stroke="#7DD3FC"
        strokeWidth={isFemale ? 3.2 : 3.8}
        strokeLinecap="round"
        opacity="0.24"
      />

      {/* Hand + Athletic Wristband */}
      <g
        transform={`translate(${hand.x}, ${hand.y}) rotate(${hand.rot}) scale(${mirror ? -1 : 1}, 1)`}
      >
        {/* Sporty Athletic Wristband (matches headband!) */}
        <rect
          x="-11.5"
          y="19"
          width="23"
          height="11"
          rx="4.5"
          fill="url(#headbandGrad)"
          stroke="#0F172A"
          strokeWidth="1.2"
        />
        <line
          x1="-8"
          y1="23"
          x2="8"
          y2="23"
          stroke="#38BDF8"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Tapered Organic Fingers */}
        {fingers.map((f, i) => (
          <TaperedFinger
            key={i}
            x={f.x}
            len={fLen(f.base, f.ext)}
            baseW={f.w}
            tilt={f.tilt}
            ext={f.ext}
          />
        ))}

        {/* Sculpted Palm */}
        <path
          d="M -16 -6 C -17 -13, -9 -15.5, 0 -15.5 C 9.5 -15.5, 16.8 -12.5, 16.8 -4.5 C 17.2 7, 14 16.5, 9.5 20.5 C 4 23, -4.5 23, -10.5 20 C -16 15.5, -17.2 4, -16 -6 Z"
          fill="url(#handSkinGrad)"
          stroke="#7F492D"
          strokeWidth="1.15"
        />

        {/* Sculpted Thumb */}
        <g transform={`rotate(${-38 + (1 - thumbExt) * 22} -13.5 8)`}>
          <path
            d={`
              M -15 11
              C -20 9, -24 ${7 - thumbLen * 0.35}, -24.5 ${5 - thumbLen * 0.55}
              C -24.8 ${1 - thumbLen * 0.55}, -16.5 ${1 - thumbLen * 0.55}, -16 ${5 - thumbLen * 0.55}
              C -15.5 ${7 - thumbLen * 0.25}, -12 10, -11 13
              Z
            `}
            fill="url(#handSkinGrad)"
            stroke="#7F492D"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
        </g>

        {/* Soft Thenar Volume + Natural Palm Creases */}
        <ellipse cx="-6" cy="9" rx="7.5" ry="8.5" fill="#FFE8D4" opacity="0.25" />
        <path
          d="M -9.5 -1.5 Q 0 -5 9.5 -1.5"
          fill="none"
          stroke="#BC7853"
          strokeWidth="1.05"
          strokeLinecap="round"
          opacity="0.58"
        />
        <path
          d="M -10.5 12.5 C -5.5 7.5, -1.8 2.5, 0.2 -1.2"
          fill="none"
          stroke="#C27F5A"
          strokeWidth="1.0"
          strokeLinecap="round"
          opacity="0.52"
        />
      </g>
    </g>
  );
}

function GameCharacterBody({
  variant,
  headTilt,
  headNod,
  breath,
  smile,
  browLift,
  gazeX,
  gazeY,
  blinking,
}: {
  variant: AvatarVariant;
  headTilt: number;
  headNod: number;
  breath: number;
  smile: number;
  browLift: number;
  gazeX: number;
  gazeY: number;
  blinking: boolean;
}) {
  const isFemale = variant === "female";

  return (
    <g>
      {/* Female Back Hair & Sculpted Ponytail */}
      {isFemale && (
        <g
          transform={`translate(0, ${headNod * 0.45}) rotate(${headTilt * 0.85} 0 -32)`}
        >
          {/* High bun with sheen */}
          <path
            d="M -21 -86 C -25 -111, 25 -111, 21 -86 C 15 -78, -15 -78, -21 -86 Z"
            fill="url(#hairMainGrad)"
            stroke="#1E110B"
            strokeWidth="1.4"
          />
          <path
            d="M -14 -97 Q 0 -105 14 -97"
            fill="none"
            stroke="#A17254"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.55"
          />
          {/* Scrunchie / band with cyan accent */}
          <path
            d="M -17 -83 Q 0 -77 17 -83"
            fill="none"
            stroke="#1E293B"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <path
            d="M -12 -82 Q 0 -78 12 -82"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Flowing lower ponytail */}
          <path
            d="M -27 -24 C -47 2, -44 35, -26 52 C -14 40, -10 18, -14 -12 Z"
            fill="url(#hairDarkGrad)"
            stroke="#1E110B"
            strokeWidth="1.4"
          />
          <path
            d="M -32 4 C -37 18, -35 30, -27 40"
            fill="none"
            stroke="#7A533C"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.4"
          />
        </g>
      )}

      {/* Torso & Game-Style Athletic Jersey */}
      <g transform={`translate(0, ${breath * 0.55})`}>
        <path
          d={
            isFemale
              ? "M -76 132 L -72 72 C -68 47, -48 34, -22 31 L 22 31 C 48 34, 68 47, 72 72 L 76 132 Z"
              : "M -84 132 L -80 68 C -76 43, -55 30, -24 27 L 24 27 C 55 30, 76 43, 80 68 L 84 132 Z"
          }
          fill="url(#jerseyGrad)"
          stroke="#0D2256"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Cyan Rim Light along right shoulder & sleeve */}
        <path
          d={
            isFemale
              ? "M 24 32 C 48 35, 67 48, 71 72"
              : "M 26 28 C 55 31, 75 44, 79 68"
          }
          fill="none"
          stroke="#7DD3FC"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.55"
        />

        {/* Stylized Jersey Tech Panel Lines */}
        <path
          d={
            isFemale
              ? "M -50 58 C -46 84, -46 106, -48 132 M 50 58 C 46 84, 46 106, 48 132"
              : "M -56 56 C -52 84, -52 106, -54 132 M 56 56 C 52 84, 52 106, 54 132"
          }
          fill="none"
          stroke="#0E286B"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.52"
        />
        <path
          d={
            isFemale
              ? "M -56 46 Q -37 36 -21 34 M 56 46 Q 37 36 21 34"
              : "M -63 43 Q -43 33 -23 31 M 63 43 Q 43 33 23 31"
          }
          fill="none"
          stroke="#93C5FD"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.85"
        />

        {/* Subtle Chest Center Glow / Fabric Highlight */}
        <ellipse cx="0" cy="74" rx="34" ry="26" fill="#60A5FA" opacity="0.12" />

        {/* Ribbed Crewneck Collar */}
        <path
          d="M -23 29 Q 0 50 23 29"
          fill="none"
          stroke="#93C5FD"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path
          d="M -23 29 Q 0 50 23 29"
          fill="none"
          stroke="#0D2256"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Sculpted Neck with Clavicle Shading */}
        <path
          d={
            isFemale
              ? "M -12.5 4 L -15 33 Q 0 44 15 33 L 12.5 4 Z"
              : "M -14.5 4 L -17.5 33 Q 0 45 17.5 33 L 14.5 4 Z"
          }
          fill="url(#neckSkinGrad)"
          stroke="#7A462B"
          strokeWidth="1.2"
        />
        {/* Ambient Occlusion Chin Shadow */}
        <path
          d="M -14 8 Q 0 22 14 8 Q 0 15 -14 8 Z"
          fill="#9E5634"
          opacity="0.45"
        />
      </g>

      {/* Head Group */}
      <g transform={`translate(0, ${headNod}) rotate(${headTilt} 0 -32)`}>
        {/* Ears with warm subsurface glow */}
        {[-1, 1].map((side) => {
          const ex = side * (isFemale ? 35 : 38);
          return (
            <g key={side}>
              <ellipse
                cx={ex}
                cy="-31"
                rx="6.8"
                ry="11"
                fill="url(#faceSkinGrad)"
                stroke="#7A462B"
                strokeWidth="1.25"
              />
              <ellipse
                cx={ex}
                cy="-31"
                rx="3.8"
                ry="6.5"
                fill="#E87A5F"
                opacity="0.22"
              />
              <path
                d={`M ${ex - side * 1.5} -36 Q ${ex + side * 2.5} -31 ${ex - side * 1} -26`}
                fill="none"
                stroke="#B56E4B"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Sculpted Face Contour */}
        <path
          d={
            isFemale
              ? "M -35 -43 C -37 -84, 37 -84, 35 -43 C 35 -16, 20 8, 0 11 C -20 8, -35 -16, -35 -43 Z"
              : "M -38 -45 C -40 -86, 40 -86, 38 -45 C 38 -15, 24 9, 0 12 C -24 9, -38 -15, -38 -45 Z"
          }
          fill="url(#faceSkinGrad)"
          stroke="#7A462B"
          strokeWidth="1.3"
        />

        {/* Subtle Right-Side Cyan Rim Light on Jawline */}
        <path
          d={
            isFemale
              ? "M 34 -36 C 34 -14, 21 5, 4 10"
              : "M 37 -38 C 37 -14, 24 6, 5 11"
          }
          fill="none"
          stroke="#7DD3FC"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.35"
        />

        {/* Soft Subsurface Cheek Blush + Specular Nose & Chin Highlights */}
        <ellipse cx="-20" cy="-19" rx="11.5" ry="6.5" fill="url(#blushGrad)" />
        <ellipse cx="20" cy="-19" rx="11.5" ry="6.5" fill="url(#blushGrad)" />
        <ellipse cx="0" cy="-24" rx="2.8" ry="6" fill="#FFF3E8" opacity="0.4" />
        <ellipse cx="0" cy="4.5" rx="6.5" ry="2.6" fill="#FFF3E8" opacity="0.32" />

        {/* Dimensional Hair Crown with Glossy Game-Art Sheen Band */}
        {isFemale ? (
          <g>
            <path
              d="M -37 -40 C -40 -88, 40 -88, 37 -40 L 34 -44 C 24 -52, -24 -52, -34 -44 Z"
              fill="url(#hairMainGrad)"
              stroke="#1E110B"
              strokeWidth="1.4"
            />
            {/* Glossy anime/game hair sheen arc */}
            <path
              d="M -22 -73 Q 0 -81 22 -73"
              fill="none"
              stroke="url(#hairSheenGrad)"
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.55"
            />
            {/* Soft face-framing strands */}
            <path
              d="M -35.5 -43 C -37 -26, -33 -15, -27 -10 M 35.5 -43 C 37 -26, 33 -15, 27 -10"
              fill="none"
              stroke="#2C1A11"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <g>
            <path
              d="M -40 -42 C -44 -76, -26 -98, -5 -92 C 4 -101, 22 -96, 29 -84 C 40 -80, 44 -64, 40 -42 L 36 -46 C 24 -54, -24 -54, -36 -46 Z"
              fill="url(#hairMainGrad)"
              stroke="#1E110B"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Glossy game-art hair sheen arc */}
            <path
              d="M -25 -75 Q -4 -86 24 -75"
              fill="none"
              stroke="url(#hairSheenGrad)"
              strokeWidth="4.8"
              strokeLinecap="round"
              opacity="0.5"
            />
          </g>
        )}

        {/* Sporty Headband with Ambient Shadow & Tech Accent Line */}
        <path
          d={isFemale ? "M -35 -43 Q 0 -53 35 -43" : "M -38 -44 Q 0 -54 38 -44"}
          fill="none"
          stroke="#9E5B38"
          strokeWidth="3.5"
          opacity="0.28"
        />
        <path
          d={
            isFemale
              ? "M -36 -57 Q 0 -69 36 -57 L 36 -45 Q 0 -57 -36 -45 Z"
              : "M -39 -59 Q 0 -71 39 -59 L 39 -46 Q 0 -58 -39 -46 Z"
          }
          fill="url(#headbandGrad)"
          stroke="#0F172A"
          strokeWidth="1.4"
        />
        <path
          d="M -28 -55 Q 0 -63 28 -55"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="1.3"
          strokeLinecap="round"
          opacity="0.55"
        />

        {/* Hair Tufts Overlapping Top of Headband */}
        {!isFemale && (
          <path
            d="M -18 -64 Q -12 -55 -6 -64 M 4 -65 Q 11 -55 18 -63"
            fill="url(#hairMainGrad)"
            stroke="#1E110B"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        )}

        {/* Expressive Eyebrows */}
        <g transform={`translate(0, ${-browLift})`}>
          <path
            d="M -25 -42 Q -16 -48 -7 -43"
            fill="none"
            stroke="#311C11"
            strokeWidth={isFemale ? "2.4" : "3.2"}
            strokeLinecap="round"
          />
          <path
            d="M 7 -43 Q 16 -48 25 -42"
            fill="none"
            stroke="#311C11"
            strokeWidth={isFemale ? "2.4" : "3.2"}
            strokeLinecap="round"
          />
        </g>

        {/* Expressive Game-Art Eyes with Live Gaze Tracking & Natural Blinking */}
        {[-1, 1].map((side) => {
          const cx = side * 15.5;
          if (blinking) {
            return (
              <path
                key={side}
                d={`M ${cx - 7.8} -31 Q ${cx} -26.5 ${cx + 7.8} -31`}
                fill="none"
                stroke="#26140C"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            );
          }
          return (
            <g key={side}>
              {/* Sclera with top shadow */}
              <path
                d={`M ${cx - 8.4} -31 Q ${cx} -40 ${cx + 8.4} -31 Q ${cx} -23.5 ${cx - 8.4} -31 Z`}
                fill="url(#scleraGrad)"
                stroke="#2B180F"
                strokeWidth="1.15"
              />
              {/* Iris + Pupil tracking gaze */}
              <g transform={`translate(${gazeX}, ${gazeY})`}>
                <circle cx={cx} cy="-31.2" r="5.5" fill="url(#irisGrad)" />
                {/* Subtle amber inner iris ring */}
                <circle
                  cx={cx}
                  cy="-30.4"
                  r="3.8"
                  fill="none"
                  stroke="#B67242"
                  strokeWidth="1.1"
                  opacity="0.45"
                />
                <circle cx={cx} cy="-31.2" r="2.6" fill="#120905" />
                {/* Crisp Dual Specular Catchlights */}
                <circle cx={cx + 2} cy="-33.4" r="1.9" fill="#FFFFFF" />
                <circle
                  cx={cx - 1.9}
                  cy="-29.1"
                  r="0.95"
                  fill="#FFFFFF"
                  opacity="0.88"
                />
              </g>
              {/* Upper lash line */}
              <path
                d={`M ${cx - 8.6} -32.2 Q ${cx} -41.2 ${cx + 8.6} -32.2`}
                fill="none"
                stroke="#1E1009"
                strokeWidth={isFemale ? "2.5" : "2.0"}
                strokeLinecap="round"
              />
              {isFemale && (
                <path
                  d={`M ${cx + side * 8} -33 L ${cx + side * 11.4} -36`}
                  stroke="#1E1009"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              )}
            </g>
          );
        })}

        {/* Soft Sculpted Nose */}
        <path
          d="M -2.2 -19.5 Q 0 -17 2.2 -19.5"
          fill="none"
          stroke="#B5704C"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Warm Expressive Smile */}
        <path
          d={`M ${-10.5 - smile * 2.2} -9 Q 0 ${-1.5 + smile * 4.2} ${10.5 + smile * 2.2} -9`}
          fill="none"
          stroke="#84412B"
          strokeWidth="2.0"
          strokeLinecap="round"
        />
        <path
          d="M -4.2 -3 Q 0 -1.3 4.2 -3"
          fill="none"
          stroke="#CC8663"
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity="0.55"
        />
      </g>
    </g>
  );
}

function SharedAvatarDefs() {
  return (
    <defs>
      <filter id="gameDropShadow" x="-25%" y="-25%" width="150%" height="150%">
        <feDropShadow
          dx="0"
          dy="5"
          stdDeviation="4.5"
          floodColor="#030712"
          floodOpacity="0.48"
        />
      </filter>
      <radialGradient id="studioBg" cx="50%" cy="40%" r="68%">
        <stop offset="0%" stopColor="#1E3A6A" />
        <stop offset="52%" stopColor="#0E1C36" />
        <stop offset="100%" stopColor="#050914" />
      </radialGradient>
      <radialGradient id="blushGrad" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#F27A66" stopOpacity="0.32" />
        <stop offset="100%" stopColor="#F27A66" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="scleraGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#DCE4F0" />
        <stop offset="35%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#FFFFFF" />
      </linearGradient>
      <radialGradient id="faceSkinGrad" cx="44%" cy="32%" r="70%">
        <stop offset="0%" stopColor="#FFE5CD" />
        <stop offset="58%" stopColor="#F4C29C" />
        <stop offset="100%" stopColor="#D79268" />
      </radialGradient>
      <linearGradient id="neckSkinGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#D99A73" />
        <stop offset="100%" stopColor="#F3BE98" />
      </linearGradient>
      <linearGradient id="armSkinGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FAD0B4" />
        <stop offset="100%" stopColor="#D8966E" />
      </linearGradient>
      <radialGradient id="handSkinGrad" cx="44%" cy="34%" r="70%">
        <stop offset="0%" stopColor="#FFE4CC" />
        <stop offset="62%" stopColor="#F2BC97" />
        <stop offset="100%" stopColor="#D69168" />
      </radialGradient>
      <linearGradient id="hairMainGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#5D3E2C" />
        <stop offset="52%" stopColor="#372216" />
        <stop offset="100%" stopColor="#1F120B" />
      </linearGradient>
      <linearGradient id="hairSheenGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#A67456" stopOpacity="0" />
        <stop offset="50%" stopColor="#C99676" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#A67456" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="hairDarkGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#3C261A" />
        <stop offset="100%" stopColor="#1A0F0A" />
      </linearGradient>
      <linearGradient id="headbandGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#425978" />
        <stop offset="50%" stopColor="#26364B" />
        <stop offset="100%" stopColor="#141F2E" />
      </linearGradient>
      <linearGradient id="jerseyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#3875F2" />
        <stop offset="55%" stopColor="#2253C4" />
        <stop offset="100%" stopColor="#13348A" />
      </linearGradient>
      <radialGradient id="irisGrad" cx="40%" cy="34%" r="65%">
        <stop offset="0%" stopColor="#8F5734" />
        <stop offset="65%" stopColor="#412413" />
        <stop offset="100%" stopColor="#201007" />
      </radialGradient>
    </defs>
  );
}

/** Game-quality illustrated portrait for Profile button and Hearing Speaker card */
export function CharacterPortrait({
  variant,
  className = "h-full w-full",
}: {
  variant: AvatarVariant;
  className?: string;
}) {
  return (
    <svg
      viewBox="-68 -106 136 164"
      className={className}
      role="img"
      aria-label={variant === "male" ? "Male avatar" : "Female avatar"}
    >
      <SharedAvatarDefs />
      <rect x="-68" y="-106" width="136" height="164" fill="url(#studioBg)" />
      <GameCharacterBody
        variant={variant}
        headTilt={0}
        headNod={0}
        breath={0}
        smile={0.5}
        browLift={0}
        gazeX={0}
        gazeY={0}
        blinking={false}
      />
    </svg>
  );
}

interface HumanHandAvatarProps {
  word: GestureWord;
  isSigning: boolean;
}

export function HumanHandAvatar({ word, isSigning }: HumanHandAvatarProps) {
  const [variant, setVariant] = useState<AvatarVariant>("male");
  const [blinking, setBlinking] = useState(false);

  const initialFrame = computeTargetFrame(word, 0, isSigning);
  const [frame, setFrame] = useState<CharacterFrame>(initialFrame);
  const currentFrameRef = useRef<CharacterFrame>(initialFrame);
  const wordRef = useRef(word);
  const signingRef = useRef(isSigning);

  useEffect(() => {
    wordRef.current = word;
    signingRef.current = isSigning;
  }, [word, isSigning]);

  // 60fps spring-damped game animation loop (smoothly blends between gestures!)
  useEffect(() => {
    let rafId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const tSec = (now - startTime) / 1000;
      const target = computeTargetFrame(wordRef.current, tSec, signingRef.current);
      const blended = blendFrame(currentFrameRef.current, target, 0.14);
      currentFrameRef.current = blended;
      setFrame(blended);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Natural eye blink
  useEffect(() => {
    const interval = setInterval(() => {
      setBlinking(true);
      setTimeout(() => setBlinking(false), 135);
    }, 3500);
    return () => clearInterval(interval);
  }, []);

  const normalized = (word || "idle").toLowerCase().trim();
  const isFemale = variant === "female";

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#050914] select-none">
      <svg
        viewBox="-160 -116 320 240"
        className="h-full w-full"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={frame.label}
      >
        <SharedAvatarDefs />
        <rect x="-160" y="-116" width="320" height="240" fill="url(#studioBg)" />

        {/* Subtle ambient studio light motes */}
        <circle cx="-112" cy="-68" r="2.2" fill="#7DD3FC" opacity="0.28" />
        <circle cx="118" cy="-54" r="1.8" fill="#93C5FD" opacity="0.25" />
        <circle cx="96" cy="48" r="2.5" fill="#38BDF8" opacity="0.18" />
        <circle cx="-106" cy="36" r="1.6" fill="#7DD3FC" opacity="0.22" />

        {/* Game-Quality Character Body & Head */}
        <GameCharacterBody
          variant={variant}
          headTilt={frame.headTilt}
          headNod={frame.headNod}
          breath={frame.breath}
          smile={frame.smile}
          browLift={frame.browLift}
          gazeX={frame.gazeX}
          gazeY={frame.gazeY}
          blinking={blinking}
        />

        {/* Game-Quality Arms, Matching Sporty Wristbands & Organic Sculpted Hands */}
        <GameArmAndHand side="left" hand={frame.left} isFemale={isFemale} />
        <GameArmAndHand side="right" hand={frame.right} isFemale={isFemale} />
      </svg>

      {/* Male / Female Switcher Pill */}
      <div
        className="absolute top-3 right-3 z-10 inline-flex rounded-full border border-white/15 bg-slate-950/75 p-0.5 text-[11px] font-bold backdrop-blur-xs"
        role="group"
        aria-label="Choose signer character"
      >
        <button
          type="button"
          onClick={() => setVariant("male")}
          className={`rounded-full px-2.5 py-0.5 transition ${
            variant === "male"
              ? "bg-sky-400 text-slate-950"
              : "text-slate-300 hover:text-white"
          }`}
        >
          Male
        </button>
        <button
          type="button"
          onClick={() => setVariant("female")}
          className={`rounded-full px-2.5 py-0.5 transition ${
            variant === "female"
              ? "bg-sky-400 text-slate-950"
              : "text-slate-300 hover:text-white"
          }`}
        >
          Female
        </button>
      </div>

      {/* Motion Caption Bar */}
      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-xl border border-sky-400/30 bg-slate-950/85 px-3 py-2 text-xs backdrop-blur-xs">
        <span className="font-bold text-sky-200">{frame.label}</span>
        <span className="shrink-0 rounded-md bg-sky-500/20 px-2 py-0.5 text-[11px] font-extrabold text-sky-300 uppercase">
          {normalized === "idle" ? "Ready" : word}
        </span>
      </div>
    </div>
  );
}
