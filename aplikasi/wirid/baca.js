/* Alat baca bersama halaman Wirid & Doa.
   - Mode per point: halaman kategori membuka daftar isi; satu bacaan
     dibuka lewat hash #bacaan-<slug>.
   - Penanda posisi bacaan "Bacaan X/N".
   Urusan tampilan teks (saklar Teks Latin & Terjemahan, ukuran huruf,
   layar selalu menyala) kini ditangani modul bersama
   /aplikasi/pref-baca.js (panel Preferensi Membaca). */
(function () {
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
