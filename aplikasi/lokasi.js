/* Lokasi SATU SUMBER untuk aplikasi HISANIYAH — window.HisaLokasi.
   Kunci bersama localStorage 'hisa_lokasi_v1':
     { lat, lng, nama, ketinggian, akurasi, sumber: 'gps'|'manual'|'kota', waktu,
       labelLat, labelLng, tingkatManual, kodeKecamatan, namaKecamatan,
       namaDesa, kodeDesa } — labelLat/labelLng jangkar koordinat nama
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
      labelLng: angka(o.labelLng),
      labelPending: o.labelPending || null,
      labelPendingLat: angka(o.labelPendingLat),
      labelPendingLng: angka(o.labelPendingLng),
      labelPendingWaktu: angka(o.labelPendingWaktu),
      tingkatManual: o.tingkatManual || null,
      kodeKecamatan: o.kodeKecamatan || null,
      namaKecamatan: o.namaKecamatan || null,
      namaDesa: o.namaDesa || null,
      kodeDesa: o.kodeDesa || null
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
        var kota = { id: kotaMyQuran.id, lokasi: kotaMyQuran.lokasi || '' };
        /* Label desa/kecamatan pilihan manual ikut tersimpan agar
           tampilan jadwal/Beranda sama dengan nama lokasi bersama. */
        if (kotaMyQuran.label) kota.label = kotaMyQuran.label;
        if (typeof kotaMyQuran.labelLat === 'number'
            && typeof kotaMyQuran.labelLng === 'number') {
          kota.labelLat = kotaMyQuran.labelLat;
          kota.labelLng = kotaMyQuran.labelLng;
        }
        ShJadwal.setKota(kota);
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
     <= 100 m dengan bukti administratif dua sumber (Nominatim vs
     BigDataCloud) dan lolos histeresis jangkar 750 m atau konfirmasi
     dua deteksi berurutan (diperketat 26 Des 2026). Bila ShJadwal ada,
     keputusan label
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
  /* Keputusan nama, cermin putuskanLabel() sholat.js/mesin native
     (diperketat 26 Des 2026): { nama, labelLat, labelLng,
     labelPending, ... }. Kandidat berbeda di dalam histeresis 750 m
     menunggu konfirmasi deteksi berikutnya yang sama; jangkar label
     yang sama tidak digeser tiap tangkapan. */
  function putuskanNama(lama, status, namaGenerik, lat, lng, akurasi) {
    var namaLama = (lama && lama.nama) || '';
    var urai = uraiNama(namaLama);
    var desaLama = urai[0], kecLama = urai[1];
    var bermakna = !!(desaLama || kecLama);
    var jangkar = null;
    if (lama && typeof lama.labelLat === 'number' && typeof lama.labelLng === 'number') {
      jangkar = { lat: lama.labelLat, lng: lama.labelLng };
    } else if (lama && typeof lama.lat === 'number' && typeof lama.lng === 'number') {
      jangkar = { lat: lama.lat, lng: lama.lng };
    }
    var jarakJangkar = jangkar ? jarakKm(jangkar, { lat: lat, lng: lng }) * 1000 : Infinity;
    var kandidatNama = '';
    if (status && !status.konflik && status.desaTampil && status.kecTampil
        && status.desaKuat && !namaSama(status.desaTampil, status.kecTampil)) {
      kandidatNama = status.desaTampil + ', ' + status.kecTampil;
    } else if (status && !status.konflik && status.desaTampil && namaGenerik) {
      kandidatNama = status.desaTampil + ', ' + namaGenerik;
    } else if (status && !status.konflik && status.kecTampil && namaGenerik) {
      kandidatNama = 'Kec. ' + status.kecTampil + ', ' + namaGenerik;
    } else if (status && status.kecPasti && namaGenerik) {
      kandidatNama = 'Kec. ' + status.kecPasti + ', ' + namaGenerik;
    } else if (status && status.desaPasti && namaGenerik) {
      kandidatNama = status.desaPasti + ', ' + namaGenerik;
    } else {
      kandidatNama = namaGenerik || namaLama;
    }
    var kandidatKuat = !!(status && !status.konflik
      && (status.desaTampil || status.kecTampil));
    var samaNama = kandidatNama.toLowerCase() === namaLama.toLowerCase()
      || (bermakna && status && namaSama(desaLama, status.desaTampil || '')
          && namaSama(kecLama, status.kecTampil || ''));
    var pertahankan = function () {
      var hasil = { nama: namaLama, labelPending: null };
      if (jangkar) { hasil.labelLat = jangkar.lat; hasil.labelLng = jangkar.lng; }
      return hasil;
    };
    var terima = function (nama) {
      return { nama: nama, labelLat: lat, labelLng: lng, labelPending: null };
    };
    /* Dekat perbatasan desa (buffer poligon resmi BIG sejauh akurasi
       GPS memuat >1 desa, 26 Des 2026): jangan ganti desa sebelumnya. */
    if (status && status.dekatBatas && !samaNama) {
      if (bermakna) return pertahankan();
      return terima(namaGenerik || namaLama);
    }
    if (status && status.bigResmi && kandidatKuat && akurasi <= 50) {
      return terima(kandidatNama);
    }
    if (samaNama && kandidatKuat && akurasi <= 100) {
      var hasilSama = pertahankan();
      if (!jangkar || jarakJangkar > 750) {
        hasilSama.labelLat = lat; hasilSama.labelLng = lng;
      }
      return hasilSama;
    }
    if (!kandidatKuat || akurasi > 100) {
      if (bermakna && jarakJangkar <= 750) return pertahankan();
      return terima(kandidatNama);
    }
    if (!bermakna || jarakJangkar > 750) return terima(kandidatNama);
    var desaSama = !!desaLama && namaSama(desaLama, status.desaTampil || '');
    var melengkapi = desaSama && !kecLama && !!status.kecTampil;
    var bolehKonfirmasi = status.sepakatKuat || !desaSama || melengkapi
      || namaSama(kecLama, status.kecTampil || '');
    if (!bolehKonfirmasi) return pertahankan();
    var pendingCocok = lama && lama.labelPending === kandidatNama
      && typeof lama.labelPendingLat === 'number'
      && typeof lama.labelPendingLng === 'number'
      && Date.now() - (lama.labelPendingWaktu || 0) <= 7 * 24 * 60 * 60 * 1000
      && jarakKm({ lat: lama.labelPendingLat, lng: lama.labelPendingLng },
          { lat: lat, lng: lng }) * 1000 <= 750;
    if (pendingCocok) return terima(kandidatNama);
    var hasil = pertahankan();
    hasil.labelPending = kandidatNama;
    hasil.labelPendingLat = lat;
    hasil.labelPendingLng = lng;
    hasil.labelPendingWaktu = Date.now();
    return hasil;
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
      if (lama && lama.labelPending) {
        loc.labelPending = lama.labelPending;
        loc.labelPendingLat = lama.labelPendingLat;
        loc.labelPendingLng = lama.labelPendingLng;
        loc.labelPendingWaktu = lama.labelPendingWaktu;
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
        if ('labelPending' in keputusan) {
          if (keputusan.labelPending) {
            terkini.labelPending = keputusan.labelPending;
            terkini.labelPendingLat = keputusan.labelPendingLat;
            terkini.labelPendingLng = keputusan.labelPendingLng;
            terkini.labelPendingWaktu = keputusan.labelPendingWaktu;
          } else {
            delete terkini.labelPending;
            delete terkini.labelPendingLat;
            delete terkini.labelPendingLng;
            delete terkini.labelPendingWaktu;
          }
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
      /* Sumber utama: poligon batas desa resmi BIG point-in-polygon
         (26 Des 2026, kasus Sumberurip tampil Orooroombо dari OSM);
         Nominatim/BigDataCloud cadangan. Buffer sejauh akurasi GPS
         >1 desa = dekat perbatasan, desa lama tidak diganti. */
      var ambilBig = function () {
        var dasar = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0/query';
        var umum = 'geometry=' + lng + ',' + lat
          + '&geometryType=esriGeometryPoint&inSR=4326'
          + '&spatialRel=esriSpatialRelIntersects&returnGeometry=false&f=json';
        var radius = Math.max(10, Math.min(akurasi || 100, 1000));
        var batasWaktu = function (janji) {
          return Promise.race([janji, new Promise(function (_, tolak) {
            setTimeout(function () { tolak(new Error('BIG lambat')); }, 8000);
          })]);
        };
        return Promise.all([
          batasWaktu(fetch(dasar + '?' + umum
            + '&outFields=WADMKD,WADMKC,WADMKK,KDPPUM')
            .then(function (r) { return r.ok ? r.json() : null; })),
          batasWaktu(fetch(dasar + '?' + umum
            + '&distance=' + radius + '&units=esriSRUnit_Meter'
            + '&outFields=KDEPUM,KDCPUM&resultRecordCount=50')
            .then(function (r) { return r.ok ? r.json() : null; }))
            .catch(function () { return null; })
        ]).then(function (hasilBig) {
          var fitur = hasilBig[0] && Array.isArray(hasilBig[0].features)
            ? hasilBig[0].features : [];
          if (!fitur.length) return null;
          var at = fitur[0].attributes || {};
          var namaResmi = function (v) {
            return String(v || '').trim().replace(/\s+/g, ' ');
          };
          if (!namaResmi(at.WADMKD) || !namaResmi(at.WADMKC)
              || !namaResmi(at.WADMKK)) return null;
          var kodeDesa = {}, kodeKec = {}, nDesa = 0, nKec = 0;
          ((hasilBig[1] && hasilBig[1].features) || []).forEach(function (f) {
            var a = f.attributes || {};
            if (a.KDEPUM && !kodeDesa[a.KDEPUM]) { kodeDesa[a.KDEPUM] = 1; nDesa++; }
            if (a.KDCPUM && !kodeKec[a.KDCPUM]) { kodeKec[a.KDCPUM] = 1; nKec++; }
          });
          var wilayahBig = String(at.KDPPUM) === '31' ? 'Kota Jakarta'
            : (/^kota\s/i.test(namaResmi(at.WADMKK))
              ? namaResmi(at.WADMKK) : 'Kabupaten ' + namaResmi(at.WADMKK));
          return {
            desa: namaResmi(at.WADMKD), kec: namaResmi(at.WADMKC),
            wilayah: wilayahBig,
            dekatBatas: nDesa > 1, dekatBatasKec: nKec > 1
          };
        }).catch(function () { return null; });
      };
      return Promise.all([ambilAlamat(14), ambilAlamat(12), ambilBdc(), ambilBig()])
        .then(function (hasil) {
          var big = hasil[3];
          if (big) {
            return terapkanKeputusan(putuskanNama(lama, {
              konflik: false, sepakatKuat: true, desaKuat: true,
              desaTampil: big.desa, kecTampil: big.kec,
              desaPasti: big.dekatBatas ? '' : big.desa,
              kecPasti: big.dekatBatasKec ? '' : big.kec,
              dekatBatas: big.dekatBatas, bigResmi: true
            }, big.wilayah, lat, lng, akurasi));
          }
          var a = (hasil[0] && hasil[0].address) || {};
          var a12 = (hasil[1] && hasil[1].address) || {};
          var dBdc = hasil[2] || {};
          /* Bukti HANYA tingkat administratif (diperketat 26 Des 2026,
             cermin sholat.js/native): town/hamlet/locality nama kota
             terdekat/dusun, tidak pernah jadi kecamatan/sepakat. */
          var nom = {
            desa: bersihNama(a.village || a.suburb || a12.village || a12.suburb || ''),
            desaLemah: bersihNama(a.town || a.hamlet || ''),
            kecamatan: bersihNama(a12.municipality || a12.city_district || a.municipality || a.city_district
              || a12.district || a.district || ''),
            wilayah: a.county || a12.county || a.city || a12.city || a.state_district || ''
          };
          var adm = ((dBdc.localityInfo || {}).administrative || []).filter(function (x) { return x && x.name; });
          var kabAdm = null, kecAdm = null, desaAdm = null;
          adm.forEach(function (x) {
            if (!kabAdm && x.adminLevel === 5) kabAdm = x;
            if (!kecAdm && x.adminLevel === 6) kecAdm = x;
            if (!desaAdm && typeof x.adminLevel === 'number' && x.adminLevel >= 7) desaAdm = x;
          });
          if (!kecAdm) {
            adm.forEach(function (x) {
              if (!kecAdm && x.adminLevel > 5 && /kecamatan|district/i.test(x.description || '')) kecAdm = x;
            });
          }
          /* Kecamatan BDC sering hanya di informative berdeskripsi
             eksplisit "kecamatan di Kabupaten ..." — bukti administratif. */
          if (!kecAdm) {
            (((dBdc.localityInfo || {}).informative) || []).forEach(function (x) {
              if (!kecAdm && x && x.name && /^kecamatan\s/i.test(x.description || '')) kecAdm = x;
            });
          }
          if (!desaAdm) {
            adm.forEach(function (x) {
              if (!desaAdm && /desa|kelurahan|village/i.test(x.description || '')) desaAdm = x;
            });
          }
          var bdc = {
            desa: bersihNama(desaAdm ? desaAdm.name : ''),
            kecamatan: bersihNama(kecAdm ? kecAdm.name : ''),
            locality: bersihNama(dBdc.locality || ''),
            wilayah: kabAdm
              ? ((/kota|city/i.test(kabAdm.description || '') ? 'Kota ' : 'Kabupaten ') + kabAdm.name)
              : ''
          };
          var kecAdminAda = !!(nom.kecamatan || bdc.kecamatan);
          if (nom.kecamatan && (namaSama(nom.kecamatan, bersihNama(nom.wilayah))
              || namaSama(nom.kecamatan, bersihNama(bdc.wilayah))
              || namaSama(nom.kecamatan, nom.desa))) nom.kecamatan = '';
          if (bdc.kecamatan && (namaSama(bdc.kecamatan, bersihNama(bdc.wilayah))
              || namaSama(bdc.kecamatan, bersihNama(nom.wilayah)))) bdc.kecamatan = '';
          if (bdc.desa && bdc.kecamatan && namaSama(bdc.desa, bdc.kecamatan)) bdc.desa = '';
          if (bdc.locality && (namaSama(bdc.locality, bersihNama(nom.wilayah))
              || namaSama(bdc.locality, bersihNama(bdc.wilayah)))) bdc.locality = '';
          var konflikKec = !!(nom.kecamatan && bdc.kecamatan
            && !namaSama(nom.kecamatan, bdc.kecamatan));
          var konflikLocality = !!(nom.kecamatan && !bdc.kecamatan && bdc.locality
            && !namaSama(bdc.locality, nom.kecamatan)
            && !namaSama(bdc.locality, nom.desa));
          var konflikDesa = !!(nom.desa && bdc.desa && !namaSama(nom.desa, bdc.desa));
          var konflik = konflikKec || konflikLocality || konflikDesa;
          var kecKandidat = bdc.kecamatan || nom.kecamatan;
          var desaKandidat = nom.desa || bdc.desa;
          var desaKuat = !!desaKandidat;
          if (!desaKandidat && nom.desaLemah
              && (namaSama(nom.desaLemah, kecKandidat)
                  || namaSama(nom.desaLemah, bdc.locality))) {
            desaKandidat = nom.desaLemah;
          }
          var desaTerkorroborasi = kecAdminAda
            || !!(nom.desa && bdc.desa && namaSama(nom.desa, bdc.desa))
            || !!(desaKandidat && namaSama(desaKandidat, bdc.locality))
            || !!(desaKuat && bdc.locality)
            || !desaKuat;
          var statusLabel = {
            konflik: konflik,
            sepakatKuat: !!((nom.kecamatan && bdc.kecamatan
                && namaSama(nom.kecamatan, bdc.kecamatan))
              || (nom.desa && bdc.desa && namaSama(nom.desa, bdc.desa))),
            desaKuat: desaKuat,
            desaTampil: (!konflik && desaKandidat && desaTerkorroborasi) ? desaKandidat : '',
            kecTampil: konflik ? '' : kecKandidat,
            desaPasti: (!konflikDesa && desaKandidat && desaTerkorroborasi) ? desaKandidat : '',
            kecPasti: (konflikKec || konflikLocality) ? '' : kecKandidat
          };
          var wilayah = nom.wilayah || bdc.wilayah;
          if (/jakarta/i.test(wilayah)) wilayah = 'Kota Jakarta';
          return terapkanKeputusan(putuskanNama(
            lama, statusLabel, wilayah, lat, lng, akurasi));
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
      waktu: Date.now(),
      tingkatManual: pilihan.tingkatManual || null,
      kodeKecamatan: pilihan.kodeKecamatan || null,
      namaKecamatan: pilihan.namaKecamatan || null,
      namaDesa: pilihan.namaDesa || null,
      kodeDesa: pilihan.kodeDesa || null
    };
    simpan(loc);
    if (pilihan.kotaId) sinkronKota({
      id: pilihan.kotaId, lokasi: pilihan.kotaLokasi || pilihan.nama || '',
      label: pilihan.nama || '',
      labelLat: adaKoord ? pilihan.lat : null,
      labelLng: adaKoord ? pilihan.lng : null
    });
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
