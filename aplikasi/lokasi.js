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
        var k = JSON.parse(localStorage.getItem(KOORD_LAMA_KEY) || 'null');
        if (k && typeof k.lat === 'number' && typeof k.lng === 'number') koord = k;
      } catch (e) {}
    }
    if (!koord) return null;
    var nama = '';
    if (kota && window.ShJadwal && typeof ShJadwal.labelKota === 'function') {
      try { nama = ShJadwal.labelKota(kota) || ''; } catch (e) {}
    }
    var sumber = 'gps';
    if (kota && kota.sumber === 'manual') sumber = 'manual';
    else if (kota && kota.sumber === 'kasar') sumber = 'kota';
    var hasil = {
      lat: koord.lat, lng: koord.lng, nama: nama || '',
      ketinggian: null,
      akurasi: (typeof koord.akurasi === 'number') ? koord.akurasi : null,
      sumber: sumber,
      waktu: koord.waktu || Date.now()
    };
    simpan(hasil, true);
    return hasil;
  }

  function get() {
    var o = bacaMentah();
    if (!o) return migrasi();
    return {
      lat: angka(o.lat), lng: angka(o.lng),
      nama: o.nama || '',
      ketinggian: angka(o.ketinggian),
      akurasi: angka(o.akurasi),
      sumber: (o.sumber === 'gps' || o.sumber === 'manual' || o.sumber === 'kota') ? o.sumber : 'kota',
      waktu: o.waktu || null
    };
  }
  function punyaKoordinat(loc) {
    return !!(loc && typeof loc.lat === 'number' && typeof loc.lng === 'number');
  }

  /* ---------- Simpan + sinkron ---------- */
  function simpan(loc, tanpaKetinggian) {
    try { localStorage.setItem(KEY, JSON.stringify(loc)); } catch (e) {}
    /* Jaga simpanan koordinat lama ShJadwal tetap sejalan (Kiblat lama dll.). */
    if (punyaKoordinat(loc)) {
      try {
        localStorage.setItem(KOORD_LAMA_KEY, JSON.stringify({
          lat: loc.lat, lng: loc.lng,
          akurasi: (typeof loc.akurasi === 'number') ? loc.akurasi : 0,
          waktu: loc.waktu || Date.now()
        }));
      } catch (e) {}
      if (!tanpaKetinggian) ambilKetinggian(loc.lat, loc.lng);
    }
    return loc;
  }
  /* Selaraskan kota jadwal sholat (ShJadwal) dengan lokasi bersama.
     kotaMyQuran = { id, lokasi } hasil pilihan manual; tanpa argumen, kota
     diselaraskan lewat deteksi ShJadwal (dipakai alur GPS). */
  function sinkronKota(kotaMyQuran) {
    try {
      if (!window.ShJadwal) return;
      if (kotaMyQuran && kotaMyQuran.id && typeof ShJadwal.setKota === 'function') {
        ShJadwal.setKota({ id: kotaMyQuran.id, lokasi: kotaMyQuran.lokasi || '' });
      }
    } catch (e) {}
  }

  /* ---------- Ketinggian (Open-Meteo, tanpa kunci) ---------- */
  var janjiKetinggian = null;
  function ambilKetinggian(lat, lng) {
    if (typeof navigator !== 'undefined' && navigator && navigator.onLine === false) return Promise.resolve(null);
    var url = 'https://api.open-meteo.com/v1/elevation?latitude=' + encodeURIComponent(lat) + '&longitude=' + encodeURIComponent(lng);
    janjiKetinggian = fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      var e = (j && Array.isArray(j.elevation)) ? j.elevation[0] : null;
      if (typeof e !== 'number' || !isFinite(e)) return null;
      var nilai = Math.round(e);
      var sekarang = bacaMentah();
      /* Tulis hanya bila koordinat belum berubah sejak permintaan dikirim. */
      if (sekarang && sekarang.lat === lat && sekarang.lng === lng) {
        sekarang.ketinggian = nilai;
        try { localStorage.setItem(KEY, JSON.stringify(sekarang)); } catch (err) {}
      }
      return nilai;
    }).catch(function () { return null; });
    return janjiKetinggian;
  }

  /* ---------- GPS ---------- */
  /* Pengambilan posisi: di aplikasi native memakai plugin Geolocation
     Capacitor (Fused Location Provider di Android) bila ada; di web
     memakai geolocation peramban. Bentuk hasil disamakan. */
  function ambilPosisi(opsi) {
    var plug = (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation) || null;
    var native = plug && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform();
    if (native) {
      return plug.getCurrentPosition({ enableHighAccuracy: true, timeout: opsi.timeout, maximumAge: opsi.maximumAge })
        .then(function (p) {
          return { coords: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }, timestamp: p.timestamp };
        });
    }
    return new Promise(function (res, rej) {
      navigator.geolocation.getCurrentPosition(res, rej, opsi);
    });
  }
  function deteksiGPS() {
    var adaWeb = ('geolocation' in navigator);
    var adaPlug = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation;
    if (!adaWeb && !adaPlug) return Promise.reject(new Error('Perangkat tidak mendukung penentuan lokasi'));
    return ambilPosisi({ enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }).then(function (pos) {
      var lat = pos.coords.latitude, lng = pos.coords.longitude;
      var akurasi = (pos.coords && typeof pos.coords.accuracy === 'number') ? pos.coords.accuracy : null;
      /* Gerbang akurasi yang sama dengan ShJadwal (3 Des 2026): perkiraan
         jaringan yang lebih kasar dari 1 km TIDAK disimpan sebagai lokasi
         bersama — lokasi tersimpan dikembalikan apa adanya (bisa null),
         tanpa pesan kesalahan; pemanggil memakai yang lama/bawaan. */
      if (typeof akurasi !== 'number' || akurasi > 1000) {
        return get();
      }
      var loc = { lat: lat, lng: lng, nama: '', ketinggian: null, akurasi: akurasi, sumber: 'gps', waktu: Date.now() };
      simpan(loc);
      var ambilAlamat = function (zoom) {
        return fetch('https://nominatim.openstreetmap.org/reverse?lat=' + lat + '&lon=' + lng + '&format=jsonv2&accept-language=id&zoom=' + zoom)
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; });
      };
      /* Dua zoom: 14=desa+kabupaten, 12=kecamatan (Ganjaran/Gondanglegi). */
      return Promise.all([ambilAlamat(14), ambilAlamat(12)])
        .then(function (hasil) {
          var j = hasil[0];
          var a = (j && j.address) || {};
          var a12 = (hasil[1] && hasil[1].address) || {};
          var tempat = a.village || a.suburb || a.town || a.hamlet || a12.village || a12.suburb || '';
          var kecamatan = a12.municipality || a12.city_district || a12.town || a.municipality || a.city_district || '';
          var wilayah = a.county || a12.county || a.city || a.state_district || a.state || '';
          if (kecamatan && tempat && kecamatan.toLowerCase() === tempat.toLowerCase()) kecamatan = '';
          var nama = tempat && kecamatan ? tempat + ', ' + kecamatan
            : (tempat && wilayah && tempat !== wilayah ? tempat + ', ' + wilayah
              : (tempat || wilayah || (j && j.display_name ? String(j.display_name).split(',').slice(0, 2).join(',') : '')));
          var terkini = bacaMentah() || loc;
          terkini.nama = nama || terkini.nama || '';
          /* Pertahankan ketinggian yang mungkin sudah terisi simpan(). */
          if (typeof terkini.ketinggian !== 'number') terkini.ketinggian = (typeof loc.ketinggian === 'number') ? loc.ketinggian : null;
          terkini.lat = lat; terkini.lng = lng; terkini.akurasi = akurasi; terkini.sumber = 'gps'; terkini.waktu = Date.now();
          try { localStorage.setItem(KEY, JSON.stringify(terkini)); } catch (e) {}
          /* Selaraskan kota Kemenag lewat jalur resmi ShJadwal (geolocation
             kedua terbantu cache maximumAge sehingga cepat). Kegagalan kota
             tidak menggagalkan lokasi bersama. */
          var selesai = function () { return get() || terkini; };
          if (window.ShJadwal && typeof ShJadwal.deteksiLokasi === 'function') {
            return ShJadwal.deteksiLokasi().then(function (kota) {
              var akhir = get() || terkini;
              if (kota && window.ShJadwal && typeof ShJadwal.labelKota === 'function') {
                try {
                  var label = ShJadwal.labelKota(kota);
                  if (label && (!akhir.nama || kota.diterapkan !== false)) { akhir.nama = label; try { localStorage.setItem(KEY, JSON.stringify(akhir)); } catch (e) {} }
                } catch (e) {}
              }
              return akhir;
            }).catch(selesai);
          }
          return selesai();
        });
    });
  }

  /* ---------- Manual (pilih kota) ---------- */
  function setManual(pilihan) {
    pilihan = pilihan || {};
    var adaKoord = (typeof pilihan.lat === 'number' && isFinite(pilihan.lat) && typeof pilihan.lng === 'number' && isFinite(pilihan.lng));
    var loc = {
      lat: adaKoord ? pilihan.lat : null,
      lng: adaKoord ? pilihan.lng : null,
      nama: pilihan.nama || '',
      ketinggian: null,
      akurasi: null,
      sumber: 'manual',
      waktu: Date.now()
    };
    simpan(loc);
    if (pilihan.kotaId) sinkronKota({ id: pilihan.kotaId, lokasi: pilihan.kotaLokasi || pilihan.nama || '' });
    return loc;
  }

  /* ---------- Format & jarak ---------- */
  function dmsSatu(v, positif, negatif) {
    var a = Math.abs(v);
    var d = Math.floor(a);
    var mF = (a - d) * 60;
    var m = Math.floor(mF);
    var s = Math.round((mF - m) * 60);
    if (s === 60) { s = 0; m += 1; }
    if (m === 60) { m = 0; d += 1; }
    return d + '°' + m + "'" + s + '" ' + (v < 0 ? negatif : positif);
  }
  function formatDMS(lat, lng) {
    if (typeof lat !== 'number' || typeof lng !== 'number' || !isFinite(lat) || !isFinite(lng)) return '';
    return dmsSatu(lat, 'LU', 'LS') + ' ' + dmsSatu(lng, 'BT', 'BB');
  }
  function jarakKm(a, b) {
    if (!a || !b) return null;
    var lat1 = a.lat, lng1 = (typeof a.lng === 'number') ? a.lng : a.lon;
    var lat2 = b.lat, lng2 = (typeof b.lng === 'number') ? b.lng : b.lon;
    if (typeof lat1 !== 'number' || typeof lng1 !== 'number' || typeof lat2 !== 'number' || typeof lng2 !== 'number') return null;
    var R = 6371, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  window.HisaLokasi = {
    KEY: KEY,
    get: get,
    punyaKoordinat: punyaKoordinat,
    deteksiGPS: deteksiGPS,
    setManual: setManual,
    sinkronKota: sinkronKota,
    ambilKetinggian: ambilKetinggian,
    formatDMS: formatDMS,
    jarakKm: jarakKm
  };
})();
