/* Mesin alarm jadwal sholat HISANIYAH (paket 1.2 pola NU Online,
     pilihan muadzin paket 1.3 keputusan tuan besar 19 Des 2026).
   - Satu sumber kebenaran pilihan bunyi: localStorage 'hisa_notif_sholat',
     objek kunci waktu -> kunci bunyi. Dipakai bersama halaman Pengaturan
     (panel Notifikasi Waktu Shalat), halaman Jadwal Sholat, dan halaman
     pilihan bunyi (/aplikasi/jadwal-sholat/bunyi/). Format lama dibaca
     juga: 'adzan' -> adzan_mishary (Subuh -> adzan_subuh_mishary),
     'notif' -> 'bawaan', boolean false -> 'senyap', true -> bawaan waktu itu.
   - Pilihan muadzin: waktu biasa Mishary Rashid (bawaan) / Makkah —
     Syekh Ali Mulla / Mishary Rashid (Irama Kurdi); Subuh HANYA adzan
     Subuh (Subuh — Mishary Rashid bawaan / Subuh Makkah — Syekh Ali
     Mulla) dan adzan Subuh tidak tampil di waktu lain. Imsak/Terbit/Dhuha
     mengikuti pilihan waktu biasa.
   - Bawaan (27 Des 2026, pola NU Online): SEMUA waktu 'notifikasi'
     (Notifikasi saja — notifikasi tampil tanpa bunyi alarm, walau izin
     alarm sudah diberikan). Bunyi hanya bila pengguna memilihnya
     sendiri; pilihan tersimpan pengguna lama TIDAK diubah — yang
     berubah hanya bawaan bagi yang belum pernah mengatur. 'senyap'
     berarti tanpa bunyi DAN tanpa notifikasi.
   - Waktu Sahur (paket 1.42) = Imsak - 40 menit, bunyi khusus 'sahur'
     (res/raw/sahur.mp3 native, /assets/audio/sahur.mp3 pratinjau web;
     hanya tampil sebagai pilihan di waktu Sahur). Munculnya mengikuti
     skema Imsak: pilihan hanya bulan Ramadhan (BAWAAN, pola
     hisa_notif_imsak_ramadhan) atau setiap hari, tersimpan web
     localStorage 'hisa_notif_sahur_ramadhan' ('1'/'0') + native prefs
     sahurHanyaRamadhan lewat plugin setSahurMode. Plugin lama (<=1.41)
     menolak waktu 'sahur' dengan aman dan tidak punya setSahurMode —
     keduanya dijaga, pilihan web tetap tersimpan dan berlaku sesudah
     update (diselaraskan tiap jadwalkanUlang). Jalur lama
     LocalNotifications menjadwalkan Sahur juga, bunyi 'sahur' dipetakan
     ke kanal Alarm Bawaan HP karena berkasnya belum tertanam di sana.
     Bedug/Kentongan dihapus 19 Des 2026; pilihan lama itu dimigrasi
     ke 'bawaan' (suara alarm bawaan HP).
     Pilihan tersimpan pengguna tidak ditimpa.
   - Di aplikasi Android (native): membuat kanal notifikasi per bunyi
     (bunyi dari res/raw), lalu menjadwalkan notifikasi 7 hari ke depan dari
     jadwal MyQuran kota tersimpan (ShJadwal di sholat.js). 'senyap' tidak
     dijadwalkan. Jadwal ulang saat aplikasi dibuka, pilihan bunyi berubah,
     dan kota berubah (diperiksa saat halaman kembali terlihat).
   - Di web biasa modul ini hanya menyediakan baca/simpan pilihan bunyi;
     penjadwalan dan izin sistem hanya berjalan di aplikasi Android.
   - Paket 1.4: bila plugin native AlarmSholat ada, alarm sistem dimiliki
     plugin (jadwal ulang, deteksi lokasi, tes bunyi didelegasikan; jalur
     LocalNotifications web tidak dipakai agar tidak dobel). Kota + pilihan
     bunyi web dimigrasikan sekali ke plugin (hisa_native_migrasi_v1).
     Tanpa plugin (aplikasi 1.3 ke bawah / web) perilaku lama persis.
   Dimuat oleh native.js (khusus native) dan langsung oleh halaman
   Pengaturan; penjaga window.HisaAlarm mencegah muat ganda. */
