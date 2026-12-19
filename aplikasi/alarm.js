/* Mesin alarm jadwal sholat HISANIYAH (paket 1.2, pola NU Online).
   - Satu sumber kebenaran pilihan bunyi: localStorage 'hisa_notif_sholat',
     objek kunci waktu -> 'tarhim' | 'adzan' | 'bedug' | 'kentongan' |
     'bawaan' | 'senyap'. Dipakai bersama halaman Pengaturan (panel
     Notifikasi Waktu Shalat), halaman Jadwal Sholat, dan halaman pilihan
     bunyi (/aplikasi/jadwal-sholat/bunyi/). Format lama dibaca juga:
     'notif' -> 'bawaan', boolean false -> 'senyap', true -> bawaan waktu itu.
   - Bawaan pola NU Online: Imsak=Tarhim, Subuh/Zuhur/Ashar/Maghrib/Isya'=Adzan,
     Terbit/Dhuha=Notifikasi Bawaan. Pilihan tersimpan pengguna tidak ditimpa.
   - Di aplikasi Android (native): membuat kanal notifikasi per bunyi
     (bunyi dari res/raw), lalu menjadwalkan notifikasi 7 hari ke depan dari
     jadwal MyQuran kota tersimpan (ShJadwal di sholat.js). 'senyap' tidak
     dijadwalkan. Jadwal ulang saat aplikasi dibuka, pilihan bunyi berubah,
     dan kota berubah (diperiksa saat halaman kembali terlihat).
   - Di web biasa modul ini hanya menyediakan baca/simpan pilihan bunyi;
     penjadwalan dan izin sistem hanya berjalan di aplikasi Android.
   Dimuat oleh native.js (khusus native) dan langsung oleh halaman
   Pengaturan; penjaga window.HisaAlarm mencegah muat ganda. */
(function () {
  'use strict';
  if (window.HisaAlarm) return;

  var WAKTU = [
    ['imsak', 'Imsak'], ['subuh', 'Subuh'], ['terbit', 'Terbit'], ['dhuha', 'Dhuha'],
    ['dzuhur', 'Zuhur'], ['ashar', 'Ashar'], ['maghrib', 'Maghrib'], ['isya', "Isya'"]
  ];
  var MODE_BAWAAN = {
    imsak: 'tarhim', subuh: 'adzan', terbit: 'bawaan', dhuha: 'bawaan',
    dzuhur: 'adzan', ashar: 'adzan', maghrib: 'adzan', isya: 'adzan'
  };
  var LABEL_BUNYI = {
    tarhim: 'Tarhim', adzan: 'Adzan', bedug: 'Bedug',
    kentongan: 'Kentongan', bawaan: 'Notifikasi Bawaan', senyap: 'Senyap'
  };
  var PILIHAN = ['tarhim', 'adzan', 'bedug', 'kentongan', 'bawaan', 'senyap'];
  /* Pratinjau bunyi di web/aplikasi (adzan dari sumber yang sama dengan
     halaman Jadwal Sholat; tarhim/bedug/kentongan berkas sendiri). */
  var SUMBER_PRATINJAU = {
    adzan: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    tarhim: '/assets/audio/tarhim.mp3',
    bedug: '/assets/audio/bedug.mp3',
    kentongan: '/assets/audio/kentongan.mp3'
  };
  var KUNCI_MODE = 'hisa_notif_sholat';
  var KUNCI_JADWAL = 'hisa_alarm_terakhir';
  var ID_DASAR = 770000; /* rentang id notifikasi alarm sholat: 770000..770999 */

  function modeSah(v) { return PILIHAN.indexOf(v) >= 0; }

  function bacaMode() {
    var o = {};
    try { o = JSON.parse(localStorage.getItem(KUNCI_MODE) || '{}') || {}; } catch (e) {}
    var hasil = {};
    WAKTU.forEach(function (w) {
      var k = w[0], v = o[k];
      if (modeSah(v)) hasil[k] = v;
      else if (v === 'notif') hasil[k] = 'bawaan';
      else if (v === false) hasil[k] = 'senyap';
      else hasil[k] = MODE_BAWAAN[k];
    });
    return hasil;
  }

  function simpanMode(kunci, mode) {
    if (!modeSah(mode)) return bacaMode();
    var o = {};
    try { o = JSON.parse(localStorage.getItem(KUNCI_MODE) || '{}') || {}; } catch (e) {}
    o[kunci] = mode;
    try { localStorage.setItem(KUNCI_MODE, JSON.stringify(o)); } catch (e) {}
    jadwalkanUlang(true);
    return bacaMode();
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
      s.src = '/aplikasi/sholat.js';
      s.onload = function () { window.ShJadwal ? res(window.ShJadwal) : rej(new Error('sholat.js kosong')); };
      s.onerror = function () { rej(new Error('sholat.js gagal dimuat')); };
      document.head.appendChild(s);
    });
  }

  var kanalSiap = false;
  function buatKanal(LN) {
    if (kanalSiap) return Promise.resolve();
    var bunyiKanal = ['tarhim', 'adzan', 'bedug', 'kentongan', 'bawaan'];
    return Promise.all(bunyiKanal.map(function (b) {
      var kanal = {
        id: 'sholat-' + b,
        name: 'Pengingat Waktu Shalat — ' + LABEL_BUNYI[b],
        description: 'Alarm waktu shalat HISANIYAH dengan bunyi ' + LABEL_BUNYI[b].toLowerCase(),
        importance: 5,
        visibility: 1,
        vibration: true
      };
      if (b !== 'bawaan') kanal.sound = b + '.mp3';
      return LN.createChannel(kanal).catch(function () {});
    })).then(function () { kanalSiap = true; });
  }

  var sedangJadwal = false;
  function tandaJadwal(kotaId, mode) {
    return kotaId + '|' + WAKTU.map(function (w) { return mode[w[0]]; }).join(',');
  }

  /* Jadwalkan ulang notifikasi 7 hari ke depan. paksa=true melewati jeda
     12 jam (dipakai saat pilihan bunyi/kota berubah). Kegagalan apa pun
     diam-diam diabaikan — alarm tidak pernah mengganggu halaman. */
  function jadwalkanUlang(paksa) {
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
            var m = mode[kunci];
            if (m === 'senyap') return;
            var jam = hasil.jadwal[kunci];
            if (!jam) return;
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
              iconColor: '#016767',
              extra: { waktu: kunci, bunyi: m }
            };
            if (m !== 'bawaan') notif.sound = m + '.mp3';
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

  /* Buka pengaturan sistem Android: 'notifikasi' | 'alarm' | 'baterai' |
     'autostart' | 'aplikasi'. Mengembalikan false di web biasa. */
  function bukaPengaturan(tujuan) {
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
    SUMBER_PRATINJAU: SUMBER_PRATINJAU,
    bacaMode: bacaMode,
    simpanMode: simpanMode,
    jadwalkanUlang: jadwalkanUlang,
    statusIzin: statusIzin,
    bukaPengaturan: bukaPengaturan,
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
  }
})();
