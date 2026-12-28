/* Pemilih lokasi manual berjenjang SATU SUMBER untuk aplikasi HISANIYAH —
   window.HisaPemilihLokasi.buka(callback).
   Jenjang: Provinsi -> Kabupaten/Kota -> Kecamatan -> Desa/Kelurahan.
   Berhenti di tingkat mana pun boleh ("Gunakan ... saja").
   - Daftar kabupaten/kota: berkas tertanam /aplikasi/kota.json (518 kota
     Kemenag via MyQuran) lebih dulu, lalu API MyQuran, lalu simpanan
     localStorage — pemilih tetap berfungsi tanpa internet di paket
     tertanam (27 Des 2026; sebelumnya pemilih Beranda berhenti di
     kabupaten dan pemilih Jadwal Sholat hanya mencari kota).
   - Kecamatan/desa: berkas statis per provinsi /aplikasi/wilayah/<kode>.json
     (poligon batas desa resmi BIG edisi 2026; 83.514 desa). Nama
     kab/kota MyQuran dicocokkan ke nama BIG (518/518 cocok, sisanya
     alias nama lama di ALIAS_KOTA).
   - Memilih desa langsung menetapkan label "Desa, Kecamatan" + kota
     jadwal terdekat (kab/kota induknya) lewat callback halaman:
     callback({ kota: {id, lokasi}, nama, lat, lng }) — lat/lng titik
     tengah poligon desa dari BIG bila berhasil diambil, selain itu
     null (koordinat tidak pernah dikarang).
   Modul ini dipakai Beranda, Jadwal Sholat, dan Pengaturan.
   Pilihan akhir (desa / "Gunakan ... saja" / kota cadangan): baris
   terpilih menampilkan spinner + "Memuat…" dengan sorot hijau muda,
   baris lain redup (preview tuan besar 28 Des 2026); titik tengah
   desa dari simpanan lokal bila ada, selain itu BIG seperti semula,
   jadwal kota induk diambil SEJAJAR selama menunggu, lalu pilihan
   diterapkan dan pengguna otomatis dibawa ke Beranda (bila sudah di
   Beranda, halaman disegarkan di tempat). */
