// Penilaian posisi titik terhadap larangan & peringatan RESMI, dipakai bersama oleh Langkah cepat dan kartu Geofence.
// Tidak menafsirkan status: hanya menyebut area resmi yang mencakup titik, dan apa yang belum bisa dipastikan.
import { km } from './api';
import { uncheckedParts, sectorReach } from './Explain';

const titleCase = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Alasan resmi yang membuat titik perlu perhatian SAAT INI. KRB tidak dihitung: itu peta bahaya jangka panjang. */
export function officialReasons(a) {
  const out = [];
  if (a.activeCap?.length) out.push(`di dalam area peringatan resmi: ${a.activeCap[0].headline}`);
  const rec = a.officialZones?.recommendation?.fields;
  if (rec) out.push(`di dalam zona rekomendasi G. ${titleCase(rec.find((f) => f.label === 'Gunung api')?.value)}`);
  const v = a.nearbyVolcanoes?.find((x) => x.insideRadius);
  if (v) out.push(`di dalam radius larangan ${km(v.radii[0].km)} G. ${v.name}`);
  return out;
}

/** Hal yang belum bisa dipastikan: larangan arah tertentu yang menjangkau jarak titik ini, atau sumber resmi yang tidak menjawab. */
export function doubts(a) {
  const missing = uncheckedParts(a);
  return [
    ...sectorReach(a).map((v) => `rekomendasi resmi G. ${v.name} mencakup sampai ${km(v.sectorKm)} ke arah atau aliran sungai tertentu, cocokkan arahnya`),
    missing.length > 0 && `${missing.join(' dan ')} belum bisa diperiksa`,
  ].filter(Boolean);
}

export const isStaleAnalysis = (a) => Boolean(a.meta?.checks?.cap === 'stale' || a.meta?.volcanoes?.stale || a.meta?.krb?.stale);
