/* Jadwal sholat bersama untuk halaman aplikasi HISANIYAH.
   Metode utama (28 Des 2026, perintah tuan besar): hitung dari koordinat
   lokasi pengguna, kriteria Subuh -20 derajat, Isya -18 derajat, Ashar
   Syafi'i, Dzuhur istiwa +1 menit, Imsak Subuh -10 menit, Dhuha ketinggian
   matahari 4,5 derajat, Terbit/Maghrib -0,833 derajat dikoreksi ketinggian
   tempat, TANPA ihtiyat, hasil dibulatkan ke atas ke menit berikutnya
   (teruji Ganjaran 28 Des 2026 persis NU Online: Imsak 03.37, Subuh 03.47,
   Terbit 05.10, Dhuha 05.37, Dzuhur 11.32, Ashar 14.59, Maghrib 17.52,
   Isya 19.06). Bila koordinat belum tersedia, cadangan jadwal
   kabupaten/kota Kemenag lewat MyQuran API — https://api.myquran.com/v2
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
  /* Akurasi label desa/kecamatan (paket 1.5, diperketat 26 Des 2026,
     sama dengan mesin native): kota jadwal cukup akurasi 1 km, label
     desa hanya berubah dari fix median <= 100 m yang sebarannya rapat,
     dengan kecamatan dari bukti administratif dua sumber (Nominatim vs
     BigDataCloud — town/locality nama kota terdekat tidak pernah jadi
     kecamatan), lolos histeresis jangkar 750 m atau konfirmasi dua
     deteksi berurutan yang sama. Kasus: label melompat "Bulupitu,
     Kepanjen" dan "Ganjaran, Kepanjen" padahal pengguna di Ganjaran,
     Gondanglegi. */
  const GERBANG_KOTA_M = 1000;
  const GERBANG_LABEL_M = 100;
  const PRESISI_KOREKSI_M = 50;
  const HISTERESIS_LABEL_M = 750;
  const SEBARAN_LABEL_M = 300;
  const UMUR_KONFIRMASI_LABEL_MS = 7 * 24 * 60 * 60 * 1000;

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
    /* Jangkar koordinat label (labelLat/labelLng) untuk histeresis gerak:
       disimpan bila pemanggil memberikannya; dipertahankan bila label
       yang disimpan sama persis dengan label lama (mis. sinkronisasi
       label native dari alarm.js); dibuang bila label berganti tanpa
       jangkar baru atau label dihapus (pilihan manual). */
    if (typeof k.labelLat === 'number' && typeof k.labelLng === 'number') {
      simpan.labelLat = k.labelLat;
      simpan.labelLng = k.labelLng;
    } else if (k.label) {
      const lama = bacaKotaTersimpan();
      if (lama && lama.label === k.label
          && typeof lama.labelLat === 'number' && typeof lama.labelLng === 'number') {
        simpan.labelLat = lama.labelLat;
        simpan.labelLng = lama.labelLng;
      }
    }
    /* Kandidat label menunggu konfirmasi deteksi berikutnya: disimpan
       eksplisit oleh keputusan label; panggilan lain (manual/sinkron)
       mempertahankannya hanya bila label tidak berganti. */
    if ('labelPending' in k) {
      if (k.labelPending) {
        simpan.labelPending = k.labelPending;
        simpan.labelPendingLat = k.labelPendingLat;
        simpan.labelPendingLng = k.labelPendingLng;
        simpan.labelPendingWaktu = k.labelPendingWaktu;
      }
    } else if (k.label) {
      const lama = bacaKotaTersimpan();
      if (lama && lama.label === k.label && lama.labelPending) {
        simpan.labelPending = lama.labelPending;
        simpan.labelPendingLat = lama.labelPendingLat;
        simpan.labelPendingLng = lama.labelPendingLng;
        simpan.labelPendingWaktu = lama.labelPendingWaktu;
      }
    }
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
  /* ---------- Aturan label desa/kecamatan (paket 1.5) ---------- */
  function bersihNama(nama) {
    if (!nama) return '';
    const n = String(nama).trim().replace(/\s+/g, ' ')
      .replace(/^(Kabupaten|Kotamadya|Kota|Kab\.|Kab|Kecamatan|Kec\.|Kec|Desa|Kelurahan|Kel\.)\s+/i, '')
      .trim();
    return n;
  }
  function kunciNama(nama) {
    return bersihNama(nama).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  }
  function namaSama(a, b) {
    if (!a || !b) return !a && !b;
    return kunciNama(a) === kunciNama(b);
  }
  /* Urai label "Desa, Kecamatan" / "Desa, Kab. X" -> [desa, kecamatan];
     label generik kota tanpa koma -> ['', ''] (belum bermakna). */
  function uraiLabel(label) {
    if (!label) return ['', ''];
    const bagian = String(label).split(',');
    if (bagian.length < 2) return ['', ''];
    const kedua = bagian.slice(1).join(',').trim();
    if (/^kec\./i.test(bagian[0].trim())) return ['', bersihNama(bagian[0])];
    const desa = bersihNama(bagian[0]);
    if (/^(kab\.|kota\s|kabupaten\s)/i.test(kedua)) return [desa, ''];
    return [desa, bersihNama(kedua)];
  }
  function jarakMeter(lat1, lng1, lat2, lng2) {
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(lat1 * rad) * Math.cos(lat2 * rad)
      * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function medianNilai(nilai) {
    const urut = [...nilai].sort((a, b) => a - b);
    const tengah = Math.floor(urut.length / 2);
    return urut.length % 2 ? urut[tengah] : (urut[tengah - 1] + urut[tengah]) / 2;
  }
  /* Ambil beberapa fix lalu titik tengahnya (median lat/lng/akurasi),
     sama seperti mesin native: target 3 fix, tambahan maks ~7 detik
     sesudah fix pertama, berhenti lebih awal bila dua fix berurutan
     sudah sangat presisi dan berdekatan. Fix pertama yang lebih kasar
     dari gerbang kota langsung dikembalikan (jalur 'kasar' lama, tanpa
     panggilan tambahan). */
  async function ambilPosisiMedian() {
    const normal = p => {
      const c = (p && p.coords) || {};
      return {
        lat: c.latitude, lon: c.longitude,
        akurasi: (typeof c.accuracy === 'number' && isFinite(c.accuracy)) ? c.accuracy : 999999
      };
    };
    const fixes = [normal(await ambilPosisi({ enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }))];
    if (fixes[0].akurasi <= GERBANG_KOTA_M) {
      const batas = Date.now() + 7000;
      while (fixes.length < 3 && Date.now() < batas) {
        try {
          fixes.push(normal(await ambilPosisi({
            enableHighAccuracy: true,
            timeout: Math.max(1000, batas - Date.now()),
            maximumAge: 0
          })));
        } catch (e) { break; }
        const a = fixes[fixes.length - 2], b = fixes[fixes.length - 1];
        if (a.akurasi <= PRESISI_KOREKSI_M && b.akurasi <= PRESISI_KOREKSI_M
            && jarakMeter(a.lat, a.lon, b.lat, b.lon) < 25) break;
      }
    }
    const poolKota = fixes.filter(f => f.akurasi <= GERBANG_KOTA_M);
    const pool = poolKota.length ? poolKota : fixes;
    let sebaran = 0;
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        sebaran = Math.max(sebaran,
          jarakMeter(pool[i].lat, pool[i].lon, pool[j].lat, pool[j].lon));
      }
    }
    return {
      lat: medianNilai(pool.map(f => f.lat)),
      lon: medianNilai(pool.map(f => f.lon)),
      akurasi: medianNilai(pool.map(f => f.akurasi)),
      jumlahFix: pool.length,
      sebaran
    };
  }
  /* Normalisasi kabupaten/kota untuk kota jadwal: DKI Jakarta (Jakarta
     Pusat/Selatan/dst. dan "Daerah Khusus Ibukota Jakarta") adalah satu
     kota jadwal MyQuran "KOTA JAKARTA" — pencarian "Jakarta Pusat" kosong
     (teruji 22 Des 2026). Jenis Kab/Kota diambil dari field sumbernya
     (county=KAB, city=KOTA), bukan dari awalan nama: "Jayapura" dari
     field city adalah KOTA Jayapura, bukan Kab. Jayapura. */
  function normalWilayah(nama, jenis) {
    const bersih = bersihNama(nama);
    if (!bersih) return { nama: '', jenis: jenis || '' };
    if (/^(daerah khusus ibukota jakarta|dki jakarta|jakarta( pusat| selatan| utara| barat| timur)?|kepulauan seribu)$/i.test(bersih)) {
      return { nama: 'Jakarta', jenis: 'KOTA' };
    }
    return { nama: bersih, jenis: jenis || (/^kota\s/i.test(String(nama)) ? 'KOTA' : (/^(kabupaten|kab\.)\s/i.test(String(nama)) ? 'KAB' : '')) };
  }
  /* Label turun tingkat: hanya field yang pasti (disepakati dua sumber,
     atau satu-satunya sumber tanpa konflik) yang ditampilkan; selebihnya
     kabupaten/kota jadwal. Lebih baik kurang rinci tapi benar. */
  function labelTurunTingkat(status, lokasiKota) {
    if (status && status.kecPasti) return 'Kec. ' + status.kecPasti + ', ' + judulKota(lokasiKota);
    if (status && status.desaPasti) return status.desaPasti + ', ' + judulKota(lokasiKota);
    return judulKota(lokasiKota);
  }
  /* Label kandidat dari bukti administratif: "Desa, Kecamatan" hanya
     bila desa kuat + kecamatan administratif dan tidak konflik;
     selebihnya turun tingkat ke field pasti. */
  function buatLabelKandidat(status, lokasiKota) {
    if (!status || status.konflik) return labelTurunTingkat(status, lokasiKota);
    if (status.desaTampil && status.kecTampil && status.desaKuat
        && !namaSama(status.desaTampil, status.kecTampil)) {
      return status.desaTampil + ', ' + status.kecTampil;
    }
    if (status.desaTampil) return status.desaTampil + ', ' + judulKota(lokasiKota);
    if (status.kecTampil) return 'Kec. ' + status.kecTampil + ', ' + judulKota(lokasiKota);
    return judulKota(lokasiKota);
  }
  /* Keputusan label, cermin putuskanLabel() mesin native (diperketat
     26 Des 2026): kandidat berbeda hanya menggantikan label lama bila
     akurasi efektif <= 100 m, bukti administratif dua sumber tidak
     berbeda, dan sudah bergerak > 750 m dari jangkar / kabupaten
     berganti / kandidat yang sama terkonfirmasi dua deteksi berurutan.
     Desa sama tetapi kecamatan berubah di dalam histeresis hanya boleh
     terkonfirmasi bila kecamatan administratif kedua sumber sepakat.
     Jangkar label yang sama tidak digeser tiap tangkapan (drift kecil
     berurutan tidak menyeret jangkar melewati batas desa).
     Mengembalikan { label, labelLat, labelLng, labelPending, ... } —
     labelPending null berarti tidak ada kandidat menunggu. */
  function putuskanLabel(lamaTersimpan, koordinatLama, status,
                         lokasiKota, lat, lon, akurasi, kotaBerubah) {
    const labelLama = (lamaTersimpan && lamaTersimpan.label) || '';
    const [desaLama, kecLama] = uraiLabel(labelLama);
    const bermakna = !!(desaLama || kecLama);
    const jangkarLama = (lamaTersimpan
        && typeof lamaTersimpan.labelLat === 'number'
        && typeof lamaTersimpan.labelLng === 'number')
      ? { lat: lamaTersimpan.labelLat, lng: lamaTersimpan.labelLng }
      : (koordinatLama ? { lat: koordinatLama.lat, lng: koordinatLama.lng } : null);
    const jarakJangkar = jangkarLama
      ? jarakMeter(jangkarLama.lat, jangkarLama.lng, lat, lon) : Infinity;
    const kandidatLabel = buatLabelKandidat(status, lokasiKota);
    const kandidatKuat = !!(status && !status.konflik
      && (status.desaTampil || status.kecTampil));
    const samaLabel = kandidatLabel.toLowerCase() === labelLama.toLowerCase()
      || (bermakna && status && namaSama(desaLama, status.desaTampil || '')
          && namaSama(kecLama, status.kecTampil || ''));
    const pertahankan = () => {
      const hasil = { label: labelLama, labelPending: null };
      if (jangkarLama) { hasil.labelLat = jangkarLama.lat; hasil.labelLng = jangkarLama.lng; }
      return hasil;
    };
    const terima = label => ({
      label, labelLat: lat, labelLng: lon, labelPending: null
    });

    /* Dekat perbatasan desa (jarak ke batas < akurasi GPS, terbukti dari
       query buffer poligon resmi BIG memuat >1 desa, 26 Des 2026):
       jangan ganti desa sebelumnya — titik sebenarnya bisa berada di
       desa sebelah dalam radius kesalahan GPS. Tanpa label lama yang
       bermakna / kabupaten berganti: turun tingkat, tidak menebak. */
    if (status && status.dekatBatas && !samaLabel) {
      if (bermakna && !kotaBerubah) return pertahankan();
      return terima(labelTurunTingkat(status, lokasiKota));
    }
    /* Poligon resmi BIG + fix sangat presisi + tidak dekat perbatasan:
       koreksi label salah (Sumberurip) diterima langsung, tidak
       menunggu konfirmasi dua deteksi seperti bukti OSM. */
    if (status && status.bigResmi && kandidatKuat && akurasi <= PRESISI_KOREKSI_M) {
      return terima(kandidatLabel);
    }
    if (samaLabel && kandidatKuat && akurasi <= GERBANG_LABEL_M) {
      const hasil = pertahankan();
      if (!jangkarLama || jarakJangkar > HISTERESIS_LABEL_M) {
        hasil.labelLat = lat; hasil.labelLng = lon;
      }
      return hasil;
    }
    if (!kandidatKuat || akurasi > GERBANG_LABEL_M) {
      if (bermakna && !kotaBerubah && jarakJangkar <= HISTERESIS_LABEL_M) {
        return pertahankan();
      }
      return terima(labelTurunTingkat(status, lokasiKota));
    }
    if (!bermakna || kotaBerubah || jarakJangkar > HISTERESIS_LABEL_M) {
      return terima(kandidatLabel);
    }
    const desaSama = !!desaLama && namaSama(desaLama, status.desaTampil || '');
    const melengkapi = desaSama && !kecLama && !!status.kecTampil;
    const bolehKonfirmasi = status.sepakatKuat || !desaSama || melengkapi
      || namaSama(kecLama, status.kecTampil || '');
    if (!bolehKonfirmasi) return pertahankan();
    const pending = lamaTersimpan || {};
    const pendingCocok = pending.labelPending === kandidatLabel
      && typeof pending.labelPendingLat === 'number'
      && typeof pending.labelPendingLng === 'number'
      && Date.now() - (pending.labelPendingWaktu || 0) <= UMUR_KONFIRMASI_LABEL_MS
      && jarakMeter(pending.labelPendingLat, pending.labelPendingLng, lat, lon)
        <= HISTERESIS_LABEL_M;
    if (pendingCocok) return terima(kandidatLabel);
    const hasil = pertahankan();
    hasil.labelPending = kandidatLabel;
    hasil.labelPendingLat = lat;
    hasil.labelPendingLng = lon;
    hasil.labelPendingWaktu = Date.now();
    return hasil;
  }
  /* Deteksi lokasi perangkat -> kabupaten/kota terdekat -> jadwal Kemenag (MyQuran).
     Nama wilayah dari OpenStreetMap Nominatim (tanpa kunci API) dibandingkan
     dengan BigDataCloud (tanpa kunci) sebagai sumber kedua desa+kecamatan;
     label tampilan memakai nama desa+kecamatan setempat + nama kabupaten/kota
     versi Kemenag. Koordinat median yang diterapkan selalu disimpan (lihat
     koordinat()) agar fitur lain (kiblat, jarak makam) bisa memakainya walau
     pencocokan kota gagal.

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
     LABEL desa/kecamatan lebih ketat lagi (paket 1.5, lihat putuskanLabel):
     fix kasar (100–1000 m), dua sumber berbeda, atau gerak kecil dari
     jangkar mempertahankan label lama — kota jadwal tetap boleh jalan.
     Parameter paksa dipertahankan untuk kesesuaian pemanggil lama. */
  async function deteksiLokasi(paksa) {
    if (!('geolocation' in navigator) && !(typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation)) throw new Error('Perangkat tidak mendukung penentuan lokasi');
    const lamaTersimpan = bacaKotaTersimpan();
    const koordinatLama = koordinat();
    const pos = await ambilPosisiMedian();
    const akurasi = pos.akurasi;
    const lat = pos.lat, lon = pos.lon;
    if (akurasi > GERBANG_KOTA_M) {
      return { ...getKota(), akurasi, sumber: 'kasar', diterapkan: false, jumlahFix: pos.jumlahFix };
    }
    simpanKoordinat(lat, lon, akurasi);
    const sumber = akurasi <= GERBANG_LABEL_M ? 'gps' : 'jaringan';
    /* Akurasi efektif label: fix melompat-lompat (sebaran besar) tidak
       dipercaya untuk label walau akurasi terlapor kecil. */
    const akurasiLabel = (pos.sebaran > SEBARAN_LABEL_M)
      ? Math.max(akurasi, GERBANG_LABEL_M + 1) : akurasi;
    /* Nama wilayah dua sumber, selalu keduanya dipanggil sejajar:
       Nominatim dua zoom (14=desa+kabupaten, 12=kecamatan; di Ganjaran
       zoom 14 hanya village=Ganjaran + county=Kabupaten Malang tanpa
       kecamatan, municipality=Gondanglegi baru muncul di zoom 12) dan
       BigDataCloud sebagai pembanding desa+kecamatan — bukan lagi hanya
       cadangan bila Nominatim kosong. Keduanya teruji untuk koordinat
       Ganjaran (-8,13861; 112,62222): Kabupaten Malang. */
    const ambilAlamat = async zoom => {
      const r = await fetch('https://nominatim.openstreetmap.org/reverse?lat=' + lat + '&lon=' + lon + '&format=jsonv2&accept-language=id&zoom=' + zoom);
      return r.ok ? (((await r.json()) || {}).address || {}) : {};
    };
    const ambilBdc = async () => {
      const r = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=id');
      return r.ok ? ((await r.json()) || {}) : {};
    };
    /* SUMBER UTAMA label desa/kecamatan/kabupaten (26 Des 2026, kasus
       Sumberurip tampil Orooroombо): poligon batas desa resmi BIG
       (Badan Informasi Geospasial), point-in-polygon. Data OSM
       Nominatim batas desanya kasar/salah di pedesaan dan BigDataCloud
       sering kosong di level desa, sehingga label salah lolos tanpa
       bantahan. Nominatim+BigDataCloud kini cadangan bila BIG
       gagal/kosong. Query kedua: buffer sejauh akurasi GPS — bila
       memuat lebih dari satu desa, titik dekat perbatasan dan desa
       sebelumnya tidak diganti (lihat putuskanLabel). */
    const ambilBig = async () => {
      const dasar = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0/query';
      const umum = 'geometry=' + lon + ',' + lat
        + '&geometryType=esriGeometryPoint&inSR=4326'
        + '&spatialRel=esriSpatialRelIntersects&returnGeometry=false&f=json';
      const batasWaktu = janji => Promise.race([
        janji, new Promise((_, tolak) => setTimeout(() => tolak(new Error('BIG lambat')), 8000))
      ]);
      const radius = Math.max(10, Math.min(akurasiLabel, 1000));
      const [titik, buffer] = await Promise.all([
        batasWaktu(fetch(dasar + '?' + umum
          + '&outFields=WADMKD,WADMKC,WADMKK,KDPPUM,KDPKAB,KDCPUM,KDEPUM')
          .then(r => (r.ok ? r.json() : null))),
        batasWaktu(fetch(dasar + '?' + umum
          + '&distance=' + radius + '&units=esriSRUnit_Meter'
          + '&outFields=KDEPUM,KDCPUM&resultRecordCount=50')
          .then(r => (r.ok ? r.json() : null))).catch(() => null)
      ]);
      const fitur = titik && Array.isArray(titik.features) ? titik.features : [];
      if (!fitur.length) return null;
      const at = fitur[0].attributes || {};
      const namaResmi = v => String(v || '').trim().replace(/\s+/g, ' ');
      const desa = namaResmi(at.WADMKD), kec = namaResmi(at.WADMKC);
      if (!desa || !kec || !namaResmi(at.WADMKK)) return null;
      const kodeDesaBuffer = new Set(), kodeKecBuffer = new Set();
      ((buffer && buffer.features) || []).forEach(f => {
        const a = f.attributes || {};
        if (a.KDEPUM) kodeDesaBuffer.add(a.KDEPUM);
        if (a.KDCPUM) kodeKecBuffer.add(a.KDCPUM);
      });
      let wilBig;
      if (String(at.KDPPUM) === '31') {
        wilBig = { nama: 'Jakarta', jenis: 'KOTA' };
      } else if (/^kota\s/i.test(namaResmi(at.WADMKK))) {
        wilBig = { nama: namaResmi(at.WADMKK).replace(/^kota\s+/i, ''), jenis: 'KOTA' };
      } else {
        wilBig = { nama: namaResmi(at.WADMKK), jenis: 'KAB' };
      }
      return {
        desa, kec, wil: wilBig,
        dekatBatas: kodeDesaBuffer.size > 1,
        dekatBatasKec: kodeKecBuffer.size > 1
      };
    };
    const [a14, a12, dBdc, big] = await Promise.all([
      ambilAlamat(14).catch(() => ({})),
      ambilAlamat(12).catch(() => ({})),
      ambilBdc().catch(() => ({})),
      ambilBig().catch(() => null)
    ]);
    const nomWilayahMentah = a14.county || a12.county || a14.city || a12.city || a14.state_district || '';
    const nomJenis = (a14.county || a12.county) ? 'KAB' : ((a14.city || a12.city) ? 'KOTA' : '');
    /* Bukti desa/kecamatan HANYA tingkat administratif (diperketat
       26 Des 2026, cermin mesin native): desa dari village/suburb,
       kecamatan dari municipality/city_district/district. town dan
       hamlet adalah kota terdekat/dusun — tidak pernah jadi kecamatan
       dan tidak pernah dihitung sepakat (akar "Ganjaran, Kepanjen"
       dan "Segaran, Gondanglegi"). */
    const nom = {
      wilayah: nomWilayahMentah,
      jenis: nomJenis,
      desa: bersihNama(a14.village || a14.suburb || a12.village || a12.suburb || ''),
      desaLemah: bersihNama(a14.town || a14.hamlet || ''),
      kecamatan: bersihNama(a12.municipality || a12.city_district || a14.municipality || a14.city_district
        || a12.district || a14.district || '')
    };
    /* BigDataCloud: tingkat administratif 5=kabupaten/kota, 6=kecamatan,
       >=7=desa/kelurahan. Di banyak kabupaten (teruji Kab. Malang)
       kecamatan hanya ada di informative berdeskripsi eksplisit
       "kecamatan di Kabupaten ..." — itu bukti administratif.
       locality hanya bukti lemah (nama tempat terdekat), bukan
       kecamatan dan bukan kesepakatan. */
    const adm = ((dBdc.localityInfo || {}).administrative || []).filter(x => x && x.name);
    const kabAdm = adm.find(x => x.adminLevel === 5);
    const inf = ((dBdc.localityInfo || {}).informative || []).filter(x => x && x.name);
    const kecAdm = adm.find(x => x.adminLevel === 6)
      || adm.find(x => x.adminLevel > 5 && /kecamatan|district/i.test(x.description || ''))
      || inf.find(x => /^kecamatan\s/i.test(x.description || ''));
    const desaAdm = adm.find(x => typeof x.adminLevel === 'number' && x.adminLevel >= 7)
      || adm.find(x => /desa|kelurahan|village/i.test(x.description || ''));
    const bdc = {
      wilayah: kabAdm ? kabAdm.name : '',
      jenis: kabAdm ? (/kota|city/i.test(kabAdm.description || '') ? 'KOTA' : 'KAB') : '',
      desa: bersihNama(desaAdm ? desaAdm.name : ''),
      kecamatan: bersihNama(kecAdm ? kecAdm.name : ''),
      locality: bersihNama(dBdc.locality || '')
    };
    const nomWil = normalWilayah(nom.wilayah, nom.jenis);
    const bdcWil = normalWilayah(bdc.wilayah, bdc.jenis);
    /* Kecamatan yang sebenarnya nama kabupaten/kota sumber lain
       (city_district "Jakarta Selatan", kecamatan "Batu" di Kota Batu)
       bukan kecamatan tampil; keberadaannya tetap korroborasi
       administratif untuk desa. */
    const kecAdminAda = !!(nom.kecamatan || bdc.kecamatan);
    if (nom.kecamatan && (namaSama(nom.kecamatan, nomWil.nama)
        || namaSama(nom.kecamatan, bdcWil.nama)
        || namaSama(nom.kecamatan, bersihNama(bdc.wilayah))
        || namaSama(nom.kecamatan, nom.desa))) nom.kecamatan = '';
    if (bdc.kecamatan && (namaSama(bdc.kecamatan, bdcWil.nama)
        || namaSama(bdc.kecamatan, nomWil.nama))) bdc.kecamatan = '';
    if (bdc.desa && bdc.kecamatan && namaSama(bdc.desa, bdc.kecamatan)) bdc.desa = '';
    if (bdc.locality && (namaSama(bdc.locality, nomWil.nama)
        || namaSama(bdc.locality, bdcWil.nama))) bdc.locality = '';

    const konflikKec = !!(nom.kecamatan && bdc.kecamatan
      && !namaSama(nom.kecamatan, bdc.kecamatan));
    /* Locality BDC berbeda dari kecamatan administratif Nominatim
       (tanpa kecamatan administratif BDC): batas kecamatan ragu di
       titik ini -> turun tingkat, bukan menampilkan salah satu. */
    const konflikLocality = !!(nom.kecamatan && !bdc.kecamatan && bdc.locality
      && !namaSama(bdc.locality, nom.kecamatan)
      && !namaSama(bdc.locality, nom.desa));
    const konflikDesa = !!(nom.desa && bdc.desa && !namaSama(nom.desa, bdc.desa));
    const konflik = konflikKec || konflikLocality || konflikDesa;
    const kecKandidat = bdc.kecamatan || nom.kecamatan;
    let desaKandidat = nom.desa || bdc.desa;
    const desaKuat = !!desaKandidat;
    /* Desa lemah (town/hamlet) hanya tampil bila nama yang sama disebut
       kecamatan administratif/locality: kota kecamatan seperti
       Kepanjen/Turen/Lawang/Abepura tampil "X, Kab. Y", dusun seperti
       Sumbermanis tidak pernah tampil sebagai desa. */
    if (!desaKandidat && nom.desaLemah
        && (namaSama(nom.desaLemah, kecKandidat)
            || namaSama(nom.desaLemah, bdc.locality))) {
      desaKandidat = nom.desaLemah;
    }
    const desaTerkorroborasi = kecAdminAda
      || !!(nom.desa && bdc.desa && namaSama(nom.desa, bdc.desa))
      || !!(desaKandidat && namaSama(desaKandidat, bdc.locality))
      || !!(desaKuat && bdc.locality)
      || !desaKuat;
    /* Poligon resmi BIG mengalahkan bukti Nominatim/BigDataCloud:
       desa/kecamatan/kabupaten dari satu sumber resmi, bukan tebakan
       nama terdekat. Dekat perbatasan: desa (dan kecamatan bila buffer
       menyeberang kecamatan) tidak dinyatakan pasti. */
    const statusLabel = big ? {
      konflik: false,
      sepakatKuat: true,
      desaKuat: true,
      desaTampil: big.desa,
      kecTampil: big.kec,
      desaPasti: big.dekatBatas ? '' : big.desa,
      kecPasti: big.dekatBatasKec ? '' : big.kec,
      dekatBatas: big.dekatBatas,
      bigResmi: true
    } : {
      konflik,
      sepakatKuat: !!((nom.kecamatan && bdc.kecamatan
          && namaSama(nom.kecamatan, bdc.kecamatan))
        || (nom.desa && bdc.desa && namaSama(nom.desa, bdc.desa))),
      desaKuat,
      desaTampil: (!konflik && desaKandidat && desaTerkorroborasi) ? desaKandidat : '',
      kecTampil: konflik ? '' : kecKandidat,
      desaPasti: (!konflikDesa && desaKandidat && desaTerkorroborasi) ? desaKandidat : '',
      kecPasti: (konflikKec || konflikLocality) ? '' : kecKandidat
    };

    /* Kabupaten/kota dua sumber berbeda: jangan menebak jadwal — kota
       lama dipertahankan (diterapkan:false) bila ada; tanpa kota lama,
       Nominatim (county/city eksplisit) yang dipakai. */
    if (!big && nomWil.nama && bdcWil.nama && !namaSama(nomWil.nama, bdcWil.nama) && lamaTersimpan) {
      return { ...getKota(), akurasi, sumber: 'konflik-wilayah', diterapkan: false, jumlahFix: pos.jumlahFix };
    }
    const wil = big ? big.wil : (nomWil.nama ? nomWil : bdcWil);
    const wilayah = wil.nama;

    const bersih = wilayah;
    if (!bersih) throw new Error('Wilayah Anda tidak dikenali');
    const hasil = await cariKota(bersih);
    if (!hasil || !hasil.length) throw new Error('Jadwal untuk wilayah ' + bersih + ' belum tersedia');
    const mauKota = wil.jenis === 'KOTA';
    const mauKab = wil.jenis === 'KAB';
    /* Pencocokan PERSIS nama wilayah (19 Des 2026): pencarian MyQuran
       bersifat mengandung — "Malang" ikut menangkap "KAB. PEMALANG" dan
       hasil pertamanya Pemalang, sehingga label terbaca Kab. Pemalang
       padahal koordinat di Malang. Nama sesudah awalan KAB./KOTA harus
       sama persis dengan nama wilayah dari Nominatim. */
    const namaSaja = k => (k.lokasi || '').toUpperCase().replace(/^(KAB\.|KOTA)\s+/, '').trim();
    const cocokPersis = hasil.filter(k => namaSaja(k) === bersih.toUpperCase());
    const cocokJenis = cocokPersis.filter(k => mauKota ? /^KOTA/i.test(k.lokasi || '') : (mauKab ? /^KAB/i.test(k.lokasi || '') : false));
    /* Jenis tidak diketahui dan ada Kab+Kota bernama sama: jangan menebak
       (Jayapura) — pakai kota lama bila cocok, selain itu gagal dengan
       anggun dan kota lama tetap berlaku. */
    const pilih = cocokJenis[0]
      || (cocokPersis.length === 1 ? cocokPersis[0] : null)
      || (lamaTersimpan ? cocokPersis.find(k => String(k.id) === String(lamaTersimpan.id)) : null);
    if (!pilih) throw new Error('Jadwal untuk wilayah ' + bersih + ' belum tersedia');
    const keputusan = putuskanLabel(lamaTersimpan, koordinatLama, statusLabel,
      pilih.lokasi, lat, lon, akurasiLabel,
      !lamaTersimpan || String(pilih.id) !== String(lamaTersimpan.id));
    const kandidatKota = { id: pilih.id, lokasi: pilih.lokasi, label: keputusan.label, sumber };
    if (typeof keputusan.labelLat === 'number' && typeof keputusan.labelLng === 'number') {
      kandidatKota.labelLat = keputusan.labelLat;
      kandidatKota.labelLng = keputusan.labelLng;
    }
    kandidatKota.labelPending = keputusan.labelPending || null;
    if (keputusan.labelPending) {
      kandidatKota.labelPendingLat = keputusan.labelPendingLat;
      kandidatKota.labelPendingLng = keputusan.labelPendingLng;
      kandidatKota.labelPendingWaktu = keputusan.labelPendingWaktu;
    }
    return { ...setKota(kandidatKota), akurasi, sumber, diterapkan: true, jumlahFix: pos.jumlahFix };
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
  /* ---------- Hitung jadwal dari koordinat (metode NU, tanpa ihtiyat) ---------- */
  function manualDesaTanpaTitik(bersama) {
    if (!bersama || bersama.sumber !== 'manual') return false;
    if (bersama.tingkatManual) return bersama.tingkatManual === 'desa';
    /* Simpanan lama belum membawa tingkatManual. Label desa berbentuk
       "Desa, Kecamatan"; pilihan kecamatan diawali "Kec." dan pilihan
       kota umumnya tanpa koma. Hanya desa lama yang boleh memakai
       koordinat GPS tersimpan bila titik tengahnya dulu gagal diambil. */
    const nama = String(bersama.nama || '').trim();
    return !!nama && nama.indexOf(',') > 0 && !/^kec\./i.test(nama);
  }
  function lokasiKoordinat() {
    /* Lokasi bersama adalah sumber utama. Pilihan manual DESA yang
       titik tengahnya belum berhasil diambil tidak boleh memblokir
       koordinat GPS tersimpan; titik desa dicoba ambil ulang oleh
       pemilih-lokasi.js memakai kode kecamatan + nama desa. Pilihan
       manual tingkat kota/kecamatan yang memang berhenti di tingkat
       itu tetap jatuh ke cadangan kabupaten/kota, bukan GPS lama. */
    try {
      const bersama = JSON.parse(localStorage.getItem('hisa_lokasi_v1') || 'null');
      if (bersama && typeof bersama === 'object') {
        if (typeof bersama.lat === 'number' && isFinite(bersama.lat)
            && typeof bersama.lng === 'number' && isFinite(bersama.lng)) {
          return {
            lat: bersama.lat, lng: bersama.lng,
            ketinggian: (typeof bersama.ketinggian === 'number' && isFinite(bersama.ketinggian))
              ? bersama.ketinggian : null
          };
        }
        if (!manualDesaTanpaTitik(bersama)) return null;
      }
    } catch (e) {}
    const lama = koordinat();
    return lama ? { lat: lama.lat, lng: lama.lng, ketinggian: null } : null;
  }
  /* Ketinggian tempat untuk koreksi Terbit/Maghrib: simpanan lokasi
     bersama dipakai; bila belum ada, diambil sekali dari Open-Meteo
     (sumber yang sama dengan lokasi.js) dan disimpan kembali hanya bila
     koordinat belum berubah. Gagal/luring: 0 mdpl, jadwal tetap terhitung. */
  let janjiKetinggianJadwal = null;
  async function ketinggianUntuk(loc) {
    if (typeof loc.ketinggian === 'number') return loc.ketinggian;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
    if (!janjiKetinggianJadwal) {
      janjiKetinggianJadwal = (async () => {
        try {
          const url = 'https://api.open-meteo.com/v1/elevation?latitude='
            + encodeURIComponent(loc.lat) + '&longitude=' + encodeURIComponent(loc.lng);
          const r = await Promise.race([
            fetch(url),
            new Promise((_, tolak) => setTimeout(() => tolak(new Error('ketinggian lambat')), 2500))
          ]);
          if (!r.ok) return 0;
          const j = await r.json();
          const e = (j && Array.isArray(j.elevation)) ? j.elevation[0] : null;
          if (typeof e !== 'number' || !isFinite(e)) return 0;
          const nilai = Math.round(e);
          try {
            const bersama = JSON.parse(localStorage.getItem('hisa_lokasi_v1') || 'null');
            if (bersama && bersama.lat === loc.lat && bersama.lng === loc.lng) {
              bersama.ketinggian = nilai;
              localStorage.setItem('hisa_lokasi_v1', JSON.stringify(bersama));
            }
          } catch (err) {}
          return nilai;
        } catch (e) { return 0; }
      })();
      janjiKetinggianJadwal.then(() => { janjiKetinggianJadwal = null; });
    }
    return janjiKetinggianJadwal;
  }
  const rad = d => d * Math.PI / 180;
  const derajat = r => r * 180 / Math.PI;
  const putar360 = a => ((a % 360) + 360) % 360;
  function posisiMatahari(jd) {
    const d = jd - 2451545.0;
    const g = putar360(357.529 + 0.98560028 * d);
    const q = putar360(280.459 + 0.98564736 * d);
    const L = putar360(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)));
    const e = 23.439 - 0.00000036 * d;
    let ra = derajat(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15;
    ra = ((ra % 24) + 24) % 24;
    const deklinasi = derajat(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L))));
    let eqt = q / 15 - ra;
    if (eqt > 12) eqt -= 24;
    if (eqt < -12) eqt += 24;
    return { deklinasi, eqt };
  }
  function julianTanggal(tanggal) {
    let y = tanggal.getFullYear(), m = tanggal.getMonth() + 1;
    const d = tanggal.getDate();
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  /* Jadwal satu tanggal dari koordinat. Zona waktu mengikuti perangkat
     (sama seperti tampilan jadwal kabupaten selama ini). Semua waktu
     dibulatkan KE ATAS; Dzuhur istiwa +1 menit. Mengembalikan null bila
     matahari tidak mencapai sudut yang diminta (lintang ekstrem). */
  function hitungJadwalKoordinat(lat, lng, ketinggian, tanggal) {
    const jd = julianTanggal(tanggal) - lng / 360;
    const zona = -tanggal.getTimezoneOffset() / 60;
    const celup = 0.0347 * Math.sqrt(Math.max(0, ketinggian || 0));
    let jamMatahari = { imsak: 5, subuh: 5, terbit: 6, dhuha: 6, dzuhur: 12, ashar: 13, maghrib: 18, isya: 18 };
    for (let putaran = 0; putaran < 2; putaran++) {
      const hasil = {};
      for (const kunci of Object.keys(jamMatahari)) {
        const { deklinasi, eqt } = posisiMatahari(jd + jamMatahari[kunci] / 24);
        const istiwa = 12 - eqt;
        const waktuSudut = (alt, sesudah) => {
          const c = (Math.sin(rad(alt)) - Math.sin(rad(lat)) * Math.sin(rad(deklinasi)))
            / (Math.cos(rad(lat)) * Math.cos(rad(deklinasi)));
          if (c < -1 || c > 1) return NaN;
          const ha = derajat(Math.acos(c)) / 15;
          return istiwa + (sesudah ? ha : -ha);
        };
        if (kunci === 'imsak') hasil[kunci] = waktuSudut(-20, false) - 10 / 60;
        else if (kunci === 'subuh') hasil[kunci] = waktuSudut(-20, false);
        else if (kunci === 'terbit') hasil[kunci] = waktuSudut(-0.833 - celup, false);
        else if (kunci === 'dhuha') hasil[kunci] = waktuSudut(4.5, false);
        else if (kunci === 'dzuhur') hasil[kunci] = istiwa + 1 / 60;
        else if (kunci === 'ashar') {
          const alt = derajat(Math.atan(1 / (1 + Math.tan(rad(Math.abs(lat - deklinasi))))));
          hasil[kunci] = waktuSudut(alt, true);
        }
        else if (kunci === 'maghrib') hasil[kunci] = waktuSudut(-0.833 - celup, true);
        else if (kunci === 'isya') hasil[kunci] = waktuSudut(-18, true);
      }
      jamMatahari = hasil;
    }
    const jadwal = { tanggal: '', date: kunciTanggal(tanggal) };
    for (const kunci of Object.keys(jamMatahari)) {
      const lokal = jamMatahari[kunci] + zona - lng / 15;
      if (!isFinite(lokal)) return null;
      const menit = ((Math.ceil(lokal * 60 - 1e-9) % 1440) + 1440) % 1440;
      jadwal[kunci] = pad(Math.floor(menit / 60)) + ':' + pad(menit % 60);
    }
    return jadwal;
  }
  async function jadwalKoordinat(tanggal) {
    const loc = lokasiKoordinat();
    if (!loc) return null;
    const ketinggian = await ketinggianUntuk(loc);
    const jadwal = hitungJadwalKoordinat(loc.lat, loc.lng, ketinggian, tanggal);
    if (!jadwal) return null;
    return { jadwal, lokasi: getKota().lokasi, dariCache: false, sumberJadwal: 'koordinat' };
  }

  /* Jadwal satu hari: koordinat pengguna lebih dulu (metode NU tanpa
     ihtiyat); tanpa koordinat, cadangan kabupaten/kota Kemenag/MyQuran.
     Simpanan cadangan yang masih segar (<= 30 menit) dipakai langsung;
     simpanan lebih tua disegarkan, dan menjadi cadangan terakhir bila
     jaringan/API gagal. */
  const JADWAL_SEGAR_MS = 30 * 60 * 1000;
  async function jadwalHari(idKota, tanggal) {
    const dariKoordinat = await jadwalKoordinat(tanggal);
    if (dariKoordinat) return dariKoordinat;
    const kunci = idKota + '|' + kunciTanggal(tanggal);
    const cache = bacaCache();
    const segar = cache[kunci];
    if (segar && segar.jadwal && segar.jadwal.imsak && segar.jadwal.subuh
        && typeof segar.ts === 'number' && Date.now() - segar.ts <= JADWAL_SEGAR_MS) {
      return { jadwal: segar.jadwal, lokasi: segar.lokasi, dariCache: false, sumberJadwal: 'kabupaten' };
    }
    try {
      const d = tanggal;
      const data = await ambilJSON(API + '/sholat/jadwal/' + idKota + '/' + d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()));
      cache[kunci] = { ts: Date.now(), jadwal: data.jadwal, lokasi: data.lokasi };
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) {}
      return { jadwal: data.jadwal, lokasi: data.lokasi, dariCache: false, sumberJadwal: 'kabupaten' };
    } catch (e) {
      if (cache[kunci]) return { jadwal: cache[kunci].jadwal, lokasi: cache[kunci].lokasi, dariCache: true, sumberJadwal: 'kabupaten' };
      throw e;
    }
  }
  /* Jadwal sebulan penuh (untuk tabel bulanan + PDF): mesin yang sama
     persis dengan jadwalHari — koordinat bila ada, selain itu bulanan
     kabupaten/kota MyQuran. Mengembalikan larik objek hari berkunci
     imsak..isya + date, urut tanggal. */
  async function jadwalBulan(idKota, tahun, bulan) {
    const loc = lokasiKoordinat();
    if (loc) {
      const ketinggian = await ketinggianUntuk(loc);
      const jumlahHari = new Date(tahun, bulan, 0).getDate();
      const hasil = [];
      for (let d = 1; d <= jumlahHari; d++) {
        const jadwal = hitungJadwalKoordinat(loc.lat, loc.lng, ketinggian, new Date(tahun, bulan - 1, d));
        if (!jadwal) break;
        hasil.push(jadwal);
      }
      if (hasil.length === jumlahHari) return hasil;
    }
    const data = await ambilJSON(API + '/sholat/jadwal/' + idKota + '/' + tahun + '/' + pad(bulan));
    if (!data || !Array.isArray(data.jadwal)) throw new Error('data bulanan tidak tersedia');
    return data.jadwal;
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

  window.ShJadwal = { WAKTU, KOTA_DEFAULT, HIJRI_BASIS, getKota, setKota, labelKota, judulKota, cariKota, deteksiLokasi, pantauLokasi, koordinat, jadwalHari, jadwalBulan, hitungJadwalKoordinat, hijriHari, hijriSaat, berikutnya, formatSisa, kunciTanggal, pad };
})();
