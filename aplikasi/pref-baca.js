/* Preferensi Membaca bersama aplikasi HISANIYAH.
   Satu-satunya pengatur tampilan halaman bacaan (Wirid, Maulid, Tahlil,
   Doa, dan bacaan lain): ukuran teks Arab & Latin, saklar Teks Latin &
   Terjemahan (bawaan mati — bacaan tampil Arab saja), dan layar selalu
   menyala. Pilihan disimpan di localStorage 'hisa_pref_baca' dan berlaku
   untuk semua halaman bacaan.
   Migrasi sekali jalan dari kunci lama wirid: 'hisa_wirid_ukuran' (angka)
   menjadi ukuran Arab, 'hisa_wirid_terjemah' === '1' menyalakan Teks
   Latin dan Terjemahan. Halaman maulid/tutorial/dsb. dulu TIDAK menyimpan
   saklar latin/artinya (hanya toggle kelas body per sesi, tanpa
   localStorage), jadi tidak ada kunci lama lain yang dimigrasikan.
   Tombol roda gigi disuntikkan ke .judul-halaman; panel "Preferensi
   Membaca" dibangun oleh skrip ini. Semua kode defensif: tanpa
   .judul-halaman pun preferensi tetap diterapkan. */
(function () {
  'use strict';

  var KUNCI = 'hisa_pref_baca';
  var BAWAAN = { arab: 26, latin: 14, teksLatin: false, terjemahan: false, nyala: true };
  var PATH_GIR = 'M 22.51 10.59 A 10.6 10.6 0 0 1 22.51 13.41 L 19.92 13.70 A 8.1 8.1 0 0 1 18.80 16.39 L 20.43 18.43 L 20.43 18.43 A 10.6 10.6 0 0 1 18.43 20.43 L 16.39 18.80 A 8.1 8.1 0 0 1 13.70 19.92 L 13.41 22.51 L 13.41 22.51 A 10.6 10.6 0 0 1 10.59 22.51 L 10.30 19.92 A 8.1 8.1 0 0 1 7.61 18.80 L 5.57 20.43 L 5.57 20.43 A 10.6 10.6 0 0 1 3.57 18.43 L 5.20 16.39 A 8.1 8.1 0 0 1 4.08 13.70 L 1.49 13.41 L 1.49 13.41 A 10.6 10.6 0 0 1 1.49 10.59 L 4.08 10.30 A 8.1 8.1 0 0 1 5.20 7.61 L 3.57 5.57 L 3.57 5.57 A 10.6 10.6 0 0 1 5.57 3.57 L 7.61 5.20 A 8.1 8.1 0 0 1 10.30 4.08 L 10.59 1.49 L 10.59 1.49 A 10.6 10.6 0 0 1 13.41 1.49 L 13.70 4.08 A 8.1 8.1 0 0 1 16.39 5.20 L 18.43 3.57 L 18.43 3.57 A 10.6 10.6 0 0 1 20.43 5.57 L 18.80 7.61 A 8.1 8.1 0 0 1 19.92 10.30 L 22.51 10.59 Z M 8.9 12 a 3.1 3.1 0 1 0 6.2 0 a 3.1 3.1 0 1 0 -6.2 0 Z';

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function simpanLs(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function batasi(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function muatPref() {
    var mentah = ls(KUNCI);
    if (mentah) {
      try {
        var p = JSON.parse(mentah);
        if (p && typeof p === 'object') {
          return {
            arab: batasi(parseInt(p.arab, 10) || BAWAAN.arab, 20, 38),
            latin: batasi(parseInt(p.latin, 10) || BAWAAN.latin, 12, 22),
            teksLatin: !!p.teksLatin,
            terjemahan: !!p.terjemahan,
            nyala: p.nyala !== false
          };
        }
      } catch (e) {}
    }
    /* Migrasi sekali jalan dari kunci lama. */
    var hasil = { arab: BAWAAN.arab, latin: BAWAAN.latin, teksLatin: false, terjemahan: false, nyala: true };
    var uk = parseInt(ls('hisa_wirid_ukuran') || '', 10);
    if (!isNaN(uk)) hasil.arab = batasi(uk, 20, 38);
    if (ls('hisa_wirid_terjemah') === '1') { hasil.teksLatin = true; hasil.terjemahan = true; }
    simpanLs(KUNCI, JSON.stringify(hasil));
    return hasil;
  }

  var pref = muatPref();
  function simpanPref() { simpanLs(KUNCI, JSON.stringify(pref)); }

  /* --- Layar selalu menyala (Wake Lock, best-effort) --- */
  var wakeLock = null;
  function aturWakeLock() {
    try {
      if (pref.nyala && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        if (!wakeLock) {
          navigator.wakeLock.request('screen').then(function (wl) {
            wakeLock = wl;
            try {
              wl.addEventListener('release', function () { wakeLock = null; });
            } catch (e) {}
          }).catch(function () {});
        }
      } else if (!pref.nyala && wakeLock) {
        var wl = wakeLock; wakeLock = null;
        wl.release().catch(function () {});
      }
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') aturWakeLock();
  });

  /* --- Terapkan preferensi ke halaman --- */
  function terapkan() {
    document.documentElement.style.setProperty('--ukuran-arab', pref.arab + 'px');
    document.documentElement.style.setProperty('--ukuran-latin', pref.latin + 'px');
    if (document.body) {
      document.body.classList.toggle('sembunyi-latin', !pref.teksLatin);
      document.body.classList.toggle('sembunyi-arti', !pref.terjemahan);
    }
    aturWakeLock();
  }

  /* --- Panel Preferensi Membaca --- */
  var overlay = null, rgArab = null, rgLatin = null, pvArab = null, pvLatin = null,
      kartuLatin = null, swLatin = null, swTerj = null, swNyala = null;

  function segarkanPanel() {
    if (!overlay) return;
    if (rgArab) { rgArab.value = pref.arab; }
    if (rgLatin) { rgLatin.value = pref.latin; rgLatin.disabled = !(pref.teksLatin || pref.terjemahan); }
    if (pvArab) pvArab.style.fontSize = pref.arab + 'px';
    if (pvLatin) pvLatin.style.fontSize = pref.latin + 'px';
    if (kartuLatin) kartuLatin.classList.toggle('pref-redup', !(pref.teksLatin || pref.terjemahan));
    if (swLatin) { swLatin.classList.toggle('on', pref.teksLatin); swLatin.setAttribute('aria-pressed', pref.teksLatin ? 'true' : 'false'); }
    if (swTerj) { swTerj.classList.toggle('on', pref.terjemahan); swTerj.setAttribute('aria-pressed', pref.terjemahan ? 'true' : 'false'); }
    if (swNyala) { swNyala.classList.toggle('on', pref.nyala); swNyala.setAttribute('aria-pressed', pref.nyala ? 'true' : 'false'); }
  }

  function ubah(kunciPref, nilai) {
    pref[kunciPref] = nilai;
    simpanPref();
    terapkan();
    segarkanPanel();
  }

  function bangunPanel() {
    overlay = document.createElement('div');
    overlay.className = 'pref-overlay';
    overlay.id = 'pref-baca-overlay';
    overlay.setAttribute('hidden', '');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Preferensi Membaca');
    overlay.innerHTML =
      '<div class="pref-kop">' +
        '<button class="pref-kembali" type="button" aria-label="Kembali ke bacaan">&#8592;</button>' +
        '<div class="pref-judul">Preferensi Membaca</div>' +
      '</div>' +
      '<div class="pref-isi">' +
        '<p class="pref-catatan">Berlaku untuk semua bacaan.</p>' +
        '<section class="pref-kartu"><h5>Aktifkan Teks</h5>' +
          '<div class="pref-baris"><span>Teks Latin</span><button class="pref-saklar" id="pref-sw-latin" type="button" aria-label="Teks Latin" aria-pressed="false"></button></div>' +
          '<div class="pref-baris"><span>Terjemahan</span><button class="pref-saklar" id="pref-sw-terj" type="button" aria-label="Terjemahan" aria-pressed="false"></button></div>' +
        '</section>' +
        '<section class="pref-kartu"><h5>Ukuran Teks Arab</h5>' +
          '<div class="pref-geser"><span>&#8722;</span><input type="range" id="pref-rg-arab" min="20" max="38" step="1" aria-label="Ukuran Teks Arab"><span>+</span></div>' +
          '<div class="pref-pratinjau"><span class="pref-contoh-arab" id="pref-pv-arab" lang="ar">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span></div>' +
        '</section>' +
        '<section class="pref-kartu" id="pref-kartu-latin"><h5>Ukuran Teks Latin &amp; Terjemah</h5>' +
          '<div class="pref-geser"><span>&#8722;</span><input type="range" id="pref-rg-latin" min="12" max="22" step="1" aria-label="Ukuran Teks Latin dan Terjemah"><span>+</span></div>' +
          '<div class="pref-pratinjau"><span class="pref-contoh-latin" id="pref-pv-latin">Bismillâhirraḥmânirraḥîm</span></div>' +
        '</section>' +
        '<section class="pref-kartu"><h5>Tampilan Layar ketika Membaca</h5>' +
          '<div class="pref-baris"><span>Selalu menyala</span><button class="pref-saklar" id="pref-sw-nyala" type="button" aria-label="Selalu menyala" aria-pressed="true"></button></div>' +
        '</section>' +
        '<button class="pref-reset" id="pref-reset" type="button">Kembalikan ke Awal</button>' +
      '</div>';
    document.body.appendChild(overlay);

    rgArab = overlay.querySelector('#pref-rg-arab');
    rgLatin = overlay.querySelector('#pref-rg-latin');
    pvArab = overlay.querySelector('#pref-pv-arab');
    pvLatin = overlay.querySelector('#pref-pv-latin');
    kartuLatin = overlay.querySelector('#pref-kartu-latin');
    swLatin = overlay.querySelector('#pref-sw-latin');
    swTerj = overlay.querySelector('#pref-sw-terj');
    swNyala = overlay.querySelector('#pref-sw-nyala');

    overlay.querySelector('.pref-kembali').addEventListener('click', tutupPanel);
    if (swLatin) swLatin.addEventListener('click', function () { ubah('teksLatin', !pref.teksLatin); });
    if (swTerj) swTerj.addEventListener('click', function () { ubah('terjemahan', !pref.terjemahan); });
    if (swNyala) swNyala.addEventListener('click', function () { ubah('nyala', !pref.nyala); });
    if (rgArab) rgArab.addEventListener('input', function () { ubah('arab', batasi(parseInt(rgArab.value, 10) || BAWAAN.arab, 20, 38)); });
    if (rgLatin) rgLatin.addEventListener('input', function () { ubah('latin', batasi(parseInt(rgLatin.value, 10) || BAWAAN.latin, 12, 22)); });
    var btnReset = overlay.querySelector('#pref-reset');
    if (btnReset) btnReset.addEventListener('click', function () {
      pref = { arab: BAWAAN.arab, latin: BAWAAN.latin, teksLatin: false, terjemahan: false, nyala: true };
      simpanPref();
      terapkan();
      segarkanPanel();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && overlay && !overlay.hasAttribute('hidden')) tutupPanel();
    });
    segarkanPanel();
  }

  function bukaPanel() {
    if (!overlay) bangunPanel();
    segarkanPanel();
    overlay.removeAttribute('hidden');
    document.body.style.overflow = 'hidden';
    if (window.HisaKembali) HisaKembali.buka('pref-baca', tutupPanelMentah);
  }
  function tutupPanelMentah() {
    if (overlay) overlay.setAttribute('hidden', '');
    document.body.style.overflow = '';
  }
  function tutupPanel() {
    if (!(window.HisaKembali && HisaKembali.tutup('pref-baca'))) tutupPanelMentah();
  }

  /* --- Suntik tombol roda gigi ke kop halaman bacaan --- */
  function suntikGir() {
    var kop = document.querySelector('.judul-halaman');
    if (!kop) return;
    if (kop.querySelector('.pref-gir')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pref-gir';
    btn.setAttribute('aria-label', 'Preferensi Membaca');
    btn.innerHTML = '<svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><path d="' + PATH_GIR + '" fill="#016767" fill-rule="evenodd"/></svg>';
    btn.addEventListener('click', bukaPanel);
    kop.appendChild(btn);
  }

  function init() {
    terapkan();
    suntikGir();
  }

  /* Terapkan variabel CSS sedini mungkin; sisanya saat DOM siap. */
  terapkan();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
