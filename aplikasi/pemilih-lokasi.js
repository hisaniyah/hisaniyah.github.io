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
   Halaman Pengaturan masih memakai pemilih bawaannya sendiri yang
   berperilaku sama; modul ini dipakai Beranda dan Jadwal Sholat. */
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
    + '.pl-grup{font-size:11.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:#016767;margin:16px 0 2px}'
    + '.pl-catatan{font-size:11.5px;color:#7a8a8a;line-height:1.6;padding:8px 0 4px}'
    + '.pl-umpan{font-size:12px;color:#016767;font-weight:700;margin-top:6px;min-height:15px}'
    + 'html.tema-gelap .pl-lapis{background:#0b1719}'
    + 'html.tema-gelap .pl-kepala{background:#0b1719}'
    + 'html.tema-gelap .pl-judul{color:#e6f0ef}'
    + 'html.tema-gelap .pl-item{background:#12262a;border-color:#1d3236;color:#e6f0ef}';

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
    lapis.querySelector('#pl-kembali').addEventListener('click', kembali);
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
  function kembali() {
    elInput.value = '';
    if (mode === 'desa') { mode = 'kecamatan'; kec = null; render(); }
    else if (mode === 'kecamatan') { mode = prov ? 'kota' : 'provinsi'; kotaPilih = null; kabBig = []; render(); }
    else if (mode === 'kota') { mode = 'provinsi'; prov = null; render(); }
    else tutup();
  }
  function tutup() { if (lapis) lapis.classList.remove('tampil'); }

  function terapkan(kota, namaTampil, lat, lng) {
    tutup();
    if (typeof callbackPilih === 'function') {
      callbackPilih({
        kota: { id: kota.id, lokasi: kota.lokasi },
        nama: namaTampil,
        lat: (typeof lat === 'number') ? lat : null,
        lng: (typeof lng === 'number') ? lng : null
      });
    }
  }
  /* Titik tengah poligon desa dari BIG (untuk kiblat/ketinggian);
     gagal/lambat = tanpa koordinat, pilihan tetap berlaku. */
  async function titikTengahDesa(kodeKec, namaDesa) {
    try {
      var where = "KDCPUM='" + kodeKec + "' AND WADMKD='"
        + String(namaDesa).replace(/'/g, "''") + "'";
      var url = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0/query'
        + '?where=' + encodeURIComponent(where)
        + '&outFields=KDEPUM&returnGeometry=false&returnCentroid=true&f=json';
      var r = await Promise.race([
        fetch(url),
        new Promise(function (_, tolak) { setTimeout(function () { tolak(new Error('lambat')); }, 8000); })
      ]);
      if (!r.ok) return null;
      var j = await r.json();
      var c = j && j.features && j.features[0] && j.features[0].centroid;
      if (c && typeof c.x === 'number' && typeof c.y === 'number') return { lat: c.y, lng: c.x };
    } catch (e) {}
    return null;
  }

  async function klikDaftar(e) {
    var bProv = e.target.closest('button[data-prov]');
    if (bProv) {
      prov = PROVINSI.find(function (p) { return p.nama === bProv.getAttribute('data-prov'); }) || null;
      if (prov) { mode = 'kota'; elInput.value = ''; render(); }
      return;
    }
    if (e.target.closest('button[data-pakai-kota]') && kotaPilih) {
      terapkan(kotaPilih, judulKotaAman(kotaPilih.lokasi));
      return;
    }
    if (e.target.closest('button[data-pakai-kec]') && kotaPilih && kec) {
      terapkan(kotaPilih, 'Kec. ' + kec.nama + ', ' + judulKotaAman(kotaPilih.lokasi));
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
      bDesa.disabled = true;
      var tengah = await titikTengahDesa(kec.kode, namaDesa);
      terapkan(kotaPilih, namaDesa + ', ' + kec.nama,
        tengah ? tengah.lat : null, tengah ? tengah.lng : null);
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
    bKota.disabled = true;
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
        render();
        return;
      }
    } catch (err) { /* data kecamatan/desa gagal: kota langsung dipakai */ }
    terapkan(kota, judulKotaAman(kota.lokasi));
  }

  async function buka(callback) {
    siapkanWadah();
    callbackPilih = callback;
    lapis.classList.add('tampil');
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
        lat: adaKoord ? hasil.lat : null, lng: adaKoord ? hasil.lng : null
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
          labelLng: adaKoord ? hasil.lng : null
        }));
        if (adaKoord) {
          localStorage.setItem('hisa_aplikasi_koordinat', JSON.stringify({
            lat: hasil.lat, lng: hasil.lng, akurasi: 0, waktu: Date.now()
          }));
        }
      } catch (e) {}
    }
    if (window.HisaAlarm && HisaAlarm.setKotaManual) {
      HisaAlarm.setKotaManual({ id: kota.id, lokasi: kota.lokasi, label: nama });
    }
    if (window.HisaAlarm && HisaAlarm.jadwalkanUlang) {
      try { HisaAlarm.jadwalkanUlang(true); } catch (e) {}
    }
    return (window.ShJadwal && ShJadwal.getKota) ? ShJadwal.getKota() : kota;
  }

  window.HisaPemilihLokasi = { buka: buka, tutup: tutup, terapkanPilihan: terapkanPilihan };
})();
