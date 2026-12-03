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