(function () {
  'use strict';

  /* ---------- Pas satu baris (keputusan tuan besar 27 Des 2026) ----------
     Nama desa/kecamatan panjang tetap muat SATU baris: huruf mengecil
     seperlunya, tulisan tidak turun, panah/tampilan tidak terdorong.
     Ellipsis hanya jalan terakhir bila huruf sudah sekecil batas. */
  function pasSatuBaris(el, minPx) {
    if (!el || !el.isConnected) return true;
    var batas = (typeof minPx === 'number' && minPx > 0) ? minPx : 7.5;
    el.style.fontSize = '';
    var dasar = parseFloat(window.getComputedStyle(el).fontSize) || 14;
    if (!el.clientWidth) return true;
    var ukuran = dasar;
    var jaga = 0;
    while (el.scrollWidth > el.clientWidth + 1 && ukuran > batas && jaga++ < 40) {
      ukuran = Math.max(batas, ukuran - 0.5);
      el.style.fontSize = ukuran + 'px';
    }
    return el.scrollWidth <= el.clientWidth + 1;
  }
  function pasSemua(akar) {
    (akar || document).querySelectorAll('.pas-satu-baris').forEach(function (el) {
      pasSatuBaris(el);
    });
  }
  window.HisaPasSatuBaris = pasSatuBaris;
  window.HisaPasSemuaSatuBaris = pasSemua;
  var jedaUkur = null;
  window.addEventListener('resize', function () {
    clearTimeout(jedaUkur);
    jedaUkur = setTimeout(function () { pasSemua(document); }, 120);
  });
  /* Ukur ulang sesudah font asli termuat (ukuran awal memakai font
     cadangan yang lebarnya berbeda). */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { pasSemua(document); });
  }

  var API_MYQURAN = 'https://api.myquran.com/v2';
  var PAPUA = ['KAB. BIAK NUMFOR','KAB. JAYAPURA','KAB. KEEROM','KAB. KEPULAUAN YAPEN','KAB. MAMBERAMO RAYA','KAB. SARMI','KAB. SUPIORI','KAB. WAROPEN','KOTA JAYAPURA','KAB. YAPEN WAROPEN'];
  var PAPUA_SELATAN = ['KAB. ASMAT','KAB. BOVEN DIGOEL','KAB. MAPPI','KAB. MERAUKE'];
  var PAPUA_TENGAH = ['KAB. DEIYAI','KAB. DOGIYAI','KAB. INTAN JAYA','KAB. MIMIKA','KAB. NABIRE','KAB. PANIAI','KAB. PUNCAK','KAB. PUNCAK JAYA'];
  var PAPUA_PEGUNUNGAN = ['KAB. JAYAWIJAYA','KAB. LANNY JAYA','KAB. MAMBERAMO TENGAH','KAB. NDUGA','KAB. PEGUNUNGAN BINTANG','KAB. TOLIKARA','KAB. YAHUKIMO','KAB. YALIMO'];
  var PAPUA_BARAT = ['KAB. FAKFAK','KAB. KAIMANA','KAB. MANOKWARI','KAB. MANOKWARI SELATAN','KAB. PEGUNUNGAN ARFAK','KAB. TELUK BINTUNI','KAB. TELUK WONDAMA'];
  var PAPUA_BARAT_DAYA = ['KAB. MAYBRAT','KAB. RAJA AMPAT','KAB. SORONG','KAB. SORONG SELATAN','KAB. TAMBRAUW','KOTA SORONG'];
  var PROVINSI = [
    ['Aceh','01'],['Sumatera Utara','02'],['Sumatera Barat','03'],['Riau','04'],['Kepulauan Riau','05'],
    ['Jambi','06'],['Bengkulu','07'],['Sumatera Selatan','08'],['Kepulauan Bangka Belitung','09'],['Lampung','10'],
    ['Banten','11'],['Jawa Barat','12'],['DKI Jakarta','13'],['Jawa Tengah','14'],['DI Yogyakarta','15'],
    ['Jawa Timur','16'],['Bali','17'],['Nusa Tenggara Barat','18'],['Nusa Tenggara Timur','19'],
    ['Kalimantan Barat','20'],['Kalimantan Selatan','21'],['Kalimantan Tengah','22'],['Kalimantan Timur','23'],
    ['Kalimantan Utara','24'],['Gorontalo','25'],['Sulawesi Selatan','26'],['Sulawesi Tenggara','27'],
    ['Sulawesi Tengah','28'],['Sulawesi Utara','29'],['Sulawesi Barat','30'],['Maluku','31'],['Maluku Utara','32'],
    ['Papua','33',PAPUA],['Papua Selatan','33',PAPUA_SELATAN],['Papua Tengah','33',PAPUA_TENGAH],
    ['Papua Pegunungan','33',PAPUA_PEGUNUNGAN],['Papua Barat','34',PAPUA_BARAT],['Papua Barat Daya','34',PAPUA_BARAT_DAYA]
  ].map(function (p) { return { nama: p[0], pref: p[1], daftar: p[2] || null }; });
  var KODE_BIG_PROVINSI = {
    'Aceh':'11','Sumatera Utara':'12','Sumatera Barat':'13','Riau':'14',
    'Kepulauan Riau':'21','Jambi':'15','Bengkulu':'17','Sumatera Selatan':'16',
    'Kepulauan Bangka Belitung':'19','Lampung':'18','Banten':'36',
    'Jawa Barat':'32','DKI Jakarta':'31','Jawa Tengah':'33',
    'DI Yogyakarta':'34','Jawa Timur':'35','Bali':'51',
    'Nusa Tenggara Barat':'52','Nusa Tenggara Timur':'53',
    'Kalimantan Barat':'61','Kalimantan Selatan':'63','Kalimantan Tengah':'62',
    'Kalimantan Timur':'64','Kalimantan Utara':'65','Gorontalo':'75',
    'Sulawesi Selatan':'73','Sulawesi Tenggara':'74','Sulawesi Tengah':'72',
    'Sulawesi Utara':'71','Sulawesi Barat':'76','Maluku':'81',
    'Maluku Utara':'82','Papua':'91','Papua Selatan':'93','Papua Tengah':'94',
    'Papua Pegunungan':'95','Papua Barat':'92','Papua Barat Daya':'96'
  };
  var ALIAS_KOTA = {
    'KAB. KEPULAUAN SERIBU': 'Administrasi Kepulauan Seribu',
    'KAB. KEPULAUAN SIAU TAGULANDANG BIARO': 'Kep. Siau Tagulandang Biaro',
    'KAB. MAMUJU UTARA': 'Pasangkayu',
    'KAB. MALUKU TENGGARA BARAT': 'Kepulauan Tanimbar',
    'KOTA SOFIFI': 'Kota Tidore Kepulauan',
    'KAB. YAPEN WAROPEN': 'Kepulauan Yapen',
    'KAB. TOBA SAMOSIR': 'Toba',
    'KOTA PADANGSIDEMPUAN': 'Kota Padangsidimpuan',
    'PULAU TAMBELAN KAB. BINTAN': 'Bintan',
    'PEKAJANG KAB. LINGGA': 'Lingga',
    'PULAU SERASAN KAB. NATUNA': 'Natuna',
    'PULAU MIDAI KAB. NATUNA': 'Natuna',
    'PULAU LAUT KAB. NATUNA': 'Natuna'
  };

  function bersih(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, ''); }
  function judulKotaAman(lokasi) {
    try { if (window.ShJadwal && ShJadwal.judulKota) return ShJadwal.judulKota(lokasi); } catch (e) {}
    return String(lokasi || '').toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function kunciWil(nama) {
    return String(nama || '').trim().toLowerCase()
      .replace(/^(kab\.|kota administrasi|kota|kabupaten|administrasi)\s+/, '')
      .replace(/[^a-z0-9]/g, '');
  }

  /* ---------- Gaya + wadah (disuntikkan sekali) ---------- */
  var CSS = ''
    + '.pas-satu-baris{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}'
    + '.pl-lapis{position:fixed;inset:0;background:#f4f8f8;z-index:70;display:none;overflow-y:auto}'
    + '.pl-lapis.tampil{display:block}'
    + '.pl-dalam{max-width:480px;margin:0 auto;padding:calc(14px + env(safe-area-inset-top,0px)) 14px 30px;box-sizing:border-box}'
    + '.pl-kepala{display:flex;align-items:center;gap:10px;position:sticky;top:0;background:#f4f8f8;padding:6px 0 10px;z-index:2}'
    + '.pl-kepala>button{border:1.5px solid #016767;background:#fff;color:#016767;width:36px;height:36px;border-radius:50%;font-size:17px;font-weight:800;cursor:pointer;flex:none}'
    + '.pl-kepala-teks{flex:1 1 auto;min-width:0}'
    + '.pl-judul{font-size:16px;font-weight:800;color:#14332f}'
    + '.pl-sub{font-size:11.5px;color:#7a8a8a;margin-top:1px}'
    + '.pl-cari input{width:100%;box-sizing:border-box;padding:11px 13px;border:1.5px solid #d7e3e3;border-radius:12px;font:inherit;font-size:13.5px;background:#fff}'
    + '.pl-item{display:flex;align-items:center;width:100%;box-sizing:border-box;background:#fff;border:1px solid #e2ebeb;border-radius:12px;padding:13px 14px;margin-top:8px;font:inherit;font-size:14px;font-weight:700;color:#14332f;cursor:pointer;text-align:left}'
    + '.pl-item .pl-teks{flex:1 1 auto}'
    + '.pl-item .pl-panah{color:#016767;font-size:17px;font-weight:800;flex:none;margin-left:10px}'
    /* Loading kecil di baris terpilih (preview 28 Des 2026): sorot
       hijau muda + spinner teal + "Memuat…" menggantikan panah,
       baris lain redup dan tidak bisa diketuk selama memuat. */
    + '.pl-item.pl-pilih{background:#eaf6f3;border-color:#016767}'
    + '.pl-item.pl-redup{opacity:.45}'
    + '.pl-item:disabled{cursor:default}'
    + '.pl-muat{display:flex;align-items:center;gap:9px;color:#016767;font-size:14px;font-weight:700;flex:none;margin-left:10px}'
    + '.pl-spin{width:20px;height:20px;box-sizing:border-box;border:3px solid #bfe0da;border-top-color:#016767;border-radius:50%;animation:pl-putar .8s linear infinite;flex:none}'
    + '@keyframes pl-putar{to{transform:rotate(360deg)}}'
    + '.pl-grup{font-size:11.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:#016767;margin:16px 0 2px}'
    + '.pl-catatan{font-size:11.5px;color:#7a8a8a;line-height:1.6;padding:8px 0 4px}'
    + '.pl-umpan{font-size:12px;color:#016767;font-weight:700;margin-top:6px;min-height:15px}'
    + 'html.tema-gelap .pl-lapis{background:#0b1719}'
    + 'html.tema-gelap .pl-kepala{background:#0b1719}'
    + 'html.tema-gelap .pl-judul{color:#e6f0ef}'
    + 'html.tema-gelap .pl-item{background:#12262a;border-color:#1d3236;color:#e6f0ef}'
    + 'html.tema-gelap .pl-item.pl-pilih{background:#123a33;border-color:#2a9d8f}';

  /* Gaya dipasang sejak modul dimuat: label lokasi halaman memakai
     .pas-satu-baris sebelum pemilih pernah dibuka. */
  var gayaAwal = document.createElement('style');
  gayaAwal.textContent = CSS;
  (document.head || document.documentElement).appendChild(gayaAwal);

  var lapis = null, elJudul, elSub, elInput, elDaftar, elUmpan;
  function siapkanWadah() {
    if (lapis) return;
    lapis = document.createElement('div');
    lapis.className = 'pl-lapis';
    lapis.setAttribute('role', 'dialog');
    lapis.setAttribute('aria-modal', 'true');
    lapis.setAttribute('aria-labelledby', 'pl-judul');
    lapis.innerHTML = '<div class="pl-dalam">'
      + '<div class="pl-kepala"><button type="button" id="pl-kembali" aria-label="Kembali">←</button>'
      + '<div class="pl-kepala-teks"><div class="pl-judul pas-satu-baris" id="pl-judul">Pilih Provinsi</div>'
      + '<div class="pl-sub pas-satu-baris" id="pl-sub">Ketuk provinsi untuk melihat kabupaten/kotanya</div></div></div>'
      + '<div class="pl-cari"><input type="search" id="pl-input" placeholder="Cari provinsi…" autocomplete="off" aria-label="Cari wilayah"></div>'
      + '<div id="pl-daftar"></div><div class="pl-umpan" id="pl-umpan"></div></div>';
    document.body.appendChild(lapis);
    elJudul = lapis.querySelector('#pl-judul');
    elSub = lapis.querySelector('#pl-sub');
    elInput = lapis.querySelector('#pl-input');
    elDaftar = lapis.querySelector('#pl-daftar');
    elUmpan = lapis.querySelector('#pl-umpan');
    lapis.querySelector('#pl-kembali').addEventListener('click', function () {
      if (!(window.HisaKembali && HisaKembali.tutup('pemilih-lokasi'))) kembali();
    });
    var jeda = null;
    elInput.addEventListener('input', function () {
      clearTimeout(jeda);
      jeda = setTimeout(render, 180);
    });
    elDaftar.addEventListener('click', klikDaftar);
  }

  /* ---------- Keadaan + data ---------- */
  var semuaKota = null;
  var mode = 'provinsi';
  var prov = null;
  var kotaPilih = null;
  var kabBig = [];
  var kec = null;
  var cacheBig = {};
  var callbackPilih = null;
  var sedangMemuat = false; /* pilihan akhir sedang diproses: ketukan lain diabaikan */

  async function muatSemuaKota() {
    if (semuaKota) return semuaKota;
    /* 1) Berkas tertanam (paket aplikasi / web sendiri): tanpa internet. */
    try {
      var r0 = await fetch('/aplikasi/kota.json');
      if (r0.ok) {
        var j0 = await r0.json();
        if (j0 && Array.isArray(j0.data) && j0.data.length) semuaKota = j0.data;
      }
    } catch (e) {}
    /* 2) API MyQuran. */
    if (!semuaKota) {
      try {
        var r = await fetch(API_MYQURAN + '/sholat/kota/semua');
        var j = await r.json();
        if (j.status && Array.isArray(j.data)) semuaKota = j.data;
      } catch (e) {}
    }
    /* 3) Simpanan perangkat. */
    if (!semuaKota) {
      try {
        var tersimpan = JSON.parse(localStorage.getItem('hisa_kota_semua_v1') || 'null');
        if (Array.isArray(tersimpan) && tersimpan.length) semuaKota = tersimpan;
      } catch (e) {}
    }
    if (!semuaKota) throw new Error('data kota tidak tersedia');
    try { localStorage.setItem('hisa_kota_semua_v1', JSON.stringify(semuaKota)); } catch (e) {}
    return semuaKota;
  }
  async function muatWilayahBig(p) {
    var kode = KODE_BIG_PROVINSI[p.nama];
    if (!kode) return null;
    if (cacheBig[kode]) return cacheBig[kode];
    var r = await fetch('/aplikasi/wilayah/' + kode + '.json');
    if (!r.ok) throw new Error('data wilayah tidak tersedia');
    var j = await r.json();
    cacheBig[kode] = j;
    return j;
  }
  function kabBigUntukKota(dataBig, kota) {
    if (!dataBig || !Array.isArray(dataBig.kab)) return [];
    if ((kota.lokasi || '').toUpperCase() === 'KOTA JAKARTA') {
      return dataBig.kab.filter(function (k) { return k.kode !== '31.01'; });
    }
    var alias = ALIAS_KOTA[(kota.lokasi || '').toUpperCase()];
    var target = kunciWil(alias || kota.lokasi);
    var jenis = /^KOTA/i.test(kota.lokasi || '') ? 'KOTA' : 'KAB';
    return dataBig.kab.filter(function (k) {
      var jenisBig = parseInt(String(k.kode).split('.')[1], 10) >= 71 ? 'KOTA' : 'KAB';
      return kunciWil(k.nama) === target && (alias || jenisBig === jenis);
    });
  }
  function kotaProvinsi(p) {
    if (!semuaKota) return [];
    if (p.daftar) {
      var himpunan = {};
      p.daftar.forEach(function (n) { himpunan[n] = 1; });
      return semuaKota.filter(function (k) { return himpunan[(k.lokasi || '').toUpperCase()]; });
    }
    return semuaKota.filter(function (k) { return String(k.id).indexOf(p.pref) === 0; });
  }
  function daftarKecamatan() {
    var hasil = [];
    kabBig.forEach(function (kab) {
      (kab.kec || []).forEach(function (k) {
        hasil.push({ kode: k.kode, nama: k.nama, desa: k.desa || [], kabNama: kab.nama });
      });
    });
    return hasil.sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
  }

  /* ---------- Tampilan ---------- */
  function tombolWil(teks, dataAttr, nilai) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pl-item';
    b.innerHTML = '<span class="pl-teks pas-satu-baris">' + bersih(teks) + '</span><span class="pl-panah">›</span>';
    b.setAttribute(dataAttr, nilai);
    b.title = teks;
    return b;
  }
  function tombolPakai(teks, dataAttr) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pl-item';
    b.innerHTML = '<span class="pl-teks pas-satu-baris"><strong>' + bersih(teks) + '</strong></span>';
    b.setAttribute(dataAttr, '1');
    b.title = teks;
    return b;
  }
  function render() {
    /* Jenjang baru selalu mulai dari atas (tombol "Gunakan ... saja"
       tidak tersembunyi di posisi gulir jenjang sebelumnya). */
    if (lapis) lapis.scrollTop = 0;
    var kata = elInput.value.trim().toLowerCase();
    elDaftar.innerHTML = '';
    elUmpan.textContent = '';
    if (mode === 'provinsi') {
      elJudul.textContent = 'Pilih Provinsi';
      elSub.textContent = 'Ketuk provinsi untuk melihat kabupaten/kotanya';
      elInput.placeholder = 'Cari provinsi…';
      PROVINSI.filter(function (p) { return !kata || p.nama.toLowerCase().indexOf(kata) >= 0; })
        .forEach(function (p) { elDaftar.appendChild(tombolWil(p.nama, 'data-prov', p.nama)); });
      if (kata.length >= 3 && semuaKota) {
        var cocok = semuaKota.filter(function (k) {
          return (k.lokasi || '').toLowerCase().indexOf(kata) >= 0;
        }).slice(0, 20);
        if (cocok.length) {
          var g = document.createElement('div');
          g.className = 'pl-grup';
          g.textContent = 'Kota yang cocok';
          elDaftar.appendChild(g);
          cocok.forEach(function (k) {
            elDaftar.appendChild(tombolWil(judulKotaAman(k.lokasi), 'data-kota', String(k.id)));
          });
        }
      }
      if (!elDaftar.children.length) elDaftar.innerHTML = '<p class="pl-catatan">Provinsi tidak ditemukan. Coba kata lain.</p>';
    } else if (mode === 'kota') {
      elJudul.textContent = prov.nama;
      elSub.textContent = 'Pilih kabupaten/kota, lalu kecamatan dan desanya';
      elInput.placeholder = 'Cari kabupaten/kota di ' + prov.nama + '…';
      var kotaList = kotaProvinsi(prov).filter(function (k) {
        return !kata || (k.lokasi || '').toLowerCase().indexOf(kata) >= 0;
      });
      kotaList.forEach(function (k) {
        elDaftar.appendChild(tombolWil(judulKotaAman(k.lokasi), 'data-kota', String(k.id)));
      });
      if (!kotaList.length) elDaftar.innerHTML = '<p class="pl-catatan">Kabupaten/kota tidak ditemukan di provinsi ini.</p>';
    } else if (mode === 'kecamatan') {
      elJudul.textContent = judulKotaAman(kotaPilih.lokasi);
      elSub.textContent = 'Pilih kecamatan, atau gunakan kabupaten/kotanya saja';
      elInput.placeholder = 'Cari kecamatan…';
      elDaftar.appendChild(tombolPakai('Gunakan ' + judulKotaAman(kotaPilih.lokasi) + ' saja', 'data-pakai-kota'));
      var kecList = daftarKecamatan().filter(function (k) {
        return !kata || k.nama.toLowerCase().indexOf(kata) >= 0;
      });
      kecList.forEach(function (k) {
        var label = kabBig.length > 1 ? k.nama + ' — ' + k.kabNama : k.nama;
        elDaftar.appendChild(tombolWil(label, 'data-kec', k.kode));
      });
      if (!kecList.length) elDaftar.innerHTML += '<p class="pl-catatan">Kecamatan tidak ditemukan.</p>';
    } else {
      elJudul.textContent = 'Kec. ' + kec.nama;
      elSub.textContent = 'Pilih desa/kelurahan, atau gunakan kecamatannya saja';
      elInput.placeholder = 'Cari desa/kelurahan…';
      elDaftar.appendChild(tombolPakai('Gunakan Kec. ' + kec.nama + ' saja', 'data-pakai-kec'));
      var desaList = (kec.desa || []).filter(function (n) {
        return !kata || n.toLowerCase().indexOf(kata) >= 0;
      });
      desaList.forEach(function (n) { elDaftar.appendChild(tombolWil(n, 'data-desa', n)); });
      if (!desaList.length) elDaftar.innerHTML += '<p class="pl-catatan">Desa/kelurahan tidak ditemukan.</p>';
    }
    pasSemua(lapis);
  }
  /* Mundur selangkah (panah kembali & tombol back HP sama): desa ->
     kecamatan -> kota -> provinsi -> tutup. Mengembalikan true bila
     lapis masih terbuka sesudah mundur (penolong back mencatat ulang
     langkah riwayatnya); saat loading pilihan akhir back ditahan. */
  function kembali() {
    if (sedangMemuat) return true; /* jangan tinggalkan pilihan yang sedang dimuat */
    elInput.value = '';
    if (mode === 'desa') { mode = 'kecamatan'; kec = null; render(); return true; }
    if (mode === 'kecamatan') { mode = prov ? 'kota' : 'provinsi'; kotaPilih = null; kabBig = []; render(); return true; }
    if (mode === 'kota') { mode = 'provinsi'; prov = null; render(); return true; }
    tutup();
    return false;
  }
  function tutup() {
    if (lapis) lapis.classList.remove('tampil');
    if (window.HisaKembali) HisaKembali.lupakan('pemilih-lokasi');
  }

  function terapkan(kota, namaTampil, lat, lng, meta) {
    tutup();
    meta = meta || {};
    if (typeof callbackPilih === 'function') {
      callbackPilih({
        kota: { id: kota.id, lokasi: kota.lokasi },
        nama: namaTampil,
        lat: (typeof lat === 'number') ? lat : null,
        lng: (typeof lng === 'number') ? lng : null,
        tingkatManual: meta.tingkatManual || null,
        kodeKecamatan: meta.kodeKecamatan || null,
        namaKecamatan: meta.namaKecamatan || null,
        namaDesa: meta.namaDesa || null,
        kodeDesa: meta.kodeDesa || null
      });
    }
  }

  /* ---------- Loading baris terpilih + percepatan pilihan akhir ---------- */
  function tandaiMemuat(baris) {
    sedangMemuat = true;
    if (!elDaftar) return;
    elDaftar.querySelectorAll('button.pl-item').forEach(function (b) {
      b.disabled = true;
      if (b === baris) b.classList.add('pl-pilih');
      else b.classList.add('pl-redup');
    });
    if (elInput) elInput.disabled = true;
    if (baris && !baris.querySelector('.pl-muat')) {
      var panah = baris.querySelector('.pl-panah');
      var muat = document.createElement('span');
      muat.className = 'pl-muat';
      muat.setAttribute('role', 'status');
      muat.innerHTML = '<span class="pl-spin" aria-hidden="true"></span>Memuat…';
      if (panah) panah.replaceWith(muat);
      else baris.appendChild(muat);
      pasSemua(lapis);
    }
  }
  function lepasMemuat() {
    sedangMemuat = false;
    if (elInput) elInput.disabled = false;
  }
  /* Sesudah pilihan diterapkan: otomatis ke Beranda. Bila pemilih
     dibuka dari Beranda sendiri, tetap di tempat (callback halaman
     sudah menyegarkan label + jadwal) agar tidak memuat ulang. */
  function keBeranda() {
    var jalur = window.location.pathname || '';
    if (jalur === '/aplikasi/' || jalur === '/aplikasi/index.html'
        || jalur === '/aplikasi') return;
    window.location.href = '/aplikasi/';
  }
  /* Jadwal kota induk diambil sejajar selama menunggu titik desa,
     agar Beranda langsung tampil dengan jadwal kota baru (simpanan
     jadwal segar di sholat.js dipakai ulang di sana). Kegagalan atau
     kelambatan jadwal TIDAK menggagalkan/menahan pilihan: ditunggu
     paling lama 3,5 detik, sesudah itu pilihan tetap diterapkan dan
     halaman tujuan mengambil jadwal dengan cara lama (MyQuran, lalu
     simpanan terakhir). */
  function siapkanJadwal(kota) {
    if (!window.ShJadwal || !ShJadwal.jadwalHari || !kota || !kota.id) {
      return Promise.resolve(null);
    }
    var hariIni = new Date();
    var besok = new Date(hariIni.getTime() + 86400000);
    var janji = Promise.all([
      ShJadwal.jadwalHari(kota.id, hariIni).catch(function () { return null; }),
      ShJadwal.jadwalHari(kota.id, besok).catch(function () { return null; })
    ]);
    return Promise.race([
      janji,
      new Promise(function (selesai) { setTimeout(function () { selesai(null); }, 3500); })
    ]);
  }
  /* Selesaikan pilihan akhir: tampilkan loading di baris terpilih,
     tunggu titik desa (bila ada janjinya) dan jadwal kota induk
     SEJAJAR, terapkan pilihan persis seperti semula (label, kota
     jadwal, alarm lewat callback halaman), lalu ke Beranda. */
  async function selesaikanPilihan(baris, kota, namaTampil, janjiTitik, meta) {
    tandaiMemuat(baris);
    var hasil = await Promise.all([
      janjiTitik ? janjiTitik.catch(function () { return null; }) : Promise.resolve(null),
      siapkanJadwal(kota)
    ]);
    var tengah = hasil[0];
    lepasMemuat();
    meta = Object.assign({}, meta || {});
    if (tengah && tengah.kodeDesa) meta.kodeDesa = tengah.kodeDesa;
    terapkan(kota, namaTampil,
      tengah ? tengah.lat : null, tengah ? tengah.lng : null, meta);
    keBeranda();
  }

  /* Titik desa lokal: titik tengah poligon BIG yang pernah berhasil
     diambil disimpan di perangkat (kunci kode kecamatan + nama desa)
     agar memilih desa yang sama lagi tidak menunggu BIG. Hanya titik
     sungguhan dari BIG yang disimpan — koordinat tidak pernah
     dikarang; simpanan yang rusak/di luar Indonesia diabaikan dan
     jalur lama (BIG) yang dipakai. */
  var KUNCI_TITIK_DESA = 'hisa_titik_desa_v1';
  function titikMasukAkal(lat, lng) {
    return typeof lat === 'number' && typeof lng === 'number'
      && isFinite(lat) && isFinite(lng)
      && lat >= -11.5 && lat <= 6.5 && lng >= 94 && lng <= 142;
  }
  function bacaTitikDesaLokal(kodeKec, namaDesa) {
    try {
      var semua = JSON.parse(localStorage.getItem(KUNCI_TITIK_DESA) || '{}');
      var t = semua[kodeKec + '|' + namaDesa];
      if (t && titikMasukAkal(t.lat, t.lng)) {
        return { lat: t.lat, lng: t.lng, kodeDesa: t.kodeDesa || null };
      }
    } catch (e) {}
    return null;
  }
  function simpanTitikDesaLokal(kodeKec, namaDesa, titik) {
    try {
      var semua = JSON.parse(localStorage.getItem(KUNCI_TITIK_DESA) || '{}');
      semua[kodeKec + '|' + namaDesa] = {
        lat: titik.lat, lng: titik.lng, kodeDesa: titik.kodeDesa || null,
        waktu: Date.now()
      };
      var kunci = Object.keys(semua);
      if (kunci.length > 60) { /* buang yang paling lama */
        kunci.sort(function (a, b) { return (semua[a].waktu || 0) - (semua[b].waktu || 0); });
        kunci.slice(0, kunci.length - 60).forEach(function (k) { delete semua[k]; });
      }
      localStorage.setItem(KUNCI_TITIK_DESA, JSON.stringify(semua));
    } catch (e) {}
  }
  /* Titik tengah poligon desa dari BIG (untuk kiblat/ketinggian);
     simpanan lokal lebih dulu, gagal/lambat = tanpa koordinat,
     pilihan tetap berlaku (cara lama).
     Catatan 28 Des 2026: layanan BIG mengabaikan returnCentroid
     (respons tanpa centroid, teruji langsung), sehingga titik lama
     tidak pernah didapat. Kini poligonnya diminta dalam bentuk
     disederhanakan (maxAllowableOffset 0,001 derajat, ~1 KB) dan
     titik tengahnya dihitung setempat dari cincin terbesar —
     hasilnya stabil (Ganjaran -8,1430/112,6197) dan disimpan lokal
     untuk pilihan berikutnya. */
  function titikTengahPoligon(rings) {
    if (!Array.isArray(rings) || !rings.length) return null;
    var cincin = rings.reduce(function (a, b) {
      return (Array.isArray(b) && b.length > (a ? a.length : 0)) ? b : a;
    }, null);
    if (!cincin || cincin.length < 3) return null;
    var luas2 = 0, cx = 0, cy = 0;
    for (var i = 0; i < cincin.length - 1; i++) {
      var x1 = cincin[i][0], y1 = cincin[i][1];
      var x2 = cincin[i + 1][0], y2 = cincin[i + 1][1];
      var silang = x1 * y2 - x2 * y1;
      luas2 += silang;
      cx += (x1 + x2) * silang;
      cy += (y1 + y2) * silang;
    }
    if (Math.abs(luas2) < 1e-12) { /* cincin merosot: tengah kotak batas */
      var xs = cincin.map(function (p) { return p[0]; });
      var ys = cincin.map(function (p) { return p[1]; });
      return {
        lat: (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2,
        lng: (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2
      };
    }
    return { lat: cy / (3 * luas2), lng: cx / (3 * luas2) };
  }
  async function titikTengahDesa(kodeKec, namaDesa) {
    var lokal = bacaTitikDesaLokal(kodeKec, namaDesa);
    if (lokal) return lokal;
    try {
      var where = "KDCPUM='" + kodeKec + "' AND WADMKD='"
        + String(namaDesa).replace(/'/g, "''") + "'";
      var url = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0/query'
        + '?where=' + encodeURIComponent(where)
        + '&outFields=KDEPUM&returnGeometry=true&returnCentroid=true'
        + '&geometryPrecision=6&maxAllowableOffset=0.001&f=json';
      /* Batas 6 detik (sebelumnya 8): BIG yang lambat tidak menahan
         pilihan — label/jadwal/alarm tetap benar tanpa titik. */
      var r = await Promise.race([
        fetch(url),
        new Promise(function (_, tolak) { setTimeout(function () { tolak(new Error('lambat')); }, 6000); })
      ]);
      if (!r.ok) return null;
      var j = await r.json();
      var fitur = j && j.features && j.features[0];
      if (!fitur) return null;
      var titik = null;
      var c = fitur.centroid;
      if (c && titikMasukAkal(c.y, c.x)) titik = { lat: c.y, lng: c.x };
      else if (fitur.geometry) titik = titikTengahPoligon(fitur.geometry.rings);
      if (titik && titikMasukAkal(titik.lat, titik.lng)) {
        titik.kodeDesa = (fitur.attributes && fitur.attributes.KDEPUM) || null;
        simpanTitikDesaLokal(kodeKec, namaDesa, titik);
        return titik;
      }
    } catch (e) {}
    return null;
  }

  async function klikDaftar(e) {
    if (sedangMemuat) return;
    var bProv = e.target.closest('button[data-prov]');
    if (bProv) {
      prov = PROVINSI.find(function (p) { return p.nama === bProv.getAttribute('data-prov'); }) || null;
      if (prov) { mode = 'kota'; elInput.value = ''; render(); }
      return;
    }
    var bPakaiKota = e.target.closest('button[data-pakai-kota]');
    if (bPakaiKota && kotaPilih) {
      await selesaikanPilihan(bPakaiKota, kotaPilih, judulKotaAman(kotaPilih.lokasi), null,
        { tingkatManual: 'kota' });
      return;
    }
    var bPakaiKec = e.target.closest('button[data-pakai-kec]');
    if (bPakaiKec && kotaPilih && kec) {
      await selesaikanPilihan(bPakaiKec, kotaPilih,
        'Kec. ' + kec.nama + ', ' + judulKotaAman(kotaPilih.lokasi), null,
        { tingkatManual: 'kecamatan', kodeKecamatan: kec.kode, namaKecamatan: kec.nama });
      return;
    }
    var bKec = e.target.closest('button[data-kec]');
    if (bKec) {
      kec = daftarKecamatan().find(function (k) { return k.kode === bKec.getAttribute('data-kec'); }) || null;
      if (kec) { mode = 'desa'; elInput.value = ''; render(); }
      return;
    }
    var bDesa = e.target.closest('button[data-desa]');
    if (bDesa && kotaPilih && kec) {
      var namaDesa = bDesa.getAttribute('data-desa');
      await selesaikanPilihan(bDesa, kotaPilih, namaDesa + ', ' + kec.nama,
        titikTengahDesa(kec.kode, namaDesa),
        { tingkatManual: 'desa', kodeKecamatan: kec.kode,
          namaKecamatan: kec.nama, namaDesa: namaDesa });
      return;
    }
    var bKota = e.target.closest('button[data-kota]');
    if (!bKota || !semuaKota) return;
    var kota = semuaKota.find(function (k) { return String(k.id) === bKota.getAttribute('data-kota'); });
    if (!kota) return;
    var p = prov;
    if (!p) {
      p = PROVINSI.find(function (x) { return !x.daftar && String(kota.id).indexOf(x.pref) === 0; })
        || PROVINSI.find(function (x) { return x.daftar && x.daftar.indexOf((kota.lokasi || '').toUpperCase()) >= 0; })
        || null;
    }
    /* Loading di baris kota selama data kecamatan/desa dimuat;
       jadwal kota ini disiapkan sejajar sejak sekarang — bila daftar
       kecamatan tampil, jadwalnya sudah hangat untuk pilihan akhir. */
    tandaiMemuat(bKota);
    siapkanJadwal(kota);
    try {
      var dataBig = p ? await muatWilayahBig(p) : null;
      var cocok = kabBigUntukKota(dataBig, kota);
      if (cocok.length && cocok.some(function (k) { return (k.kec || []).length; })) {
        prov = p;
        kotaPilih = kota;
        kabBig = cocok;
        kec = null;
        mode = 'kecamatan';
        elInput.value = '';
        lepasMemuat();
        render();
        return;
      }
    } catch (err) { /* data kecamatan/desa gagal: kota langsung dipakai */ }
    await selesaikanPilihan(bKota, kota, judulKotaAman(kota.lokasi), null,
      { tingkatManual: 'kota' });
  }

  async function buka(callback) {
    siapkanWadah();
    callbackPilih = callback;
    lepasMemuat();
    lapis.classList.add('tampil');
    if (window.HisaKembali) HisaKembali.buka('pemilih-lokasi', kembali);
    lapis.scrollTop = 0;
    mode = 'provinsi';
    prov = null; kotaPilih = null; kabBig = []; kec = null;
    elInput.value = '';
    elDaftar.innerHTML = '<p class="pl-catatan">Memuat daftar wilayah…</p>';
    try {
      await muatSemuaKota();
      render();
    } catch (e) {
      elDaftar.innerHTML = '';
      elUmpan.textContent = 'Daftar wilayah belum bisa dimuat — periksa koneksi internet, lalu coba lagi.';
    }
  }

  /* Terapkan pilihan manual ke semua simpanan bersama (dipakai halaman):
     kota jadwal ShJadwal + label, lokasi bersama HisaLokasi (atau kunci
     yang sama bila modulnya tidak dimuat halaman), dan plugin alarm
     native. Mengembalikan kota tersimpan ShJadwal. */
  function terapkanPilihan(hasil) {
    var kota = hasil.kota;
    var nama = hasil.nama;
    var adaKoord = typeof hasil.lat === 'number' && typeof hasil.lng === 'number';
    if (window.HisaLokasi && HisaLokasi.setManual) {
      HisaLokasi.setManual({
        nama: nama, kotaId: kota.id, kotaLokasi: kota.lokasi,
        lat: adaKoord ? hasil.lat : null, lng: adaKoord ? hasil.lng : null,
        tingkatManual: hasil.tingkatManual || null,
        kodeKecamatan: hasil.kodeKecamatan || null,
        namaKecamatan: hasil.namaKecamatan || null,
        namaDesa: hasil.namaDesa || null,
        kodeDesa: hasil.kodeDesa || null
      });
    } else {
      if (window.ShJadwal && ShJadwal.setKota) {
        var simpan = { id: kota.id, lokasi: kota.lokasi, label: nama };
        if (adaKoord) { simpan.labelLat = hasil.lat; simpan.labelLng = hasil.lng; }
        ShJadwal.setKota(simpan);
      }
      try {
        localStorage.setItem('hisa_lokasi_v1', JSON.stringify({
          lat: adaKoord ? hasil.lat : null, lng: adaKoord ? hasil.lng : null,
          nama: nama, ketinggian: null, akurasi: null,
          sumber: 'manual', waktu: Date.now(),
          labelLat: adaKoord ? hasil.lat : null,
          labelLng: adaKoord ? hasil.lng : null,
          tingkatManual: hasil.tingkatManual || null,
          kodeKecamatan: hasil.kodeKecamatan || null,
          namaKecamatan: hasil.namaKecamatan || null,
          namaDesa: hasil.namaDesa || null,
          kodeDesa: hasil.kodeDesa || null
        }));
        if (adaKoord) {
          localStorage.setItem('hisa_aplikasi_koordinat', JSON.stringify({
            lat: hasil.lat, lng: hasil.lng, akurasi: 0, waktu: Date.now()
          }));
        }
      } catch (e) {}
    }
    if (window.HisaAlarm && HisaAlarm.setKotaManual) {
      HisaAlarm.setKotaManual({ id: kota.id, lokasi: kota.lokasi, label: nama, lat: adaKoord ? hasil.lat : null, lng: adaKoord ? hasil.lng : null, tingkatManual: hasil.tingkatManual || null, kodeKecamatan: hasil.kodeKecamatan || null, namaKecamatan: hasil.namaKecamatan || null, namaDesa: hasil.namaDesa || null, kodeDesa: hasil.kodeDesa || null });
    }
    if (window.HisaAlarm && HisaAlarm.jadwalkanUlang) {
      try { HisaAlarm.jadwalkanUlang(true); } catch (e) {}
    }
    return (window.ShJadwal && ShJadwal.getKota) ? ShJadwal.getKota() : kota;
  }

  /* Ambil ulang titik desa manual yang dulu gagal (mis. BIG lambat):
     kode kecamatan + nama desa tersimpan dipakai lagi saat halaman
     pemakai pemilih dibuka. Selama titik belum didapat, jadwal memakai
     koordinat GPS tersimpan (sholat.js/alarm.js), bukan cadangan
     kabupaten. Berhasil: simpanan bersama + koordinat lama diperbarui,
     alarm dijadwalkan ulang; halaman hanya dimuat ulang sekali bila
     sebelumnya tidak ada koordinat GPS sama sekali (jadwal yang tampil
     masih cadangan kabupaten), dijaga sessionStorage agar tidak berputar. */
  var sedangAmbilUlangTitik = false;
  async function ambilUlangTitikManual() {
    if (sedangAmbilUlangTitik) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    var awal = null, gpsLama = null;
    try {
      awal = JSON.parse(localStorage.getItem('hisa_lokasi_v1') || 'null');
      gpsLama = JSON.parse(localStorage.getItem('hisa_aplikasi_koordinat') || 'null');
    } catch (e) {}
    if (!awal || awal.sumber !== 'manual' || awal.tingkatManual !== 'desa'
        || !awal.kodeKecamatan || !awal.namaDesa
        || (typeof awal.lat === 'number' && typeof awal.lng === 'number')) return;
    sedangAmbilUlangTitik = true;
    try {
      var titik = await titikTengahDesa(awal.kodeKecamatan, awal.namaDesa);
      if (!titik) return;
      var sekarang = null;
      try { sekarang = JSON.parse(localStorage.getItem('hisa_lokasi_v1') || 'null'); } catch (e) {}
      /* Pengguna sudah mengganti lokasi selama pengambilan: jangan timpa. */
      if (!sekarang || sekarang.sumber !== 'manual'
          || sekarang.tingkatManual !== 'desa'
          || sekarang.kodeKecamatan !== awal.kodeKecamatan
          || sekarang.namaDesa !== awal.namaDesa
          || (typeof sekarang.lat === 'number' && typeof sekarang.lng === 'number')) return;
      sekarang.lat = titik.lat;
      sekarang.lng = titik.lng;
      sekarang.labelLat = titik.lat;
      sekarang.labelLng = titik.lng;
      sekarang.ketinggian = null;
      if (titik.kodeDesa) sekarang.kodeDesa = titik.kodeDesa;
      try {
        localStorage.setItem('hisa_lokasi_v1', JSON.stringify(sekarang));
        localStorage.setItem('hisa_aplikasi_koordinat', JSON.stringify({
          lat: titik.lat, lng: titik.lng, akurasi: 0, waktu: Date.now()
        }));
      } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('hisa-lokasi-berubah')); } catch (e) {}
      if (window.HisaAlarm && HisaAlarm.jadwalkanUlang) {
        try { HisaAlarm.jadwalkanUlang(true); } catch (e) {}
      }
      var adaGpsLama = !!(gpsLama && typeof gpsLama.lat === 'number'
        && typeof gpsLama.lng === 'number');
      if (!adaGpsLama && !(lapis && lapis.classList.contains('tampil'))) {
        var tanda = awal.kodeKecamatan + '|' + awal.namaDesa;
        var sudah = null;
        try { sudah = sessionStorage.getItem('hisa_titik_manual_dimuat'); } catch (e) {}
        if (sudah !== tanda) {
          try { sessionStorage.setItem('hisa_titik_manual_dimuat', tanda); } catch (e) {}
          window.location.reload();
        }
      }
    } finally {
      sedangAmbilUlangTitik = false;
    }
  }
  setTimeout(function () { ambilUlangTitikManual(); }, 0);

  window.HisaPemilihLokasi = { buka: buka, tutup: tutup, terapkanPilihan: terapkanPilihan, ambilUlangTitikManual: ambilUlangTitikManual };
})();
