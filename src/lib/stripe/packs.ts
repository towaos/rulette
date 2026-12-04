/** 商品定義。金額と枚数はサーバー側でこの定義だけを使う */
export const PACKS = [
  { id: "chips_1000", chips: 1000, amount: 100 },
  { id: "chips_5500", chips: 5500, amount: 500 },
  { id: "chips_12000", chips: 12000, amount: 1000 },
] as const;

export type Pack = (typeof PACKS)[number];

export const findPack = (id: unknown): Pack | undefined => PACKS.find((p) => p.id === id);

export const packName = (pack: Pack) => `チップ ${pack.chips.toLocaleString("ja-JP")}枚`;
