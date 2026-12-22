/* Lokasi SATU SUMBER untuk aplikasi HISANIYAH — window.HisaLokasi.
   Kunci bersama localStorage 'hisa_lokasi_v1':
     { lat, lng, nama, ketinggian, akurasi, sumber: 'gps'|'manual'|'kota', waktu,
       labelLat, labelLng } — labelLat/labelLng jangkar koordinat nama
     desa/kecamatan untuk histeresis gerak label (paket 1.5).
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
    if (kota && typeof kota.labelLat === 'number' && typeof kota.labelLng === 'number') {
      hasil.labelLat = kota.labelLat;
      hasil.labelLng = kota.labelLng;
    }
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
      waktu: o.waktu || null,
      /* Jangkar koordinat label nama (histeresis gerak, paket 1.5). */
      labelLat: angka(o.labelLat),
      labelLng: angka(o.labelLng)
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
  /* ---------- Aturan label nama lokasi (paket 1.5) ----------
     Cermin ringkas aturan label sholat.js/mesin native untuk jalur
     tanpa ShJadwal: nama desa/kecamatan hanya berubah dari fix
     <= 100 m yang tidak berbeda antar dua sumber (Nominatim vs
     BigDataCloud) dan lolos histeresis jangkar 750 m (atau fix
     <= 50 m + dua sumber sepakat). Bila ShJadwal ada, keputusan label
     didelegasikan penuh ke ShJadwal.deteksiLokasi() agar satu aturan
     yang berlaku. */
  function bersihNama(nama) {
    if (!nama) return '';
    return String(nama).trim().replace(/\s+/g, ' ')
      .replace(/^(Kabupaten|Kotamadya|Kota|Kab\.|Kab|Kecamatan|Kec\.|Kec|Desa|Kelurahan|Kel\.)\s+/i, '')
      .trim();
  }
  function namaSama(a, b) {
    if (!a || !b) return !a && !b;
    var kunci = function (n) {
      return bersihNama(n).toLowerCase().replace(/[^a-z0-9]/g, '');
    };
    return kunci(a) === kunci(b);
  }
  function uraiNama(nama) {
    if (!nama) return ['', ''];
    var bagian = String(nama).split(',');
    if (bagian.length < 2) return ['', ''];
    var kedua = bagian.slice(1).join(',').trim();
    if (/^kec\./i.test(bagian[0].trim())) return ['', bersihNama(bagian[0])];
    var desa = bersihNama(bagian[0]);
    if (/^(kab\.|kota\s|kabupaten\s)/i.test(kedua)) return [desa, ''];
    return [desa, bersihNama(kedua)];
  }
  /* Keputusan nama: { nama, labelLat, labelLng } (jangkar boleh kosong). */
  function putuskanNama(lama, kandidat, konflik, sepakat, namaGenerik, lat, lng, akurasi, status) {
    var namaLama = (lama && lama.nama) || '';
    var urai = uraiNama(namaLama);
    var desaLama = urai[0], kecLama = urai[1];
    var bermakna = !!desaLama;
    var lengkap = !!(desaLama && kecLama);
    var jangkar = null;
    if (lama && typeof lama.labelLat === 'number' && typeof lama.labelLng === 'number') {
      jangkar = { lat: lama.labelLat, lng: lama.labelLng };
    } else if (lama && typeof lama.lat === 'number' && typeof lama.lng === 'number') {
      jangkar = { lat: lama.lat, lng: lama.lng };
    }
    var pertahankan = function () {
      var hasil = { nama: namaLama };
      if (jangkar) { hasil.labelLat = jangkar.lat; hasil.labelLng = jangkar.lng; }
      return hasil;
    };
    var buatNama = function () {
      if (kandidat.desa && kandidat.kecamatan) return kandidat.desa + ', ' + kandidat.kecamatan;
      if (kandidat.desa && namaGenerik) return kandidat.desa + ', ' + namaGenerik;
      return kandidat.desa || kandidat.kecamatan || namaGenerik || '';
    };
    var terima = function () {
      return { nama: buatNama(), labelLat: lat, labelLng: lng };
    };
    var jarakAwal = jangkar ? jarakKm(jangkar, { lat: lat, lng: lng }) * 1000 : Infinity;
    if ((!kandidat.desa && !kandidat.kecamatan) || akurasi > 100 || konflik) {
      if (bermakna && jarakAwal <= 750) return pertahankan();
      var turun = (status && status.kecPasti && namaGenerik)
        ? 'Kec. ' + status.kecPasti + ', ' + namaGenerik
        : ((status && status.desaPasti && namaGenerik)
          ? status.desaPasti + ', ' + namaGenerik
          : (namaGenerik || namaLama));
      return { nama: turun, labelLat: lat, labelLng: lng };
    }
    if (status && status.tunggal) {
      if (bermakna && jarakAwal <= 750) return pertahankan();
      return { nama: namaGenerik || namaLama, labelLat: lat, labelLng: lng };
    }
    var sebagianSama = bermakna && (
      (kandidat.desa && !kandidat.kecamatan && namaSama(desaLama, kandidat.desa))
      || (kandidat.kecamatan && !kandidat.desa && namaSama(kecLama, kandidat.kecamatan)));
    if (sebagianSama) return { nama: namaLama, labelLat: lat, labelLng: lng };
    var sama = bermakna && namaSama(desaLama, kandidat.desa)
      && namaSama(kecLama, kandidat.kecamatan);
    var melengkapi = bermakna && !lengkap && namaSama(desaLama, kandidat.desa);
    if (sama || !bermakna || melengkapi) return terima();
    var jarakJangkar = jangkar
      ? jarakKm(jangkar, { lat: lat, lng: lng }) * 1000
      : Infinity;
    if (jarakJangkar > 750 || (akurasi <= 50 && sepakat)) return terima();
    return pertahankan();
  }

  function deteksiGPS() {
    var adaWeb = ('geolocation' in navigator);
    var adaPlug = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation;
    if (!adaWeb && !adaPlug) return Promise.reject(new Error('Perangkat tidak mendukung penentuan lokasi'));
    var lama = get();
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
      /* Nama + jangkar lama dipertahankan selama keputusan label belum
         diambil: fix kasar/konflik tidak boleh menghapus atau mengganti
         nama desa/kecamatan yang sudah ada (paket 1.5). */
      var loc = {
        lat: lat, lng: lng,
        nama: (lama && lama.nama) || '',
        ketinggian: null, akurasi: akurasi, sumber: 'gps', waktu: Date.now()
      };
      if (lama && typeof lama.labelLat === 'number' && typeof lama.labelLng === 'number') {
        loc.labelLat = lama.labelLat;
        loc.labelLng = lama.labelLng;
      }
      simpan(loc);

      var terapkanKeputusan = function (keputusan) {
        var terkini = bacaMentah() || loc;
        terkini.nama = keputusan.nama || terkini.nama || '';
        if (typeof keputusan.labelLat === 'number' && typeof keputusan.labelLng === 'number') {
          terkini.labelLat = keputusan.labelLat;
          terkini.labelLng = keputusan.labelLng;
        } else if (keputusan.nama && lama && keputusan.nama !== lama.nama) {
          /* Nama berganti tanpa jangkar diketahui: jangkar lama gugur. */
          delete terkini.labelLat;
          delete terkini.labelLng;
        }
        terkini.lat = lat; terkini.lng = lng; terkini.akurasi = akurasi;
        terkini.sumber = 'gps'; terkini.waktu = Date.now();
        try { localStorage.setItem(KEY, JSON.stringify(terkini)); } catch (e) {}
        return get() || terkini;
      };

      /* Jalur utama: ShJadwal yang memutuskan label (median beberapa
         fix + dua sumber + histeresis) sekaligus menyelaraskan kota
         Kemenag. Nama di sini mengikuti label keputusannya — termasuk
         bila label lama dipertahankan. Kegagalan kota tidak
         menggagalkan lokasi bersama dan tidak mengganti nama lama. */
      if (window.ShJadwal && typeof ShJadwal.deteksiLokasi === 'function') {
        return ShJadwal.deteksiLokasi().then(function (kota) {
          var keputusan = { nama: (lama && lama.nama) || '' };
          if (kota && typeof ShJadwal.labelKota === 'function') {
            try { keputusan.nama = ShJadwal.labelKota(kota) || keputusan.nama; } catch (e) {}
          }
          if (kota && typeof kota.labelLat === 'number' && typeof kota.labelLng === 'number') {
            keputusan.labelLat = kota.labelLat;
            keputusan.labelLng = kota.labelLng;
          }
          return terapkanKeputusan(keputusan);
        }).catch(function () { return get() || loc; });
      }

      /* Jalur tanpa ShJadwal: Nominatim dua zoom dibandingkan
         BigDataCloud, keputusan nama lewat putuskanNama(). */
      var ambilAlamat = function (zoom) {
        return fetch('https://nominatim.openstreetmap.org/reverse?lat=' + lat + '&lon=' + lng + '&format=jsonv2&accept-language=id&zoom=' + zoom)
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; });
      };
      var ambilBdc = function () {
        return fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lng + '&localityLanguage=id')
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; });
      };
      return Promise.all([ambilAlamat(14), ambilAlamat(12), ambilBdc()])
        .then(function (hasil) {
          var a = (hasil[0] && hasil[0].address) || {};
          var a12 = (hasil[1] && hasil[1].address) || {};
          var dBdc = hasil[2] || {};
          var nom = {
            desa: bersihNama(a.village || a.suburb || a.town || a.hamlet || a12.village || a12.suburb || ''),
            kecamatan: bersihNama(a12.municipality || a12.city_district || a.municipality || a.city_district
              || a12.district || a.district || a12.town || ''),
            /* town zoom 12 = kota terdekat, bukan kecamatan (Segaran/
               Gedangan: town Gondanglegi) — tandai asal lemah ini. */
            kecDariTown: !(a12.municipality || a12.city_district || a.municipality || a.city_district
              || a12.district || a.district) && !!a12.town,
            wilayah: a.county || a12.county || a.city || a12.city || a.state_district || ''
          };
          if (nom.kecamatan && nom.desa && namaSama(nom.kecamatan, nom.desa)) nom.kecamatan = '';
          if (nom.kecamatan && namaSama(nom.kecamatan, bersihNama(nom.wilayah))) nom.kecamatan = '';
          var adm = ((dBdc.localityInfo || {}).administrative || []).filter(function (x) { return x && x.name; });
          var kabAdm = null, kecAdm = null, desaAdm = null;
          adm.forEach(function (x) {
            if (!kabAdm && x.adminLevel === 5) kabAdm = x;
            if (!kecAdm && x.adminLevel === 6) kecAdm = x;
            if (!desaAdm && typeof x.adminLevel === 'number' && x.adminLevel >= 7) desaAdm = x;
          });
          /* Kecamatan BDC sering hanya di informative berdeskripsi
             eksplisit "kecamatan di Kabupaten ..." — bukti administratif. */
          if (!kecAdm) {
            (((dBdc.localityInfo || {}).informative) || []).forEach(function (x) {
              if (!kecAdm && x && x.name && /^kecamatan\s/i.test(x.description || '')) kecAdm = x;
            });
          }
          var bdc = {
            desa: bersihNama(desaAdm ? desaAdm.name : ''),
            kecamatan: bersihNama(kecAdm ? kecAdm.name : ''),
            kecDariAdmin: !!kecAdm,
            wilayah: kabAdm
              ? ((/kota|city/i.test(kabAdm.description || '') ? 'Kota ' : 'Kabupaten ') + kabAdm.name)
              : ''
          };
          if (!bdc.kecamatan && dBdc.locality) {
            var locBdc = bersihNama(dBdc.locality);
            if (locBdc && !namaSama(locBdc, bersihNama(bdc.wilayah)) && !namaSama(locBdc, bdc.desa)) bdc.kecamatan = locBdc;
          }
          if (bdc.kecamatan && namaSama(bdc.kecamatan, bersihNama(bdc.wilayah))) bdc.kecamatan = '';
          if (bdc.desa && namaSama(bdc.desa, bersihNama(bdc.wilayah))) bdc.desa = '';
          if (bdc.desa && bdc.kecamatan && namaSama(bdc.desa, bdc.kecamatan)) bdc.desa = '';

          if (nom.kecamatan && bdc.wilayah && namaSama(nom.kecamatan, bersihNama(bdc.wilayah))) nom.kecamatan = '';
          /* town kota-terdekat kalah oleh kecamatan eksplisit BDC. */
          if (nom.kecDariTown && nom.kecamatan && bdc.kecDariAdmin && bdc.kecamatan
              && !namaSama(nom.kecamatan, bdc.kecamatan)) nom.kecamatan = '';
          var kandidat = {
            desa: nom.desa || bdc.desa,
            kecamatan: bdc.kecDariAdmin ? (bdc.kecamatan || nom.kecamatan) : (nom.kecamatan || bdc.kecamatan)
          };
          if (kandidat.kecamatan && kandidat.desa && namaSama(kandidat.kecamatan, kandidat.desa)) kandidat.kecamatan = '';
          var desaBanding = !!(nom.desa && bdc.desa);
          var kecBanding = !!(nom.kecamatan && bdc.kecamatan);
          var desaSepakat = desaBanding && namaSama(nom.desa, bdc.desa);
          var kecSepakat = kecBanding && namaSama(nom.kecamatan, bdc.kecamatan);
          var konflik = (desaBanding && !desaSepakat) || (kecBanding && !kecSepakat);
          var sepakat = !konflik && (desaSepakat || kecSepakat);
          var statusLabel = {
            desaPasti: desaSepakat ? kandidat.desa : (!desaBanding && !konflik ? kandidat.desa : ''),
            kecPasti: kecSepakat ? kandidat.kecamatan : (!kecBanding && !konflik ? kandidat.kecamatan : ''),
            tunggal: !sepakat && !!kandidat.desa && !!kandidat.kecamatan
              && !((nom.desa && bdc.kecamatan) || (bdc.desa && nom.kecamatan)
                   || desaSepakat || kecSepakat)
          };
          var wilayah = nom.wilayah || bdc.wilayah;
          if (/jakarta/i.test(wilayah)) wilayah = 'Kota Jakarta';
          return terapkanKeputusan(putuskanNama(
            lama, kandidat, konflik, sepakat, wilayah, lat, lng, akurasi, statusLabel));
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
