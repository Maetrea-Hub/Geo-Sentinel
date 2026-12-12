// Rute dashboard, riwayat, aktivitas gunung api, dan geofence.
import { db } from './db.js';
import { cached, requestFreshness, withFreshness } from './magma.js';
import { getVolcanoes, getEarthquakes, getGroundMovements, getRecentEruptions, latestVonaByVolcano, getHighlights, myLocation } from './services.js';
import { overview, archivedEvents, volcanoActivity, geofenceReport, countRange, todayWib, regionalOverview, resolveRegion, areaProvinces, areaCities, areaDistricts } from './history.js';
import { getPatterns } from './patterns.js';
import { getPlaces } from './places.js';
import { layerList, wmsTile, wmsLegend, wmsInfo, wmsWorkspaces } from './wms.js';
import { activeAlerts, fetchFeed, getCapDoc, capContains, capCenter } from './cap.js';
import { distanceKm, validLatLng } from './geo.js';
import { withCameraUrls, registerMediaRoutes } from './media.js';

const xmlEsc = (s) => String(s ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

export const KINDS = ['volcano', 'earthquake', 'tsunami', 'ground'];

/** Nama titik yang aman ditampilkan; string kosong berarti tidak sah. */
export const cleanLabel = (s) => String(s).replace(/[<>\p{Cc}]/gu, '').trim();

const idParam = { type: 'object', properties: { id: { type: 'integer' } } };
const codeParam = { type: 'object', properties: { code: { type: 'string', pattern: '^[A-Z]{2,4}$' } } };

export function registerAnalysisRoutes(app, requireUser) {
  registerMediaRoutes(app);

  // ---------- Geofence titik pantauan ----------
  app.patch(
    '/api/points/:id',
    {
      schema: {
        params: idParam,
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            label: { type: 'string', minLength: 1, maxLength: 40 },
            radius_km: { type: 'number', minimum: 1, maximum: 100 },
            kinds: { type: 'array', minItems: 1, items: { type: 'string', enum: KINDS } },
          },
        },
      },
    },
    async (req, reply) => {
      const u = requireUser(req, reply);
      if (!u) return;
      const p = db.prepare('SELECT * FROM points WHERE id = ? AND user_id = ?').get(req.params.id, u.id);
      if (!p) return reply.code(404).send({ error: 'Titik tidak ditemukan' });
      const label = req.body.label != null ? cleanLabel(req.body.label) : p.label;
      if (!label) return reply.code(400).send({ error: 'Nama titik tidak boleh kosong' });
      const radius = req.body.radius_km ?? p.radius_km;
      const kinds = req.body.kinds ? [...new Set(req.body.kinds)].join(',') : p.kinds;
      db.prepare('UPDATE points SET label = ?, radius_km = ?, kinds = ? WHERE id = ?').run(label, radius, kinds, p.id);
      return { id: p.id, label, lat: p.lat, lng: p.lng, radius_km: radius, kinds };
    }
  );

  app.get(
    '/api/points/:id/geofence',
    { schema: { params: idParam, querystring: { type: 'object', properties: { days: { type: 'integer', minimum: 1, maximum: 365 } } } } },
    async (req, reply) => {
      const u = requireUser(req, reply);
      if (!u) return;
      const p = db.prepare('SELECT * FROM points WHERE id = ? AND user_id = ?').get(req.params.id, u.id);
      if (!p) return reply.code(404).send({ error: 'Titik tidak ditemukan' });
      const { volcanoes, meta } = await getVolcanoes();
      const loc = await myLocation(p.lat, p.lng).catch(() => null);
      const report = await geofenceReport(p, volcanoes, req.query.days || 30, loc?.data?.kab_kota || null);
      return { ...report, meta: withFreshness(meta) };
    }
  );

  // ---------- Ringkasan dashboard ----------
  app.get('/api/overview', async () => {
    const [{ volcanoes, meta }, eq, gm, ven] = await Promise.all([getVolcanoes(), getEarthquakes(), getGroundMovements(), getRecentEruptions({ hours: 24 })]);
    const levels = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const v of volcanoes) levels[v.status] = (levels[v.status] || 0) + 1;
    const today = todayWib();
    const d30 = new Date(Date.parse(today) - 29 * 864e5).toISOString().slice(0, 10);
    const since24 = Date.now() - 864e5;
    const eruptions24h = ven.events.filter((e) => Date.parse(e.time) >= since24);
    const vonaBy = await latestVonaByVolcano().catch(() => ({}));
    const latestVona = Object.entries(vonaBy).sort((a, b) => Date.parse(b[1].updated) - Date.parse(a[1].updated))[0];
    const out = {
      levels,
      total: volcanoes.length,
      elevated: volcanoes
        .filter((v) => v.status >= 2)
        .sort((a, b) => b.status - a.status || a.name.localeCompare(b.name))
        .map((v) => ({ code: v.code, name: v.name, status: v.status, statusLabel: v.statusLabel, statusSince: v.statusSince, radiusKm: v.radii[0]?.km ?? null, oldReport: v.report?.old ? v.report.date : null, vona: vonaBy[v.name] || null })),
      eruptions24h: { count: eruptions24h.length, atLeast: !ven.complete, volcanoes: [...new Set(eruptions24h.map((e) => e.name))] },
      earthquakes30d: await countRange('earthquake', d30, today).catch(() => null),
      ground30d: await countRange('ground', d30, today).catch(() => null),
      latest: {
        eruption: ven.events[0] || null,
        earthquake: eq.events[0] || null,
        ground: gm.events[0] || null,
        vona: latestVona ? { volcano: latestVona[0], code: volcanoes.find((v) => v.name === latestVona[0])?.code || null, ...latestVona[1] } : null,
      },
      meta,
    };
    return { ...out, meta: withFreshness(meta) };
  });

  app.get('/api/cameras/highlight', async () => {
    const { volcanoes, meta } = await getVolcanoes();
    // Semua gunung api Level III ke atas, semua kameranya (tanpa batas jumlah)
    const top = volcanoes.filter((v) => v.status >= 3);
    const cameras = [];
    const failed = [];
    for (const v of top) {
      try {
        const r = await cached('/api/v2/volcano/visual', { ttl: 5 * 60_000, query: { volcano_code: v.code, page: 0, size: 50 } });
        const cams = r.data?.data?.data || r.data?.data || [];
        for (const c of withCameraUrls(cams)) cameras.push({ ...c, status: v.status, statusLabel: v.statusLabel });
      } catch {
        failed.push(v.name); // ditulis "belum bisa dimuat", bukan "tidak ada kamera"
      }
    }
    return { cameras, failed, meta: withFreshness(meta) };
  });

  // ---------- Rekomendasi teknis & highlight ----------
  app.get('/api/highlights', async () => getHighlights());

  // ---------- Nama wilayah untuk label peta ----------
  app.get('/api/places', async (req, reply) => {
    reply.header('Cache-Control', 'public, max-age=86400');
    return { places: await getPlaces(), attribution: '© kontributor OpenStreetMap (ODbL)' };
  });

  // ---------- CAP: area peringatan aktif & feed terfilter ----------
  app.get('/api/cap/active', async () => {
    const { alerts, fetchedAt, stale, failed } = await activeAlerts({ hours: 24 });
    return {
      alerts: alerts.map((d) => ({
        kind: d.kind,
        id: d.id,
        event: d.event,
        headline: d.headline,
        sent: d.sent,
        expires: d.expires,
        severity: d.severity,
        color: d.parameters?.aviation_color_code || null,
        level: d.parameters?.alert_level || null,
        direction: d.parameters?.ash_direction || null,
        areas: d.areas.map((a) => ({ desc: a.desc, polygons: a.polygons, circles: a.circles })),
        url: d.web,
      })),
      incomplete: failed > 0,
      meta: { source: 'MAGMA Indonesia, PVMBG (CAP 1.2)', fetchedAt, stale },
    };
  });

  /**
   * Feed Atom CAP yang difilter wilayah: entri yang areanya mencakup titik atau berpusat dalam radius_km.
   * Setiap entri menautkan dokumen CAP resmi MAGMA, sehingga sistem lain (mis. BPBD) bisa berlangganan per wilayah.
   */
  app.get(
    '/api/cap/feed.atom',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['lat', 'lng'],
          properties: { lat: { type: 'number' }, lng: { type: 'number' }, radius_km: { type: 'number', minimum: 1, maximum: 500 } },
        },
      },
    },
    async (req, reply) => {
      const { lat, lng, radius_km: radius = 50 } = req.query;
      if (!validLatLng(lat, lng)) return reply.code(400).send({ error: 'Koordinat di luar wilayah Indonesia' });
      const { entries, fetchedAt } = await fetchFeed();
      const items = [];
      for (const e of entries.slice(0, 50)) {
        try {
          const d = await getCapDoc(e.kind, e.id);
          const c = capCenter(d);
          const dist = c ? distanceKm(lat, lng, c[0], c[1]) : null;
          if (!(capContains(d, lat, lng) || (dist != null && dist <= radius))) continue;
          items.push({ e, d, dist });
        } catch {
          /* lewati */
        }
      }
      const self = `/api/cap/feed.atom?lat=${lat}&amp;lng=${lng}&amp;radius_km=${radius}`;
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:geo-sentinel:cap:${lat.toFixed(3)},${lng.toFixed(3)},${radius}</id>
  <title>GEO-SENTINEL — CAP MAGMA Indonesia untuk radius ${radius} km dari ${lat.toFixed(3)}, ${lng.toFixed(3)}</title>
  <subtitle>Disaring dari feed CAP resmi MAGMA Indonesia, PVMBG. GEO-SENTINEL bukan kanal peringatan resmi PVMBG.</subtitle>
  <updated>${xmlEsc(fetchedAt)}</updated>
  <link rel="self" href="${self}"/>
  <author><name>MAGMA Indonesia, PVMBG (disaring oleh GEO-SENTINEL)</name></author>
${items
  .map(
    ({ e, d, dist }) => `  <entry>
    <id>urn:magma:${e.kind}:${xmlEsc(e.id)}</id>
    <title>${xmlEsc(d.headline || e.title)}</title>
    <updated>${xmlEsc(d.sent || e.updated)}</updated>
    <link rel="alternate" type="application/xml" href="https://vsi.esdm.go.id/data/api/public/cap/${e.kind}/${xmlEsc(e.id)}"/>
    ${d.web ? `<link rel="related" type="text/html" href="${xmlEsc(d.web)}"/>` : ''}
    <summary>${xmlEsc([d.areas?.[0]?.desc, dist != null ? `pusat area ±${dist.toFixed(1)} km dari titik` : null, d.expires ? `berlaku hingga ${d.expires}` : null].filter(Boolean).join(' · '))}</summary>
  </entry>`
  )
  .join('\n')}
</feed>`;
      reply.header('Content-Type', 'application/atom+xml; charset=utf-8').header('Cache-Control', 'public, max-age=60');
      return xml;
    }
  );

  // ---------- WMS MAGMA (lewat server, hanya layer di allowlist) ----------
  const periodQ = { period: { type: 'string', pattern: '^\\d{4}-(1[0-2]|[1-9])$' } };
  app.get('/api/wms/layers', async () => ({
    upstream: await wmsWorkspaces().catch(() => null),
    layers: (await layerList()).map((l) => ({ ...l, legend: `/api/wms/legend/${l.index}` })),
    source: 'MAGMA Indonesia, PVMBG (WMS)',
  }));
  const tileParams = { type: 'object', properties: { i: { type: 'integer', minimum: 0, maximum: 99 }, z: { type: 'integer', minimum: 0, maximum: 17 }, x: { type: 'integer', minimum: 0 }, y: { type: 'integer', minimum: 0 } } };
  app.get('/api/wms/tile/:i/:z/:x/:y.png', { schema: { params: tileParams, querystring: { type: 'object', properties: periodQ } } }, async (req, reply) => {
    const { i, z, x, y } = req.params;
    if (x >= 2 ** z || y >= 2 ** z) return reply.code(400).send({ error: 'Tile di luar jangkauan' });
    try {
      const t = await wmsTile(i, z, x, y, req.query.period);
      if (!t) return reply.code(404).send({ error: 'Layer atau periode tidak tersedia' });
      return reply.header('Content-Type', t.type).header('Cache-Control', 'public, max-age=3600').send(t.data);
    } catch {
      return reply.code(204).send(); // tile kosong/tidak tersedia: peta tetap jalan
    }
  });
  app.get('/api/wms/legend/:i', { schema: { params: { type: 'object', properties: { i: { type: 'integer', minimum: 0, maximum: 99 } } }, querystring: { type: 'object', properties: periodQ } } }, async (req, reply) => {
    const t = await wmsLegend(req.params.i, req.query.period).catch(() => null);
    if (!t) return reply.code(404).send({ error: 'Legenda tidak tersedia' });
    return reply.header('Content-Type', t.type).header('Cache-Control', 'public, max-age=86400').send(t.data);
  });
  app.get(
    '/api/wms/info/:i',
    {
      schema: {
        params: { type: 'object', properties: { i: { type: 'integer', minimum: 0, maximum: 99 } } },
        querystring: { type: 'object', required: ['lat', 'lng'], properties: { lat: { type: 'number' }, lng: { type: 'number' }, z: { type: 'integer', minimum: 4, maximum: 17 }, ...periodQ } },
      },
    },
    async (req, reply) => {
      const { lat, lng, z, period } = req.query;
      if (!validLatLng(lat, lng)) return reply.code(400).send({ error: 'Koordinat di luar wilayah Indonesia' });
      const r = await wmsInfo(req.params.i, lat, lng, z || 12, period);
      if (!r) return reply.code(404).send({ error: 'Layer atau periode tidak tersedia' });
      return { ...r, meta: { source: 'MAGMA Indonesia, PVMBG', fetchedAt: new Date().toISOString(), stale: false } };
    }
  );

  // ---------- Riwayat ----------
  // ---------- Wilayah administratif ----------
  app.get('/api/area/provinces', async () => ({ data: await areaProvinces() }));
  app.get('/api/area/provinces/:id/cities', { schema: { params: { type: 'object', properties: { id: { type: 'string', pattern: '^\\d{2}$' } } } } }, async (req) => ({
    data: await areaCities(req.params.id),
  }));
  app.get('/api/area/cities/:id/districts', { schema: { params: { type: 'object', properties: { id: { type: 'string', pattern: '^\\d{4}$' } } } } }, async (req) => ({
    data: await areaDistricts(req.params.id),
  }));

  const regionQuery = {
    province: { type: 'string', pattern: '^\\d{2}$' },
    city: { type: 'string', pattern: '^\\d{4}$' },
    district: { type: 'string', pattern: '^\\d{6,7}$' },
  };
  app.get('/api/history/overview', { schema: { querystring: { type: 'object', properties: regionQuery } } }, async (req, reply) => {
    const r = req.query.province ? await resolveRegion(req.query) : null;
    if (req.query.province && !r) return reply.code(400).send({ error: 'Wilayah tidak dikenal' });
    const out = r ? await regionalOverview(r) : await overview();
    const f = requestFreshness();
    return f.stale ? { ...out, stale: true, dataAt: new Date(f.oldest).toISOString() } : out;
  });

  // Pola antarbahaya: hanya membaca hasil yang dihitung di latar belakang (patterns.js)
  app.get('/api/history/patterns', async () => getPatterns());

  app.get(
    '/api/history/events',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['kind'],
          properties: { kind: { type: 'string', enum: ['earthquake', 'ground', 'eruption'] }, days: { type: 'integer', minimum: 1, maximum: 3650 }, ...regionQuery },
        },
      },
    },
    async (req) => ({
      events: archivedEvents(req.query.kind, req.query.days || 365, req.query.province ? await resolveRegion(req.query) : null),
      source: 'MAGMA Indonesia, PVMBG',
    })
  );

  app.get(
    '/api/volcanoes/:code/activity',
    { schema: { params: codeParam, querystring: { type: 'object', properties: { days: { type: 'integer', minimum: 7, maximum: 60 } } } } },
    async (req, reply) => {
      const { volcanoes } = await getVolcanoes();
      if (!volcanoes.some((v) => v.code === req.params.code)) return reply.code(404).send({ error: 'Gunung api tidak ditemukan' });
      const out = await volcanoActivity(req.params.code, req.query.days || 30);
      return { ...out, meta: withFreshness(out.meta) };
    }
  );
}
