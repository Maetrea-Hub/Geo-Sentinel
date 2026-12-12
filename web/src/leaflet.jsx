// Pembungkus React minimal untuk Leaflet (BSD-2-Clause).
// Dibuat sendiri agar tidak bergantung pada react-leaflet (lisensi Hippocratic, bukan OSI open source).
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import L from 'leaflet';

const MapCtx = createContext(null);
export const useMap = () => useContext(MapCtx);

export function MapContainer({ center, zoom, className, children, onClick, onReady }) {
  const el = useRef(null);
  const [map, setMap] = useState(null);
  const clickRef = useRef(onClick);
  useEffect(() => {
    clickRef.current = onClick;
  });
  useEffect(() => {
    const m = L.map(el.current, { worldCopyJump: true, zoomControl: false, attributionControl: true }).setView(center, zoom);
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    m.on('click', (e) => clickRef.current?.(e.latlng.lat, e.latlng.lng));
    setMap(m);
    onReady?.(m);
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={el} className={className}>
      {map && <MapCtx.Provider value={map}>{children}</MapCtx.Provider>}
    </div>
  );
}

/** Atribusi peta dasar, memakai kalimat yang ditetapkan penyedianya. */
export const CREDIT = {
  eox: 'EOxCloudless <a href="https://cloudless.eox.at">https://cloudless.eox.at</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
  osm: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
};

/**
 * Lapisan tile. pane: nama pane khusus (mis. 'labels') yang dibuat di atas lapisan bentuk
 * (lingkaran radius) tetapi di bawah penanda, tanpa menangkap klik.
 */
export function TileLayer({ url, attribution, maxNativeZoom = 19, className, pane, zIndex = 450, opacity = 1 }) {
  const map = useMap();
  useEffect(() => {
    if (pane && !map.getPane(pane)) {
      const p = map.createPane(pane);
      p.style.zIndex = String(zIndex);
      p.style.pointerEvents = 'none';
    }
    const l = L.tileLayer(url, { attribution, maxZoom: 19, maxNativeZoom, className, opacity, ...(pane ? { pane } : {}) }).addTo(map);
    if (!pane) l.bringToBack();
    return () => l.remove();
  }, [map, url, attribution, maxNativeZoom, className, pane, zIndex, opacity]);
  return null;
}

function useLayer(factory, deps, { tooltip, onClick, pane } = {}) {
  const map = useMap();
  const clickRef = useRef(onClick);
  useEffect(() => {
    clickRef.current = onClick;
  });
  useEffect(() => {
    const layer = factory().addTo(map);
    if (tooltip) layer.bindTooltip(tooltip, { sticky: true, className: 'gs-tip' });
    if (onClick)
      layer.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        clickRef.current?.();
      });
    return () => layer.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, tooltip, pane, Boolean(onClick), ...deps]);
}

/** Lingkaran dengan radius dalam meter. tooltip = HTML yang sudah di-escape (pakai tip()). */
export function Circle({ center, radius, pathOptions, tooltip, interactive = true }) {
  useLayer(() => L.circle(center, { radius, interactive, ...pathOptions }), [center[0], center[1], radius, JSON.stringify(pathOptions), interactive], { tooltip });
  return null;
}

/** Garis [[lat,lng],…]. */
export function Polyline({ positions, pathOptions, tooltip }) {
  useLayer(() => L.polyline(positions, { interactive: Boolean(tooltip), ...pathOptions }), [JSON.stringify(positions), JSON.stringify(pathOptions)], { tooltip });
  return null;
}

/** Poligon [[lat,lng],…]. */
export function Polygon({ positions, pathOptions, tooltip }) {
  useLayer(() => L.polygon(positions, { ...pathOptions }), [JSON.stringify(positions), JSON.stringify(pathOptions)], { tooltip });
  return null;
}

/** Penanda lingkaran dengan radius dalam piksel. */
export function CircleMarker({ center, radius, pathOptions, tooltip, onClick }) {
  useLayer(() => L.circleMarker(center, { radius, ...pathOptions }), [center[0], center[1], radius, JSON.stringify(pathOptions)], { tooltip, onClick });
  return null;
}

/** Penanda ikon (divIcon) dari HTML statis buatan aplikasi (bukan dari data). */
export function IconMarker({ center, icon, tooltip, onClick, zIndexOffset = 0 }) {
  useLayer(
    () =>
      L.marker(center, {
        zIndexOffset,
        icon: L.divIcon({
          html: icon.html,
          className: 'gs-divicon',
          iconSize: [icon.w || icon.size, icon.h || icon.size],
          iconAnchor: icon.anchorBottom ? [(icon.w || icon.size) / 2, icon.h || icon.size] : [(icon.w || icon.size) / 2, (icon.h || icon.size) / 2],
        }),
      }),
    [center[0], center[1], icon.html, icon.size, icon.w, icon.h, zIndexOffset],
    { tooltip, onClick }
  );
  return null;
}

/** Teks tooltip di-escape agar data dari sumber tidak bisa menyisipkan HTML. */
export function tip(...lines) {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return lines.filter(Boolean).map(esc).join('<br>');
}

/**
 * Label nama wilayah dari data tempat OSM: [nama, lat, lng, jenis, populasi].
 * jenis 0 = provinsi (zoom 4–7), 1 = kota (zoom ≥ 7), 2 = kota kecil (zoom ≥ 10).
 * Hanya label di layar yang digambar, dengan penghindaran tumpang-tindih sederhana.
 */
export function PlaceLabels({ places, avoid }) {
  const map = useMap();
  useEffect(() => {
    if (!places?.length) return;
    if (!map.getPane('labels')) {
      const p = map.createPane('labels');
      p.style.zIndex = '450';
      p.style.pointerEvents = 'none';
    }
    const group = L.layerGroup().addTo(map);
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const sorted = [...places].sort((a, b) => a[3] - b[3] || b[4] - a[4]);
    const draw = () => {
      group.clearLayers();
      const z = map.getZoom();
      const bounds = map.getBounds().pad(0.1);
      // Area penanda bahaya dianggap terisi agar label tidak menutupi ikon.
      const taken = (avoid || []).map(([la, ln]) => {
        const p = map.latLngToContainerPoint([la, ln]);
        return { x: p.x, y: p.y, w: 26 };
      });
      let n = 0;
      for (const [name, lat, lng, kind] of sorted) {
        if (kind === 0 && (z < 4 || z > 7)) continue;
        if (kind === 1 && z < 7) continue;
        if (kind === 2 && z < 10) continue;
        if (!bounds.contains([lat, lng])) continue;
        const pt = map.latLngToContainerPoint([lat, lng]);
        const w = name.length * (kind === 0 ? 7.5 : 6.5) + 10;
        const h = 20;
        if (taken.some((t) => Math.abs(t.x - pt.x) < (t.w + w) / 2 && Math.abs(t.y - pt.y) < h)) continue;
        taken.push({ x: pt.x, y: pt.y, w });
        L.marker([lat, lng], {
          pane: 'labels',
          interactive: false,
          keyboard: false,
          icon: L.divIcon({ className: 'gs-divicon', html: `<span class="place-label k${kind}">${esc(name)}</span>`, iconSize: [w, h], iconAnchor: [w / 2, kind === 0 ? h / 2 : -4] }),
        }).addTo(group);
        if (++n >= 140) break;
      }
    };
    draw();
    map.on('moveend zoomend', draw);
    return () => {
      map.off('moveend zoomend', draw);
      group.remove();
    };
  }, [map, places, avoid]);
  return null;
}
