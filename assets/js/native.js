/* Mode aplikasi HISANIYAH.
   - Mendeteksi "mode aplikasi": aplikasi native Capacitor, sesi yang sudah
     ditandai (sessionStorage 'hisa_mode_aplikasi'), parameter ?mode=aplikasi,
     atau halaman di bawah /aplikasi/.
   - Bila mode aplikasi aktif: <html> berkelas 'di-aplikasi', kop & footer web
     publik disembunyikan, dan halaman tujuan menu mendapat navigasi bawah
     aplikasi (.nav-bawah) — halaman tampil berwajah aplikasi.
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

  let modeAplikasi = isNative;
  try {
    if (new URLSearchParams(location.search).get('mode') === 'aplikasi') {
      sessionStorage.setItem('hisa_mode_aplikasi', '1');
      modeAplikasi = true;
    }
    if (location.pathname.startsWith('/aplikasi/')) {
      sessionStorage.setItem('hisa_mode_aplikasi', '1');
      modeAplikasi = true;
    }
    if (sessionStorage.getItem('hisa_mode_aplikasi') === '1') modeAplikasi = true;
  } catch(e){}

  if (!modeAplikasi) return; // website biasa: perilaku utuh, berhenti di sini

  /* ---------- 2. Wajah aplikasi ---------- */
  document.documentElement.classList.add('di-aplikasi');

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
    'html.di-aplikasi body { padding-bottom: 76px; }',
    'html.di-aplikasi .nav-bawah { position: fixed; left: 50%; transform: translateX(-50%); bottom: 0; width: 100%; max-width: 430px; display: flex; justify-content: space-around; background: #fff; border-top: 1px solid #e2ebeb; padding: 9px 6px calc(11px + env(safe-area-inset-bottom)); text-align: center; font-size: 11px; color: #8a9a9a; z-index: 50; box-sizing: border-box; }',
    'html.di-aplikasi .nav-bawah a { flex: 1; color: inherit; text-decoration: none; }',
    'html.di-aplikasi .nav-bawah svg { display: block; margin: 0 auto 3px; }',
    'html.di-aplikasi .nav-bawah .aktif { color: #016767; font-weight: 800; }',
    'html.di-aplikasi .nav-bawah .aktif .garis { display: block; height: 3px; background: #FE880D; border-radius: 3px; margin-top: 4px; }',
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
    else if (path.startsWith('/berita')) aktif = 'berita';
    else if (path.startsWith('/aplikasi/kalender-hijriah')) aktif = 'kalender';
    else if (path.startsWith('/aplikasi/pengaturan')) aktif = 'pengaturan';
    const TAUTAN = [
      { kunci: 'beranda', href: '/aplikasi/', label: 'Beranda',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 8h-3v9h-4v-6H10v6H6v-9H3z"/></svg>' },
      { kunci: 'quran', href: '/aplikasi/quran/', label: "Al Qur'an",
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 6.2C10.2 4.7 8 4.2 4 4.2v13.6c4 0 6.2.5 8 2 1.8-1.5 4-2 8-2V4.2c-4 0-6.2.5-8 2z"/><path d="M12 6.2v13.6"/></svg>' },
      { kunci: 'berita', href: '/berita/', label: 'Berita',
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
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', sisipkanNavBawah);
  } else {
    sisipkanNavBawah();
  }

  /* ---------- 3. Fitur khusus aplikasi native ---------- */
  if (!isNative) return;
  const Plugins = CAP.Plugins || {};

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
    PN.requestPermissions().then(r => { if (r.receive === 'granted') PN.register(); }).catch(() => {});
    // sesi mungkin baru ada setelah masuk: coba lagi saat halaman akun/admin dibuka
    setTimeout(() => { const t = localStorage.getItem('hisa_fcm_token'); if (t) daftarkanToken(t); }, 4000);
  }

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
