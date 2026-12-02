/* Jadwal sholat bersama untuk halaman aplikasi HISANIYAH.
   Sumber data: MyQuran API (jadwal berbasis Kemenag) — https://api.myquran.com/v2
   Struktur respons terverifikasi 2 Des 2026:
   - GET /sholat/kota/cari/{keyword} -> { status, data: [{ id: "1614", lokasi: "KAB. MALANG" }] }
   - GET /sholat/jadwal/{idKota}/{tahun}/{bulan}/{tanggal}
       -> { status, data: { id, lokasi, daerah, jadwal: { tanggal: "Rabu, 02/12/2026", imsak, subuh,
            terbit, dhuha, dzuhur, ashar, maghrib, isya, date: "2026-12-02" } } }
     (respons v2 TIDAK memuat tanggal Hijriah)
   - GET /cal/hijr/{yyyy-mm-dd} -> { status, data: { date: ["Rabu", "21 Jumadil Akhir 1448 H", "02-12-2026"],
            num: [hariKe, tgl, bln, thn, tglHijri, blnHijri, thnHijri] } }
*/
(function () {
  const API = 'https://api.myquran.com/v2';
  const KOTA_KEY = 'hisa_aplikasi_kota';
  const CACHE_KEY = 'hisa_aplikasi_jadwal_v1';
  const KOTA_DEFAULT = { id: '1614', lokasi: 'KAB. MALANG', label: 'Ganjaran, Gondanglegi' };
  const WAKTU = [
    ['subuh', 'Subuh'], ['terbit', 'Terbit'], ['dzuhur', 'Dzuhur'],
    ['ashar', 'Ashar'], ['maghrib', 'Maghrib'], ['isya', 'Isya']
  ];

  const pad = n => String(n).padStart(2, '0');
  const kunciTanggal = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function judulKota(lokasi) {
    return (lokasi || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  }
  function getKota() {
    try { const k = JSON.parse(localStorage.getItem(KOTA_KEY) || 'null'); if (k && k.id) return k; } catch (e) {}
    return { ...KOTA_DEFAULT };
  }
  function setKota(k) {
    const simpan = { id: String(k.id), lokasi: k.lokasi || '' };
    if (k.label) simpan.label = k.label;
    try { localStorage.setItem(KOTA_KEY, JSON.stringify(simpan)); } catch (e) {}
    return simpan;
  }
  /* Deteksi lokasi perangkat -> kabupaten/kota terdekat -> jadwal Kemenag (MyQuran).
     Nama wilayah dari OpenStreetMap Nominatim (tanpa kunci API); label tampilan
     memakai nama kecamatan/kota setempat + nama kabupaten/kota versi Kemenag. */
  /* paksa=false: hasil berketeepatan rendah (perkiraan jaringan, khas laptop/PC)
     TIDAK disimpan — dikembalikan sebagai kandidat saja agar pemanggil memutuskan.
     paksa=true: hasil selalu disimpan (pengguna menekan tombol lokasi sendiri). */
  async function deteksiLokasi(paksa) {
    if (!('geolocation' in navigator)) throw new Error('Perangkat tidak mendukung penentuan lokasi');
    const pos = await new Promise((res, rej) =>
      navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }));
    const akurasi = (pos.coords && pos.coords.accuracy) || 999999;
    const lat = pos.coords.latitude, lon = pos.coords.longitude;
    const r = await fetch('https://nominatim.openstreetmap.org/reverse?lat=' + lat + '&lon=' + lon + '&format=jsonv2&accept-language=id&zoom=14');
    if (!r.ok) throw new Error('Layanan lokasi tidak menjawab');
    const a = ((await r.json()) || {}).address || {};
    const wilayah = a.county || a.city || a.state_district || '';
    const bersih = wilayah.replace(/^(Kabupaten|Kota)\s+/i, '').trim();
    if (!bersih) throw new Error('Wilayah Anda tidak dikenali');
    const hasil = await cariKota(bersih);
    if (!hasil || !hasil.length) throw new Error('Jadwal untuk wilayah ' + bersih + ' belum tersedia');
    const mauKota = /^Kota\s/i.test(wilayah);
    const cocokNama = hasil.filter(k => (k.lokasi || '').toUpperCase().includes(bersih.toUpperCase()));
    const cocokJenis = cocokNama.filter(k => mauKota ? /^KOTA/i.test(k.lokasi || '') : /^KAB/i.test(k.lokasi || ''));
    const pilih = cocokJenis[0] || cocokNama[0] || hasil[0];
    const tempat = a.town || a.village || a.suburb || a.city_district || a.municipality || '';
    const label = tempat ? tempat + ', ' + judulKota(pilih.lokasi) : judulKota(pilih.lokasi);
    const kandidat = { id: pilih.id, lokasi: pilih.lokasi, label };
    if (!paksa && akurasi > 5000) return { ...kandidat, akurasi, diterapkan: false };
    return { ...setKota(kandidat), akurasi, diterapkan: true };
  }
  function labelKota(k) { return k.label || judulKota(k.lokasi); }

  async function ambilJSON(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (!j.status) throw new Error('API menolak permintaan');
    return j.data;
  }
  async function cariKota(keyword) {
    return ambilJSON(API + '/sholat/kota/cari/' + encodeURIComponent(keyword));
  }
  function bacaCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (e) { return {}; }
  }
  /* Jadwal satu hari; memakai cache localStorage lebih dulu, dan cache menjadi
     cadangan terakhir bila jaringan/API gagal. */
  async function jadwalHari(idKota, tanggal) {
    const kunci = idKota + '|' + kunciTanggal(tanggal);
    const cache = bacaCache();
    try {
      const d = tanggal;
      const data = await ambilJSON(API + '/sholat/jadwal/' + idKota + '/' + d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()));
      cache[kunci] = { ts: Date.now(), jadwal: data.jadwal, lokasi: data.lokasi };
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) {}
      return { jadwal: data.jadwal, lokasi: data.lokasi, dariCache: false };
    } catch (e) {
      if (cache[kunci]) return { jadwal: cache[kunci].jadwal, lokasi: cache[kunci].lokasi, dariCache: true };
      throw e;
    }
  }
  /* Penyesuaian tanggal Hijriah dari Pengaturan (localStorage
     'hisa_hijriah_sesuai': -1 | 0 | 1 | 2 hari; bawaan 0 = tanpa geser).
     Tanggal Masehi yang dimintakan ke API digeser sebanyak nilai itu,
     sehingga tanggal Hijriah yang tampil ikut bergeser. */
  function geserHijriah() {
    try { return parseInt(localStorage.getItem('hisa_hijriah_sesuai') || '0', 10) || 0; } catch (e) { return 0; }
  }
  async function hijriHari(tanggal) {
    let t = tanggal;
    const g = geserHijriah();
    if (g) { t = new Date(tanggal); t.setDate(t.getDate() + g); }
    const data = await ambilJSON(API + '/cal/hijr/' + kunciTanggal(t));
    return { teks: (data.date && data.date[1]) || '', num: data.num || [] };
  }
  /* Waktu sholat berikutnya dari jadwal hari ini (dan Subuh besok bila Isya lewat). */
  function berikutnya(jadwal, jadwalBesok, sekarang) {
    for (const [kunci, nama] of WAKTU) {
      const [j, m] = jadwal[kunci].split(':').map(Number);
      const t = new Date(sekarang); t.setHours(j, m, 0, 0);
      if (t > sekarang) return { nama, waktu: jadwal[kunci], target: t };
    }
    const jwb = jadwalBesok || jadwal;
    const [j, m] = jwb.subuh.split(':').map(Number);
    const t = new Date(sekarang); t.setDate(t.getDate() + 1); t.setHours(j, m, 0, 0);
    return { nama: 'Subuh', waktu: jwb.subuh, target: t };
  }
  function formatSisa(ms) {
    if (ms < 0) ms = 0;
    const s = Math.floor(ms / 1000);
    return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
  }

  window.ShJadwal = { WAKTU, KOTA_DEFAULT, getKota, setKota, labelKota, judulKota, cariKota, deteksiLokasi, jadwalHari, hijriHari, berikutnya, formatSisa, kunciTanggal, pad };
})();
