"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import * as THREE from "three";
import { colorOf, WHEEL_ORDER } from "@/lib/roulette/constants";
import {
  BALL_R, bowlHeight, BOWL_PROFILE, DIVIDER, FLOOR_Y, FPS, FRAME_STRIDE, HUB_H, HUB_R, ROTOR_R, simulateSpin, STUD,
  type Recording,
} from "@/lib/roulette/physics";
import { POCKET_ANGLE } from "@/lib/roulette/wheelAngle";

/** 物理シミュレーションの結果（当選番号と、再生用の軌跡） */
export type SpinPlan = Recording;
export type WheelHandle = { prepare: () => Promise<SpinPlan>; play: (plan: SpinPlan) => Promise<void> };
/** 演出の段階。Game 側でメッセージ表示に使う */
export type SpinPhase = "orbit" | "slow" | "drop" | "bounce" | "landed";

const FILL = { red: "#b3121b", black: "#141414", green: "#0f8a45" };
const rad = (deg: number) => (deg * Math.PI) / 180;

/** 経過時間（秒）から演出の段階を決める。切り替わりの時刻はシミュレーション結果から求めている */
const phaseAt = (sec: number, p: Recording["phases"]): SpinPhase =>
  sec < p.slow ? "orbit" : sec < p.drop ? "slow" : sec < p.bounce ? "drop" : sec < p.landed ? "bounce" : "landed";

/** 角度は 0 が真上、時計回り。three の XZ 平面（真上 = -Z）に置く */
const place = (obj: THREE.Object3D, r: number, deg: number, y: number) =>
  obj.position.set(r * Math.sin(rad(deg)), y, -r * Math.cos(rad(deg)));

