/* ===== Pemutar murottal bersama (persisten antarhalaman) — HISANIYAH =====
   Satu-satunya sumber audio untuk halaman Al-Quran. Status pemutaran disimpan
   di sessionStorage 'hisa_player' sehingga bilah mini tetap muncul dan posisi
   terakhir tersimpan saat pengguna berpindah halaman aplikasi.
   Di aplikasi Android (AAB v3+): pemutaran dijalankan layanan native
   (plugin AudioPlayer, Media3) — suara TIDAK putus saat pindah halaman,
   tetap bunyi saat layar mati, dan ada kontrol di notifikasi/layar kunci.
   Di web biasa: elemen <audio> halaman dipakai; suara berhenti sesaat ketika
   halaman berganti (elemen audio halaman lama dilepas), lalu halaman baru
   melanjutkan dari posisi tersimpan. */
(function () {
  'use strict';
  if (window.HisaPlayer) return; /* singleton: jangan dimuat dua kali */

  var QARI = {
    '01': ['Abdullah-Al-Juhany', 'Abdullah Al-Juhany'],
    '02': ['Abdul-Muhsin-Al-Qasim', 'Abdul Muhsin Al-Qasim'],
    '03': ['Abdurrahman-as-Sudais', 'Abdurrahman as-Sudais'],
    '04': ['Ibrahim-Al-Dossari', 'Ibrahim Al-Dossari'],
    '05': ['Misyari-Rasyid-Al-Afasi', 'Misyari Rasyid Al-Afasi'],
    '06': ['Yasser-Al-Dosari', 'Yasser Al-Dosari']
  };
  var KUNCI = 'hisa_player';

  var audio = new Audio();
  audio.preload = 'auto';

  /* ===== Lapisan native (aplikasi Android, plugin AudioPlayer) ===== */
  var AP = null;
  try {
    if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.AudioPlayer) AP = Capacitor.Plugins.AudioPlayer;
  } catch (e) {}
  var IDA = 'murottal';
  var nAda = false;         /* sumber native sudah dibuat di halaman ini */
  var nUrl = '';            /* URL yang sedang dimuat layanan native */
  var nMain = false;        /* status main menurut layanan native */
  var nPos = 0, nDur = 0;   /* posisi & durasi terakhir dari layanan native */
  var nDengarPasang = false;
  var nSeekTertunda = -1;
  var nGenerasi = 0;        /* naik tiap perintah putar baru; pemulihan lama tidak boleh menimpa */
  var nPollId = null;

  var st = null;        /* status tersimpan; null = tidak ada pemutaran */
  var galatBeruntun = 0;
  var simpanTerakhir = 0;

  function pad3(n) { return ('00' + n).slice(-3); }
  function qariKini() {
    var q = null;
    try { q = localStorage.getItem('hisa_qari'); } catch (e) {}
    return (q && QARI[q]) ? q : '05';
  }
  function bacaStatus() {
    try {
      var v = sessionStorage.getItem(KUNCI);
      var s = v ? JSON.parse(v) : null;
      return (s && s.jenis && QARI[s.qari || '05']) ? s : null;
    } catch (e) { return null; }
  }
  function simpan() {
    try {
      if (st) {
        st.posisiDetik = AP ? (nPos || st.posisiDetik || 0) : (audio.currentTime || st.posisiDetik || 0);
        sessionStorage.setItem(KUNCI, JSON.stringify(st));
      }
    } catch (e) {}
  }
  function hapusStatus() {
    try { sessionStorage.removeItem(KUNCI); } catch (e) {}
  }

  /* Ayat yang sedang aktif menurut status: {s, n, namaLatin} */
  function ayatKini() {
    if (!st) return null;
    if (st.jenis === 'surah') return { s: st.surah, n: st.ayat, namaLatin: st.namaSurah };
    var a = (st.daftar || [])[st.idx || 0];
    return a ? { s: a.s, n: a.n, namaLatin: a.namaLatin } : null;
  }
  function urlKini() {
    var a = ayatKini();
    if (!a) return '';
    var f = QARI[st.qari] || QARI['05'];
    /* Ali 'Imran 3:1: berkas per-ayat sumber memotong ujung madd "mim"
       di tengah suara (bersambung wasl ke ayat 2), terdengar kepotong
       (keluhan tuan besar 21 Des 2026). Pakai salinan lokal yang ujungnya
       dilembutkan + jeda singkat, untuk semua qari. */
    if (a.s === 3 && a.n === 1) return 'https://hisaniyah.or.id/assets/audio/quran/003001-' + (QARI[st.qari] ? st.qari : '05') + '.mp3';
    return 'https://cdn.equran.id/audio-partial/' + f[0] + '/' + pad3(a.s) + pad3(a.n) + '.mp3';
  }
  function labelKini() {
    if (!st) return '';
    return st.jenis === 'surah' ? ('Surah ' + st.namaSurah) : ('Juz ' + st.juz);
  }
  function totalKini() {
    if (!st) return 0;
    return st.jenis === 'surah' ? (st.total || 0) : ((st.daftar || []).length);
  }
  function statusTeks() {
    var a = ayatKini();
    if (!a) return '—';
    if (st.jenis === 'surah') {
      return st.mode === 'surah'
        ? ('Ayat ' + a.n + ' dari ' + totalKini())
        : ('Ayat ' + a.n);
    }
    return 'Ayat ' + ((st.idx || 0) + 1) + ' dari ' + totalKini() + ' · Surah ' + a.namaLatin + ' ayat ' + a.n;
  }

  function snapshot() {
    if (!st) return { aktif: false };
    var a = ayatKini();
    return {
      aktif: true,
      jenis: st.jenis,
      mode: st.mode,
      surah: st.jenis === 'surah' ? st.surah : (a ? a.s : 0),
      namaSurah: st.jenis === 'surah' ? st.namaSurah : (a ? a.namaLatin : ''),
      ayat: a ? a.n : 0,
      juz: st.juz || 0,
      idx: st.idx || 0,
      total: totalKini(),
      qari: st.qari,
      qariNama: (QARI[st.qari] || QARI['05'])[1],
      label: labelKini(),
      statusTeks: statusTeks(),
      sedangMain: AP ? nMain : (!audio.paused && !audio.ended),
      posisi: AP ? (nPos || 0) : (audio.currentTime || 0),
      durasi: AP ? (nDur || 0) : (audio.duration || 0)
    };
  }

  /* ===== Bilah mini (disuntikkan bila halaman tidak punya #player sendiri) ===== */
  var elMini = null, elMiniJudul = null, elMiniStatus = null, elMiniToggle = null, elMiniIsi = null;

  function suntikGaya() {
    if (document.getElementById('hisa-mini-gaya')) return;
    var s = document.createElement('style');
    s.id = 'hisa-mini-gaya';
    s.textContent =
      '.hisa-mini{position:fixed;left:50%;transform:translateX(-50%);bottom:64px;width:min(560px,calc(100% - 16px));z-index:70;display:flex;align-items:center;gap:8px;background:#0b3d3a;color:#fff;border-radius:16px;padding:10px 12px;box-shadow:0 8px 24px rgba(0,0,0,.3);font-family:inherit;box-sizing:border-box}' +
      '.hisa-mini[hidden]{display:none}' +
      '.hisa-mini .hm-main{flex:0 0 auto;width:42px;height:42px;border-radius:50%;border:none;background:#FE880D;color:#fff;font-size:16px;cursor:pointer;line-height:1}' +
      '.hisa-mini .hm-info{flex:1;min-width:0;cursor:pointer}' +
      '.hisa-mini .hm-judul{font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.hisa-mini .hm-status{font-size:11.5px;color:#bfe3e0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.hisa-mini .hm-nav{flex:0 0 auto;width:32px;height:32px;border-radius:50%;border:1px solid #2a6b66;background:transparent;color:#fff;font-size:12px;cursor:pointer;line-height:1;padding:0}' +
      '.hisa-mini .hm-prog{position:absolute;left:12px;right:12px;top:5px;height:3px;background:rgba(255,255,255,.18);border-radius:99px;overflow:hidden}' +
      '.hisa-mini .hm-prog-isi{height:100%;width:0;background:#FE880D}' +
      'body.hisa-mini-aktif{padding-bottom:150px}';
    document.head.appendChild(s);
  }

  function bangunMini() {
    if (document.getElementById('player')) return; /* halaman baca punya bilah penuh sendiri */
    if (elMini) return;
    suntikGaya();
    elMini = document.createElement('div');
    elMini.className = 'hisa-mini';
    elMini.id = 'hisa-mini';
    elMini.hidden = true;
    elMini.innerHTML =
      '<div class="hm-prog"><div class="hm-prog-isi"></div></div>' +
      '<button type="button" class="hm-main" aria-label="Putar atau jeda">▶</button>' +
      '<div class="hm-info"><div class="hm-judul">Murottal</div><div class="hm-status">—</div></div>' +
      '<button type="button" class="hm-nav" data-arah="-1" aria-label="Ayat sebelumnya">⏮</button>' +
      '<button type="button" class="hm-nav" data-arah="1" aria-label="Ayat berikutnya">⏭</button>' +
      '<button type="button" class="hm-nav hm-tutup" aria-label="Berhenti memutar">✕</button>';
    document.body.appendChild(elMini);
    elMiniJudul = elMini.querySelector('.hm-judul');
    elMiniStatus = elMini.querySelector('.hm-status');
    elMiniToggle = elMini.querySelector('.hm-main');
    elMiniIsi = elMini.querySelector('.hm-prog-isi');
    elMiniToggle.addEventListener('click', function () { HisaPlayer.toggle(); });
    elMini.querySelector('[data-arah="-1"]').addEventListener('click', function () { HisaPlayer.sebelumnya(); });
    elMini.querySelector('[data-arah="1"]').addEventListener('click', function () { HisaPlayer.berikutnya(); });
    elMini.querySelector('.hm-tutup').addEventListener('click', function () { HisaPlayer.berhenti(); });
    elMini.querySelector('.hm-info').addEventListener('click', function () {
      if (!st) return;
      var a = ayatKini();
      if (st.jenis === 'surah') location.href = '/aplikasi/quran/baca/?s=' + st.surah + '&a=' + (a ? a.n : 1);
      else location.href = '/aplikasi/quran/baca-juz/?j=' + st.juz;
    });
  }

  /* ===== Media Session (kontrol layar kunci / headset selama sesi web hidup) ===== */
  function segarkanMedia() {
    if (AP) return; /* di aplikasi, notifikasi & sesi media diurus layanan native */
    if (!('mediaSession' in navigator)) return;
    try {
      if (!st) { navigator.mediaSession.metadata = null; return; }
      var a = ayatKini();
      navigator.mediaSession.metadata = new MediaMetadata({
        title: labelKini() + (a ? ' — Ayat ' + a.n : ''),
        artist: (QARI[st.qari] || QARI['05'])[1],
        album: 'HISANIYAH',
        artwork: [{ src: '/assets/img/favicon-192.png', sizes: '192x192', type: 'image/png' }]
      });
    } catch (e) {}
  }
  function pasangMedia() {
    if (AP) return;
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', function () { HisaPlayer.toggle(); });
      navigator.mediaSession.setActionHandler('pause', function () { if (!audio.paused) audio.pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { HisaPlayer.sebelumnya(); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { HisaPlayer.berikutnya(); });
    } catch (e) {}
  }

  /* ===== Penyegaran tampilan + kabar ke halaman ===== */
  function segarkan() {
    var snap = snapshot();
    if (elMini) {
      if (!snap.aktif) {
        elMini.hidden = true;
        document.body.classList.remove('hisa-mini-aktif');
      } else {
        elMini.hidden = false;
        document.body.classList.add('hisa-mini-aktif');
        elMiniJudul.textContent = snap.label + ' — ' + snap.qariNama;
        elMiniStatus.textContent = snap.statusTeks;
        elMiniToggle.textContent = snap.sedangMain ? '⏸' : '▶';
        elMiniIsi.style.width = '0';
      }
    }
    segarkanMedia();
    try { document.dispatchEvent(new CustomEvent('hisa-player', { detail: snap })); } catch (e) {}
  }

  function segarkanKemajuan() {
    var d = AP ? (nDur || 0) : (audio.duration || 0);
    var c = AP ? (nPos || 0) : (audio.currentTime || 0);
    var p = d > 0 ? Math.min(100, (c / d) * 100) : 0;
    if (elMiniIsi) elMiniIsi.style.width = p + '%';
    var snap = snapshot();
    snap.kemajuan = p;
    try { document.dispatchEvent(new CustomEvent('hisa-player', { detail: snap })); } catch (e) {}
  }

  /* ===== Mesin putar ===== */
  function mainkan() {
    if (AP) {
      if (!nAda) { if (st) muatAyat(st.posisiDetik || 0, true); return; }
      AP.play({ audioId: IDA }).then(function () {
        nMain = true;
        if (st) { st.sedangMain = true; simpan(); }
        mulaiPoll();
        segarkan();
      }).catch(function () {
        if (st) { st.sedangMain = false; simpan(); }
        segarkan();
      });
      return;
    }
    var janji = audio.play();
    if (janji && janji.catch) {
      janji.catch(function () {
        /* Peramban memblokir putar-otomatis: biarkan jeda siap-putar. */
        if (st) { st.sedangMain = false; simpan(); }
        segarkan();
      });
    }
  }

  /* ===== Mesin putar native (layanan AudioPlayer Android) ===== */
  function judulNative() {
    var a = ayatKini();
    return labelKini() + (a ? ' — Ayat ' + a.n : '');
  }
  function mulaiPoll() {
    if (nPollId || !AP) return;
    nPollId = setInterval(function () {
      if (!st || !AP) { hentiPoll(); return; }
      AP.getCurrentTime({ audioId: IDA }).then(function (r) {
        if (r && typeof r.currentTime === 'number') {
          nPos = r.currentTime;
          segarkanKemajuan();
          var kini = Date.now();
          if (kini - simpanTerakhir > 4000) { simpanTerakhir = kini; simpan(); }
        }
      }).catch(function () {});
    }, 1000);
  }
  function hentiPoll() { if (nPollId) { clearInterval(nPollId); nPollId = null; } }
  function tanganiGalatNative() {
    if (!st) return;
    galatBeruntun++;
    if (st.mode !== 'ayat' && galatBeruntun <= 3 && maju()) return;
    if (st) { st.sedangMain = false; simpan(); }
    nMain = false;
    segarkan();
    var snap = snapshot();
    snap.galat = 'Audio gagal dimuat — periksa koneksi internet.';
    try { document.dispatchEvent(new CustomEvent('hisa-player', { detail: snap })); } catch (e) {}
    if (elMiniStatus && st) elMiniStatus.textContent = snap.galat;
  }
  function pasangDengarNative() {
    if (nDengarPasang || !AP) return;
    nDengarPasang = true;
    try {
      AP.onAudioEnd({ audioId: IDA }, function () {
        if (!st) return;
        if (st.mode === 'ayat') { berhenti(); return; }
        if (!maju()) berhenti();
      });
      AP.onPlaybackStatusChange({ audioId: IDA }, function (r) {
        if (!r) return;
        nMain = (r.status === 'playing');
        if (st) { st.sedangMain = nMain; simpan(); }
        if (nMain) mulaiPoll();
        segarkan();
      });
      AP.onAudioReady({ audioId: IDA }, function () {
        AP.getDuration({ audioId: IDA }).then(function (d) { if (d && d.duration) { nDur = d.duration; segarkanKemajuan(); } }).catch(function () {});
        if (nSeekTertunda > 0.5) {
          var t = nSeekTertunda;
          nSeekTertunda = -1;
          try { AP.seek({ audioId: IDA, timeInSeconds: t }); } catch (e) {}
          nPos = t;
        }
      });
    } catch (e) {}
  }
  function muatAyatNative(posisi, otomatis, paksaAwal, percobaan) {
    var url = urlKini();
    if (!url) return;
    nSeekTertunda = posisi || 0;
    pasangDengarNative();
    var meta = { albumTitle: 'Murottal Al-Qur\'an', artistName: (QARI[st.qari] || QARI['05'])[1], friendlyTitle: judulNative() };
    function putarBilaPerlu() { if (otomatis) mainkan(); }
    function buatBaru() {
      var p = { audioId: IDA, audioSource: url, useForNotification: true };
      for (var k in meta) p[k] = meta[k];
      AP.create(p).then(function () {
        nAda = true; nUrl = url;
        return AP.initialize({ audioId: IDA });
      }).then(function () {
        /* Plugin native menolak pendaftaran onAudioEnd/onAudioReady/
           onPlaybackStatusChange bila sumber audio belum ada, jadi
           pendengar yang didaftarkan sebelum create() di atas tidak
           pernah terpasang dan ayat tidak lanjut otomatis (keluhan
           Juz 20, 21 Des 2026). Daftarkan ulang sekarang sumbernya ada. */
        nDengarPasang = false;
        pasangDengarNative();
        putarBilaPerlu();
      }).catch(function () {
        /* Sumber native ternyata sudah ada (mis. halaman baru dibuka,
           pemulihan status belum selesai, pengguna langsung menekan
           Putar Surah/Juz): create() ditolak plugin. Itu BUKAN galat
           audio — jangan maju ke ayat berikutnya (keluhan 21 Des 2026:
           Putar Surah Ini malah melompat ayat dan suara tetap ayat lama).
           Tandai sumber ada lalu ganti sumbernya ke ayat tujuan. */
        if (!percobaan) { nAda = true; nUrl = ''; muatAyatNative(posisi, otomatis, paksaAwal, 1); return; }
        tanganiGalatNative();
      });
    }
    if (!nAda) { buatBaru(); return; }
    if (nUrl !== url) {
      AP.changeAudioSource({ audioId: IDA, source: url }).then(function () {
        nUrl = url; nDur = 0;
        var m = { audioId: IDA };
        for (var k2 in meta) m[k2] = meta[k2];
        AP.changeMetadata(m).catch(function () {});
        putarBilaPerlu();
      }).catch(function () { buatBaru(); });
      return;
    }
    /* Sumber sama. Perintah putar eksplisit (Putar Surah/Juz/ayat ini)
       wajib mulai dari awal ayat itu, bukan meneruskan posisi tengah. */
    if (paksaAwal) {
      try { AP.seek({ audioId: IDA, timeInSeconds: 0 }); } catch (e) {}
      nPos = 0;
    } else if (nSeekTertunda > 0.5 && Math.abs((nPos || 0) - nSeekTertunda) > 2) {
      /* Kembali ke halaman ini saat native masih memutar: jangan mulai
         ulang — cukup samakan posisi bila diminta. */
      try { AP.seek({ audioId: IDA, timeInSeconds: nSeekTertunda }); nPos = nSeekTertunda; } catch (e) {}
    }
    nSeekTertunda = -1;
    putarBilaPerlu();
  }
  function pulihkanNative(s) {
    var generasiAwal = nGenerasi;
    pasangDengarNative();
    AP.isPlaying({ audioId: IDA }).then(function (r) {
      if (generasiAwal !== nGenerasi || st !== s) return; /* sudah ada perintah putar baru */
      /* Layanan native masih memegang sumber yang sama (aplikasi tidak mati):
         halaman ini cukup menyambung tampilan — suara tidak terputus. */
      nAda = true; nUrl = urlKini();
      nMain = !!(r && r.isPlaying);
      AP.getDuration({ audioId: IDA }).then(function (d) { if (d && d.duration) nDur = d.duration; }).catch(function () {});
      AP.getCurrentTime({ audioId: IDA }).then(function (c) { if (c && typeof c.currentTime === 'number') nPos = c.currentTime; segarkan(); }).catch(function () {});
      if (nMain) mulaiPoll();
      segarkan();
    }).catch(function () {
      if (generasiAwal !== nGenerasi || st !== s) return;
      /* Layanan native kosong (aplikasi baru dibuka): bangun dari status tersimpan. */
      muatAyat(s.posisiDetik || 0, !!s.sedangMain);
    });
  }

  function muatAyat(posisi, otomatis, paksaAwal) {
    if (!st) return;
    if (AP) { muatAyatNative(posisi || 0, !!otomatis, !!paksaAwal); segarkan(); return; }
    audio.src = urlKini();
    var target = posisi || 0;
    if (target > 0.5) {
      var onMeta = function () {
        audio.removeEventListener('loadedmetadata', onMeta);
        try { audio.currentTime = target; } catch (e) {}
      };
      audio.addEventListener('loadedmetadata', onMeta);
    }
    if (otomatis) mainkan();
    segarkan();
  }

  function maju() {
    if (!st) return false;
    if (st.jenis === 'surah') {
      if (st.ayat < (st.total || 0)) { st.ayat++; st.posisiDetik = 0; muatAyat(0, true, true); simpan(); return true; }
      return false;
    }
    if ((st.idx || 0) < (st.daftar || []).length - 1) { st.idx++; st.posisiDetik = 0; muatAyat(0, true, true); simpan(); return true; }
    return false;
  }
  function mundur() {
    if (!st) return false;
    if (st.jenis === 'surah') {
      if (st.ayat > 1) { st.ayat--; st.posisiDetik = 0; muatAyat(0, true, true); simpan(); return true; }
      return false;
    }
    if ((st.idx || 0) > 0) { st.idx--; st.posisiDetik = 0; muatAyat(0, true, true); simpan(); return true; }
    return false;
  }

  function berhenti() {
    if (AP) {
      try { AP.stop({ audioId: IDA }); } catch (e) {}
      try { AP.destroy({ audioId: IDA }); } catch (e) {}
      nAda = false; nUrl = ''; nMain = false; nPos = 0; nDur = 0;
      hentiPoll();
    } else {
      audio.pause();
      try { audio.removeAttribute('src'); audio.load(); } catch (e) {}
    }
    st = null;
    galatBeruntun = 0;
    hapusStatus();
    segarkan();
  }

  audio.addEventListener('play', function () {
    if (st) { st.sedangMain = true; simpan(); }
    galatBeruntun = 0;
    segarkan();
  });
  audio.addEventListener('pause', function () {
    if (st) { st.sedangMain = false; simpan(); }
    segarkan();
  });
  audio.addEventListener('timeupdate', function () {
    segarkanKemajuan();
    var kini = Date.now();
    if (st && kini - simpanTerakhir > 1000) { simpanTerakhir = kini; simpan(); }
  });
  audio.addEventListener('ended', function () {
    if (!st) return;
    if (st.mode === 'ayat') { berhenti(); return; }
    if (!maju()) berhenti();
  });
  audio.addEventListener('error', function () {
    if (!st || !audio.src) return;
    galatBeruntun++;
    if (st.mode !== 'ayat' && galatBeruntun <= 3 && maju()) return;
    if (st) { st.sedangMain = false; simpan(); }
    segarkan();
    var snap = snapshot();
    snap.galat = 'Audio gagal dimuat — periksa koneksi internet.';
    try { document.dispatchEvent(new CustomEvent('hisa-player', { detail: snap })); } catch (e) {}
    if (elMiniStatus && st) elMiniStatus.textContent = snap.galat;
  });
  window.addEventListener('pagehide', simpan);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') simpan();
  });

  /* ===== API publik ===== */
  var HisaPlayer = {
    putarSurah: function (o) {
      st = { jenis: 'surah', mode: 'surah', surah: o.surah, namaSurah: o.namaSurah, total: o.total || 0, ayat: o.ayat || 1, qari: qariKini(), posisiDetik: 0, sedangMain: true };
      galatBeruntun = 0; nGenerasi++;
      muatAyat(0, true, true); simpan();
    },
    putarAyatTunggal: function (o) {
      st = { jenis: 'surah', mode: 'ayat', surah: o.surah, namaSurah: o.namaSurah, total: o.total || 0, ayat: o.ayat || 1, qari: qariKini(), posisiDetik: 0, sedangMain: true };
      galatBeruntun = 0; nGenerasi++;
      muatAyat(0, true, true); simpan();
    },
    putarJuz: function (o) {
      st = { jenis: 'juz', mode: 'juz', juz: o.juz, daftar: o.daftar || [], idx: o.idx || 0, qari: qariKini(), posisiDetik: 0, sedangMain: true };
      galatBeruntun = 0; nGenerasi++;
      muatAyat(0, true, true); simpan();
    },
    putarAyatJuz: function (o) {
      st = { jenis: 'juz', mode: 'ayat', juz: o.juz, daftar: o.daftar || [], idx: o.idx || 0, qari: qariKini(), posisiDetik: 0, sedangMain: true };
      galatBeruntun = 0; nGenerasi++;
      muatAyat(0, true, true); simpan();
    },
    toggle: function () {
      if (!st) return;
      if (AP) {
        if (nMain) {
          AP.pause({ audioId: IDA }).catch(function () {});
          nMain = false;
          st.sedangMain = false; simpan();
          segarkan();
        } else {
          mainkan();
        }
        return;
      }
      if (audio.paused) {
        if (!audio.src) muatAyat(st.posisiDetik || 0, true);
        else mainkan();
      } else {
        audio.pause();
      }
    },
    jeda: function () {
      if (AP) {
        if (nMain) {
          AP.pause({ audioId: IDA }).catch(function () {});
          nMain = false;
          if (st) { st.sedangMain = false; simpan(); }
          segarkan();
        }
      } else if (!audio.paused) audio.pause();
    },
    lanjut: function () { if (st && (AP ? !nMain : audio.paused)) mainkan(); },
    berhenti: berhenti,
    berikutnya: function () {
      if (!st) return;
      if (st.mode === 'ayat') st.mode = st.jenis; /* lompat = lanjut berurutan */
      if (!maju()) segarkan();
    },
    sebelumnya: function () {
      if (!st) return;
      if (st.mode === 'ayat') st.mode = st.jenis;
      if (!mundur()) segarkan();
    },
    aturQari: function (kode) {
      if (!QARI[kode]) kode = '05';
      try { localStorage.setItem('hisa_qari', kode); } catch (e) {}
      if (!st) return;
      st.qari = kode;
      var sedang = (AP ? nMain : !audio.paused) || st.sedangMain;
      nGenerasi++; muatAyat(0, sedang, true); /* pola lama: ganti qari = putar ulang ayat ini */
      simpan();
    },
    status: function () { return snapshot(); }
  };
  window.HisaPlayer = HisaPlayer;

  /* ===== Pulihkan status saat halaman dibuka ===== */
  function pulihkan() {
    bangunMini();
    var s = bacaStatus();
    if (s) {
      st = s;
      if (AP) {
        pulihkanNative(s);
      } else {
        muatAyat(st.posisiDetik || 0, false);
        if (st.sedangMain) mainkan(); /* dicoba; bila diblokir, jeda siap-putar */
      }
    }
    segarkan();
  }
  pasangMedia();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', pulihkan);
  } else {
    pulihkan();
  }
})();
