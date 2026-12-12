import { Navigation, TriangleAlert, CalendarRange, Printer, Map as MapIcon } from 'lucide-react';
import { Attribution, KrbBadge, StatusBadge, LevelChip, ProximityMeter, ProximityLegend } from './components';
import { VolcanoIcon, QuakeIcon, TsunamiIcon, LandslideIcon, HAZARD_COLOR, HAZARD_IDENTITY, DANGER, KRB_COLOR, GM_LEVEL, eqZoneLevel, volcanoProximity, quakeProximity, groundProximity, volcanoThresholds } from './icons';
import { km, fmtTime } from './api';
import { periodLabel } from './MapView';
import { ExplainText, MeaningCard } from './Explain';
import RainPanel from './RainPanel';
import AdviceCard from './AdviceCard';
import { UsgsNear } from './Usgs';
import { mmiMax, mmiLabel, MMI_SCALE } from './glossary';

const field = (fields, label) => fields?.find((f) => f.label === label) || null;

/** Zona resmi dari layer WMS MAGMA di titik ini. */
function OfficialZones({ z }) {
  if (!z) return null;
  const rec = z.recommendation?.fields;
  const fc = z.forecast?.fields;
  const ts = z.tsunamiModel?.fields;
  if (!rec && !fc && !ts) return null;
  const fcLevel = field(fc, 'Prakiraan potensi gerakan tanah');
  const tsLevel = field(ts, 'Potensi');
  return (
    <>
      <h4 className="sec-title">
        <MapIcon size={15} /> Zona resmi dari peta MAGMA (WMS)
      </h4>
      {rec && (
        <div className="callout danger">
          <TriangleAlert size={16} />
          <span>
            Titik ini berada <b>di dalam zona rekomendasi resmi G. {field(rec, 'Gunung api')?.value}</b>
            {field(rec, 'Radius umum') ? ` (radius umum ${field(rec, 'Radius umum').value})` : ''}. <ExplainText text={field(rec, 'Rekomendasi')?.value} />
          </span>
        </div>
      )}
      <div className="zone-rows">
        {fc && (
          <div className="zone-row">
            <CalendarRange size={15} />
            <span className="grow">Prakiraan potensi gerakan tanah {z.forecast.period ? periodLabel(z.forecast.period) : 'bulan ini'}</span>
            {fcLevel ? <LevelChip level={fcLevel.level ?? 1}>{fcLevel.value}</LevelChip> : <span className="muted small">tidak tercantum</span>}
          </div>
        )}
        {ts && (
          <div className="zone-row">
            <TsunamiIcon size={15} />
            <span className="grow">
              Potensi tsunami (pemodelan){field(ts, 'Tinggi tsunami pemodelan (m)') ? ` · tinggi ±${field(ts, 'Tinggi tsunami pemodelan (m)').value} m` : ''}
              {field(ts, 'Sumber pemodelan') ? ` · ${field(ts, 'Sumber pemodelan').value}` : ''}
            </span>
            {tsLevel && <LevelChip level={tsLevel.level ?? 1}>{tsLevel.value}</LevelChip>}
          </div>
        )}
      </div>
      <div className="small muted">Dari layer peta resmi PVMBG (zona rekomendasi, prakiraan bulanan, pemodelan tsunami). Prakiraan adalah produk resmi PVMBG.</div>
    </>
  );
}

/** Tanpa data bukan berarti rendah: label abu-abu, bukan hijau. */
const NO_ZONE = <span className="badge">Tidak ada data zona</span>;

/** Warna ikon dan garis tepi = jenis bahaya; tingkatnya hanya ditunjukkan label (badge). */
function HazardTile({ Icon, kind, title, badge, text }) {
  const color = HAZARD_IDENTITY[kind];
  return (
    <div className="hazard" style={{ '--c': color }}>
      <div className="hazard-head">
        <div className="hazard-title">
          <Icon size={22} color={color} />
          {title}
        </div>
        {badge}
      </div>
      {text && (
        <div className="small muted">
          <ExplainText text={text} />
        </div>
      )}
    </div>
  );
}

/**
 * Profil bahaya multi-bencana untuk satu titik + analisis kedekatan terhadap kejadian & area bahaya.
 * `credit={false}` bila halamannya sudah punya satu pernyataan sumber di bagian bawah.
 */
