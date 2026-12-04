const POCKETS = 37;
/** この値以上は剰余に偏りが出るので引き直す */
export const REJECT_FROM = Math.floor(2 ** 32 / POCKETS) * POCKETS;

export type RandomSource = () => number;

const cryptoUint32: RandomSource = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function drawNumber(source: RandomSource = cryptoUint32): number {
  let value = source();
  while (value >= REJECT_FROM) value = source();
  return value % POCKETS;
}
