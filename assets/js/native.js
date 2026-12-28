/* Mode aplikasi HISANIYAH.
   - Mendeteksi "mode aplikasi". Aktif HANYA bila:
       (a) berjalan di aplikasi native Capacitor, atau
       (b) halaman berada di bawah /aplikasi/, atau
       (c) penanda sesi (sessionStorage 'hisa_mode_aplikasi') ada DAN halaman
           termasuk keluarga portal: /pendataan/ (KECUALI /pendataan/admin —
           termasuk halaman KTA di /pendataan/akun/) dan /korda/.
     Di halaman publik (/, /berita/, /profil/, dst.) pada peramban biasa mode
     aplikasi TIDAK aktif dan penanda sesi warisan dibersihkan, agar wajah
     aplikasi tidak bocor ke website publik. Di aplikasi native semua
     halaman tetap mode aplikasi.
   - Bila mode aplikasi aktif: <html> berkelas 'di-aplikasi', kop & footer web
     publik disembunyikan, dan halaman tujuan menu mendapat navigasi bawah
     aplikasi (.nav-bawah) — halaman tampil berwajah aplikasi. Halaman
     keluarga portal juga mendapat kelas 'wajah-portal': CSS wajah
     aplikasi (fon sistem, kartu radius 16px, tombol teal, latar terang) dan
     kop aplikasi ringkas (.kop-aplikasi) disuntikkan oleh berkas ini.
   - Di aplikasi native saja: token notifikasi (FCM) didaftarkan ke backend,
     tombol login Google dialihkan ke browser sistem (Google memblokir login
     di dalam WebView), dan tautan luar bertanda _blank dibuka lewat browser
     dalam aplikasi.
   - Di website biasa (mode tidak aktif): berkas ini tidak melakukan apa pun. */