export default function PointAnalysis({ a, label, usgs = null, credit = true }) {
  const h = a.hazards;
  const inside = a.nearbyVolcanoes.find((v) => v.insideRadius);
  const krb = h.volcano?.level || 0;
  const gmLevel = h.groundMovement ? GM_LEVEL[h.groundMovement.susceptibility] ?? 1 : 0;
  const eqLevel = eqZoneLevel(h.earthquake?.zone);
  const tsLevel = h.tsunami ? eqZoneLevel(h.tsunami.level || h.tsunami.unsur) || 2 : 0; // tingkat menurut sumber; tanpa tingkat → menengah
  const fcValue = field(a.officialZones?.forecast?.fields, 'Prakiraan potensi gerakan tanah')?.value;
  // Arsip kajian gempa di sumber terputus; beri tahu bila tidak mencakup 12 bulan penuh
  const from = a.meta?.quakeArchiveFrom;
  const archiveSince = from && Date.parse(a.meta.volcanoes?.fetchedAt) - Date.parse(from) < 365 * 864e5 ? fmtTime(`${from}T00:00:00`).replace(/,? \d{2}[.:]\d{2}.*$/, '') : null;
  return (
    <div className="analysis">
      <div className="eyebrow">Analisis kedekatan lokasi</div>
      <h3 className="analysis-title">{label || 'Titik terpilih'}</h3>
      <div className="muted small">
        {[a.point.regency, a.point.province].filter(Boolean).join(', ') || 'Wilayah tidak diketahui'} · {a.point.lat.toFixed(4)}, {a.point.lng.toFixed(4)}
      </div>

      <MeaningCard a={a} />
      <AdviceCard lat={a.point.lat} lng={a.point.lng} />
      <a className="btn sm summary-link" href={`#/ringkasan?${new URLSearchParams({ lat: a.point.lat.toFixed(5), lng: a.point.lng.toFixed(5), ...(label ? { label } : {}) })}`}>
        <Printer size={14} /> Ringkasan siap cetak / bagikan
      </a>

      {inside && (
        <div className="callout danger">
          <TriangleAlert size={16} />
          <span>
            Titik ini berada <b>di dalam radius rekomendasi {km(inside.radii[0].km)}</b> dari puncak {inside.name} ({inside.statusLabel}). Baca rekomendasi resmi di
            halaman gunung.
          </span>
        </div>
      )}

      {a.activeCap?.length > 0 &&
        a.activeCap.map((c, i) => (
          <div key={i} className="callout danger">
            <TriangleAlert size={16} />
            <span>
              Titik ini berada <b>di dalam area peringatan resmi (CAP)</b>: {c.headline}
              {c.expires && <> · berlaku hingga {fmtTime(c.expires)}</>}
              {c.url && (
                <>
                  {' '}
                  ·{' '}
                  <a href={c.url} target="_blank" rel="noreferrer">
                    dokumen resmi
                  </a>
                </>
              )}
            </span>
          </div>
        ))}

      <h4 className="sec-title">Zona bahaya resmi di titik ini</h4>
      <div className="hazard-list">
        <HazardTile
          Icon={VolcanoIcon}
          kind="volcano"
          title="Gunung api (KRB)"
          badge={<KrbBadge level={krb} />}
          text={h.volcano ? `${h.volcano.volcanoName}: ${h.volcano.description}` : 'Tidak berada di Kawasan Rawan Bencana gunung api.'}
        />
        <HazardTile
          Icon={LandslideIcon}
          kind="ground"
          title="Gerakan tanah"
          badge={h.groundMovement ? <LevelChip level={gmLevel}>Kerentanan {h.groundMovement.susceptibility}</LevelChip> : NO_ZONE}
          text={h.groundMovement?.description?.replace(/\*$/, '…')}
        />
        <HazardTile
          Icon={QuakeIcon}
          kind="earthquake"
          title="Gempa bumi"
          badge={h.earthquake?.zone ? <LevelChip level={eqLevel}>{h.earthquake.zone.replace('Kawasan Rawan Bencana Gempabumi', 'KRB Gempa')}</LevelChip> : NO_ZONE}
          text={h.earthquake?.description}
        />
        <HazardTile
          Icon={TsunamiIcon}
          kind="tsunami"
          title="Tsunami"
          badge={<LevelChip level={tsLevel}>{h.tsunami ? h.tsunami.unsur || 'Dalam zona rawan tsunami' : 'Di luar zona rawan tsunami'}</LevelChip>}
          text={h.tsunami?.keterangan || h.tsunami?.desc}
        />
      </div>
      <OfficialZones z={a.officialZones} />

      <RainPanel lat={a.point.lat} lng={a.point.lng}>
        <div className="small">
          Zona resmi PVMBG di titik ini: kerentanan gerakan tanah <b>{h.groundMovement?.susceptibility || 'tidak ada data zona'}</b>
          {fcValue ? (
            <>
              , prakiraan bulan ini <b>{fcValue}</b>
            </>
          ) : null}
          . Keduanya disandingkan apa adanya; aplikasi tidak menghitung tingkat risiko longsor.
        </div>
      </RainPanel>

      {h.volcanoAdvisory && <div className="callout">Zona advisori pemodelan (bukan KRB): {h.volcanoAdvisory.remark || ''}</div>}

      <h4 className="sec-title">
        <VolcanoIcon size={15} /> Kedekatan dengan gunung api (≤100 km)
      </h4>
      <ProximityLegend note="Warna = kedekatan relatif terhadap radius rekomendasi resmi (atau jarak bila radius tidak tercantum). Bukan status resmi." />
      {a.nearbyVolcanoes.length === 0 && <div className="muted small">Tidak ada gunung api aktif dalam 100 km.</div>}
      <ul className="reach-list">
        {a.nearbyVolcanoes.map((v) => {
          const r = v.radii[0]?.km;
          const p = volcanoProximity(v.distanceKm, r);
          return (
            <li key={v.code} style={{ '--c': DANGER[p.level] }} className="reach-item">
              <div className="reach-row">
                <a href={`#/gunung/${v.code}`} className="reach-name">
                  {v.name}
                </a>
                <StatusBadge status={v.status} label={v.statusLabel} />
              </div>
              <div className="reach-meta">
                <LevelChip level={p.level}>{p.label}</LevelChip>
                <span className="small muted">
                  <Navigation size={12} /> {km(v.distanceKm)} · sisi {v.direction} gunung
                  {r ? (v.insideRadius ? '' : ` · ${km(v.marginKm)} di luar radius ${km(r)}`) : ' · radius tidak tercantum sebagai angka'}
                  {v.oldReport && r ? ` (laporan ${v.reportDate})` : ''}
                  {v.sectorKm ? ` · larangan arah tertentu sampai ${km(v.sectorKm)}, cocokkan arahnya` : ''}
                </span>
              </div>
              <ProximityMeter distanceKm={v.distanceKm} thresholds={volcanoThresholds(r)} radiusKm={r} />
            </li>
          );
        })}
      </ul>

      <h4 className="sec-title">
        <QuakeIcon size={15} /> Kajian gempa di sekitar (≤300 km, 12 bulan)
        {archiveSince && <span className="sec-hint muted">arsip sumber tersedia sejak {archiveSince}</span>}
      </h4>
      {a.nearbyEarthquakes.length === 0 ? (
        <div className="muted small">Tidak ada kajian gempa PVMBG dalam 300 km pada arsip yang tersedia.</div>
      ) : (
        <ul className="plain">
          {a.nearbyEarthquakes.map((e) => {
            const p = quakeProximity(e.distanceKm);
            return (
              <li key={e.id} className="ev-item">
                <div className="ev-title">
                  <b>
                    M{e.magnitude} {e.nearestCity}
                  </b>{' '}
                  ·{' '}
                  <span className="ev-time">
                    {e.time} {e.timeZone}
                  </span>
                </div>
                <div className="ev-meta">
                  <LevelChip level={p.level} title="Kedekatan ke episentrum">
                    {km(e.distanceKm)} dari titik ini
                  </LevelChip>
                  {e.tsunamiPotential && (
                    <span className="badge" style={{ '--c': HAZARD_COLOR.tsunami }}>
                      <TsunamiIcon size={12} /> Berpotensi tsunami
                    </span>
                  )}
                  {mmiMax(e.mmi) && (
                    <span className="badge" title={`Dirasakan: ${e.mmi}`}>
                      Dirasakan hingga {mmiLabel(mmiMax(e.mmi))} · {MMI_SCALE[mmiMax(e.mmi)]}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <UsgsNear usgs={usgs} lat={a.point.lat} lng={a.point.lng} />

      <h4 className="sec-title">
        <LandslideIcon size={15} /> Laporan gerakan tanah di sekitar (12 bulan)
      </h4>
      {a.nearbyGroundMovements.length === 0 ? (
        <div className="muted small">Tidak ada laporan gerakan tanah PVMBG di kabupaten/kota ini atau dalam 50 km selama 12 bulan terakhir.</div>
      ) : (
        <ul className="plain">
          {a.nearbyGroundMovements.map((g) => {
            const located = g.distanceKm != null;
            return (
              <li key={g.id} className="ev-item">
                <div className="ev-title">
                  <b>{g.title}</b> · <span className="ev-time">tanggal laporan {String(g.time).slice(0, 10)}</span>
                  {g.url && (
                    <>
                      {' '}
                      ·{' '}
                      <a href={g.url} target="_blank" rel="noreferrer">
                        laporan resmi
                      </a>
                    </>
                  )}
                </div>
                <div className="ev-meta">
                  {located ? (
                    <LevelChip level={groundProximity(g.distanceKm).level} title="Kedekatan ke lokasi yang dilaporkan">
                      {km(g.distanceKm)} dari titik ini
                    </LevelChip>
                  ) : (
                    <span className="badge" title="Sumber tidak mencantumkan koordinat kejadian">
                      Kabupaten sama, lokasi tepat tidak dicantumkan
                    </span>
                  )}
                  {g.kind === 'relokasi' && <span className="badge">Kajian lahan relokasi</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="krb-key small muted">
        Warna label tingkat: <i style={{ background: KRB_COLOR[3] }} /> KRB III / kerentanan tinggi <i style={{ background: KRB_COLOR[2] }} /> KRB II / menengah <i style={{ background: KRB_COLOR[1] }} /> KRB I / rendah{' '}
        <i style={{ background: KRB_COLOR[0] }} /> di luar zona
      </div>
      {credit && <Attribution meta={a.meta.volcanoes} />}
    </div>
  );
}
