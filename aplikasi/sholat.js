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
  /* Tanggal Hijriah kini berjangkar pada ketetapan NU (sistem jangkar,
     9 Des 2026): JANGKAR_NU memuat tanggal Masehi 1 <bulan> Hijriah versi
     NU/LF PBNU, dan tanggal Hijriah dihitung aritmetik dari jangkar
     terdekat. Cara lama (konversi MyQuran/Kemenag + geseran basis) tidak
     bisa mengikuti rukyat NU — mis. Jumadal Akhirah 1448 istikmal 30 hari
     versi NU, sedangkan tabel Kemenag hanya 29 hari sehingga tanggal
     "30 Jumadal Akhirah" tidak ada di sana. Di luar jangkauan jangkar,
     konversi MyQuran dipakai sebagai cadangan. Tambah SATU baris jangkar
     tiap awal bulan baru begitu ikhbar NU keluar (tugas jaga akhir bulan).
     HIJRI_BASIS dipertahankan = 0 hanya demi kompatibilitas ekspor. */
  const HIJRI_BASIS = 0;
  const JANGKAR_NU = [
    /* [tanggal Masehi 'YYYY-MM-DD' = 1 bulan Hijriah, tahun H, bulan H] */
    ['2026-11-11', 1448, 6],  /* 1 Jumadal Akhirah 1448 — NU (istikmal, 30 hari, berakhir 10 Des 2026) */
    ['2026-12-11', 1448, 7]   /* 1 Rajab 1448 — ketetapan rukyat NU (Jumat 11 Des 2026) */
  ];
  const NAMA_BULAN_H = ['Muharram', 'Safar', 'Rabiul Awal', 'Rabiul Akhir', 'Jumadil Awal', 'Jumadil Akhir', 'Rajab', "Sya'ban", 'Ramadhan', 'Syawal', "Dzulqa'dah", 'Dzulhijjah'];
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
    /* Nama wilayah dari reverse-geocode. Utama Nominatim; bila gagal/kosong
       cadangan BigDataCloud (gratis tanpa kunci) — agar koreksi otomatis
       tidak berhenti hanya karena satu layanan diam. Keduanya teruji untuk
       koordinat Ganjaran (-8,13861; 112,62222): Kabupaten Malang. */
    let wilayah = '', tempat = '', kecamatan = '';
    try {
      /* Dua zoom seperti mesin native: zoom 14 memberi desa + kabupaten,
         zoom 12 memberi kecamatan. Di Ganjaran zoom 14 hanya memuat
         village=Ganjaran + county=Kabupaten Malang (tanpa kecamatan),
         sedangkan municipality=Gondanglegi baru muncul di zoom 12.
         Format lama "desa, Kab. X" dari satu zoom inilah yang terus
         menimpa label native "Ganjaran, Gondanglegi" di Beranda. */
      const ambilAlamat = async zoom => {
        const r = await fetch('https://nominatim.openstreetmap.org/reverse?lat=' + lat + '&lon=' + lon + '&format=jsonv2&accept-language=id&zoom=' + zoom);
        return r.ok ? (((await r.json()) || {}).address || {}) : {};
      };
      const [a14, a12] = await Promise.all([
        ambilAlamat(14).catch(() => ({})),
        ambilAlamat(12).catch(() => ({}))
      ]);
      wilayah = a14.county || a12.county || a14.city || a12.city || a14.state_district || '';
      tempat = a14.village || a14.suburb || a14.town || a14.hamlet || a12.village || a12.suburb || '';
      kecamatan = a12.municipality || a12.city_district || a12.town || a14.municipality || a14.city_district || '';
      if (kecamatan && tempat && kecamatan.toLowerCase() === tempat.toLowerCase()) kecamatan = '';
    } catch (e) {}
    if (!wilayah) {
      try {
        const r2 = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=id');
        if (r2.ok) {
          const d = await r2.json();
          const adm = ((d.localityInfo || {}).administrative || [])
            .filter(x => x.adminLevel === 5 || /kabupaten|kota/i.test(x.description || ''));
          if (adm.length) {
            const kab = /kabupaten/i.test(adm[0].description || '');
            wilayah = (kab ? 'Kabupaten ' : 'Kota ') + adm[0].name;
          }
          tempat = tempat || d.locality || d.city || '';
        }
      } catch (e) {}
    }
    const bersih = wilayah.replace(/^(Kabupaten|Kota)\s+/i, '').trim();
    if (!bersih) throw new Error('Wilayah Anda tidak dikenali');
    const hasil = await cariKota(bersih);
    if (!hasil || !hasil.length) throw new Error('Jadwal untuk wilayah ' + bersih + ' belum tersedia');
    const mauKota = /^Kota\s/i.test(wilayah);
    /* Pencocokan PERSIS nama wilayah (19 Des 2026): pencarian MyQuran
       bersifat mengandung — "Malang" ikut menangkap "KAB. PEMALANG" dan
       hasil pertamanya Pemalang, sehingga label terbaca Kab. Pemalang
       padahal koordinat di Malang. Nama sesudah awalan KAB./KOTA harus
       sama persis dengan nama wilayah dari Nominatim. */
    const namaSaja = k => (k.lokasi || '').toUpperCase().replace(/^(KAB\.|KOTA)\s+/, '').trim();
    const cocokPersis = hasil.filter(k => namaSaja(k) === bersih.toUpperCase());
    const cocokJenis = cocokPersis.filter(k => mauKota ? /^KOTA/i.test(k.lokasi || '') : /^KAB/i.test(k.lokasi || ''));
    const pilih = cocokJenis[0] || cocokPersis[0];
    if (!pilih) throw new Error('Jadwal untuk wilayah ' + bersih + ' belum tersedia');
    const label = (tempat && kecamatan)
      ? tempat + ', ' + kecamatan
      : (tempat ? tempat + ', ' + judulKota(pilih.lokasi) : judulKota(pilih.lokasi));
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
    let berhenti = false, sedang = false, cekTerakhir = 0;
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
    /* Periksa sekali segera sesudah halaman dibuka agar kota tersimpan yang
       keliru (mis. label Pemalang untuk koordinat Malang) langsung terkoreksi
       tanpa menunggu jeda/interval pertama. */
    setTimeout(periksa, 1500);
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
  /* Penyesuaian pengguna dari Pengaturan (localStorage
     'hisa_hijriah_sesuai', rentang -3..+3 hari; kosong/0 = "Otomatis"
     mengikuti ketetapan NU). Tanggal Masehi digeser sebanyak itu sebelum
     dihitung, sehingga tanggal Hijriah yang tampil ikut bergeser. */
  function geserHijriah() {
    let pakai = 0;
    try { pakai = parseInt(localStorage.getItem('hisa_hijriah_sesuai') || '0', 10) || 0; } catch (e) {}
    if (pakai > 3) pakai = 3;
    if (pakai < -3) pakai = -3;
    return pakai;
  }
  /* Hitung tanggal Hijriah dari JANGKAR_NU: ambil jangkar terakhir yang
     tanggalnya <= t, tanggal Hijriah = 1 + selisih hari. Mengembalikan
     null bila t di luar jangkauan jangkar (sebelum jangkar pertama, atau
     >29 hari sesudah jangkar terakhir tanpa jangkar bulan berikutnya) —
     pemanggil lalu memakai konversi MyQuran sebagai cadangan. */
  function hijriDariJangkar(t) {
    const tgl = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    let pakai = null;
    for (const j of JANGKAR_NU) {
      const [y, m, d] = j[0].split('-').map(Number);
      const jd = new Date(y, m - 1, d);
      if (jd <= tgl) pakai = { jd, y: j[1], m: j[2] }; else break;
    }
    if (!pakai) return null;
    const selisih = Math.round((tgl - pakai.jd) / 86400000);
    if (selisih < 0 || selisih > 29) return null;
    const hD = selisih + 1, hM = pakai.m, hY = pakai.y;
    return {
      teks: hD + ' ' + (NAMA_BULAN_H[hM - 1] || '') + ' ' + hY + ' H',
      num: [tgl.getDay() + 1, tgl.getDate(), tgl.getMonth() + 1, tgl.getFullYear(), hD, hM, hY]
    };
  }
  async function hijriHari(tanggal) {
    let t = new Date(tanggal);
    const g = geserHijriah();
    if (g) t.setDate(t.getDate() + g);
    const dariJangkar = hijriDariJangkar(t);
    if (dariJangkar) return dariJangkar;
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