(function(){
  'use strict';

  /* ---------- 1. Deteksi mode aplikasi ---------- */
  const CAP = window.Capacitor;
  const isNative = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
  const path = location.pathname;

  /* Aplikasi native selalu mulai dari Beranda aplikasi: bila WebView
     membuka akar situs '/', alihkan seketika ke /aplikasi/ agar tampilan
     awal adalah wajah aplikasi, bukan beranda web publik. */
  if (isNative && (path === '/' || path === '/index.html')) {
    location.replace('/aplikasi/');
    return;
  }

  /* Skema masuk aplikasi (keputusan tuan besar 26 Des 2026): pengguna
     belum login langsung masuk Beranda seperti dulu; gerbang halaman
     login 23 Des 2026 dibatalkan, jadi Beranda tidak digerbangi di sini. */

  /* Keluarga portal: Portal Alumni & KTA (/pendataan/, kecuali admin) dan
     KORDA (/korda/). Halaman KTA "KTA Saya" menaut ke /pendataan/akun/,
     jadi tercakup keluarga /pendataan/. */
  function keluargaPortal(p){
    if (p.startsWith('/pendataan/admin')) return false;
    if (p === '/pendataan' || p.startsWith('/pendataan/')) return true;
    if (p === '/korda' || p.startsWith('/korda/')) return true;
    return false;
  }
  const diPortal = keluargaPortal(path);
  const diAplikasiPath = path.startsWith('/aplikasi/');

  let modeAplikasi = isNative;
  try {
    const mintaMode = new URLSearchParams(location.search).get('mode') === 'aplikasi';
    if (diAplikasiPath || diPortal) {
      /* Penanda hanya boleh lahir dari halaman aplikasi/portal, dan hanya
         mengaktifkan mode di kedua keluarga itu. Disimpan persisten
         (localStorage) selain sesi, agar wajah aplikasi tetap muncul
         sesudah aplikasi ditutup/dibuka atau sesi WebView ter-reset
         (perbaikan 26 Des 2026: login paket tanam tampil wajah web). */
      if (mintaMode || diAplikasiPath) {
        sessionStorage.setItem('hisa_mode_aplikasi', '1');
        try { localStorage.setItem('hisa_mode_aplikasi', '1'); } catch(e){}
      }
      if (diAplikasiPath || mintaMode) {
        modeAplikasi = true;
      } else if (sessionStorage.getItem('hisa_mode_aplikasi') === '1'
                 || localStorage.getItem('hisa_mode_aplikasi') === '1') {
        modeAplikasi = true;
      }
    } else if (!isNative) {
      /* Halaman publik di peramban biasa: bersihkan penanda warisan agar
         wajah aplikasi tidak ikut tampil di website publik. */
      sessionStorage.removeItem('hisa_mode_aplikasi');
    }
  } catch(e){}

  if (!modeAplikasi) return; // website biasa: perilaku utuh, berhenti di sini

  /* ---------- Penolong tombol back bersama (28 Des 2026) ----------
     Lapis/lembar/modal bukan halaman sungguhan: tanpa catatan riwayat,
     tombol back HP melompat ke halaman sebelumnya melewati lapis yang
     sedang terbuka (kasus Panduan Lainnya -> Pengaturan). Setiap lapis
     yang dibuka didaftarkan di sini: satu langkah riwayat (pushState
     URL sama) dicatat, back HP menutup lapis teratas dulu (tumpukan
     Panduan di dalam Pengaturan Lanjutan mundur selangkah demi
     selangkah). Tutup programatik (panah kembali, ketuk latar, simpan)
     berjalan sinkron seperti semula lewat HisaKembali.tutup(kunci);
     langkah riwayatnya menjadi yatim dan dilewati otomatis saat back
     berikutnya mendarat di atasnya, jadi tidak ada back yang mati.
     Fungsi tutup boleh mengembalikan true bila lapisnya masih terbuka
     sesudah mundur selangkah (langkah pemilih lokasi provinsi->desa,
     langkah alur izin): langkah riwayat dicatat ulang agar back
     berikutnya mundur selangkah lagi. */
  (function () {
    var tumpukan = [];
    var nomor = 0;
    function catat(entri) {
      entri.n = ++nomor;
      try { history.pushState({ hisaN: entri.n, hisaKunci: entri.kunci }, '', location.href); } catch (e) {}
    }
    window.HisaKembali = {
      buka: function (kunci, tutup) {
        for (var i = 0; i < tumpukan.length; i++) if (tumpukan[i].kunci === kunci) return;
        var entri = { kunci: kunci, tutup: tutup, n: 0 };
        tumpukan.push(entri);
        catat(entri);
      },
      tutup: function (kunci) {
        for (var i = tumpukan.length - 1; i >= 0; i--) {
          if (tumpukan[i].kunci === kunci) {
            var entri = tumpukan.splice(i, 1)[0];
            try { entri.tutup(); } catch (e) {}
            return true;
          }
        }
        return false;
      },
      lupakan: function (kunci) {
        tumpukan = tumpukan.filter(function (e) { return e.kunci !== kunci; });
      },
      ada: function (kunci) {
        return tumpukan.some(function (e) { return e.kunci === kunci; });
      }
    };
    window.addEventListener('popstate', function (ev) {
      var nTujuan = (ev.state && ev.state.hisaN) || 0;
      var adaTutup = false;
      while (tumpukan.length && tumpukan[tumpukan.length - 1].n > nTujuan) {
        var entri = tumpukan.pop();
        adaTutup = true;
        var masihTerbuka = false;
        try { masihTerbuka = entri.tutup() === true; } catch (e) {}
        if (masihTerbuka) {
          tumpukan.push(entri);
          catat(entri);
          return;
        }
      }
      /* Mendarat di langkah yatim (lapisnya sudah ditutup programatik
         lalu lapis lain dibuka di atasnya): lewati otomatis agar satu
         tekanan back tidak terasa mati. */
      if (!adaTutup && ev.state && ev.state.hisaN
          && !tumpukan.some(function (e) { return e.n === ev.state.hisaN; })
          && (!tumpukan.length || tumpukan[tumpukan.length - 1].n < ev.state.hisaN)) {
        try { history.back(); } catch (e) {}
      }
    });
  })();

  /* ---------- 2. Wajah aplikasi ---------- */
  document.documentElement.classList.add('di-aplikasi');
  if (diPortal) document.documentElement.classList.add('wajah-portal');

  /* ---------- 2a. Logo aplikasi MyHisaniyah di kop halaman ----------
     Logo H baru adalah logo APLIKASI; logo organisasi tetap dipakai web
     inti dan KTA (keputusan tuan besar 21 Des 2026). Penggantian dilakukan
     bersama di sini agar halaman aplikasi lama yang kopnya masih menunjuk
     berkas logo lama ikut tampil logo baru tanpa diubah satu per satu.
     Hanya di bawah /aplikasi/, KECUALI /aplikasi/kta/; halaman yang src-nya
     sudah logo baru tidak disentuh. */
  if (diAplikasiPath && !path.startsWith('/aplikasi/kta')) {
    const LOGO_APLIKASI = '/assets/img/logo-myhisaniyah-256.png?v=20261222c';
    const LOGO_LAMA = /\/assets\/img\/logo-hisaniyah(?:-trans)?-(?:256|512|1024)\.(?:png|webp)(?:\?.*)?$/;
    const LOGO_KINI = /\/assets\/img\/logo-myhisaniyah-(?:256|512|1024)\.(?:png|webp)$/;
    const gantiLogoKop = function (akar) {
      const imgs = (akar && akar.querySelectorAll) ? akar.querySelectorAll('img') : [];
      imgs.forEach(function (img) {
        const src = img.getAttribute('src') || '';
        if (LOGO_LAMA.test(src) || LOGO_KINI.test(src)) {
          img.setAttribute('src', LOGO_APLIKASI);
          if (img.hasAttribute('srcset')) img.removeAttribute('srcset');
        }
      });
    };
    /* Favicon aplikasi ikut versi logo kini agar cache lama tidak tertahan. */
    document.querySelectorAll('link[rel="icon"][href*="favicon-myhisaniyah"]').forEach(function (l) {
      const href = l.getAttribute('href') || '';
      if (href.indexOf('?') < 0) l.setAttribute('href', href + '?v=20261222c');
    });
    gantiLogoKop(document);
    /* Kop yang disuntikkan belakangan oleh skrip halaman ikut diganti. */
    try {
      new MutationObserver(function (mutasi) {
        mutasi.forEach(function (m) {
          m.addedNodes.forEach(function (n) {
            if (n.nodeType !== 1) return;
            if (n.tagName === 'IMG') gantiLogoKop({ querySelectorAll: function () { return [n]; } });
            else gantiLogoKop(n);
          });
        });
      }).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  /* ---------- 2b. Tema tampilan (Pengaturan > Tampilan) ----------
     localStorage 'hisa_tema': 'terang' (bawaan) | 'gelap' | 'perangkat'.
     Bila gelap berlaku: <html> berkelas 'tema-gelap'; aturan gelap generik di
     bawah selalu disuntikkan (berlaku hanya saat kelas itu ada) agar pilihan
     bisa diganti langsung dari halaman Pengaturan tanpa muat ulang. */
  function temaGelapAktif(){
    let t = 'terang';
    try { t = localStorage.getItem('hisa_tema') || 'terang'; } catch(e){}
    if (t === 'gelap') return true;
    if (t === 'perangkat') {
      try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch(e){ return false; }
    }
    return false;
  }
  function terapkanTema(){
    document.documentElement.classList.toggle('tema-gelap', temaGelapAktif());
  }
  terapkanTema();
  try {
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', terapkanTema);
    }
  } catch(e){}

  const gaya = document.createElement('style');
  gaya.id = 'gaya-mode-aplikasi';
  gaya.textContent = [
    'html.di-aplikasi #site-header, html.di-aplikasi #site-footer { display: none !important; }',
    /* navigasi bawah web publik (dirender components.js via main.js) ikut
       disembunyikan agar tidak bertumpuk dengan navigasi bawah aplikasi */
    'html.di-aplikasi .bottom-nav { display: none !important; }',
    /* Ruang aman bilah sistem: di HP yang tampil tepi-ke-tepi (edge-to-edge)
       isi halaman digeser ke bawah sebesar tinggi bilah status dan ke atas
       sebesar bilah navigasi, mengikuti env() peranti masing-masing —
       jadi rapi di semua HP, bukan hanya satu model. */
    'html.di-aplikasi body { padding-top: env(safe-area-inset-top, 0px); padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px)); }',
    /* Halaman aplikasi (.app) sudah menyediakan ruang bawah secukup
       navigasi bawah di aplikasi.css; padding body di atas membuatnya
       dobel sehingga layar bisa digeser sampai ruang kosong besar tampil
       di bawah isi terakhir (laporan tuan besar 21 Des 2026). */
    'html.di-aplikasi body:has(> .app) { padding-bottom: 0; }',
    'html.di-aplikasi, html.di-aplikasi body { overscroll-behavior-y: none; }',
    /* Lapis layar-penuh (Pengaturan Waktu Shalat, Pilih Provinsi/Wilayah)
       berposisi fixed inset:0 sehingga padding body tidak menolongnya —
       kopnya tertutup strip teal bar notifikasi. Beri jarak aman atas
       sebesar area bar notifikasi pada lapisnya sendiri (19 Des 2026). */
    'html.di-aplikasi .lapis-shalat { padding-top: env(safe-area-inset-top, 0px); box-sizing: border-box; }',
    /* Pilih Provinsi/Kabupaten-Kota: jarak aman ditaruh di isi (.wil-dalam),
       BUKAN padding lapis + kepala lengket berjarak aman — gabungan itu
       membuat kepala menimpa kotak "Cari provinsi…" (laporan 19 Des 2026). */
    'html.di-aplikasi .wil-dalam { padding-top: calc(14px + env(safe-area-inset-top, 0px)); }',
    'html.di-aplikasi .wil-kepala { top: env(safe-area-inset-top, 0px); }',
    /* Kop lengket halaman aplikasi menempel di bawah strip teal bar status,
       bukan di top:0 yang tertutup strip saat halaman digeser. */
    'html.di-aplikasi .js-kop, html.di-aplikasi .bn-kop, html.di-aplikasi .cari-kop, html.di-aplikasi .kop-lengket, html.di-aplikasi .cari-surah { top: env(safe-area-inset-top, 0px); }',
    /* Kop halaman umum (panah kembali + logo + judul) dan variannya tetap
       nampak saat digeser (21 Des 2026); aturan utama di aplikasi.css,
       diulang di sini agar tetap berlaku walau CSS lama masih di cache. */
    'html.di-aplikasi .judul-halaman, html.di-aplikasi .kop-teal, html.di-aplikasi .kop-hujjah, html.di-aplikasi .kop-hk, html.di-aplikasi .bar-atas-teal { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 40; }',
    'html.di-aplikasi .nav-bawah { position: fixed; left: 50%; transform: translateX(-50%); bottom: 0; width: 100%; max-width: 430px; display: flex; justify-content: space-around; background: #fff; border-top: 1px solid #e2ebeb; padding: 7px 6px calc(4px + env(safe-area-inset-bottom)); text-align: center; font-size: 11px; color: #8a9a9a; z-index: 50; box-sizing: border-box; }',
    'html.di-aplikasi .nav-bawah a { flex: 1; color: inherit; text-decoration: none; }',
    'html.di-aplikasi .nav-bawah svg { display: block; margin: 0 auto 3px; }',
    'html.di-aplikasi .nav-bawah .aktif { color: #016767; font-weight: 800; }',
    'html.di-aplikasi .nav-bawah .aktif .garis { display: block; height: 3px; background: #FE880D; border-radius: 3px; margin-top: 4px; }',
    /* --- Wajah aplikasi untuk keluarga portal (kelas 'wajah-portal') ---
       Hanya tampilan: fon sistem, latar terang, kartu radius 16px, tombol
       utama teal #016767 dan aksen oranye #FE880D. Data & logika halaman
       portal tidak disentuh. */
    'html.wajah-portal body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important; background: #f6f8f7 !important; }',
    'html.wajah-portal .card, html.wajah-portal .kartu, html.wajah-portal .panel, html.wajah-portal .kotak, html.wajah-portal .box { border-radius: 16px !important; }',
    'html.wajah-portal .btn-teal, html.wajah-portal .btn-primary, html.wajah-portal .tombol-utama, html.wajah-portal button[type="submit"] { background: #016767 !important; border-color: #016767 !important; color: #fff !important; border-radius: 12px !important; }',
    'html.wajah-portal a { color: #016767; }',
    'html.wajah-portal .badge, html.wajah-portal .chip, html.wajah-portal .label-status { background: #FE880D !important; color: #fff !important; }',
    'html.wajah-portal input, html.wajah-portal select, html.wajah-portal textarea { border-radius: 10px !important; }',
    'html.wajah-portal input:focus, html.wajah-portal select:focus, html.wajah-portal textarea:focus { border-color: #016767 !important; outline-color: #FE880D !important; }',
    /* --- Pendalaman wajah aplikasi portal (Butir 1) ---
       Semua aturan di blok ini berawalan html.wajah-portal (atau
       html.tema-gelap.wajah-portal untuk padanan gelapnya) sehingga mode
       web biasa tidak berubah sama sekali. Sasaran: isi halaman terasa
       seperti aplikasi terpasang — lebar kolom aplikasi, kartu bersih
       radius besar, tombol besar mudah ketuk, baris menu berpanah,
       formulir nyaman, tanpa elemen khas web (sidebar, navigasi bawah
       portal, dekorasi gelombang, remah halaman). */
    /* Lebar isi seperti aplikasi: kolom tunggal terpusat maks 560px. */
    'html.wajah-portal .portal-content, html.wajah-portal .portal-form-main { max-width: 560px !important; margin-left: auto !important; margin-right: auto !important; width: 100% !important; padding: 18px 16px 28px !important; box-sizing: border-box !important; }',
    'html.wajah-portal .portal-login-wrap { max-width: 560px !important; padding: 26px 18px 0 !important; }',
    'html.wajah-portal .container { max-width: 560px !important; padding-left: 16px !important; padding-right: 16px !important; }',
    /* Kerangka dashboard web disembunyikan: kop aplikasi menggantikan
       topbar/sidebar, nav-bawah aplikasi menggantikan navigasi portal. */
    'html.wajah-portal .portal-shell { display: block !important; background: #f6f8f7 !important; min-height: 0 !important; }',
    'html.wajah-portal .portal-sidebar, html.wajah-portal .portal-overlay, html.wajah-portal .portal-bnav { display: none !important; }',
    'html.wajah-portal .portal-formwrap { background: #f6f8f7 !important; min-height: 0 !important; }',
    /* Topbar portal tersisa hanya sebagai baris tombol Keluar (pil oranye). */
    'html.wajah-portal .portal-topbar { background: transparent !important; border-bottom: none !important; padding: 10px 16px 0 !important; justify-content: flex-end !important; position: static !important; max-width: 560px !important; margin: 0 auto !important; width: 100% !important; box-sizing: border-box !important; }',
    'html.wajah-portal .portal-topbar .burger, html.wajah-portal .portal-topbar .brand-mini { display: none !important; }',
    'html.wajah-portal .portal-keluar { min-height: 40px !important; padding: 9px 18px !important; font-size: 13.5px !important; }',
    /* Dekorasi & tautan khas web pada halaman masuk portal. */
    'html.wajah-portal .portal-swoosh, html.wajah-portal .portal-wave, html.wajah-portal .portal-kembali-web { display: none !important; }',
    'html.wajah-portal .portal-page { background: #f6f8f7 !important; }',
    'html.wajah-portal .portal-page::before { display: none !important; }',
    'html.wajah-portal .portal-logo { width: 84px !important; height: 84px !important; }',
    'html.wajah-portal .portal-org { font-size: 12.5px !important; }',
    'html.wajah-portal .portal-card { border-radius: 20px !important; padding: 24px 20px !important; margin-top: 22px !important; box-shadow: 0 8px 24px rgba(1,80,80,.10) !important; border: 1px solid #e2ebeb !important; }',
    'html.wajah-portal .portal-gbtn { min-height: 56px !important; border-radius: 14px !important; font-size: 15.5px !important; }',
    /* Judul bergaya aplikasi. */
    'html.wajah-portal .portal-title { font-size: 27px !important; margin-top: 10px !important; }',
    'html.wajah-portal .portal-sub { font-size: 14px !important; }',
    'html.wajah-portal h1 { font-size: 22px !important; font-weight: 800 !important; line-height: 1.25 !important; }',
    'html.wajah-portal h2 { font-size: 19px !important; font-weight: 800 !important; line-height: 1.3 !important; }',
    'html.wajah-portal .portal-greet { font-size: 13.5px !important; }',
    'html.wajah-portal .portal-greet strong { font-size: 23px !important; margin-top: 1px !important; }',
    /* Kartu & panel portal. */
    'html.wajah-portal .portal-panel { border-radius: 18px !important; border: 1px solid #e2ebeb !important; box-shadow: 0 4px 14px rgba(1,80,80,.06) !important; padding: 18px 16px !important; }',
    'html.wajah-portal .portal-stat { border-radius: 16px !important; }',
    'html.wajah-portal .notice { border-radius: 16px !important; padding: 14px 16px !important; font-size: 14px !important; line-height: 1.55 !important; }',
    /* Ubin Akses Cepat jadi kartu aplikasi. */
    'html.wajah-portal .portal-tiles, html.wajah-portal .portal-tiles.dua { grid-template-columns: repeat(2, 1fr) !important; gap: 10px !important; }',
    'html.wajah-portal .portal-tile { border-radius: 18px !important; padding: 18px 10px 15px !important; font-size: 14px !important; border: 1px solid #d9ebe9 !important; }',
    'html.wajah-portal .portal-tile .ic { border-radius: 16px !important; }',
    /* Baris data & baris menu jadi baris aplikasi berpanah. */
    'html.wajah-portal .prow { border-radius: 16px !important; border: 1px solid #e2ebeb !important; box-shadow: 0 3px 10px rgba(1,80,80,.05) !important; padding: 13px 14px !important; }',
    'html.wajah-portal .prow .ava { width: 44px !important; height: 44px !important; }',
    'html.wajah-portal .prow .chev, html.wajah-portal .menu-row .chev { width: 28px !important; height: 28px !important; flex: none !important; display: grid !important; place-items: center !important; background: #eef5f4 !important; border-radius: 50% !important; color: #016767 !important; font-size: 17px !important; }',
    'html.wajah-portal .menu-row { padding: 14px 2px !important; min-height: 56px !important; box-sizing: border-box !important; }',
    'html.wajah-portal .menu-row .ic { border-radius: 14px !important; }',
    'html.wajah-portal .prow:active, html.wajah-portal .menu-row:active, html.wajah-portal .portal-tile:active { background: #eef5f4 !important; }',
    /* Lencana status jadi chip pil. */
    'html.wajah-portal .st { border-radius: 999px !important; padding: 5px 12px !important; }',
    'html.wajah-portal .role-badge { border-radius: 999px !important; padding: 6px 14px !important; }',
    /* Pesan status jadi chip lembut bila berisi teks. */
    'html.wajah-portal #login-status:not(:empty), html.wajah-portal #form-status:not(:empty), html.wajah-portal #foto-status:not(:empty) { display: inline-block !important; background: #eef5f4 !important; color: #016767 !important; border-radius: 999px !important; padding: 7px 14px !important; font-size: 13px !important; }',
    'html.wajah-portal .foto-kta-status:not(:empty) { background: #eef5f4 !important; color: #016767 !important; border-radius: 999px !important; padding: 5px 12px !important; font-size: 12.5px !important; }',
    /* Tombol: sasaran ketuk besar; sekunder jadi pil rangka. */
    'html.wajah-portal .btn { min-height: 48px !important; border-radius: 14px !important; font-size: 15px !important; padding: 12px 20px !important; justify-content: center !important; }',
    'html.wajah-portal .btn-orange { background: #FE880D !important; border-color: #FE880D !important; color: #fff !important; }',
    'html.wajah-portal .btn-outline { border-radius: 999px !important; background: #fff !important; }',
    'html.wajah-portal .btn:active { transform: scale(.985) !important; }',
    /* KTA digital tampil menonjol. */
    'html.wajah-portal .kartu-anggota { border-radius: 20px !important; box-shadow: 0 14px 30px rgba(1,80,80,.30) !important; margin-left: auto !important; margin-right: auto !important; }',
    'html.wajah-portal .kta-aksi { gap: 10px !important; }',
    'html.wajah-portal .kta-aksi .btn { flex: 1 1 150px !important; }',
    /* Profil akun. */
    'html.wajah-portal .panel-profil .ava, html.wajah-portal .profil-besar .ava { width: 88px !important; height: 88px !important; box-shadow: 0 8px 20px rgba(1,103,103,.25) !important; }',
    'html.wajah-portal .profil-besar .nama { font-size: 20px !important; }',
    /* Formulir: label kecil tebal, isian tinggi nyaman, satu kolom. */
    'html.wajah-portal .form-grid { grid-template-columns: 1fr !important; gap: 14px !important; }',
    'html.wajah-portal .field label { font-size: 12px !important; font-weight: 800 !important; letter-spacing: .4px !important; text-transform: uppercase !important; color: #016767 !important; }',
    'html.wajah-portal .field input, html.wajah-portal .field select, html.wajah-portal .field textarea { min-height: 50px !important; border-radius: 12px !important; font-size: 16px !important; padding: 12px 14px !important; border: 1.5px solid #d5e3e1 !important; background: #fff !important; box-sizing: border-box !important; }',
    'html.wajah-portal .field textarea { min-height: 76px !important; }',
    'html.wajah-portal #sambutan { border-radius: 16px !important; }',
    'html.wajah-portal .portal-backlink { display: none !important; }',
    'html.wajah-portal #foto-preview { border-radius: 16px !important; }',
    /* Tabel data: gulir menyamping dengan kepala teal muda. */
    'html.wajah-portal table { display: block !important; overflow-x: auto !important; -webkit-overflow-scrolling: touch !important; border-radius: 14px !important; }',
    'html.wajah-portal thead th { background: #e2f0ee !important; color: #016767 !important; }',
    'html.wajah-portal th, html.wajah-portal td { padding: 10px 12px !important; font-size: 13.5px !important; white-space: nowrap !important; }',
    /* KORDA publik saat mode aplikasi: hero ringkas tanpa remah, kartu
       wilayah satu kolom bergaya aplikasi. */
    'html.wajah-portal .page-hero { padding: 18px 0 20px !important; }',
    'html.wajah-portal .page-hero h1 { color: #fff !important; }',
    'html.wajah-portal .page-hero p { font-size: 13.5px !important; margin-top: 6px !important; }',
    'html.wajah-portal .crumb { display: none !important; }',
    'html.wajah-portal .section { padding: 18px 0 8px !important; }',
    'html.wajah-portal .grid-2, html.wajah-portal .grid-3 { grid-template-columns: 1fr !important; gap: 12px !important; }',
    'html.wajah-portal .card { border: 1px solid #e2ebeb !important; box-shadow: 0 4px 14px rgba(1,80,80,.06) !important; }',
    'html.wajah-portal .korda-card, html.wajah-portal .info-card { padding: 18px 16px !important; }',
    'html.wajah-portal .korda-card dl { gap: 9px !important; font-size: 14px !important; }',
    'html.wajah-portal .korda-card dl > div { background: #f6f8f7 !important; border-radius: 12px !important; padding: 9px 12px !important; }',
    /* Kop aplikasi ringkas di halaman portal: tombol kembali + judul. */
    'html.wajah-portal .kop-aplikasi { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 60; display: flex; align-items: center; gap: 10px; background: #fff; border-bottom: 1px solid #e2ebeb; padding: 10px 14px; box-sizing: border-box; }',
    'html.wajah-portal .kop-aplikasi .kop-kembali { flex: none; width: 36px; height: 36px; border: 1px solid #e2ebeb; border-radius: 50%; background: #f6f8f7; color: #016767; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }',
    'html.wajah-portal .kop-aplikasi .kop-judul { font-size: 16px; font-weight: 800; color: #016767; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    'html.tema-gelap.wajah-portal .kop-aplikasi { background: #12282b !important; border-bottom-color: #23484c !important; }',
    'html.tema-gelap.wajah-portal .kop-aplikasi .kop-judul { color: #35c4bb !important; }',
    'html.tema-gelap.wajah-portal .kop-aplikasi .kop-kembali { background: #173034 !important; border-color: #23484c !important; color: #35c4bb !important; }',
    /* Padanan gelap pendalaman wajah portal: permukaan kartu, baris,
       isian, dan teks mengikuti palet gelap generik di bawah. */
    'html.tema-gelap.wajah-portal body, html.tema-gelap.wajah-portal .portal-shell, html.tema-gelap.wajah-portal .portal-formwrap, html.tema-gelap.wajah-portal .portal-page { background: #0b1719 !important; }',
    'html.tema-gelap.wajah-portal .portal-panel, html.tema-gelap.wajah-portal .portal-card, html.tema-gelap.wajah-portal .portal-stat, html.tema-gelap.wajah-portal .prow, html.tema-gelap.wajah-portal .card { background: #173034 !important; border-color: #23484c !important; color: #e6f0ef !important; box-shadow: none !important; }',
    'html.tema-gelap.wajah-portal h1, html.tema-gelap.wajah-portal h2, html.tema-gelap.wajah-portal .portal-title, html.tema-gelap.wajah-portal .portal-greet strong, html.tema-gelap.wajah-portal .profil-besar .nama { color: #e6f0ef !important; }',
    'html.tema-gelap.wajah-portal .portal-org, html.tema-gelap.wajah-portal .portal-sub, html.tema-gelap.wajah-portal .portal-greet, html.tema-gelap.wajah-portal .profil-besar .email { color: #a9c0be !important; }',
    'html.tema-gelap.wajah-portal .portal-tile { background: #14312b !important; border-color: #23484c !important; color: #cfe0e0 !important; }',
    'html.tema-gelap.wajah-portal .portal-tile small { color: #a9c0be !important; }',
    'html.tema-gelap.wajah-portal .prow .ava { background: #12282b !important; color: #35c4bb !important; }',
    'html.tema-gelap.wajah-portal .prow .chev, html.tema-gelap.wajah-portal .menu-row .chev { background: #12282b !important; color: #35c4bb !important; }',
    'html.tema-gelap.wajah-portal .menu-row { color: #e6f0ef !important; border-bottom-color: #23484c !important; }',
    'html.tema-gelap.wajah-portal .menu-row .teks span, html.tema-gelap.wajah-portal .prow .siapa span { color: #a9c0be !important; }',
    'html.tema-gelap.wajah-portal .prow:active, html.tema-gelap.wajah-portal .menu-row:active, html.tema-gelap.wajah-portal .portal-tile:active { background: #1d3d42 !important; }',
    'html.tema-gelap.wajah-portal .field label { color: #35c4bb !important; }',
    'html.tema-gelap.wajah-portal .field input, html.tema-gelap.wajah-portal .field select, html.tema-gelap.wajah-portal .field textarea { background: #12282b !important; border-color: #2c545a !important; color: #e6f0ef !important; }',
    'html.tema-gelap.wajah-portal #login-status:not(:empty), html.tema-gelap.wajah-portal #form-status:not(:empty), html.tema-gelap.wajah-portal #foto-status:not(:empty), html.tema-gelap.wajah-portal .foto-kta-status:not(:empty) { background: #173034 !important; color: #35c4bb !important; }',
    'html.tema-gelap.wajah-portal .btn-outline { background: transparent !important; color: #35c4bb !important; border-color: #35c4bb !important; }',
    'html.tema-gelap.wajah-portal thead th { background: #12282b !important; color: #35c4bb !important; }',
    'html.tema-gelap.wajah-portal .korda-card dl > div { background: #12282b !important; }',
    'html.tema-gelap.wajah-portal .korda-card dd, html.tema-gelap.wajah-portal .info-card p { color: #a9c0be !important; }',
    'html.tema-gelap.wajah-portal #sambutan { background: #2b2113 !important; color: #f0d9ae !important; }',
    /* --- Tema gelap generik mode aplikasi (kelas 'tema-gelap' di <html>) --- */
    'html.tema-gelap body { background: #0b1719 !important; }',
    'html.tema-gelap .app { background: #102326 !important; color: #e6f0ef !important; }',
    'html.tema-gelap .nav-bawah { background: #12282b !important; border-top-color: #23484c !important; color: #7d9494 !important; }',
    'html.tema-gelap .nav-bawah .aktif { color: #35c4bb !important; }',
    'html.tema-gelap .judul-halaman { background: #12282b !important; border-bottom-color: #23484c !important; }',
    'html.tema-gelap .judul-halaman .t { color: #35c4bb !important; }',
    'html.tema-gelap .kartu, html.tema-gelap .kartu-atur, html.tema-gelap .status-anggota, html.tema-gelap .baris-jadwal, html.tema-gelap .berita-utama, html.tema-gelap .berita-baris, html.tema-gelap .berita-gagal, html.tema-gelap .lonceng { background: #173034 !important; border-color: #23484c !important; color: #e6f0ef !important; }',
    'html.tema-gelap .grid-menu a, html.tema-gelap .grid-menu .sel { background: #173034 !important; border-color: #23484c !important; color: #cfe0e0 !important; }',
    'html.tema-gelap .kartu-hikmah, html.tema-gelap .pengumuman-banner { background: #2b2113 !important; border-color: #57431c !important; }',
    'html.tema-gelap .kartu-hikmah .isi, html.tema-gelap .berita-judul, html.tema-gelap .berita-judul-besar { color: #e6f0ef !important; }',
    'html.tema-gelap .sapaan, html.tema-gelap .ket-kecil, html.tema-gelap .berita-ringkasan, html.tema-gelap .berita-meta, html.tema-gelap .baris-atur .ket, html.tema-gelap .baris-atur .nama, html.tema-gelap .radio-baris { color: #a9c0be !important; }',
    'html.tema-gelap .baris-atur, html.tema-gelap .radio-baris { border-bottom-color: #23484c !important; }',
    'html.tema-gelap .baris-atur .nama { color: #e6f0ef !important; }',
    'html.tema-gelap input, html.tema-gelap select, html.tema-gelap textarea { background: #12282b !important; color: #e6f0ef !important; border-color: #2c545a !important; }',
    'html.tema-gelap .hasil-kota button, html.tema-gelap .pil-tanggal button, html.tema-gelap .pil-dzikir button { background: #173034 !important; color: #cfe0e0 !important; border-color: #2c545a !important; }',
    'html.tema-gelap .pil-tanggal button.aktif, html.tema-gelap .pil-dzikir button.aktif { background: #016767 !important; color: #fff !important; }',
    'html.tema-gelap .hasil-hitung { background: #14312b !important; border-color: #23484c !important; color: #e6f0ef !important; }',
    'html.tema-gelap .pratinjau { background: #12282b !important; border-color: #2c545a !important; }',
    'html.tema-gelap .kelompok, html.tema-gelap .grup-judul, html.tema-gelap .seksi-kepala h2 { color: #35c4bb !important; }'
  ].join('\n');
  (document.head || document.documentElement).appendChild(gaya);

  /* Kop aplikasi ringkas untuk halaman keluarga portal: tombol kembali +
     judul halaman (diambil dari <title>, dibersihkan dari imbuhan situs). */
  function sisipkanKopAplikasi(){
    if (!diPortal) return;
    if (document.querySelector('.kop-aplikasi')) return; // sudah ada: jangan dobel
    if (!document.body) return;
    const kop = document.createElement('div');
    kop.className = 'kop-aplikasi';
    const kembali = document.createElement('button');
    kembali.type = 'button';
    kembali.className = 'kop-kembali';
    kembali.setAttribute('aria-label', 'Kembali');
    kembali.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
    kembali.addEventListener('click', () => {
      if (history.length > 1) history.back();
      else location.href = '/aplikasi/';
    });
    const judul = document.createElement('span');
    judul.className = 'kop-judul';
    let teksJudul = '';
    const h1 = document.querySelector('h1');
    if (h1 && h1.textContent.trim()) teksJudul = h1.textContent.trim();
    if (!teksJudul) teksJudul = (document.title || 'HISANIYAH').split(/[|–—-]/)[0].trim();
    judul.textContent = teksJudul || 'HISANIYAH';
    kop.appendChild(kembali);
    kop.appendChild(judul);
    document.body.insertBefore(kop, document.body.firstChild);
  }

  /* Navigasi bawah aplikasi untuk halaman tujuan menu yang belum memilikinya.
     Ikon rumah memakai fill="currentColor" (di halaman aplikasi fill="#016767")
     agar warna ikon mengikuti status aktif/tidak seperti ikon lainnya. */
  function sisipkanNavBawah(){
    if (document.querySelector('.nav-bawah')) return; // sudah ada: jangan dobel
    const path = location.pathname;
    if (path.startsWith('/pendataan/admin') || path.startsWith('/pemesanan')) return;
    let aktif = '';
    if (path === '/aplikasi/' || path === '/aplikasi/index.html' || path === '/') aktif = 'beranda';
    else if (path.startsWith('/aplikasi/quran')) aktif = 'quran';
    else if (path.startsWith('/aplikasi/berita') || path.startsWith('/berita')) aktif = 'berita';
    else if (path.startsWith('/aplikasi/kalender-hijriah')) aktif = 'kalender';
    else if (path.startsWith('/aplikasi/pengaturan')) aktif = 'pengaturan';
    const TAUTAN = [
      { kunci: 'beranda', href: '/aplikasi/', label: 'Beranda',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 8h-3v9h-4v-6H10v6H6v-9H3z"/></svg>' },
      { kunci: 'quran', href: '/aplikasi/quran/?v=20261221d', label: "Al Qur'an",
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 6.2C10.2 4.7 8 4.2 4 4.2v13.6c4 0 6.2.5 8 2 1.8-1.5 4-2 8-2V4.2c-4 0-6.2.5-8 2z"/><path d="M12 6.2v13.6"/></svg>' },
      { kunci: 'berita', href: '/aplikasi/berita/', label: 'Berita',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5h13v14H4zM17 8h3v11h-3"/></svg>' },
      { kunci: 'kalender', href: '/aplikasi/kalender-hijriah/', label: 'Kalender',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><circle cx="8" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="8" cy="17.4" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="17.4" r="1.1" fill="currentColor" stroke="none"/></svg>' },
      { kunci: 'pengaturan', href: '/aplikasi/pengaturan/', label: 'Pengaturan',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/></svg>' }
    ];
    const nav = document.createElement('nav');
    nav.className = 'nav-bawah';
    nav.setAttribute('aria-label', 'Navigasi aplikasi');
    nav.innerHTML = TAUTAN.map(t =>
      '<a' + (t.kunci === aktif ? ' class="aktif"' : '') + ' href="' + t.href + '">' +
      t.ikon + t.label +
      (t.kunci === aktif ? '<span class="garis" style="display:block"></span>' : '') + '</a>'
    ).join('');
    document.body.appendChild(nav);
  }
  function sisipkanWajahPortal(){
    sisipkanKopAplikasi();
    sisipkanNavBawah();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', sisipkanWajahPortal);
  } else {
    sisipkanWajahPortal();
  }

  /* ---------- 3. Fitur khusus aplikasi native ---------- */
  if (!isNative) return;
  const Plugins = CAP.Plugins || {};

  /* Mesin alarm jadwal sholat (paket 1.2): dimuat di semua halaman
     aplikasi native agar jadwal notifikasi 7 hari selalu segar setiap
     aplikasi dibuka, halaman apa pun yang pertama dibuka. Modulnya
     berjaga sendiri (window.HisaAlarm) dan tidak mengubah tampilan. */
  if (!window.HisaAlarm) {
    const skripAlarm = document.createElement('script');
    skripAlarm.src = '/aplikasi/alarm.js?v=20261228c';
    document.head.appendChild(skripAlarm);
  }

  /* Bilah status teal #016767 dengan ikon putih (paket 1.2, menyatu dengan
     kop aplikasi): minta WebView TIDAK menggambar di bawah bilah status
     (bila plugin StatusBar terpasang di aplikasi). Warna dasarnya juga
     dipasang di styles.xml tema Android, jadi strip teal berlaku walau
     plugin StatusBar tidak ada. */
  if (Plugins.StatusBar) {
    try {
      Plugins.StatusBar.setOverlaysWebView({ overlay: false });
      Plugins.StatusBar.setBackgroundColor({ color: '#016767' });
      Plugins.StatusBar.setStyle({ style: 'DARK' });
    } catch(e){}
  }

  /* Strip teal di area bar notifikasi (keputusan tuan besar 19 Des 2026):
     Android baru memaksa bar notifikasi transparan sehingga latar terang
     halaman tembus ke atas dan ikon putih tak terbaca. Lapisan tetap ini
     mengisi area aman atas dengan teal #016767 sejak awal, tidak berubah
     mengikuti guliran; latar halaman sendiri tidak diubah. */
  try {
    const strip = document.createElement('div');
    strip.setAttribute('aria-hidden', 'true');
    strip.style.cssText = 'position:fixed;top:0;left:0;right:0;' +
      'height:env(safe-area-inset-top,0px);background:#016767;z-index:9999;pointer-events:none';
    (document.body || document.documentElement).appendChild(strip);
  } catch(e){}

  /* Pemberitahuan update di dalam aplikasi (paket 1.3, pola NU Online):
     plugin AppUpdate (Play In-App Updates) memeriksa versi baru di Play
     Store sekali per sesi; bila ada, alur flexible menampilkan lembar
     Google Play "Update available" — pengguna tetap bisa memakai aplikasi
     selagi unduhan berjalan, lalu pemasangan diselesaikan otomatis saat
     unduhan tuntas. Hanya bekerja untuk pemasangan dari Play Store. */
  if (Plugins.AppUpdate) {
    try {
      if (!sessionStorage.getItem('hisa_cek_update')) {
        sessionStorage.setItem('hisa_cek_update', '1');
        const AU = Plugins.AppUpdate;
        if (AU.addListener) {
          AU.addListener('onFlexibleUpdateStateChange', function (s) {
            if (s && s.installStatus === 11) { /* DOWNLOADED */
              try { AU.completeFlexibleUpdate(); } catch (e) {}
            }
          });
        }
        AU.getAppUpdateInfo().then(function (info) {
          if (info && info.updateAvailability === 2 && info.flexibleUpdateAllowed) {
            return AU.startFlexibleUpdate();
          }
        }).catch(function () {});
      }
    } catch (e) {}
  }

  async function daftarkanToken(token){
    try {
      localStorage.setItem('hisa_fcm_token', token);
      if (typeof HisaData !== 'undefined' && HisaData.getSession()) {
        await HisaData.apiCall('perangkat.daftar', { fcm_token: token, platform: 'android' });
      }
    } catch(e){}
  }
  if (Plugins.PushNotifications) {
    const PN = Plugins.PushNotifications;
    PN.addListener('registration', t => daftarkanToken(t.value));
    PN.addListener('registrationError', () => {});
    PN.addListener('pushNotificationActionPerformed', ev => {
      try {
        const url = ev && ev.notification && ev.notification.data ? ev.notification.data.url : '';
        if (url && typeof url === 'string' && (url.startsWith('/') || url.startsWith('https://hisaniyah.or.id'))) {
          location.href = url;
        }
      } catch(e){}
    });
    // sesi mungkin baru ada setelah masuk: coba lagi saat halaman akun/admin dibuka
    setTimeout(() => { const t = localStorage.getItem('hisa_fcm_token'); if (t) daftarkanToken(t); }, 4000);
  }

  /* ---------- Alur izin pertama kali buka aplikasi ----------
     Keputusan tuan besar 20 Des 2026 (paket 1.41): izin pertama buka
     dipangkas jadi TIGA langkah saja, berurutan persis: (1) Notifikasi,
     (2) Pengingat & Alarm (alarm tepat), (3) Lokasi — "biar gk
     kebanyakan". Langkah layar penuh, baterai latar, autostart, dan
     pop-up TIDAK muncul di awal lagi; semuanya tetap tersedia di
     Pengaturan > Notifikasi Waktu Shalat > Pengaturan Lanjutan.
     Berurutan satu per satu, ada tombol Izinkan + Lewati (tidak memaksa),
     langkah yang sudah terpenuhi dilewati otomatis, dan sesudah selesai
     atau dilewati semua tidak muncul lagi. Tanda selesai disimpan di
     localStorage + native (SharedPreferences) agar tahan. Pengaturan tetap
     bisa diubah kapan pun dari Pengaturan > Notifikasi Waktu Shalat >
     Pengaturan Lanjutan. Web biasa tidak pernah menampilkan alur ini
     (blok ini hanya jalan di aplikasi native), dan plugin lama yang tidak
     mendukung tidak boleh menghalangi masuk aplikasi (gagal aman). */
  const KUNCI_ALUR_IZIN = 'hisa_alur_izin_v1_selesai';
  let alurIzinBerjalan = false;

  function tandaiAlurIzinSelesai() {
    try { localStorage.setItem(KUNCI_ALUR_IZIN, '1'); } catch (e) {}
    try { localStorage.setItem('hisa_izin_diminta', '1'); } catch (e) {}
    const P = Plugins.IzinSistem;
    if (P && P.tandaiAlurIzinSelesai) {
      try { P.tandaiAlurIzinSelesai().catch(function () {}); } catch (e) {}
    }
  }
  async function alurIzinSudahSelesai() {
    try { if (localStorage.getItem(KUNCI_ALUR_IZIN)) return true; } catch (e) {}
    const P = Plugins.IzinSistem;
    if (P && P.statusAlurIzin) {
      try {
        const h = await P.statusAlurIzin();
        if (h && h.selesai) {
          try { localStorage.setItem(KUNCI_ALUR_IZIN, '1'); } catch (e) {}
          return true;
        }
      } catch (e) {}
    }
    return false;
  }

  /* Teks panduan langkah khas merek, sederhana dan sesuai HP pengguna. */
  function teksMerek(grup, jenis) {
    const T = {
      baterai: {
        vivo: 'Di HP Vivo/iQOO ini yang paling menentukan: izinkan High background power consumption (konsumsi daya latar belakang tinggi) untuk HISANIYAH pada layar yang terbuka.',
        xiaomi: 'Pilih HISANIYAH, lalu pilih Tidak ada batasan pada penghemat baterai.',
        oppo: 'Pilih HISANIYAH, lalu izinkan aktivitas latar belakang dan jangan batasi penggunaan baterainya.',
        samsung: 'Pilih Tanpa batasan untuk HISANIYAH, dan pastikan HISANIYAH tidak masuk daftar aplikasi tidur.',
        huawei: 'Jangan batasi penggunaan baterai HISANIYAH pada layar yang terbuka.',
        transsion: 'Pilih penggunaan baterai tanpa batasan untuk HISANIYAH.',
        umum: 'Pilih penggunaan baterai tanpa batasan (tidak dioptimalkan) untuk HISANIYAH.'
      },
      autostart: {
        vivo: 'Nyalakan Mulai otomatis / Auto-start untuk HISANIYAH pada daftar yang terbuka.',
        xiaomi: 'Nyalakan Mulai otomatis untuk HISANIYAH pada daftar yang terbuka.',
        oppo: 'Nyalakan Mulai otomatis / Auto launch untuk HISANIYAH bila pilihan itu tampil.',
        samsung: 'HP Samsung tidak memakai menu mulai otomatis. Pastikan HISANIYAH tidak masuk daftar aplikasi tidur atau tidur nyenyak; bila ada, keluarkan dari daftar itu.',
        huawei: 'Pilih HISANIYAH, atur peluncuran secara manual, lalu nyalakan Mulai otomatis, Mulai sekunder, dan Jalankan di latar belakang.',
        transsion: 'Nyalakan Mulai otomatis untuk HISANIYAH bila daftar itu tampil.',
        umum: 'Bila HP Anda mempunyai menu mulai otomatis, nyalakan untuk HISANIYAH. Bila tidak ada, langkah ini boleh dilewati.'
      },
      popup: {
        vivo: 'Izinkan pop-up dan aktivitas latar belakang untuk HISANIYAH bila pilihan itu tampil.',
        xiaomi: 'Pada Izin lainnya, izinkan Tampil di atas aplikasi lain dan Buka jendela pop-up saat berjalan di latar belakang bila pilihan itu tampil.',
        oppo: 'Izinkan pop-up dan aktivitas latar belakang untuk HISANIYAH bila pilihan itu tampil.',
        samsung: 'Izinkan tampil di atas aplikasi lain untuk HISANIYAH bila pilihan itu tampil.',
        huawei: 'Izinkan pop-up dan aktivitas latar belakang untuk HISANIYAH bila pilihan itu tampil.',
        transsion: 'Izinkan pop-up dan aktivitas latar belakang untuk HISANIYAH bila pilihan itu tampil.',
        umum: 'Izinkan pop-up / tampil di atas aplikasi lain untuk HISANIYAH bila pilihan itu tampil.'
      }
    };
    const per = T[jenis] || {};
    return per[grup] || per.umum || '';
  }
  function grupDariInfoAlur(info) {
    if (!info) return 'umum';
    if (['vivo', 'xiaomi', 'oppo', 'samsung', 'huawei', 'transsion'].indexOf(info.grup) >= 0) return info.grup;
    const teks = ((info.manufacturer || '') + ' ' + (info.brand || '')).toLowerCase();
    if (/vivo|iqoo/.test(teks)) return 'vivo';
    if (/xiaomi|redmi|poco/.test(teks)) return 'xiaomi';
    if (/oppo|realme|oneplus/.test(teks)) return 'oppo';
    if (/samsung/.test(teks)) return 'samsung';
    if (/huawei|honor|hihonor/.test(teks)) return 'huawei';
    if (/infinix|tecno|itel|transsion/.test(teks)) return 'transsion';
    return 'umum';
  }

  const IKON_IZIN = {
    notifikasi: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 20a2 2 0 0 1-3.4 0"/>',
    lokasi: '<path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/>',
    alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M5 3L2.5 5.5M19 3l2.5 2.5"/>',
    layarpenuh: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/>',
    baterai: '<rect x="2.5" y="8" width="16" height="8" rx="2"/><path d="M21.5 11v2M6 11v2M10 11v2"/>',
    autostart: '<path d="M12 3v8"/><path d="M6.3 6.5a8 8 0 1 0 11.4 0"/>',
    popup: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9.5h18M6.5 7.3h.01M9.5 7.3h.01"/>'
  };

  async function mulaiAlurIzin(paksa) {
    if (alurIzinBerjalan || document.getElementById('alur-izin-pertama')) return;
    if (!paksa && await alurIzinSudahSelesai()) return;
    alurIzinBerjalan = true;
    try {
      const P = Plugins.IzinSistem;
      let status = null, info = null;
      if (P && P.statusIzin) { try { status = await P.statusIzin(); } catch (e) {} }
      if (P && P.infoPerangkat) { try { info = await P.infoPerangkat(); } catch (e) {} }
      const grup = grupDariInfoAlur(info);

      /* Status runtime notifikasi & lokasi sebagai pelengkap status native
         (aplikasi lama mungkin belum mengirim status lokasi). */
      let notifSudah = !!(status && status.notifikasi);
      if (!notifSudah && Plugins.PushNotifications && Plugins.PushNotifications.checkPermissions) {
        try {
          const r = await Plugins.PushNotifications.checkPermissions();
          notifSudah = !!(r && r.receive === 'granted');
        } catch (e) {}
      }
      let lokasiSudah = !!(status && status.lokasi);
      if (!lokasiSudah && Plugins.Geolocation && Plugins.Geolocation.checkPermissions) {
        try {
          const r = await Plugins.Geolocation.checkPermissions();
          lokasiSudah = !!(r && (r.location === 'granted' || r.coarseLocation === 'granted'));
        } catch (e) {}
      }

      /* Daftar langkah: TIGA saja, urutan persis keputusan tuan besar —
         notifikasi, pengingat & alarm, lokasi. Yang sudah terpenuhi
         dilewati otomatis. Layar penuh/baterai/autostart/pop-up tidak
         di sini lagi (tetap ada di Pengaturan Lanjutan). */
      const langkah = [];
      if (!notifSudah) langkah.push({
        kunci: 'notifikasi', judul: 'Izinkan Notifikasi',
        isi: 'Agar alarm waktu sholat dan pengumuman HISANIYAH bisa tampil dan berbunyi di HP Anda.'
      });
      if (!status || !status.alarmTepat) langkah.push({
        kunci: 'alarm', judul: 'Izinkan Alarm & Pengingat',
        isi: 'Agar alarm sholat berbunyi tepat pada waktunya, tidak ditunda oleh HP. Nyalakan izin alarm untuk HISANIYAH pada layar yang terbuka.'
      });
      if (!lokasiSudah) langkah.push({
        kunci: 'lokasi', judul: 'Izinkan Lokasi',
        isi: 'Agar jadwal sholat, arah kiblat, dan nama daerah Anda akurat mengikuti posisi HP. Pilih lokasi presisi bila ditanya.'
      });

      if (!langkah.length) { tandaiAlurIzinSelesai(); alurIzinBerjalan = false; return; }
      tampilkanAlurIzin(langkah, grup);
    } catch (e) {
      /* Gagal aman: alur izin tidak boleh menghalangi masuk aplikasi. */
      alurIzinBerjalan = false;
    }
  }

  function tampilkanAlurIzin(langkah, grup) {
    const lapis = document.createElement('div');
    lapis.id = 'alur-izin-pertama';
    lapis.setAttribute('role', 'dialog');
    lapis.setAttribute('aria-modal', 'true');
    lapis.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#f6f8f7;' +
      'display:flex;flex-direction:column;align-items:center;overflow-y:auto;' +
      'padding:calc(18px + env(safe-area-inset-top,0px)) 18px calc(18px + env(safe-area-inset-bottom,0px));' +
      'box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif';
    lapis.innerHTML =
      '<div style="width:100%;max-width:430px;display:flex;flex-direction:column;flex:1">' +
        '<div style="display:flex;align-items:center;justify-content:space-between">' +
          '<img src="/assets/img/logo-myhisaniyah-256.png?v=20261222c" alt="Logo HISANIYAH" style="width:44px;height:44px;object-fit:contain">' +
          '<button type="button" data-alur="lewati-semua" style="border:0;background:none;color:#5b7373;font-size:14px;font-weight:700;padding:10px 4px;cursor:pointer">Lewati semua</button>' +
        '</div>' +
        '<div style="height:6px;background:#dcebe9;border-radius:99px;margin:18px 0 8px;overflow:hidden">' +
          '<div data-alur="kemajuan" style="height:100%;width:0;background:#FE880D;border-radius:99px;transition:width .3s"></div>' +
        '</div>' +
        '<div data-alur="hitung" style="font-size:12.5px;font-weight:700;color:#016767;letter-spacing:.4px"></div>' +
        '<div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding:22px 0">' +
          '<div data-alur="ikon" style="width:84px;height:84px;border-radius:26px;background:#e2f0ee;color:#016767;display:flex;align-items:center;justify-content:center;margin-bottom:22px"></div>' +
          '<h1 data-alur="judul" style="font-size:25px;line-height:1.25;color:#123b3b;margin:0 0 12px;font-weight:800"></h1>' +
          '<p data-alur="isi" style="font-size:15.5px;line-height:1.65;color:#40595a;margin:0"></p>' +
          '<p data-alur="catatan" style="font-size:13px;line-height:1.55;color:#7d9494;margin:16px 0 0"></p>' +
        '</div>' +
        '<button type="button" data-alur="izinkan" style="width:100%;min-height:56px;border:0;border-radius:16px;background:#016767;color:#fff;font-size:16.5px;font-weight:800;cursor:pointer">Izinkan</button>' +
        '<button type="button" data-alur="lewati" style="width:100%;min-height:50px;border:0;background:none;color:#5b7373;font-size:15px;font-weight:700;cursor:pointer;margin-top:4px">Lewati</button>' +
      '</div>';
    document.body.appendChild(lapis);
    /* Back HP melewati langkah izin ini (bukan keluar aplikasi);
       langkah terakhir selesai seperti Lewati semua. */
    if (window.HisaKembali) {
      HisaKembali.buka('alur-izin', function () {
        lanjut();
        return alurIzinBerjalan;
      });
    }

    const el = function (nama) { return lapis.querySelector('[data-alur="' + nama + '"]'); };
    let indeks = 0;
    let menungguKembali = false;

    function selesai() {
      if (window.HisaKembali) HisaKembali.lupakan('alur-izin');
      tandaiAlurIzinSelesai();
      document.removeEventListener('visibilitychange', saatKembali);
      lapis.remove();
      alurIzinBerjalan = false;
    }
    function lanjut() {
      menungguKembali = false;
      indeks++;
      if (indeks >= langkah.length) { selesai(); return; }
      gambar();
    }
    function gambar() {
      const l = langkah[indeks];
      el('kemajuan').style.width = Math.round((indeks / langkah.length) * 100) + '%';
      el('hitung').textContent = 'IZIN ' + (indeks + 1) + ' DARI ' + langkah.length;
      el('ikon').innerHTML = '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        (IKON_IZIN[l.kunci] || IKON_IZIN.notifikasi) + '</svg>';
      el('judul').textContent = l.judul;
      el('isi').textContent = l.isi;
      el('catatan').textContent = indeks === 0
        ? 'Izin-izin ini membuat alarm sholat dan lokasi akurat. Semua boleh dilewati dan bisa diatur lagi nanti di Pengaturan.'
        : 'Bisa diatur lagi nanti di Pengaturan > Notifikasi Waktu Shalat > Pengaturan Lanjutan.';
      el('izinkan').textContent = 'Izinkan';
      el('izinkan').disabled = false;
    }
    async function bukaPengaturanAlur(tujuan) {
      const P = Plugins.IzinSistem;
      if (!P) return false;
      try {
        if ((tujuan === 'baterai' || tujuan === 'autostart' || tujuan === 'popup') && P.bukaPengaturanOem) {
          await P.bukaPengaturanOem({ jenis: tujuan });
        } else if (P.bukaPengaturan) {
          await P.bukaPengaturan({ tujuan: tujuan });
        } else return false;
        return true;
      } catch (e) { return false; }
    }
    async function saatKembali() {
      if (document.hidden || !menungguKembali) return;
      /* Pengguna kembali dari layar pengaturan HP: bila izin langkah ini
         kini terpenuhi, lanjut otomatis; bila belum/tidak terbaca, tombol
         utama menjadi jalan lanjut agar tidak terjebak. */
      const l = langkah[indeks];
      let terpenuhi = false;
      const P = Plugins.IzinSistem;
      if (P && P.statusIzin) {
        try {
          const st = await P.statusIzin();
          if (l.kunci === 'alarm') terpenuhi = !!(st && st.alarmTepat);
          else if (l.kunci === 'layarpenuh') terpenuhi = !!(st && st.layarPenuh);
          else if (l.kunci === 'baterai') terpenuhi = !!(st && st.baterai);
          else if (l.kunci === 'notifikasi') terpenuhi = !!(st && st.notifikasi);
        } catch (e) {}
      }
      if (terpenuhi) { setTimeout(lanjut, 500); return; }
      el('izinkan').textContent = 'Sudah, lanjutkan';
      el('izinkan').disabled = false;
    }
    document.addEventListener('visibilitychange', saatKembali);

    el('lewati').addEventListener('click', lanjut);
    el('lewati-semua').addEventListener('click', selesai);
    el('izinkan').addEventListener('click', async function () {
      const l = langkah[indeks];
      if (menungguKembali) { lanjut(); return; }
      el('izinkan').disabled = true;
      try {
        if (l.kunci === 'notifikasi') {
          let diberi = false;
          if (Plugins.PushNotifications && Plugins.PushNotifications.requestPermissions) {
            const r = await Plugins.PushNotifications.requestPermissions();
            diberi = !!(r && r.receive === 'granted');
            if (diberi) { try { await Plugins.PushNotifications.register(); } catch (e) {} }
          }
          if (!diberi && await bukaPengaturanAlur('notifikasi')) {
            menungguKembali = true;
            el('izinkan').textContent = 'Sudah, lanjutkan';
            el('izinkan').disabled = false;
            return;
          }
          lanjut(); return;
        }
        if (l.kunci === 'lokasi') {
          if (Plugins.Geolocation && Plugins.Geolocation.requestPermissions) {
            await Plugins.Geolocation.requestPermissions();
          }
          lanjut(); return;
        }
        /* Langkah pengaturan sistem/merek: buka layarnya, lalu tunggu
           pengguna kembali (tombol berubah jadi "Sudah, lanjutkan"). */
        const terbuka = await bukaPengaturanAlur(l.kunci);
        if (terbuka) {
          menungguKembali = true;
          el('izinkan').textContent = 'Sudah, lanjutkan';
          el('izinkan').disabled = false;
        } else {
          lanjut();
        }
      } catch (e) {
        lanjut();
      }
    });
    gambar();
  }

  /* Pintu uji/pembuka ulang manual (mis. dari Pengaturan kelak). */
  window.HisaAlurIzin = { mulai: function () { return mulaiAlurIzin(true); } };
  setTimeout(function () { mulaiAlurIzin(false); }, 600);

  if (Plugins.Browser) {
    // Tautan luar (domain lain) bertanda _blank dibuka lewat browser dalam
    // aplikasi, bukan WebView mentah. Tautan internal tidak disentuh.
    document.addEventListener('click', ev => {
      const a = ev.target && ev.target.closest ? ev.target.closest('a') : null;
      if (!a || a.target !== '_blank') return;
      const href = a.href || '';
      if (!/^https?:\/\//i.test(href)) return;
      let host = '';
      try { host = new URL(href).hostname; } catch(e){ return; }
      if (!host || host === location.hostname) return;
      ev.preventDefault();
      Plugins.Browser.open({ url: href });
    });

    if (location.pathname.startsWith('/pendataan/masuk')) {
      document.addEventListener('DOMContentLoaded', () => {
        const btnBox = document.getElementById('gis-btn');
        const st = document.getElementById('login-status');
        if (btnBox) {
          btnBox.innerHTML = '<button class="btn btn-teal" id="btn-login-browser" style="padding:13px 24px">Masuk dengan Google (di browser)</button>';
          if (st) st.textContent = 'Demi keamanan, Google meminta proses masuk dilakukan di browser HP Anda. Setelah masuk di browser, data akun Anda tetap sama.';
          document.getElementById('btn-login-browser').addEventListener('click', () => {
            Plugins.Browser.open({ url: 'https://hisaniyah.or.id/pendataan/masuk/' });
          });
        }
      });
    }
  }
})();
