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
    terapkanTerjemah();
  }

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
    terapkanUkuran();
  }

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

  /* --- Mode per point: daftar isi <-> satu bacaan ---
     Halaman kategori yang punya .daftar-isi dan beberapa .langkah[id]:
     tanpa hash tampil daftar isi saja; hash #bacaan-<slug> membuka satu
     bacaan itu saja, bacaan lain dan daftar isi sembunyi. Tombol
     "← Daftar Bacaan" mengembalikan ke daftar. Tanpa JS, halaman tampil
     seperti semula (semua bacaan bertumpuk). */
  var pointAktif = false;
  var daftarIsi = document.querySelector('.daftar-isi');
  var langkahList = document.querySelectorAll('.langkah[id]');
  if (daftarIsi && langkahList.length > 1) {
    pointAktif = true;
    var penandaPoint = document.getElementById('penanda-posisi');
    var btnKembali = document.createElement('button');
    btnKembali.type = 'button';
    btnKembali.className = 'point-kembali';
    btnKembali.textContent = '← Daftar Bacaan';
    btnKembali.setAttribute('aria-label', 'Kembali ke daftar bacaan');
    langkahList[0].parentNode.insertBefore(btnKembali, langkahList[0]);
    var dibukaDiTempat = false;
    var hashTerakhir = location.hash || '';
    function terapkanPoint() {
      var id = location.hash ? location.hash.slice(1) : '';
      var target = null, idx = -1, i;
      for (i = 0; i < langkahList.length; i++) {
        if (id && langkahList[i].id === id) { target = langkahList[i]; idx = i; }
      }
      for (i = 0; i < langkahList.length; i++) {
        langkahList[i].classList.toggle('point-terbuka', langkahList[i] === target);
      }
      document.body.classList.toggle('point-baca', !!target);
      document.body.classList.toggle('point-daftar', !target);
      if (penandaPoint) {
        penandaPoint.textContent = target ? ('Bacaan ' + (idx + 1) + '/' + langkahList.length) : '';
      }
      return target;
    }
    function gulirKe(target) {
      requestAnimationFrame(function () {
        if (target) target.scrollIntoView({ block: 'start' });
        else window.scrollTo(0, 0);
      });
    }
    btnKembali.addEventListener('click', function () {
      if (dibukaDiTempat) { history.back(); }
      else {
        history.replaceState(null, '', location.pathname + location.search);
        hashTerakhir = '';
        terapkanPoint();
        window.scrollTo(0, 0);
      }
    });
    window.addEventListener('hashchange', function () {
      var h = location.hash || '';
      if (!hashTerakhir && h) dibukaDiTempat = true;
      if (!h) dibukaDiTempat = false;
      hashTerakhir = h;
      gulirKe(terapkanPoint());
    });
    window.addEventListener('pageshow', function () { terapkanPoint(); });
    var targetAwal = terapkanPoint();
    if (targetAwal) gulirKe(targetAwal);
  }

  /* --- Penanda posisi bacaan X/N (halaman tanpa mode per point) --- */
  var penanda = document.getElementById('penanda-posisi');
  if (penanda && !pointAktif) {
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
