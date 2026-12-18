/**
 * ルーレットの物理シミュレーション（Rapier）。
 * 当選番号はここでボールが実際に止まったポケットで決まる。
 * 画面に出す前に最後まで計算して記録し、あとから再生する（結果を先に保存するため）。
 *
 * 座標は three.js と同じ（Y が上、真上方向 = -Z）。単位は SVG 時代と同じで、1 単位 ≒ 2mm。
 * 角度は度。0 が真上、時計回りが正。
 */
import type RAPIER from "@dimforge/rapier3d-compat";
import { WHEEL_ORDER } from "./constants";
import { pocketAt, POCKET_ANGLE } from "./wheelAngle";

export const BALL_R = 7;
export const FLOOR_Y = 4;
export const ROTOR_R = 176;
export const HUB_R = 126;
export const HUB_H = 14;
export const DIVIDER = { half: [0.75, 4, 24] as const, r: 152 };
/**
 * ボールが走るすり鉢の断面（半径, 高さ）。見た目と当たり判定で共通。
 * 内側ほどゆるやか、壁側ほど急な曲面にして、速さに応じて回る半径が決まるようにする
 */
export const BOWL_PROFILE: readonly (readonly [number, number])[] = [
  ...Array.from({ length: 11 }, (_, k): [number, number] => [176 + 2 * k, FLOOR_Y + 0.3 * 2 * k + 0.0275 * (2 * k) ** 2]),
  [196, 32],
];
/** 斜面の下側に置く金属の突起（半分埋まった球） */
export const STUD = { count: 8, r: 179, radius: 4 };
/** 斜面の高さ */
export const bowlHeight = (r: number) => FLOOR_Y + 0.3 * (r - 176) + 0.0275 * (r - 176) ** 2;

const GRAVITY = 4900; // 9.8m/s^2 を 1 単位 2mm で
const DT = 1 / 240;
export const FPS = 60;
const STRIDE = 4; // フレームあたりのデータ数: [ホイール角(rad), x, y, z]
const MAX_SECONDS = 50;
const MAX_PLAY_SECONDS = 32;

export type Rng = () => number;
const cryptoRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export type Recording = {
  number: number;
  /** FPS ごとの [ホイール角(rad, 反時計回りが正), x, y, z] */
  frames: Float32Array;
  seconds: number;
  /** 各段階が始まる時刻（秒） */
  phases: { slow: number; drop: number; bounce: number; landed: number };
};

type Rapier = typeof RAPIER;
let rapier: Promise<Rapier> | null = null;
export function loadRapier(): Promise<Rapier> {
  rapier ??= import("@dimforge/rapier3d-compat").then(async (m) => {
    await m.default.init();
    return m.default;
  });
  return rapier;
}

/** 断面（床の縁から壁まで）。ボールがこれより内側（上側）にいられるように補正する */
const SURFACE: readonly (readonly [number, number])[] = [[168, FLOOR_Y], ...BOWL_PROFILE];

/**
 * すり鉢は回転対称なので、Rapier の形状にせず、毎ステップ数式で押し戻す。
 * （細かい多角形の継ぎ目でボールが引っかかって、速さを失うため）
 * 勢いよく当たったときは跳ね返し、沿って転がるときは速さを保つ。
 */
