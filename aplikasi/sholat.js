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
  /* Basis tanggal Hijriah: selisih sumber MyQuran terhadap NU berubah-
     ubah mengikuti hasil rukyat NU tiap pergantian bulan (panjang bulan
     29/30 hari), jadi basis ini dikalibrasi ulang tiap akhir bulan.
     Kalibrasi 9 Des 2026 (masuk Rajab 1448): rukyat NU menetapkan
     1 Rajab = Jumat 11 Des 2026, PERSIS sama dengan MyQuran/Kemenag,
     sehingga basis = 0. (Kalibrasi sebelumnya +1, saat MyQuran tertinggal
     sehari dari NU.) Penyesuaian pengguna (localStorage
     'hisa_hijriah_sesuai') dihitung relatif terhadap basis ini. */
  const HIJRI_BASIS = 0;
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
     <= 100 m), atau 'jaringan' (deteksi 100–1000 m). Nilai 'kasar' hanya
     mungkin ada pada simpanan lama di perangkat pengguna dari versi
     sebelum gerbang akurasi 1 km diterapkan; deteksi kini tidak pernah
     menyimpannya lagi. */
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
  /* Pengambilan posisi: di aplikasi native memakai plugin Geolocation
     Capacitor (Fused Location Provider di Android — menggabungkan GPS,
     Wi-Fi, dan menara dengan cermat) bila plugin itu ada; di web memakai
     geolocation peramban seperti biasa. Bentuk hasil disamakan. */
  function ambilPosisi(opsi) {
    const plug = (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation) || null;
    const native = plug && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();
    if (native) {
      return plug.getCurrentPosition({ enableHighAccuracy: true, timeout: opsi.timeout, maximumAge: opsi.maximumAge })
        .then(p => ({ coords: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }, timestamp: p.timestamp }));
    }
    return new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, opsi));
  }
  /* Deteksi lokasi perangkat -> kabupaten/kota terdekat -> jadwal Kemenag (MyQuran).
     Nama wilayah dari OpenStreetMap Nominatim (tanpa kunci API); label tampilan
     memakai nama kecamatan/kota setempat + nama kabupaten/kota versi Kemenag.
     Koordinat yang diterapkan selalu disimpan (lihat koordinat()) agar fitur
     lain (kiblat, jarak makam) bisa memakainya walau pencocokan kota gagal.

     ATURAN AKURASI (diperketat 3 Des 2026 — pelajaran kasus posisi melompat
     ke kabupaten lain): jadwal sholat cukup presisi dengan akurasi 1 km,
     sedangkan perkiraan jaringan yang lebih kasar dari itu bisa meleset
     sangat jauh (beda kabupaten/provinsi) sehingga TIDAK PERNAH dipercaya:
       akurasi <= 1000 m -> diterapkan (sumber 'gps' bila <= 100 m, selain
                            itu 'jaringan'); koordinat disimpan.
       akurasi  > 1000 m -> 'kasar': kota & koordinat TIDAK diubah sama
                            sekali; pemanggil menerima kota yang berlaku
                            dengan diterapkan: false. Bukan keadaan error —
                            halaman tetap bekerja dengan kota lama/bawaan,
                            dan deteksi dicoba lagi pada kunjungan berikut.
     Pilihan manual hanya ditimpa oleh tangkapan yang lolos gerbang ini.
     Parameter paksa dipertahankan untuk kesesuaian pemanggil lama. */
  async function deteksiLokasi(paksa) {
    if (!('geolocation' in navigator) && !(typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation)) throw new Error('Perangkat tidak mendukung penentuan lokasi');
    const pos = await ambilPosisi({ enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    const akurasi = (pos.coords && pos.coords.accuracy) || 999999;
    const lat = pos.coords.latitude, lon = pos.coords.longitude;
    if (akurasi > 1000) {
      return { ...getKota(), akurasi, sumber: 'kasar', diterapkan: false };
    }
    simpanKoordinat(lat, lon, akurasi);
    const sumber = akurasi <= 100 ? 'gps' : 'jaringan';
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
    return { ...setKota(kandidat), akurasi, sumber, diterapkan: true };
  }
  /* Pantau lokasi otomatis (5 Des 2026): periksa posisi ulang saat halaman
     kembali terlihat (visibilitychange / pageshow) dan berkala selama
     halaman terbuka (bawaan tiap 5 menit), agar lokasi — dan jadwal sholat —
     berpindah sendiri mengikuti perangkat. Setiap pemeriksaan memakai
     deteksiLokasi() apa adanya: kota hanya berganti bila tangkapan lolos
     gerbang akurasi 1 km DAN kota/labelnya memang berbeda dari yang berlaku;
     tangkapan kasar dan kegagalan apa pun diabaikan diam-diam (halaman tidak
     pernah diganggu). Pemeriksaan digabung (maks. satu pada satu waktu) dan
     diberi jeda minimum 60 detik agar perpindahan tab yang cepat tidak
     memicu deteksi beruntun. onBerubah(kotaBaru) dipanggil hanya saat kota
     yang diterapkan benar-benar berubah. Mengembalikan fungsi berhenti. */
  function pantauLokasi(onBerubah, opsi) {
    const intervalMs = (opsi && opsi.intervalMs) || 5 * 60 * 1000;
    const jedaMinMs = (opsi && opsi.jedaMinMs) || 60 * 1000;
    let berhenti = false, sedang = false, cekTerakhir = Date.now();
    async function periksa() {
      if (berhenti || sedang) return;
      const kini = Date.now();
      if (kini - cekTerakhir < jedaMinMs) return;
      cekTerakhir = kini;
      sedang = true;
      try {
        const sebelum = getKota();
        const hasil = await deteksiLokasi();
        if (berhenti) return;
        if (hasil && hasil.diterapkan && (hasil.id !== sebelum.id || labelKota(hasil) !== labelKota(sebelum))) {
          if (typeof onBerubah === 'function') onBerubah(hasil);
        }
      } catch (e) { /* pemeriksaan berkala tidak pernah mengganggu halaman */ }
      finally { sedang = false; }
    }
    const padaTampak = () => { if (typeof document === 'undefined' || !document.hidden) periksa(); };
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', padaTampak);
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pageshow', padaTampak);
    const timer = setInterval(periksa, intervalMs);
    return function hentikanPantau() {
      berhenti = true;
      clearInterval(timer);
      if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', padaTampak);
      if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('pageshow', padaTampak);
    };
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
  /* Tanggal Hijriah yang berlaku pada suatu saat (aturan Beranda, 6 Des 2026):
     hari Hijriah berganti saat Maghrib, bukan tengah malam. Bila waktu lokal
     'sekarang' sudah melewati waktu Maghrib pada jadwal yang diberikan,
     tanggal Hijriah dihitung dari tanggal Masehi HARI BERIKUTNYA; sebelum
     Maghrib (atau bila jadwal/Maghrib tidak tersedia) dari tanggal Masehi
     hari ini. Konversinya tetap hijriHari() di atas (basis NU + penyesuaian
     pengguna), tanpa mekanisme baru. */
  async function hijriSaat(jadwal, sekarang) {
    const kini = sekarang ? new Date(sekarang) : new Date();
    let acuan = kini;
    const mg = jadwal && jadwal.maghrib;
    if (mg) {
      const [j, m] = String(mg).split(':').map(Number);
      if (isFinite(j) && isFinite(m)) {
        const waktuMaghrib = new Date(kini); waktuMaghrib.setHours(j, m, 0, 0);
        if (kini > waktuMaghrib) { acuan = new Date(kini); acuan.setDate(acuan.getDate() + 1); }
      }
    }
    return hijriHari(acuan);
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

  window.ShJadwal = { WAKTU, KOTA_DEFAULT, HIJRI_BASIS, getKota, setKota, labelKota, judulKota, cariKota, deteksiLokasi, pantauLokasi, koordinat, jadwalHari, hijriHari, hijriSaat, berikutnya, formatSisa, kunciTanggal, pad };
})();
