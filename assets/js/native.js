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
    'html.di-aplikasi .nav-bawah .aktif .garis { display: block; height: 3px; background: #FE880D; border-radius: 3px; margin-top: 4px; }'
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
    if (path.startsWith('/berita')) aktif = 'berita';
    else if (path.startsWith('/tv')) aktif = 'tv';
    else if (path.startsWith('/pendataan')) aktif = 'portal';
    else if (path === '/') aktif = 'beranda';
    const TAUTAN = [
      { kunci: 'beranda', href: '/aplikasi/', label: 'Beranda',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 8h-3v9h-4v-6H10v6H6v-9H3z"/></svg>' },
      { kunci: 'berita', href: '/berita/', label: 'Berita',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5h13v14H4zM17 8h3v11h-3"/></svg>' },
      { kunci: 'tv', href: '/tv/', label: 'HISANIYAH TV',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M10 10l5 3-5 3z"/></svg>' },
      { kunci: 'portal', href: '/pendataan/', label: 'Portal Alumni',
        ikon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>' }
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
