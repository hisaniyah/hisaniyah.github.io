/* Lokasi SATU SUMBER untuk aplikasi HISANIYAH — window.HisaLokasi.
   Kunci bersama localStorage 'hisa_lokasi_v1':
   { lat, lng, nama, ketinggian, akurasi, sumber: 'gps'|'manual'|'kota', waktu }
   lat/lng boleh null (mis. lokasi manual dari daftar kota MyQuran yang tidak
   menyediakan koordinat — koordinat TIDAK PERNAH dikarang; GPS mengisinya
   saat tersedia).
   Sumber pemakai:
   - Jadwal Shalat tetap memakai kota Kemenag dari sholat.js (window.ShJadwal);
     modul ini menyelaraskan kota itu setiap lokasi bersama berubah.
   - Kiblat, Ziarah, dan tampilan Pengaturan memakai modul ini sebagai sumber
     koordinat / nama / ketinggian.
   Ketinggian diambil dari Open-Meteo Elevation API (tanpa kunci) saat lokasi
   berubah dan perangkat daring; kegagalan ditangani dengan anggun. */
(function () {
  'use strict';
  var KEY = 'hisa_lokasi_v1';
  var KOORD_LAMA_KEY = 'hisa_aplikasi_koordinat'; /* kunci ShJadwal.koordinat() */
  function bacaMentah() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && typeof o === 'object') return o;
    } catch (e) {}
    return null;
  }
  function angka(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
  /* ---------- Migrasi dari data lama ShJadwal ---------- */
  function migrasi() {
    var koord = null, kota = null;
    try {
      if (window.ShJadwal) {
        if (typeof ShJadwal.koordinat === 'function') koord = ShJadwal.koordinat();
        if (typeof ShJadwal.getKota === 'function') kota = ShJadwal.getKota();
      }
    } catch (e) {}
    if (!koord) {
      try {
        var lama = JSON.parse(localStorage.getItem(KOORD_LAMA_KEY) || 'null');
        if (lama && typeof lama.lat === 'number' && typeof lama.lng === 'number') koord = lama;
      } catch (e) {}
    }
    if (!koord && !kota) return null;
    var o = {
      lat: koord ? angka(koord.lat) : null,
      lng: koord ? angka(koord.lng) : null,
      nama: kota ? (kota.label || kota.lokasi || null) : null,
      ketinggian: null,
      akurasi: koord ? angka(koord.akurasi) : null,
      /* Sumber 'gps' di sini hanya berarti "koordinat berasal dari perangkat",
         bukan klaim soal akurasinya — gerbang akurasi 1 km berlaku di jalur
         deteksi (deteksiGPS), bukan di migrasi simpanan lama. */
      sumber: koord ? 'gps' : 'kota',
      waktu: (koord && koord.waktu) || Date.now()
    };
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
    return o;
  }
  function baca() {
    var o = bacaMentah();
    if (o) return o;
    return migrasi();
  }
  /* ---------- Ketinggian (Open-Meteo) ---------- */
  var ketinggianSedangBerjalan = false;
  function isiKetinggian(lat, lng) {
    if (lat == null || lng == null || ketinggianSedangBerjalan) return;
    ketinggianSedangBerjalan = true;
    fetch('https://api.open-meteo.com/v1/elevation?latitude=' + lat + '&longitude=' + lng)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        var el = (j && j.elevation && j.elevation.length) ? j.elevation[0] : null;
        if (typeof el === 'number' && isFinite(el)) {
          var o = bacaMentah();
          if (o && o.lat === lat && o.lng === lng) {
            o.ketinggian = Math.round(el);
            try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
            beriTahu(o);
          }
        }
      })
      .catch(function () { /* ketinggian opsional — diam saja */ })
      .finally(function () { ketinggianSedangBerjalan = false; });
  }
  /* ---------- Penyimpanan + peristiwa ---------- */
  function beriTahu(o) {
    try { window.dispatchEvent(new CustomEvent('hisa:lokasi', { detail: o })); } catch (e) {}
  }
  function simpan(o) {
    o.waktu = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
    beriTahu(o);
    if (o.lat != null && o.lng != null && o.ketinggian == null) isiKetinggian(o.lat, o.lng);
    return o;
  }
  /* Sinkronisasi kota Jadwal Shalat (sholat.js) dengan lokasi bersama.
     Kota jadwal adalah kota Kemenag; bila namanya dikenali, kota jadwal
     diubah agar jadwal memakai kota itu. Perhatikan: bila lokasi bernama
     kecamatan di perbatasan dan kota terdekat yang dikenali di luar
     kecamatan itu, jadwal memakai kota tersebut (bukan kecamatan aslinya)
     — batasan yang diketahui dan diterima karena jadwal memakai kota.
     Bila sumber GPS/kota tidak dikenali, kota jadwal tetap dipertahankan. */
  function selaraskanKotaJadwal(nama) {
    try {
      if (!window.ShJadwal || typeof ShJadwal.cariKota !== 'function' || typeof ShJadwal.setKota !== 'function') return;
      var kata = String(nama || '').trim();
      if (!kata) return;
      var calon = kata.split(',')[0].trim();
      if (!calon) return;
      ShJadwal.cariKota(calon).then(function (hasil) {
        if (!hasil || !hasil.length) return;
        var kunci = calon.toUpperCase();
        var cocok = null;
        for (var i = 0; i < hasil.length; i++) {
          if ((hasil[i].lokasi || '').toUpperCase().indexOf(kunci) !== -1) { cocok = hasil[i]; break; }
        }
        if (!cocok) return;
        var sekarang = (typeof ShJadwal.getKota === 'function') ? ShJadwal.getKota() : null;
        if (sekarang && String(sekarang.id) === String(cocok.id)) return;
        ShJadwal.setKota({ id: cocok.id, lokasi: cocok.lokasi, label: kata, sumber: 'gps' });
        try { window.dispatchEvent(new CustomEvent('hisa:kota', { detail: cocok })); } catch (e) {}
      }).catch(function () { /* kota tidak dikenali — jadwal memakai kota lama */ });
    } catch (e) {}
  }
  /* ---------- API publik ---------- */
  function tetapkan(o) {
    var data = {
      lat: angka(o.lat), lng: angka(o.lng),
      nama: (o.nama != null && String(o.nama).trim()) ? String(o.nama).trim() : null,
      ketinggian: angka(o.ketinggian),
      akurasi: angka(o.akurasi),
      sumber: (o.sumber === 'gps' || o.sumber === 'manual' || o.sumber === 'kota') ? o.sumber : 'manual',
      waktu: Date.now()
    };
    var hasil = simpan(data);
    if (data.nama) selaraskanKotaJadwal(data.nama);
    return hasil;
  }
  /* Pengambilan posisi: di aplikasi native memakai plugin Geolocation
     Capacitor (Fused Location Provider di Android — menggabungkan GPS,
     Wi-Fi, dan menara dengan cermat) bila plugin itu ada; di web memakai
     geolocation peramban seperti biasa. Bentuk hasil disamakan. */
  function ambilPosisi(opsi) {
    var plug = (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation) || null;
    var native = plug && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();
    if (native) {
      return plug.getCurrentPosition({ enableHighAccuracy: true, timeout: opsi.timeout, maximumAge: opsi.maximumAge })
        .then(function (p) {
          return { coords: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }, timestamp: p.timestamp };
        });
    }
    return new Promise(function (res, rej) { navigator.geolocation.getCurrentPosition(res, rej, opsi); });
  }
  /* Deteksi posisi perangkat + nama wilayah (Nominatim, tanpa kunci).
     ATURAN AKURASI (diperketat 3 Des 2026 — pelajaran kasus posisi melompat
     ke kabupaten lain): jadwal sholat cukup presisi dengan akurasi 1 km,
     sedangkan perkiraan jaringan yang lebih kasar dari itu bisa meleset
     sangat jauh (beda kabupaten/provinsi) sehingga TIDAK PERNAH dipercaya:
       akurasi <= 1000 m -> diterapkan; bila sumbernya tidak yakin, hasil
                          dilaporkan apa adanya (akurasi + sumber).
       akurasi  > 1000 m -> lokasi bersama & kota jadwal TIDAK diubah sama
                          sekali; hasilnya dilaporkan dengan diterapkan: false.
                          Bukan keadaan error — halaman tetap bekerja dengan
                          lokasi lama/bawaan, dan deteksi dicoba lagi pada
                          kunjungan berikut.
     Pilihan manual hanya ditimpa oleh tangkapan yang lolos gerbang ini. */
  function deteksiGPS() {
    var dukungan = ('geolocation' in navigator) || (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation);
    if (!dukungan) return Promise.reject(new Error('Perangkat tidak mendukung penentuan lokasi'));
    return ambilPosisi({ enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 })
      .then(function (pos) {
        var akurasi = (pos.coords && pos.coords.accuracy) || 999999;
        if (akurasi > 1000) {
          var lama = baca();
          return { diterapkan: false, akurasi: akurasi, sumber: 'kasar', lokasi: lama };
        }
        var lat = pos.coords.latitude, lon = pos.coords.longitude;
        return fetch('https://nominatim.openstreetmap.org/reverse?lat=' + lat + '&lon=' + lon + '&format=jsonv2&accept-language=id&zoom=14')
          .then(function (r) { if (!r.ok) throw new Error('Layanan lokasi tidak menjawab'); return r.json(); })
          .then(function (j) {
            var a = (j && j.address) || {};
            var nama = [a.suburb, a.town || a.village || a.city, a.county].filter(Boolean).join(', ') || (j && j.display_name) || null;
            var hasil = tetapkan({ lat: lat, lng: lon, nama: nama, akurasi: akurasi, sumber: 'gps' });
            hasil.diterapkan = true;
            return hasil;
          });
      });
  }
  function namaLokasi() {
    var o = baca();
    return o ? o.nama : null;
  }
  window.HisaLokasi = {
    baca: baca,
    tetapkan: tetapkan,
    deteksiGPS: deteksiGPS,
    namaLokasi: namaLokasi,
    selaraskanKotaJadwal: selaraskanKotaJadwal
  };
})();