(function () {
  'use strict';
  if (window.HisaAlarm) return;

  var WAKTU = [
    ['sahur', 'Sahur'], ['imsak', 'Imsak'], ['subuh', 'Subuh'], ['terbit', 'Terbit'], ['dhuha', 'Dhuha'],
    ['dzuhur', 'Zuhur'], ['ashar', 'Ashar'], ['maghrib', 'Maghrib'], ['isya', "Isya'"]
  ];
  var MODE_BAWAAN = {
    sahur: 'notifikasi', imsak: 'notifikasi', subuh: 'notifikasi', terbit: 'notifikasi', dhuha: 'notifikasi',
    dzuhur: 'notifikasi', ashar: 'notifikasi', maghrib: 'notifikasi', isya: 'notifikasi'
  };
  /* Format sangat lama boolean true berarti pengguna pernah menyalakan
     bunyi: petakan ke bunyi bawaan lama waktu itu, bukan Notifikasi saja. */
  var MODE_BAWAAN_LAMA = {
    sahur: 'sahur', imsak: 'tarhim', subuh: 'adzan_subuh_mishary', terbit: 'bawaan', dhuha: 'bawaan',
    dzuhur: 'adzan_mishary', ashar: 'adzan_mishary', maghrib: 'adzan_mishary', isya: 'adzan_mishary'
  };
  var LABEL_BUNYI = {
    adzan_mishary: 'Mishary Rashid',
    adzan_makkah: 'Makkah',
    adzan_kurdi: 'Mishary Rashid (Irama Kurdi)',
    adzan_subuh_mishary: 'Subuh — Mishary Rashid',
    adzan_subuh_makkah: 'Subuh — Makkah',
    tarhim: 'Tarhim', sahur: 'Suara Sahur', sahur_tasahharu: 'Tarhim Tasahharu', bawaan: 'Alarm Bawaan HP', senyap: 'Senyap',
    notifikasi: 'Notifikasi saja'
  };
  /* Pilihan SAH per waktu (termasuk pilihan lama pengguna, mis. Tarhim
     di Subuh atau adzan biasa di Sahur, agar tidak berubah diam-diam).
     Subuh hanya adzan Subuh; waktu lain hanya adzan biasa. */
  var PILIHAN_BIASA = ['notifikasi', 'senyap', 'adzan_mishary', 'adzan_makkah', 'adzan_kurdi', 'tarhim', 'bawaan'];
  var PILIHAN_SUBUH = ['notifikasi', 'senyap', 'adzan_subuh_mishary', 'adzan_subuh_makkah', 'tarhim', 'bawaan'];
  var PILIHAN_SAHUR = ['notifikasi', 'senyap', 'sahur', 'sahur_tasahharu', 'tarhim', 'adzan_mishary', 'adzan_makkah', 'adzan_kurdi', 'bawaan'];
  var PILIHAN = PILIHAN_BIASA;
  function pilihanUntuk(kunci) {
    if (kunci === 'subuh') return PILIHAN_SUBUH;
    if (kunci === 'sahur') return PILIHAN_SAHUR;
    return PILIHAN_BIASA;
  }
  /* Urutan TAMPIL panel pilihan (preview disetujui tuan besar 27 Des
     2026): Notifikasi saja, Senyap, bunyi waktu itu, Alarm Bawaan HP.
     Pilihan lama di luar daftar tampil tetap sah dan tetap berlaku;
     panel menambahkannya bila sedang terpilih agar terlihat. */
  var TAMPIL_BIASA = ['notifikasi', 'senyap', 'adzan_mishary', 'adzan_makkah', 'adzan_kurdi', 'tarhim', 'bawaan'];
  var TAMPIL_SUBUH = ['notifikasi', 'senyap', 'adzan_subuh_mishary', 'adzan_subuh_makkah', 'bawaan'];
  var TAMPIL_SAHUR = ['notifikasi', 'senyap', 'sahur', 'sahur_tasahharu', 'tarhim', 'bawaan'];
  function pilihanTampilUntuk(kunci) {
    var dasar = kunci === 'subuh' ? TAMPIL_SUBUH : (kunci === 'sahur' ? TAMPIL_SAHUR : TAMPIL_BIASA);
    var kini = bacaMode()[kunci];
    if (dasar.indexOf(kini) < 0 && modeSah(kunci, kini)) {
      dasar = dasar.slice();
      dasar.splice(dasar.length - 1, 0, kini);
    }
    return dasar;
  }
  /* Pilihan suara Test Alarm: semua bunyi yang bisa dipilih pengguna
     (adzan biasa + adzan Subuh + Notifikasi saja + Senyap). */
  var PILIHAN_TES = ['adzan_mishary', 'adzan_makkah', 'adzan_kurdi',
    'adzan_subuh_mishary', 'adzan_subuh_makkah',
    'tarhim', 'sahur', 'sahur_tasahharu', 'bawaan', 'notifikasi', 'senyap'];
  /* Pratinjau bunyi di web/aplikasi: berkas sendiri di /assets/audio/
     (hasil kompres sama dengan bunyi alarm native di res/raw). */
  var SUMBER_PRATINJAU = {
    adzan_mishary: '/assets/audio/adzan-mishary.mp3',
    adzan_makkah: '/assets/audio/adzan-makkah.mp3',
    adzan_kurdi: '/assets/audio/adzan-kurdi.mp3',
    adzan_subuh_mishary: '/assets/audio/adzan-subuh-mishary.mp3',
    adzan_subuh_makkah: '/assets/audio/adzan-subuh-makkah.mp3',
    tarhim: '/assets/audio/tarhim.mp3',
    sahur: '/assets/audio/sahur.mp3',
    sahur_tasahharu: '/assets/audio/sahur-tasahharu.mp3'
  };
  var KUNCI_MODE = 'hisa_notif_sholat';
  var KUNCI_JADWAL = 'hisa_alarm_terakhir';
  var ID_DASAR = 770000; /* rentang id notifikasi alarm sholat: 770000..770999 */

  function modeSah(kunci, v) { return pilihanUntuk(kunci).indexOf(v) >= 0; }
  /* Migrasi kunci lama 'adzan' dan penjaga pemisahan Subuh vs biasa. */
  function sesuaikan(kunci, v) {
    if (v === 'bedug' || v === 'kentongan') return 'bawaan'; /* dihapus 19 Des 2026 */
    if (v === 'adzan') return kunci === 'subuh' ? 'adzan_subuh_mishary' : 'adzan_mishary';
    if (kunci === 'subuh' && (v === 'adzan_mishary' || v === 'adzan_makkah' || v === 'adzan_kurdi')) return 'adzan_subuh_mishary';
    if (kunci !== 'subuh' && (v === 'adzan_subuh_mishary' || v === 'adzan_subuh_makkah')) return kunci === 'sahur' ? 'sahur' : 'adzan_mishary';
    /* Suara Sahur hanya untuk waktu Sahur. */
    if (kunci !== 'sahur' && (v === 'sahur' || v === 'sahur_tasahharu')) return 'adzan_mishary';
    return v;
  }

  function bacaMode() {
    var o = {};
    try { o = JSON.parse(localStorage.getItem(KUNCI_MODE) || '{}') || {}; } catch (e) {}
    var hasil = {};
    WAKTU.forEach(function (w) {
      var k = w[0], v = sesuaikan(k, o[k]);
      if (modeSah(k, v)) hasil[k] = v;
      else if (v === 'notif') hasil[k] = 'bawaan';
      else if (v === true) hasil[k] = MODE_BAWAAN_LAMA[k];
      else if (v === false) hasil[k] = 'senyap';
      else hasil[k] = MODE_BAWAAN[k];
    });
    return hasil;
  }

  function simpanMode(kunci, mode) {
    mode = sesuaikan(kunci, mode);
    if (!modeSah(kunci, mode)) return bacaMode();
    var o = {};
    try { o = JSON.parse(localStorage.getItem(KUNCI_MODE) || '{}') || {}; } catch (e) {}
    o[kunci] = mode;
    try { localStorage.setItem(KUNCI_MODE, JSON.stringify(o)); } catch (e) {}
    var P = pluginAlarm();
    if (P && P.setBunyi) {
      /* Native 1.4+: teruskan pilihan ke plugin (sesudah migrasi awal
         agar tidak tertimpa), lalu jadwalkan ulang lewat plugin. */
      pastikanMigrasi()
        .then(function () { return P.setBunyi({ waktu: kunci, kunci: mode }); })
        .catch(function () {})
        .then(function () { jadwalkanUlang(true); });
    } else {
      jadwalkanUlang(true);
    }
    return bacaMode();
  }

  /* Pilihan munculnya alarm Sahur: hanya Ramadhan (bawaan, pola Imsak)
     atau setiap hari. Web: localStorage 'hisa_notif_sahur_ramadhan'
     ('0' = setiap hari, selain itu hanya Ramadhan). Native: prefs
     sahurHanyaRamadhan lewat plugin setSahurMode (1.42+; plugin lama
     tidak punya metode ini, dijaga keberadaannya). */
  var KUNCI_SAHUR_RAMADHAN = 'hisa_notif_sahur_ramadhan';
  function bacaSahurRamadhan() {
    try { return localStorage.getItem(KUNCI_SAHUR_RAMADHAN) !== '0'; } catch (e) { return true; }
  }
  function simpanSahurRamadhan(hanyaRamadhan) {
    hanyaRamadhan = !!hanyaRamadhan;
    try { localStorage.setItem(KUNCI_SAHUR_RAMADHAN, hanyaRamadhan ? '1' : '0'); } catch (e) {}
    jadwalkanUlang(true);
    return hanyaRamadhan;
  }
  /* Bulan Hijriah tanggal setempat (Intl islamic tabular, sama dengan
     pemeriksaan Imsak di halaman Jadwal Sholat dan hitungan native). */
  function bulanHijriah(tanggal) {
    try {
      return parseInt(new Intl.DateTimeFormat('en-u-ca-islamic', { month: 'numeric' }).format(tanggal), 10);
    } catch (e) { return NaN; }
  }
  /* Jam Sahur "HH:mm" dari jam Imsak "HH:mm" (kurang 40 menit). */
  function jamSahur(imsak) {
    var bagian = String(imsak || '').split(':').map(Number);
    if (!isFinite(bagian[0]) || !isFinite(bagian[1])) return null;
    var total = ((bagian[0] * 60 + bagian[1] - 40) % 1440 + 1440) % 1440;
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
  }

  /* ---------- Native ---------- */
  var CAP = window.Capacitor || null;
  var isNative = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
  function plugin(nama) {
    return (isNative && CAP.Plugins && CAP.Plugins[nama]) || null;
  }

  function pastikanShJadwal() {
    if (window.ShJadwal) return Promise.resolve(window.ShJadwal);
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = '/aplikasi/sholat.js?v=20261228d';
      s.onload = function () { window.ShJadwal ? res(window.ShJadwal) : rej(new Error('sholat.js kosong')); };
      s.onerror = function () { rej(new Error('sholat.js gagal dimuat')); };
      document.head.appendChild(s);
    });
  }

  /* ---------- Plugin native AlarmSholat (paket 1.4+) ----------
     Kontrak: getState(), setBunyi({waktu,kunci}),
     setSahurMode({hanyaRamadhan}) (1.42+),
     setKotaManual({id,nama,label}),
     setStateAwal({kotaId,kotaNama,label,sumber,bunyi,sahurHanyaRamadhan}),
     deteksiLokasi(), tesAlarm({bunyi}), jadwalkanUlang().
     State: {kotaId,kotaNama,label,sumber,lat,lng,bunyi,
     berikutnya:{nama,jam,epoch}|null}. */
  function pluginAlarm() {
    return plugin('AlarmSholat');
  }

  /* Kota tersimpan web: ShJadwal bila sudah termuat, selain itu
     localStorage 'hisa_aplikasi_kota' langsung (null bila belum ada). */
  function kotaWeb() {
    try {
      if (window.ShJadwal && window.ShJadwal.getKota) {
        var k = window.ShJadwal.getKota();
        if (k && k.id) return k;
      }
    } catch (e) {}
    try {
      var s = JSON.parse(localStorage.getItem('hisa_aplikasi_kota') || 'null');
      if (s && s.id) return s;
    } catch (e) {}
    return null;
  }
  function labelKotaWeb(k) {
    if (!k) return '';
    try { if (window.ShJadwal && window.ShJadwal.labelKota) return window.ShJadwal.labelKota(k); } catch (e) {}
    return k.label || k.lokasi || '';
  }

  /* Koordinat lokasi bersama web (hisa_lokasi_v1) untuk mesin native:
     alarm/widget menghitung jadwal dari koordinat yang sama persis
     dengan halaman web (metode NU tanpa ihtiyat). Pilihan manual DESA
     tanpa titik tengah tidak memblokir koordinat GPS tersimpan;
     pilihan kota/kecamatan tetap null agar native memakai cadangan
     kabupaten/kota. Cermin persis lokasiKoordinat() di sholat.js. */
  function manualDesaTanpaTitik(o) {
    if (!o || o.sumber !== 'manual') return false;
    if (o.tingkatManual) return o.tingkatManual === 'desa';
    var nama = String(o.nama || '').trim();
    return !!nama && nama.indexOf(',') > 0 && !/^kec\./i.test(nama);
  }
  function lokasiBersamaWeb() {
    try {
      var o = JSON.parse(localStorage.getItem('hisa_lokasi_v1') || 'null');
      if (o && typeof o === 'object') {
        if (typeof o.lat === 'number' && isFinite(o.lat)
            && typeof o.lng === 'number' && isFinite(o.lng)) {
          return {
            lat: o.lat, lng: o.lng,
            ketinggian: (typeof o.ketinggian === 'number' && isFinite(o.ketinggian))
              ? o.ketinggian : null
          };
        }
        if (!manualDesaTanpaTitik(o)) return null;
      }
    } catch (e) {}
    try {
      var k = JSON.parse(localStorage.getItem('hisa_aplikasi_koordinat') || 'null');
      if (k && typeof k.lat === 'number' && typeof k.lng === 'number') {
        return { lat: k.lat, lng: k.lng, ketinggian: null };
      }
    } catch (e) {}
    return null;
  }
  function sinkronKoordinatKeNative() {
    var P = pluginAlarm();
    if (!P || !P.setKoordinat) return Promise.resolve(false);
    var loc = lokasiBersamaWeb();
    return P.setKoordinat(loc
      ? { lat: loc.lat, lng: loc.lng, ketinggian: loc.ketinggian }
      : { lat: null, lng: null, ketinggian: null })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  /* Migrasi sekali jalan ke plugin: kota tersimpan web + pilihan bunyi
     (bacaMode) dikirim lewat setStateAwal. Tanda selesai hanya ditulis
     bila pengiriman berhasil; gagal berarti dicoba lagi kesempatan
     berikutnya. Panggilan bersamaan digabung dalam satu janji. */
  var KUNCI_MIGRASI = 'hisa_native_migrasi_v1';
  var janjiMigrasi = null;
  function pastikanMigrasi() {
    var P = pluginAlarm();
    if (!P || !P.setStateAwal) return Promise.resolve(false);
    try { if (localStorage.getItem(KUNCI_MIGRASI) === '1') return Promise.resolve(true); } catch (e) {}
    if (janjiMigrasi) return janjiMigrasi;
    janjiMigrasi = (async function () {
      try {
        var kota = kotaWeb();
        if (!kota) {
          try { var Sh = await pastikanShJadwal(); kota = Sh.getKota(); } catch (e) {}
        }
        if (!kota || !kota.id) return false;
        var locAwal = lokasiBersamaWeb();
        await P.setStateAwal({
          kotaId: String(kota.id),
          kotaNama: kota.lokasi || '',
          label: labelKotaWeb(kota),
          sumber: kota.sumber || 'bawaan',
          lat: locAwal ? locAwal.lat : null,
          lng: locAwal ? locAwal.lng : null,
          ketinggian: locAwal ? locAwal.ketinggian : null,
          bunyi: bacaMode(),
          sahurHanyaRamadhan: bacaSahurRamadhan()
        });
        try { localStorage.setItem(KUNCI_MIGRASI, '1'); } catch (e) {}
        return true;
      } catch (e) {
        return false;
      }
    })();
    janjiMigrasi.then(function (ok) { if (!ok) janjiMigrasi = null; });
    return janjiMigrasi;
  }

  /* Selaraskan pilihan Sahur web -> native (bunyi + hanya-Ramadhan).
     Perlu karena migrasi awal hanya sekali: pilihan Sahur yang dibuat
     di aplikasi <=1.41 (plugin menolak waktu 'sahur') baru sampai ke
     native sesudah update 1.42 lewat sinkronisasi ini. Plugin lama
     tanpa setSahurMode dilewati diam-diam; setBunyi sahur ke plugin
     lama ditolak plugin itu sendiri tanpa galat. */
  function sinkronSahur() {
    var P = pluginAlarm();
    if (!P || !P.setSahurMode) return Promise.resolve(false);
    return P.setSahurMode({ hanyaRamadhan: bacaSahurRamadhan() })
      .then(function () {
        return P.setBunyi ? P.setBunyi({ waktu: 'sahur', kunci: bacaMode().sahur }) : null;
      })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  /* Selaraskan SEMUA pilihan bunyi web -> native. Kunci yang ada di
     localStorage berarti pengguna pernah memilih sendiri: diteruskan
     apa adanya. Kunci yang tidak ada berarti belum pernah mengatur:
     native diset 'notifikasi' (bawaan baru 27 Des 2026), menimpa
     bawaan bunyi lama yang dulu ikut termigrasi ke plugin. Dengan
     begitu pengguna lama yang belum pernah mengatur tidak lagi
     dibunyikan otomatis, sedangkan pilihan sendiri tidak berubah. */
  function sinkronModeKeNative() {
    var P = pluginAlarm();
    if (!P || !P.setBunyi) return Promise.resolve(false);
    var o = {};
    try { o = JSON.parse(localStorage.getItem(KUNCI_MODE) || '{}') || {}; } catch (e) {}
    var mode = bacaMode();
    var semua = {};
    WAKTU.forEach(function (w) {
      var k = w[0];
      semua[k] = Object.prototype.hasOwnProperty.call(o, k) ? mode[k] : 'notifikasi';
    });
    if (P.setSemuaBunyi) {
      return P.setSemuaBunyi({ bunyi: semua })
        .then(function () { return true; })
        .catch(function () { return false; });
    }
    return Promise.all(WAKTU.map(function (w) {
      return P.setBunyi({ waktu: w[0], kunci: semua[w[0]] }).catch(function () { return null; });
    })).then(function () { return true; }).catch(function () { return false; });
  }

  /* Tes bunyi alarm (plugin menjadwalkannya 15 detik lagi). Parameter
     bunyi (kunci PILIHAN_TES) memilih suara yang dites; tanpa parameter
     plugin memakai bunyi Maghrib terpilih seperti perilaku lama.
     Mengembalikan false bila plugin tidak ada (perlu update aplikasi). */
  function tesAlarm(bunyi) {
    var P = pluginAlarm();
    if (!P || !P.tesAlarm) return Promise.resolve(false);
    var opsi = (bunyi && PILIHAN_TES.indexOf(bunyi) >= 0) ? { bunyi: bunyi } : {};
    return P.tesAlarm(opsi)
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  /* State native (termasuk alarm berikutnya); null tanpa plugin. */
  function getStateNative() {
    var P = pluginAlarm();
    if (!P || !P.getState) return Promise.resolve(null);
    return P.getState()
      .then(function (s) { return s || null; })
      .catch(function () { return null; });
  }

  /* Pilihan kota manual di web diteruskan ke plugin. Menerima bentuk
     kota web {id,lokasi,label} (atau {kotaId,kotaNama,label}); kota web
     sendiri tetap disimpan pemanggil seperti biasa. Tanpa plugin tidak
     melakukan apa-apa. */
  function setKotaManual(kota) {
    var P = pluginAlarm();
    kota = kota || {};
    var id = kota.id || kota.kotaId;
    if (!P || !P.setKotaManual || !id) return Promise.resolve(false);
    var nama = kota.lokasi || kota.kotaNama || kota.nama || '';
    var label = kota.label || nama;
    var adaTitik = typeof kota.lat === 'number' && isFinite(kota.lat)
      && typeof kota.lng === 'number' && isFinite(kota.lng);
    /* Desa manual yang titik tengahnya gagal diambil: teruskan
       koordinat GPS tersimpan ke native, jangan null — null akan
       membuang koordinat native dan alarm/widget jatuh ke cadangan
       kabupaten, balapan dengan sinkronKoordinatKeNative(). */
    var cadanganGps = (!adaTitik && manualDesaTanpaTitik({
      sumber: 'manual', tingkatManual: kota.tingkatManual || null, nama: label
    })) ? lokasiBersamaWeb() : null;
    return pastikanMigrasi()
      .then(function () {
        return P.setKotaManual({
          id: String(id), nama: nama, label: label,
          lat: adaTitik ? kota.lat : (cadanganGps ? cadanganGps.lat : null),
          lng: adaTitik ? kota.lng : (cadanganGps ? cadanganGps.lng : null),
          ketinggian: (typeof kota.ketinggian === 'number' && isFinite(kota.ketinggian))
            ? kota.ketinggian : (cadanganGps ? cadanganGps.ketinggian : null)
        });
      })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  /* Kompatibilitas aplikasi lama: pilihan muadzin baru (adzan_mishary dst.)
     berkas suaranya baru tertanam di AAB 1.3 (versionCode 5). Di aplikasi
     1.2 ke bawah berkas itu tidak ada sehingga alarm bisa senyap — untuk
     itu bunyi adzan apa pun dipetakan ke berkas lama 'adzan.mp3' yang
     memang tertanam di sana. Pilihan pengguna tetap tersimpan apa adanya
     dan berlaku penuh sesudah update ke 1.3. */
  var versiNative = null;
  function bunyiUntukNative(m) {
    if (m.indexOf('adzan') !== 0) return Promise.resolve(m);
    if (versiNative !== null) return Promise.resolve(versiNative >= 5 ? m : 'adzan');
    var App = plugin('App');
    if (!App || !App.getInfo) { versiNative = 0; return Promise.resolve('adzan'); }
    return App.getInfo().then(function (info) {
      versiNative = parseInt(info && info.build, 10) || 0;
      return versiNative >= 5 ? m : 'adzan';
    }).catch(function () { versiNative = 0; return 'adzan'; });
  }

  var kanalSiap = false;
  function buatKanal(LN) {
    if (kanalSiap) return Promise.resolve();
    var bunyiKanal = ['adzan', 'adzan_mishary', 'adzan_makkah', 'adzan_kurdi', 'adzan_subuh_mishary', 'adzan_subuh_makkah', 'tarhim', 'bawaan', 'notifikasi'];
    return Promise.all(bunyiKanal.map(function (b) {
      var kanal = {
        id: 'sholat-' + b,
        name: 'Pengingat Waktu Shalat — ' + (LABEL_BUNYI[b] || 'Adzan'),
        description: 'Alarm waktu shalat HISANIYAH dengan bunyi ' + (LABEL_BUNYI[b] || 'Adzan').toLowerCase(),
        importance: b === 'notifikasi' ? 4 : 5,
        visibility: 1,
        vibration: b !== 'notifikasi'
      };
      /* Tanpa sound = kanal tanpa bunyi (Notifikasi saja). */
      if (b !== 'bawaan' && b !== 'notifikasi') kanal.sound = b + '.mp3';
      return LN.createChannel(kanal).catch(function () {});
    })).then(function () { kanalSiap = true; });
  }

  /* Batalkan sisa pending LocalNotifications jalur lama (rentang id
     kita) sekali jalan begitu plugin native AlarmSholat terdeteksi,
     agar tidak berbunyi bersama alarm native. Hanya ditandai selesai
     bila pemeriksaan/pembatalan berhasil; gagal dicoba lagi nanti. */
  var KUNCI_LN_LAMA = 'hisa_ln_lama_dibatalkan_v1';
  var janjiBatalLN = null;
  function batalkanPendingLama() {
    try { if (localStorage.getItem(KUNCI_LN_LAMA) === '1') return Promise.resolve(true); } catch (e) {}
    if (janjiBatalLN) return janjiBatalLN;
    var LN = plugin('LocalNotifications');
    if (!LN || !LN.getPending || !LN.cancel) return Promise.resolve(false);
    janjiBatalLN = LN.getPending().then(function (tertunda) {
      var lama = ((tertunda && tertunda.notifications) || [])
        .filter(function (n) { return n.id >= ID_DASAR && n.id < ID_DASAR + 1000; })
        .map(function (n) { return { id: n.id }; });
      return lama.length ? LN.cancel({ notifications: lama }) : null;
    }).then(function () {
      try { localStorage.setItem(KUNCI_LN_LAMA, '1'); } catch (e) {}
      return true;
    }).catch(function () { janjiBatalLN = null; return false; });
    return janjiBatalLN;
  }

  var sedangJadwal = false;
  function tandaJadwal(kotaId, mode) {
    return kotaId + '|v4|' + WAKTU.map(function (w) { return mode[w[0]]; }).join(',')
      + '|sahurRamadhan=' + (bacaSahurRamadhan() ? '1' : '0');
  }

  /* Jadwalkan ulang notifikasi 7 hari ke depan. paksa=true melewati jeda
     12 jam (dipakai saat pilihan bunyi/kota berubah). Kegagalan apa pun
     diam-diam diabaikan — alarm tidak pernah mengganggu halaman. */
  function jadwalkanUlang(paksa) {
    var P = pluginAlarm();
    if (P && P.jadwalkanUlang) {
      /* Native 1.4+: plugin yang menjadwalkan alarm sistem; jalur
         LocalNotifications web TIDAK dipakai agar tidak dobel. Tanda
         jadwal tetap dicatat agar pemeriksaan kota saat halaman kembali
         terlihat tidak memanggil berulang tanpa perubahan. */
      return batalkanPendingLama()
        .then(function () { return pastikanMigrasi(); })
        .then(function () { return sinkronKoordinatKeNative(); })
        .then(function () { return sinkronModeKeNative(); })
        .then(function () { return sinkronSahur(); })
        .then(function () { return P.jadwalkanUlang(); })
        .then(function () {
          try {
            var kota = kotaWeb();
            if (kota && kota.id) {
              localStorage.setItem(KUNCI_JADWAL, JSON.stringify({ ts: Date.now(), tanda: tandaJadwal(kota.id, bacaMode()) }));
            }
          } catch (e) {}
          return true;
        })
        .catch(function () { return false; });
    }
    var LN = plugin('LocalNotifications');
    if (!LN || sedangJadwal) return Promise.resolve(false);
    sedangJadwal = true;
    return (async function () {
      try {
        var izin = await LN.checkPermissions();
        if (!izin || izin.display !== 'granted') {
          var sudahDiminta = false;
          try { sudahDiminta = localStorage.getItem('hisa_alarm_izin_diminta') === '1'; } catch (e) {}
          if (sudahDiminta && !paksa) return false;
          try { localStorage.setItem('hisa_alarm_izin_diminta', '1'); } catch (e) {}
          izin = await LN.requestPermissions();
          if (!izin || izin.display !== 'granted') return false;
        }
        var Sh = await pastikanShJadwal();
        var kota = Sh.getKota();
        var mode = bacaMode();
        var tanda = tandaJadwal(kota.id, mode);
        if (!paksa) {
          try {
            var terakhir = JSON.parse(localStorage.getItem(KUNCI_JADWAL) || 'null');
            if (terakhir && terakhir.tanda === tanda && Date.now() - terakhir.ts < 12 * 3600 * 1000) return true;
          } catch (e) {}
        }
        await buatKanal(LN);
        /* Batalkan jadwal alarm lama milik kita saja (rentang id khusus). */
        try {
          var tertunda = await LN.getPending();
          var lama = ((tertunda && tertunda.notifications) || [])
            .filter(function (n) { return n.id >= ID_DASAR && n.id < ID_DASAR + 1000; })
            .map(function (n) { return { id: n.id }; });
          if (lama.length) await LN.cancel({ notifications: lama });
        } catch (e) {}
        var labelKota = Sh.labelKota(kota);
        var petaBunyi = {};
        await Promise.all(WAKTU.map(function (w) {
          return bunyiUntukNative(mode[w[0]]).then(function (b) {
            /* Berkas sahur.mp3 baru tertanam di AAB 1.42; jalur lama ini
               hanya jalan di aplikasi <=1.3, jadi Suara Sahur dipetakan
               ke Alarm Bawaan HP agar alarmnya tetap berbunyi. */
            petaBunyi[w[0]] = (b === 'sahur' || b === 'sahur_tasahharu') ? 'bawaan' : b;
          });
        }));
        var daftar = [];
        var sekarang = new Date();
        for (var h = 0; h < 7; h++) {
          var tanggal = new Date(sekarang);
          tanggal.setDate(tanggal.getDate() + h);
          var hasil = null;
          try { hasil = await Sh.jadwalHari(kota.id, tanggal); } catch (e) {}
          if (!hasil || !hasil.jadwal) continue;
          WAKTU.forEach(function (w, idx) {
            var kunci = w[0], nama = w[1];
            var m = petaBunyi[kunci] || mode[kunci];
            if (m === 'senyap') return;
            /* Sahur = Imsak - 40 menit; hanya Ramadhan bila dipilih. */
            var jam = kunci === 'sahur' ? jamSahur(hasil.jadwal.imsak) : hasil.jadwal[kunci];
            if (!jam) return;
            if (kunci === 'sahur' && bacaSahurRamadhan() && bulanHijriah(tanggal) !== 9) return;
            var bagian = String(jam).split(':').map(Number);
            if (!isFinite(bagian[0]) || !isFinite(bagian[1])) return;
            var t = new Date(tanggal);
            t.setHours(bagian[0], bagian[1], 0, 0);
            if (t <= sekarang) return;
            var notif = {
              id: ID_DASAR + h * 10 + idx,
              title: 'Waktu ' + nama + ' telah tiba',
              body: 'Pukul ' + jam + ' · ' + labelKota,
              schedule: { at: t, allowWhileIdle: true },
              channelId: 'sholat-' + m,
              smallIcon: 'ic_stat_sholat',
              largeIcon: 'ic_notif_logo',
              iconColor: '#016767',
              extra: { waktu: kunci, bunyi: m }
            };
            if (m !== 'bawaan' && m !== 'notifikasi') notif.sound = m + '.mp3';
            daftar.push(notif);
          });
        }
        if (daftar.length) await LN.schedule({ notifications: daftar });
        try { localStorage.setItem(KUNCI_JADWAL, JSON.stringify({ ts: Date.now(), tanda: tanda })); } catch (e) {}
        return true;
      } catch (e) {
        return false;
      } finally {
        sedangJadwal = false;
      }
    })();
  }

  /* Status izin sistem untuk baris Pengaturan Lanjutan.
     Mengembalikan null di web biasa. */
  function statusIzin() {
    var P = plugin('IzinSistem');
    if (!P) return Promise.resolve(null);
    return P.statusIzin().catch(function () { return null; });
  }

  /* Info merek/model + status izin dari plugin native, untuk panduan
     Pengaturan Lanjutan yang sesuai HP pengguna. Null di web biasa atau
     aplikasi lama yang belum mempunyai metode ini. */
  function infoPerangkat() {
    var P = plugin('IzinSistem');
    if (!P || !P.infoPerangkat) return Promise.resolve(null);
    return P.infoPerangkat().catch(function () { return null; });
  }

  /* Buka layar khas merek: 'autostart' | 'baterai' | 'popup'. Plugin
     memeriksa layar yang benar-benar ada di HP dan jatuh aman ke Info
     aplikasi. Aplikasi lama belum punya metode ini, jadi dipakai jalur
     bukaPengaturan lama sebagai cadangan. */
  function bukaPengaturanOem(jenis) {
    var P = plugin('IzinSistem');
    if (!P) return Promise.resolve(false);
    if (P.bukaPengaturanOem) {
      return P.bukaPengaturanOem({ jenis: jenis })
        .then(function (h) { return !h || h.berhasil !== false; })
        .catch(function () { return false; });
    }
    return P.bukaPengaturan({ tujuan: jenis })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  /* Buka pengaturan sistem Android: 'notifikasi' | 'alarm' | 'baterai' |
     'autostart' | 'popup' | 'aplikasi'. Tiga tujuan tengah diarahkan ke
     layar yang tepat untuk merek HP pengguna. False di web biasa. */
  function bukaPengaturan(tujuan) {
    if (tujuan === 'baterai' || tujuan === 'autostart' || tujuan === 'popup') {
      return bukaPengaturanOem(tujuan);
    }
    var P = plugin('IzinSistem');
    if (!P) return Promise.resolve(false);
    return P.bukaPengaturan({ tujuan: tujuan })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  window.HisaAlarm = {
    WAKTU: WAKTU,
    MODE_BAWAAN: MODE_BAWAAN,
    LABEL_BUNYI: LABEL_BUNYI,
    PILIHAN: PILIHAN,
    PILIHAN_BIASA: PILIHAN_BIASA,
    PILIHAN_SUBUH: PILIHAN_SUBUH,
    PILIHAN_SAHUR: PILIHAN_SAHUR,
    PILIHAN_TES: PILIHAN_TES,
    pilihanUntuk: pilihanUntuk,
    pilihanTampilUntuk: pilihanTampilUntuk,
    SUMBER_PRATINJAU: SUMBER_PRATINJAU,
    bacaMode: bacaMode,
    simpanMode: simpanMode,
    bacaSahurRamadhan: bacaSahurRamadhan,
    simpanSahurRamadhan: simpanSahurRamadhan,
    jamSahur: jamSahur,
    jadwalkanUlang: jadwalkanUlang,
    statusIzin: statusIzin,
    infoPerangkat: infoPerangkat,
    bukaPengaturanOem: bukaPengaturanOem,
    bukaPengaturan: bukaPengaturan,
    tesAlarm: tesAlarm,
    getStateNative: getStateNative,
    setKotaManual: setKotaManual,
    adaNative: !!pluginAlarm(),
    isNative: isNative
  };

  if (isNative) {
    /* Aplikasi dibuka: segarkan jadwal (berjeda 12 jam bila tidak berubah).
       Kota berubah di tengah sesi terdeteksi saat halaman kembali terlihat. */
    jadwalkanUlang(false);
    var periksaKota = function () {
      if (document.hidden || !window.ShJadwal) return;
      try {
        var terakhir = JSON.parse(localStorage.getItem(KUNCI_JADWAL) || 'null');
        var tanda = tandaJadwal(window.ShJadwal.getKota().id, bacaMode());
        if (!terakhir || terakhir.tanda !== tanda) jadwalkanUlang(true);
      } catch (e) {}
    };
    document.addEventListener('visibilitychange', periksaKota);
    window.addEventListener('pageshow', periksaKota);

    /* Koreksi lokasi OTOMATIS di semua halaman aplikasi (19 Des 2026,
       perintah tuan besar: pengguna tidak boleh disuruh memilih manual).
       Dulu deteksi hanya berjalan di Beranda/Jadwal Sholat, jadi label
       keliru tersimpan ("Ganjaran, Kab. Pemalang" untuk koordinat Malang)
       tidak pernah terkoreksi selama pengguna berada di halaman lain.
       Kini alarm.js — dimuat native.js di SEMUA halaman native — sesudah
       halaman dimuat menjalankan deteksiLokasi() diam-diam: maks. sekali
       per 10 menit, hanya bila izin lokasi sudah pernah diberikan (tidak
       pernah memunculkan permintaan izin sendiri), gerbang akurasi 1 km
       tetap berlaku sehingga pilihan manual hanya ditimpa tangkapan yang
       lolos gerbang. Kota berubah → jadwal alarm dipasang ulang dan
       halaman diberi tahu lewat peristiwa 'hisa:kota-berubah'. */
    var sedangKoreksi = false;
    /* Label lama format "Desa, Kab./Kota X" harus disegarkan jadi
       "Desa, Kecamatan" secepatnya: jeda 10 menit dilewati khusus untuk
       label lama itu, supaya pengguna tidak menunggu/menyentuh apa pun. */
    var labelLamaKabupaten = function () {
      var k = kotaWeb();
      return /,\s*(Kab\.|Kota)\s+/i.test(labelKotaWeb(k));
    };
    var koreksiLokasi = function () {
      if (sedangKoreksi || document.hidden) return;
      try {
        var cekTerakhir = parseInt(localStorage.getItem('hisa_lokasi_cek_terakhir') || '0', 10) || 0;
        if (Date.now() - cekTerakhir < 10 * 60 * 1000 && !labelLamaKabupaten()) return;
      } catch (e) {}
      sedangKoreksi = true;
      (async function () {
        try {
          var Geo = plugin('Geolocation');
          if (Geo && Geo.checkPermissions) {
            var izin = await Geo.checkPermissions();
            if (!izin || izin.location !== 'granted') return;
          }
          try { localStorage.setItem('hisa_lokasi_cek_terakhir', String(Date.now())); } catch (e) {}
          var P = pluginAlarm();
          if (P && P.deteksiLokasi) {
            /* Native 1.4+: deteksi didelegasikan ke plugin (jeda 10 menit
               dan syarat izin lokasi sudah diberikan sama seperti jalur
               lama). Hasilnya state native; label/kota diselaraskan ke
               localStorage web dan halaman diberi tahu bila berubah. */
            var sebelumN = kotaWeb();
            var state = await P.deteksiLokasi();
            if (state && state.kotaId) {
              var labelN = state.label || state.kotaNama || '';
              if (!sebelumN || String(state.kotaId) !== String(sebelumN.id) || labelN !== labelKotaWeb(sebelumN)) {
                var kotaBaru = { id: String(state.kotaId), lokasi: state.kotaNama || '', label: labelN, sumber: state.sumber || 'gps' };
                try {
                  if (window.ShJadwal && window.ShJadwal.setKota) window.ShJadwal.setKota(kotaBaru);
                  else localStorage.setItem('hisa_aplikasi_kota', JSON.stringify(kotaBaru));
                } catch (e) {}
                try {
                  var locN = JSON.parse(localStorage.getItem('hisa_lokasi_v1') || 'null');
                  if (locN) { locN.nama = labelN; localStorage.setItem('hisa_lokasi_v1', JSON.stringify(locN)); }
                } catch (e) {}
                jadwalkanUlang(true);
                try { window.dispatchEvent(new CustomEvent('hisa:kota-berubah', { detail: kotaBaru })); } catch (e) {}
              }
            }
            return;
          }
          var Sh = await pastikanShJadwal();
          var sebelum = Sh.getKota();
          var hasil = await Sh.deteksiLokasi();
          if (hasil && hasil.diterapkan && (hasil.id !== sebelum.id || Sh.labelKota(hasil) !== Sh.labelKota(sebelum))) {
            /* Selaraskan nama lokasi bersama (hisa_lokasi_v1) yang dibaca
               Pengaturan lebih dulu daripada label kota — di sanalah label
               "Kab. Pemalang" lama ikut tersimpan. */
            try {
              var loc = JSON.parse(localStorage.getItem('hisa_lokasi_v1') || 'null');
              if (loc) { loc.nama = Sh.labelKota(hasil); localStorage.setItem('hisa_lokasi_v1', JSON.stringify(loc)); }
            } catch (e) {}
            jadwalkanUlang(true);
            try { window.dispatchEvent(new CustomEvent('hisa:kota-berubah', { detail: hasil })); } catch (e) {}
          }
        } catch (e) { /* koreksi otomatis tidak pernah mengganggu halaman */ }
        finally { sedangKoreksi = false; }
      })();
    };
    setTimeout(koreksiLokasi, 2000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) koreksiLokasi(); });
    window.addEventListener('pageshow', koreksiLokasi);
  }
})();
