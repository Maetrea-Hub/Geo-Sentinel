// Sakelar data pendamping (USGS, curah hujan): diingat di perangkat, dan pemuatan berkala hanya berjalan saat aktif.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { storage } from './storage';

/** Nilai hidup/mati yang dipakai bersama beberapa komponen dan disimpan di localStorage. */
export function createSwitch(key, initial) {
  const listeners = new Set();
  const isOn = () => {
    const v = storage.get(key);
    return v == null ? initial : v === '1';
  };
  const subscribe = (f) => {
    listeners.add(f);
    return () => listeners.delete(f);
  };
  return {
    set(on) {
      storage.set(key, on ? '1' : '0');
      listeners.forEach((f) => f());
    },
    use: () => useSyncExternalStore(subscribe, isOn),
  };
}

/** { data, error } dari `load`, dimuat ulang tiap `everyMs` selama `active` dan tab terlihat. Data terakhir tetap dipakai saat gagal. */
export function usePolled(load, active, everyMs) {
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const run = () =>
      load()
        .then((data) => alive && setState({ data, error: null }))
        .catch((error) => alive && setState((s) => ({ ...s, error })));
    run();
    const t = setInterval(() => document.visibilityState === 'visible' && run(), everyMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [load, active, everyMs]);
  return state;
}