function constrainToBowl(ball: RAPIER.RigidBody) {
  const p = ball.translation();
  const rho = Math.hypot(p.x, p.z);
  if (rho < 168) return;
  let best = { d: Infinity, qx: 0, qy: 0 };
  for (let i = 0; i < SURFACE.length - 1; i++) {
    const [ax, ay] = SURFACE[i];
    const [bx, by] = SURFACE[i + 1];
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = Math.min(1, Math.max(0, ((rho - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / len2));
    const qx = ax + t * (bx - ax);
    const qy = ay + t * (by - ay);
    const d = Math.hypot(rho - qx, p.y - qy);
    if (d < best.d) best = { d, qx, qy };
  }
  if (best.d >= BALL_R) return;
  const nx = best.d > 1e-6 ? (rho - best.qx) / best.d : 0;
  const ny = best.d > 1e-6 ? (p.y - best.qy) / best.d : 1;
  const push = BALL_R - best.d;
  const ux = p.x / rho;
  const uz = p.z / rho;
  ball.setTranslation({ x: p.x + nx * push * ux, y: p.y + ny * push, z: p.z + nx * push * uz }, true);
  const v = ball.linvel();
  const n = { x: nx * ux, y: ny, z: nx * uz };
  const vn = v.x * n.x + v.y * n.y + v.z * n.z;
  if (vn >= 0) return;
  if (vn < -60) {
    // 勢いよく当たった: 少し跳ね返す
    ball.setLinvel({ x: v.x - 1.15 * vn * n.x, y: v.y - 1.15 * vn * n.y, z: v.z - 1.15 * vn * n.z }, true);
    return;
  }
  // 面に沿って転がる: 面は仕事をしないので、速さは（重力の分を除いて）保つ。
  // 毎ステップ向きを変えるだけで速さが削られるのを防ぐ
  const total = v.x * v.x + v.y * v.y + v.z * v.z;
  const gNormal = GRAVITY * DT * Math.abs(ny);
  const scale = Math.sqrt(Math.max(0, total - gNormal ** 2) / Math.max(1e-6, total - vn * vn));
  const k = Math.min(1.05, scale);
  ball.setLinvel({ x: (v.x - vn * n.x) * k, y: (v.y - vn * n.y) * k, z: (v.z - vn * n.z) * k }, true);
}

const yaw = (rad: number) => ({ x: 0, y: Math.sin(rad / 2), z: 0, w: Math.cos(rad / 2) });

/** rotorStart: ホイールの開始角（rad、反時計回りが正） */
export type SimOptions = { rng?: Rng; rotorStart?: number };

/** 1 回分をシミュレーションする。落ち着かなかった場合は null */
export function simulate(R: Rapier, { rng = cryptoRng, rotorStart = 0 }: SimOptions = {}): Recording | null {
  const world = new R.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = DT;
  // 1m = 500 単位。これを教えないと速度の上限（400 単位/秒）に引っかかる
  world.integrationParameters.lengthUnit = 500;
  world.integrationParameters.normalizedPredictionDistance = 0.002;
  world.integrationParameters.normalizedAllowedLinearError = 0.0004;
  world.integrationParameters.numSolverIterations = 8;

  // 固定部: すり鉢と突起
  for (let i = 0; i < STUD.count; i++) {
    const a = ((i + 0.5) / STUD.count) * Math.PI * 2;
    world.createCollider(
      R.ColliderDesc.ball(STUD.radius)
        .setTranslation(STUD.r * Math.cos(a), bowlHeight(STUD.r), STUD.r * Math.sin(a))
        .setRestitution(0.5)
        .setFriction(0),
    );
  }

  // ホイール（位置を指定して動かす kinematic）
  const rotor = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
  world.createCollider(
    R.ColliderDesc.cylinder(FLOOR_Y / 2, ROTOR_R).setTranslation(0, FLOOR_Y / 2, 0).setFriction(0.3).setRestitution(0.2),
    rotor,
  );
  world.createCollider(
    R.ColliderDesc.cylinder(HUB_H / 2, HUB_R).setTranslation(0, FLOOR_Y + HUB_H / 2, 0).setRestitution(0.4),
    rotor,
  );
  WHEEL_ORDER.forEach((_, i) => {
    const deg = (i - 0.5) * POCKET_ANGLE;
    const rad = (deg * Math.PI) / 180;
    world.createCollider(
      R.ColliderDesc.cuboid(...DIVIDER.half)
        .setTranslation(DIVIDER.r * Math.sin(rad), FLOOR_Y + DIVIDER.half[1], -DIVIDER.r * Math.cos(rad))
        .setRotation(yaw(-rad))
        .setRestitution(0.35)
        .setFriction(0.2),
      rotor,
    );
  });

  // ボール: 外周のトラックに、ホイールと逆回り（反時計回り）の速度で置く
  const start = rng() * Math.PI * 2;
  const speed = 1150 + rng() * 100;
  const r0 = 189;
  const ball = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(r0 * Math.sin(start), 24, -r0 * Math.cos(start))
      .setLinvel(speed * -Math.cos(start), 0, -speed * Math.sin(start))
      .setCcdEnabled(true)
      .setLinearDamping(0.045)
      .setAngularDamping(0.2),
  );
  world.createCollider(R.ColliderDesc.ball(BALL_R).setRestitution(0.5).setFriction(0.3).setDensity(1), ball);

  // ホイールは時計回りに回り、徐々に減速する
  const omega0 = 1.6 + rng() * 0.8;
  const tau = 10;
  let rotorAngle = rotorStart;
  const frames: number[] = [];
  const stepsPerFrame = Math.round(1 / FPS / DT);
  const total = Math.floor(MAX_SECONDS / DT);
  let restSteps = 0;
  let lastPos = { x: 0, z: 0 };

  for (let step = 0; step < total; step++) {
    const t = step * DT;
    rotorAngle -= omega0 * Math.exp(-t / tau) * DT;
    rotor.setNextKinematicRotation(yaw(rotorAngle));
    world.step();
    constrainToBowl(ball);
    const p = ball.translation();
    if (p.y < -20 || Math.hypot(p.x, p.z) > 210) return null; // 飛び出した
    if (step % stepsPerFrame === 0) frames.push(rotorAngle, p.x, p.y, p.z);

    // ホイール上で動かなくなったら終わり（1 秒続けて、ホイール座標での移動が小さい）
    const c = Math.cos(rotorAngle);
    const s = Math.sin(rotorAngle);
    const local = { x: c * p.x - s * p.z, z: s * p.x + c * p.z };
    const moved = Math.hypot(local.x - lastPos.x, local.z - lastPos.z);
    lastPos = local;
    const onWheel = Math.hypot(p.x, p.z) < ROTOR_R && p.y < FLOOR_Y + BALL_R + 1.5;
    restSteps = t > 6 && onWheel && moved < 0.05 ? restSteps + 1 : 0;
    if (restSteps >= 1 / DT) break;
  }
  if (restSteps < 1 / DT) return null;

  const out = new Float32Array(frames);
  const n = out.length / STRIDE;
  const last = (n - 1) * STRIDE;
  const rotorDeg = (-out[last] * 180) / Math.PI;
  const ballDeg = (Math.atan2(out[last + 1], -out[last + 3]) * 180) / Math.PI;
  const seconds = (n - 1) / FPS;

  // 段階の切り替わり: ボールの半径の変化で決める
  const radiusAt = (i: number) => Math.hypot(out[i * STRIDE + 1], out[i * STRIDE + 3]);
  const firstBelow = (r: number, from: number) => {
    for (let i = Math.floor(from * FPS); i < n; i++) if (radiusAt(i) < r) return i / FPS;
    return seconds;
  };
  const slow = Math.min(5, seconds);
  const drop = Math.max(slow, firstBelow(181, slow));
  const bounce = Math.max(drop, firstBelow(ROTOR_R - 4, drop));
  const landed = Math.max(bounce, seconds - 1);
  return { number: pocketAt(rotorDeg, ballDeg), frames: out, seconds, phases: { slow, drop, bounce, landed } };
}

/** 落ち着くまで、条件を変えて繰り返す。極端に長引いたものは捨てる */
export async function simulateSpin(options: SimOptions = {}): Promise<Recording> {
  const R = await loadRapier();
  let shortest: Recording | null = null;
  for (let i = 0; i < 8; i++) {
    const rec = simulate(R, options);
    if (!rec) continue;
    if (rec.seconds <= MAX_PLAY_SECONDS) return rec;
    if (!shortest || rec.seconds < shortest.seconds) shortest = rec;
  }
  if (shortest) return shortest;
  throw new Error("simulation did not settle");
}

export const FRAME_STRIDE = STRIDE;
