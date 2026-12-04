/** SaveData を localStorage に置き、React から購読できるようにする */
import { useSyncExternalStore } from "react";
import { parseSave, STORAGE_KEY, type SaveData } from "./storage";

const listeners = new Set<() => void>();
let cache: { raw: string | null; data: SaveData } | null = null;

function read(): SaveData {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!cache || cache.raw !== raw) cache = { raw, data: parseSave(raw) };
  return cache.data;
}

function write(data: SaveData) {
  const raw = JSON.stringify(data);
  localStorage.setItem(STORAGE_KEY, raw);
  cache = { raw, data };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  // 初回アクセスなら初期データを保存する
  if (localStorage.getItem(STORAGE_KEY) === null) write(read());
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** 最新を読み直して更新する。change が null を返したら何も書かない */
export async function updateSave(change: (data: SaveData) => SaveData | null): Promise<SaveData | null> {
  const run = () => {
    const next = change(read());
    if (next) write(next);
    return next;
  };
  return navigator.locks ? navigator.locks.request(STORAGE_KEY, run) : run();
}

/** サーバー描画中は null */
export function useSave(): SaveData | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
