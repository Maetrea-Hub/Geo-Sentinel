// Utilitas geodesi ringan di sisi klien (jarak, arah, titik tujuan).
const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/** Lokasi perangkat sebagai Promise: { lat, lng, accuracy (meter) }. Galat berbahasa Indonesia. */
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Perangkat atau browser ini tidak mendukung lokasi.'));
    const REASON = {
      1: 'Izin lokasi ditolak. Izinkan lokasi lewat ikon di bilah alamat browser.',
      2: 'Lokasi perangkat tidak tersedia.',
      3: 'Lokasi terlalu lama didapat.',
    };
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(new Error(REASON[e.code] || 'Lokasi perangkat tidak tersedia.')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
    );
  });
}

export function distanceKm(lat1, lng1, lat2, lng2) {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export function bearingDeg(lat1, lng1, lat2, lng2) {
  const y = Math.sin(rad(lng2 - lng1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lng2 - lng1));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
/** Titik tujuan dari (lat,lng) sejauh km pada arah bearing (derajat dari utara). */
export function destination(lat, lng, bearing, km) {
  const d = km / R;
  const b = rad(bearing);
  const la1 = rad(lat);
  const lo1 = rad(lng);
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b));
  const lo2 = lo1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
  return [deg(la2), deg(lo2)];
}
export function angleDiff(a, b) {
  const d = Math.abs(((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
}
/** Poligon sektor (irisan lingkaran) dari pusat, arah tengah, lebar ±half derajat, jari-jari km. */
export function sectorPolygon(lat, lng, bearing, half, km, steps = 16) {
  const pts = [[lat, lng]];
  for (let i = 0; i <= steps; i++) pts.push(destination(lat, lng, bearing - half + (2 * half * i) / steps, km));
  return pts;
}
