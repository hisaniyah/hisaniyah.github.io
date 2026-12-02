/* Alat baca bersama halaman Wirid & Doa (model NU Online).
   - Saklar Terjemah: tampilan awal HANYA Arab; latin + terjemah tampil bila
     saklar diaktifkan. Pilihan diingat di localStorage 'hisa_wirid_terjemah' (bawaan mati).
   - Tombol aA: ukuran huruf Arab, diingat di localStorage 'hisa_wirid_ukuran'.
   - Bookmark halaman: localStorage 'hisa_bookmark_bacaan' (daftar path).
   - Penanda posisi bacaan "X/N" mengikuti guliran. */
(function () {
  var KUNCI_TERJEMAH = 'hisa_wirid_terjemah';
  var KUNCI_UKURAN = 'hisa_wirid_ukuran';
  var KUNCI_BOOKMARK = 'hisa_bookmark_bacaan';
  var UKURAN = [24, 26, 29, 32, 36];

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function simpan(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* --- Terjemah --- */
  function terapkanTerjemah() {
    var tampil = ls(KUNCI_TERJEMAH) === '1';
    document.body.classList.toggle('sembunyi-latin', !tampil);
    document.body.classList.toggle('sembunyi-arti', !tampil);
    var b = document.getElementById('saklar-terjemah');
    if (b) { b.classList.toggle('aktif', tampil); b.setAttribute('aria-pressed', tampil ? 'true' : 'false'); }
  }
  var btnTerjemah = document.getElementById('saklar-terjemah');
  if (btnTerjemah) {
    btnTerjemah.addEventListener('click', function () {
      simpan(KUNCI_TERJEMAH, ls(KUNCI_TERJEMAH) === '1' ? '0' : '1');
      terapkanTerjemah();
    });
  }
  terapkanTerjemah();

  /* --- Ukuran huruf Arab (aA) --- */
  function terapkanUkuran() {
    var v = parseInt(ls(KUNCI_UKURAN) || '26', 10);
    if (UKURAN.indexOf(v) < 0) v = 26;
    document.documentElement.style.setProperty('--ukuran-arab', v + 'px');
  }
  var btnAa = document.getElementById('tombol-aa');
  if (btnAa) {
    btnAa.addEventListener('click', function () {
      var v = parseInt(ls(KUNCI_UKURAN) || '26', 10);
      var i = UKURAN.indexOf(v); if (i < 0) i = 1;
      simpan(KUNCI_UKURAN, String(UKURAN[(i + 1) % UKURAN.length]));
      terapkanUkuran();
    });
  }
  terapkanUkuran();

  /* --- Bookmark halaman ini --- */
  function daftarBookmark() {
    try { return JSON.parse(ls(KUNCI_BOOKMARK) || '[]'); } catch (e) { return []; }
  }
  var btnBm = document.getElementById('tombol-bookmark');
  if (btnBm) {
    var path = location.pathname;
    var tandai = function () {
      var aktif = daftarBookmark().indexOf(path) >= 0;
      btnBm.classList.toggle('aktif', aktif);
      btnBm.setAttribute('aria-pressed', aktif ? 'true' : 'false');
    };
    btnBm.addEventListener('click', function () {
      var d = daftarBookmark();
      var i = d.indexOf(path);
      if (i >= 0) d.splice(i, 1); else d.push(path);
      simpan(KUNCI_BOOKMARK, JSON.stringify(d));
      tandai();
    });
    tandai();
  }

  /* --- Panel info --- */
  var btnInfo = document.getElementById('tombol-info');
  var panel = document.getElementById('panel-info');
  if (btnInfo && panel) {
    btnInfo.addEventListener('click', function () {
      var buka = panel.hasAttribute('hidden');
      if (buka) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
      btnInfo.classList.toggle('aktif', buka);
    });
  }

  /* --- Penanda posisi bacaan X/N --- */
  var penanda = document.getElementById('penanda-posisi');
  if (penanda) {
    var unit = document.querySelectorAll('.langkah');
    if (unit.length < 2) unit = document.querySelectorAll('.app .ayat');
    if (unit.length > 1) {
      var total = unit.length, kini = 1, dijadwalkan = false;
      var perbarui = function () {
        dijadwalkan = false;
        var batas = 140, idx = 0;
        for (var i = 0; i < unit.length; i++) {
          if (unit[i].getBoundingClientRect().top <= batas) idx = i; else break;
        }
        kini = idx + 1;
        penanda.textContent = 'Bacaan ' + kini + '/' + total;
      };
      window.addEventListener('scroll', function () {
        if (!dijadwalkan) { dijadwalkan = true; requestAnimationFrame(perbarui); }
      }, { passive: true });
      perbarui();
    }
  }
})();
