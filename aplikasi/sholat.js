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
  const KOORD_KEY = 'hisa_aplikasi_koordinat';
  /* Basis tanggal Hijriah: sumber MyQuran terpaut 1 hari di belakang
     NU/Kemenag (mis. 2 Des 2026: MyQuran 21 Jumadal Akhir 1448, NU 22).
     Basis +1 hari ini SELALU diterapkan agar "Otomatis" sama dengan NU;
     penyesuaian pengguna (localStorage 'hisa_hijriah_sesuai') dihitung
     relatif terhadap basis ini. Periksa kembali tiap pergantian bulan. */
  const HIJRI_BASIS = 1;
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
  /* Kota tersimpan kini membawa 'sumber': 'manual' (dipilih lewat pencarian —
     bawaan bila setKota dipanggil tanpa sumber), 'gps' (deteksi akurat
     <= 1000 m), 'jaringan' (1000–5000 m), atau 'kasar' (perkiraan jaringan
     > 5000 m). Sumber dipakai deteksiLokasi untuk melindungi pilihan
     pengguna dari tebakan kasar. */
  function setKota(k) {
    const simpan = { id: String(k.id), lokasi: k.lokasi || '' };
    if (k.label) simpan.label = k.label;
    simpan.sumber = k.sumber || 'manual';
    try { localStorage.setItem(KOTA_KEY, JSON.stringify(simpan)); } catch (e) {}
    return simpan;
  }
  /* Kota mentah dari localStorage (null bila belum pernah disimpan) — beda
     dari getKota() yang mengembalikan KOTA_DEFAULT sebagai cadangan. */
  function bacaKotaTersimpan() {
    try { const k = JSON.parse(localStorage.getItem(KOTA_KEY) || 'null'); if (k && k.id) return k; } catch (e) {}
    return null;
  }
  /* Koordinat terakhir perangkat (localStorage 'hisa_aplikasi_koordinat':
     { lat, lng, akurasi, waktu }) — disimpan setiap deteksi berhasil agar
     fitur lain (mis. kiblat, jarak makam) bisa memakainya. */
  function simpanKoordinat(lat, lng, akurasi) {
    try { localStorage.setItem(KOORD_KEY, JSON.stringify({ lat, lng, akurasi, waktu: Date.now() })); } catch (e) {}
  }
  function koordinat() {
    try { const k = JSON.parse(localStorage.getItem(KOORD_KEY) || 'null'); if (k && typeof k.lat === 'number' && typeof k.lng === 'number') return k; } catch (e) {}
    return null;
  }
  /* Deteksi lokasi perangkat -> kabupaten/kota terdekat -> jadwal Kemenag (MyQuran).
     Nama wilayah dari OpenStreetMap Nominatim (tanpa kunci API); label tampilan
     memakai nama kecamatan/kota setempat + nama kabupaten/kota versi Kemenag.
     Lokasi mengikuti pemegang HP: geolocation berakurasi tinggi (GPS) dan
     koordinat terakhir selalu disimpan (lihat koordinat()).
     Klasifikasi hasil menurut akurasi:
       <= 1000 m  -> 'gps'     : boleh mengganti kota apa pun.
       1000–5000  -> 'jaringan': diterapkan seperti biasa.
       > 5000 m   -> 'kasar'   : perkiraan jaringan (khas laptop/PC) —
                     TIDAK menimpa kota yang dipilih manual / bersumber gps /
                     jaringan; bila belum ada kota tersimpan, hasilnya boleh
                     dipakai tetapi ditandai 'kasar' agar kunjungan berikut
                     mencoba deteksi ulang.
     Hasil yang tidak diterapkan dikembalikan dengan diterapkan: false dan
     kota yang berlaku tetap kota tersimpan, agar pemanggil tidak beralih.
     Parameter paksa dipertahankan untuk kesesuaian pemanggil lama. */
  async function deteksiLokasi(paksa) {
    if (!('geolocation' in navigator)) throw new Error('Perangkat tidak mendukung penentuan lokasi');
    const pos = await new Promise((res, rej) =>
      navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 15000, maximumAge: 600000 }));
    const akurasi = (pos.coords && pos.coords.accuracy) || 999999;
    const lat = pos.coords.latitude, lon = pos.coords.longitude;
    simpanKoordinat(lat, lon, akurasi);
    const sumber = akurasi <= 1000 ? 'gps' : (akurasi > 5000 ? 'kasar' : 'jaringan');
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
    const kandidat = { id: pilih.id, lokasi: pilih.lokasi, label, sumber };
    if (sumber === 'kasar') {
      const tersimpan = bacaKotaTersimpan();
      if (tersimpan && tersimpan.sumber !== 'kasar') {
        /* Lindungi pilihan manual / hasil gps / jaringan (termasuk simpanan
           lama tanpa penanda sumber) dari tebakan kasar. */
        return { ...getKota(), akurasi, sumber, diterapkan: false };
      }
      /* Belum ada kota tersimpan (atau yang tersimpan pun kasar): pakai
         hasil ini, tetap ditandai 'kasar'. */
      return { ...setKota(kandidat), akurasi, sumber, diterapkan: true };
    }
    return { ...setKota(kandidat), akurasi, sumber, diterapkan: true };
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
  /* Pergeseran tanggal Hijriah = HIJRI_BASIS + penyesuaian pengguna.
     Penyesuaian dari Pengaturan (localStorage 'hisa_hijriah_sesuai',
     rentang -3..+3 hari; kosong/0 = "Otomatis") kini RELATIF terhadap
     basis, sehingga "Otomatis" menghasilkan tanggal yang sama dengan NU.
     Tanggal Masehi yang dimintakan ke API digeser sebanyak total itu,
     sehingga tanggal Hijriah yang tampil ikut bergeser. */
  function geserHijriah() {
    let pakai = 0;
    try { pakai = parseInt(localStorage.getItem('hisa_hijriah_sesuai') || '0', 10) || 0; } catch (e) {}
    if (pakai > 3) pakai = 3;
    if (pakai < -3) pakai = -3;
    return HIJRI_BASIS + pakai;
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

  window.ShJadwal = { WAKTU, KOTA_DEFAULT, HIJRI_BASIS, getKota, setKota, labelKota, judulKota, cariKota, deteksiLokasi, koordinat, jadwalHari, hijriHari, berikutnya, formatSisa, kunciTanggal, pad };
})();
