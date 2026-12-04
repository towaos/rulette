"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { colorOf, WHEEL_ORDER } from "@/lib/roulette/constants";
import { planSpin, POCKET_ANGLE } from "@/lib/roulette/wheelAngle";

export type WheelHandle = { spin: (result: number) => Promise<void> };

const FILL = { red: "#b3121b", black: "#141414", green: "#0f8a45" };
const TRACK_R = 184;
const POCKET_R = 139;

/** 角度は 0 が真上、時計回り */
const polar = (r: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return [+(r * Math.sin(rad)).toFixed(3), +(-r * Math.cos(rad)).toFixed(3)];
};

const sector = (inner: number, outer: number, from: number, to: number) =>
  `M${polar(outer, from)} A${outer} ${outer} 0 0 1 ${polar(outer, to)} L${polar(inner, to)} A${inner} ${inner} 0 0 0 ${polar(inner, from)}Z`;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

export default function Wheel({ ref }: { ref: Ref<WheelHandle> }) {
  const rotorRef = useRef<SVGGElement>(null);
  const ballRef = useRef<SVGCircleElement>(null);
  const angles = useRef({ rotor: 0, ball: 0 });
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useImperativeHandle(ref, () => ({
    spin(result) {
      const from = { ...angles.current };
      const { rotorEnd, ballEnd } = planSpin(result, from.rotor, from.ball, Math.random());
      const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1000 : 6000;
      const start = performance.now();
      ballRef.current?.setAttribute("visibility", "visible");

      return new Promise<void>((resolve) => {
        const step = (now: number) => {
          const t = Math.min(1, Math.max(0, (now - start) / duration));
          const rotor = from.rotor + (rotorEnd - from.rotor) * easeOut(t);
          const ball = from.ball + (ballEnd - from.ball) * easeOut(t);
          // 後半でボールが外周からポケットへ落ち、小さく跳ねる
          const drop = Math.min(1, Math.max(0, (t - 0.6) / 0.35));
          const bounce = Math.abs(Math.sin(drop * Math.PI * 3)) * (1 - drop) * 12;
          const [x, y] = polar(TRACK_R - (TRACK_R - POCKET_R) * drop ** 2 + bounce, ball);
          // 終盤はボールがホイールと一緒に動く
          const settle = Math.min(1, Math.max(0, (t - 0.95) / 0.05));
          rotorRef.current?.setAttribute("transform", `rotate(${rotor})`);
          ballRef.current?.setAttribute("cx", String(x));
          ballRef.current?.setAttribute("cy", String(y));
          if (settle < 1) frame.current = requestAnimationFrame(step);
          else {
            angles.current = { rotor: rotorEnd % 360, ball: ballEnd % 360 };
            rotorRef.current?.setAttribute("transform", `rotate(${angles.current.rotor})`);
            resolve();
          }
        };
        frame.current = requestAnimationFrame(step);
      });
    },
  }));

  return (
    <svg viewBox="-200 -200 400 400" className="mx-auto block w-full max-w-[380px]" role="img" aria-label="ルーレットホイール">
      <circle r="199" fill="#4a2a12" stroke="#c9a227" strokeWidth="2" />
      <circle r="192" fill="#2a1708" />
      <circle r="177" fill="none" stroke="#c9a227" strokeWidth="2" />
      <g ref={rotorRef}>
        {WHEEL_ORDER.map((n, i) => {
          const center = i * POCKET_ANGLE;
          const from = center - POCKET_ANGLE / 2;
          const to = center + POCKET_ANGLE / 2;
          return (
            <g key={n}>
              <path d={sector(150, 176, from, to)} fill={FILL[colorOf(n)]} stroke="#d9c27a" strokeWidth="0.8" />
              <path d={sector(128, 150, from, to)} fill={FILL[colorOf(n)]} stroke="#d9c27a" strokeWidth="1.5" opacity="0.75" />
              <text transform={`rotate(${center}) translate(0 -163)`} dy="0.35em" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">
                {n}
              </text>
            </g>
          );
        })}
        <circle r="128" fill="#5c3517" stroke="#c9a227" strokeWidth="3" />
        <circle r="80" fill="#6f421e" stroke="#c9a227" strokeWidth="1.5" />
        {[0, 90, 180, 270].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <rect x="-3" y="-58" width="6" height="58" rx="3" fill="#d9b94e" />
            <circle cy="-60" r="7" fill="#f1d67a" />
          </g>
        ))}
        <circle r="18" fill="#f1d67a" stroke="#8a6d14" strokeWidth="3" />
      </g>
      <circle ref={ballRef} r="7" cx="0" cy={-TRACK_R} fill="#fff" stroke="#999" visibility="hidden" />
    </svg>
  );
}