/** ホイール上面（ポケットの色と番号）を1枚のテクスチャに描く */
function makeTopTexture() {
  const size = 1024;
  const s = size / 2 / ROTOR_R;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.translate(size / 2, size / 2);
  const arc = (r: number, from: number, to: number) => g.arc(0, 0, r * s, rad(from - 90), rad(to - 90));
  const sector = (inner: number, outer: number, from: number, to: number) => {
    g.beginPath();
    arc(outer, from, to);
    g.arc(0, 0, inner * s, rad(to - 90), rad(from - 90), true);
    g.closePath();
  };
  g.fillStyle = "#5c3517";
  g.fillRect(-size / 2, -size / 2, size, size);
  WHEEL_ORDER.forEach((n, i) => {
    const from = i * POCKET_ANGLE - POCKET_ANGLE / 2;
    const to = from + POCKET_ANGLE;
    g.fillStyle = FILL[colorOf(n)];
    g.strokeStyle = "#d9c27a";
    g.lineWidth = 1.5 * s * 0.6;
    sector(150, 176, from, to);
    g.fill();
    g.stroke();
    g.globalAlpha = 0.75;
    sector(128, 150, from, to);
    g.fill();
    g.globalAlpha = 1;
    g.stroke();
    g.save();
    g.rotate(rad(i * POCKET_ANGLE));
    g.fillStyle = "#fff";
    g.font = `700 ${13 * s}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), 0, -163 * s);
    g.restore();
  });
  g.fillStyle = "#5c3517";
  g.strokeStyle = "#c9a227";
  g.lineWidth = 3 * s;
  g.beginPath();
  g.arc(0, 0, 128 * s, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = "#6f421e";
  g.lineWidth = 1.5 * s;
  g.beginPath();
  g.arc(0, 0, 80 * s, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

type View = { rotor: number; ball: [number, number, number]; showBall: boolean };

export default function Wheel({ ref, onPhase }: { ref: Ref<WheelHandle>; onPhase?: (phase: SpinPhase) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const draw = useRef<((view: View) => void) | null>(null);
  /** 画面に出している状態（次の回の開始角と、リサイズ時の再描画に使う） */
  const view = useRef<View>({ rotor: 0, ball: [0, 0, 0], showBall: false });
  const frame = useRef(0);

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 10, 2000);
    camera.position.set(0, 520, 330);
    camera.lookAt(0, 0, 10);

    scene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const sun = new THREE.DirectionalLight(0xfff1d0, 2.2);
    sun.position.set(-150, 400, 200);
    scene.add(sun);
    const gold = new THREE.PointLight(0xffd36a, 3e4, 700);
    gold.position.set(0, 120, 0);
    scene.add(gold);

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9b94e, metalness: 0.8, roughness: 0.3 });
    const wallTop = BOWL_PROFILE[BOWL_PROFILE.length - 1][1];

    // 固定の外枠（ボールの走るすり鉢状のトラック。形は物理計算と同じ断面）
    const bowl = new THREE.Mesh(
      new THREE.LatheGeometry(
        [[200, -4], [200, wallTop], ...[...BOWL_PROFILE].reverse(), [176, -4]].map(([x, y]) => new THREE.Vector2(x, y)),
        96,
      ),
      new THREE.MeshStandardMaterial({ color: 0x2a1708, roughness: 0.4, side: THREE.DoubleSide }),
    );
    scene.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(198, 2.5, 12, 96), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = wallTop;
    scene.add(rim);
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(204, 204, wallTop + 4, 96, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x4a2a12, roughness: 0.55, side: THREE.DoubleSide }),
    );
    outer.position.y = (wallTop - 4) / 2;
    scene.add(outer);

    // 金属の突起（斜面に半分埋まった球）
    const studGeo = new THREE.SphereGeometry(STUD.radius, 16, 12);
    for (let i = 0; i < STUD.count; i++) {
      const a = ((i + 0.5) / STUD.count) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, goldMat);
      stud.position.set(STUD.r * Math.cos(a), bowlHeight(STUD.r), STUD.r * Math.sin(a));
      scene.add(stud);
    }

    // 回転するホイール
    const rotor = new THREE.Group();
    scene.add(rotor);
    const top = new THREE.Mesh(
      new THREE.CircleGeometry(ROTOR_R, 96),
      new THREE.MeshStandardMaterial({ map: makeTopTexture(), roughness: 0.45 }),
    );
    top.rotation.x = -Math.PI / 2;
    top.position.y = FLOOR_Y;
    rotor.add(top);
    const dividerGeo = new THREE.BoxGeometry(DIVIDER.half[0] * 2, DIVIDER.half[1] * 2, DIVIDER.half[2] * 2);
    WHEEL_ORDER.forEach((_, i) => {
      const deg = (i - 0.5) * POCKET_ANGLE;
      const d = new THREE.Mesh(dividerGeo, goldMat);
      place(d, DIVIDER.r, deg, FLOOR_Y + DIVIDER.half[1]);
      d.rotation.y = -rad(deg);
      rotor.add(d);
    });
    // 中央の台（ボールが入り込まない壁）と、その上の飾り
    const hubBody = new THREE.Mesh(
      new THREE.CylinderGeometry(HUB_R, HUB_R, HUB_H, 64),
      new THREE.MeshStandardMaterial({ color: 0x6f421e, roughness: 0.5 }),
    );
    hubBody.position.y = FLOOR_Y + HUB_H / 2;
    rotor.add(hubBody);
    const hubRing = new THREE.Mesh(new THREE.TorusGeometry(HUB_R, 2, 10, 96), goldMat);
    hubRing.rotation.x = Math.PI / 2;
    hubRing.position.y = FLOOR_Y + HUB_H;
    rotor.add(hubRing);
    const crown = new THREE.Group();
    crown.position.y = HUB_H;
    rotor.add(crown);
    const hub = new THREE.Mesh(new THREE.ConeGeometry(30, 34, 32), goldMat);
    hub.position.y = 21;
    crown.add(hub);
    for (const a of [0, 90, 180, 270]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 62, 12), goldMat);
      const holder = new THREE.Group();
      holder.rotation.y = -rad(a);
      arm.position.set(0, 36, -31);
      arm.rotation.set(Math.PI / 2, 0, 0);
      holder.add(arm);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(7, 16, 16), goldMat);
      knob.position.set(0, 36, -62);
      holder.add(knob);
      crown.add(holder);
    }
    const spire = new THREE.Mesh(new THREE.SphereGeometry(10, 20, 20), goldMat);
    spire.position.y = 40;
    crown.add(spire);

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0.1 }),
    );
    ball.visible = false;
    scene.add(ball);

    draw.current = (v) => {
      rotor.rotation.y = v.rotor;
      ball.visible = v.showBall;
      ball.position.set(...v.ball);
      renderer.render(scene, camera);
    };

    const resize = () => {
      const w = host.clientWidth;
      renderer.setSize(w, w, false);
      draw.current?.(view.current);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    return () => {
      cancelAnimationFrame(frame.current);
      ro.disconnect();
      draw.current = null;
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material as THREE.MeshStandardMaterial;
          m.map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    // 物理シミュレーションを最後まで計算する（結果はここで決まる）
    prepare: () => simulateSpin({ rotorStart: view.current.rotor }),

    // 計算済みの軌跡を再生する
    play(plan) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const duration = reduced ? 1000 : plan.seconds * 1000;
      const start = performance.now();
      const frames = plan.frames;
      const last = frames.length / FRAME_STRIDE - 1;
      let lastPhase: SpinPhase | null = null;

      return new Promise<void>((resolve) => {
        const step = (now: number) => {
          const t = Math.min(1, Math.max(0, (now - start) / duration));
          const sec = t * plan.seconds;
          const f = Math.min(last, sec * FPS);
          const i = Math.floor(f);
          const j = Math.min(last, i + 1);
          const k = f - i;
          const at = (n: number) => frames[i * FRAME_STRIDE + n] * (1 - k) + frames[j * FRAME_STRIDE + n] * k;
          view.current = { rotor: at(0), ball: [at(1), at(2), at(3)], showBall: true };
          draw.current?.(view.current);
          const phase = phaseAt(sec, plan.phases);
          if (phase !== lastPhase) {
            lastPhase = phase;
            onPhase?.(phase);
          }
          if (t < 1) frame.current = requestAnimationFrame(step);
          else resolve();
        };
        frame.current = requestAnimationFrame(step);
      });
    },
  }));

  return <div ref={hostRef} className="mx-auto aspect-square w-full max-w-[380px]" role="img" aria-label="ルーレットホイール" />;
}
