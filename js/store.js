/*!
 * Katalog Usaha — js/store.js
 * Lapisan data demo: penyimpanan di localStorage browser, data contoh, aturan
 * pesanan, dan perhitungan arus kas. Tanpa server, tanpa API pihak ketiga.
 *
 * Aturan penting:
 *  - Pemasukan DAN pengeluaran SELALU dihitung ulang dari data (derived), bukan
 *    diakumulasi. Menandai lunas dua kali atau memuat ulang halaman tidak
 *    menggandakan penerimaan kas.
 *  - Setiap baris pesanan menyimpan snapshot nama dan harga satuan produk, jadi
 *    perubahan katalog tidak mengubah pesanan lama.
 *  - Nilai uang disimpan sebagai bilangan bulat rupiah (integer).
 */
(function (global) {
  'use strict';

  const KU = global.KU || (global.KU = {});

  /* ------------------------------------------------------------------ */
  /* Konstanta                                                           */
  /* ------------------------------------------------------------------ */

  const NS = 'katalog-usaha:v1:';
  const KEYS = Object.freeze({
    settings: 'settings',
    products: 'products',
    orders: 'orders',
    expenses: 'expenses',
    posts: 'posts',
    session: 'session'
  });

  const ORDER_STATUS = Object.freeze({
    UNPAID: 'Belum Dibayar',
    PAID: 'Lunas',
    CANCELED: 'Dibatalkan'
  });
  const ORDER_STATUS_LIST = Object.freeze([
    ORDER_STATUS.UNPAID,
    ORDER_STATUS.PAID,
    ORDER_STATUS.CANCELED
  ]);

  const EXPENSE_CATEGORIES = Object.freeze([
    'Bahan Baku',
    'Kemasan',
    'Gas & Listrik',
    'Transport',
    'Lainnya'
  ]);

  const POST_STATUS = Object.freeze({ DRAFT: 'draft', PUBLISHED: 'published' });
  const POST_STATUS_LIST = Object.freeze([POST_STATUS.DRAFT, POST_STATUS.PUBLISHED]);

  const LIMITS = Object.freeze({
    storeName: 60,
    storeDescription: 300,
    productName: 80,
    productDescription: 300,
    category: 40,
    price: 999999999,
    quantity: 9999,
    lines: 30,
    customerName: 80,
    note: 200,
    amount: 9999999999,
    title: 120,
    body: 2000
  });

  const DEFAULT_IMAGE = 'assets/img/placeholder.svg';
  const DAY_MS = 24 * 60 * 60 * 1000;

  /* ------------------------------------------------------------------ */
  /* Penyimpanan                                                        */
  /* ------------------------------------------------------------------ */

  // Data selalu ditulis dulu ke memori halaman. Jika penyimpanan browser tidak
  // tersedia (misalnya situs dilarang menyimpan data) atau penuh, demo tetap
  // bisa dipakai selama halaman terbuka dan spanduk peringatan ditampilkan
  // (lihat ui.storageNoticeHTML).
  const memory = new Map();
  let persistent = true;
  let writeFailed = false;

  try {
    const probe = NS + '__probe';
    global.localStorage.setItem(probe, '1');
    global.localStorage.removeItem(probe);
  } catch (err) {
    persistent = false;
    writeFailed = true;
  }

  function readRaw(key) {
    try {
      if (persistent) {
        const raw = global.localStorage.getItem(NS + key);
        if (raw !== null && raw !== undefined) {
          memory.set(key, raw);
          return raw;
        }
      }
    } catch (err) {
      persistent = false;
      writeFailed = true;
    }
    return memory.has(key) ? memory.get(key) : null;
  }

  function writeRaw(key, value) {
    const raw = JSON.stringify(value);
    memory.set(key, raw);
    if (!persistent) return false;
    try {
      global.localStorage.setItem(NS + key, raw);
      return true;
    } catch (err) {
      persistent = false;
      writeFailed = true;
      return false;
    }
  }

  function readList(key) {
    const raw = readRaw(key);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch (err) {
      return null;
    }
  }

  function readObject(key) {
    const raw = readRaw(key);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch (err) {
      return null;
    }
  }

  // Tidak melempar galat: data sudah tersimpan di memori halaman, dan status
  // penyimpanan browser dibaca lewat isPersistent()/hadWriteFailure().
  function persist(key, value) {
    writeRaw(key, value);
    emit('change', { key, external: false });
  }

  function isPersistent() {
    return persistent;
  }

  function hadWriteFailure() {
    return writeFailed;
  }

  /* ------------------------------------------------------------------ */
  /* Util dasar                                                         */
  /* ------------------------------------------------------------------ */

  const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

  function cleanText(value, max) {
    if (value === null || value === undefined) return '';
    return String(value).replace(CONTROL_CHARS, '').trim().slice(0, max || Infinity);
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function nowISO() {
    return new Date().toISOString();
  }

  let idCounter = 0;
  function newId(prefix, existing) {
    const taken = new Set((existing || []).map((item) => item.id));
    for (let attempt = 0; attempt < 50; attempt += 1) {
      idCounter = (idCounter + 1) % 1296;
      const id =
        prefix +
        '_' +
        Date.now().toString(36) +
        idCounter.toString(36).padStart(2, '0') +
        Math.random().toString(36).slice(2, 7);
      if (!taken.has(id)) return id;
    }
    return prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  }

  /* ------------------------------------------------------------------ */
  /* Tanggal                                                            */
  /* ------------------------------------------------------------------ */

  const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toISODate(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function parseISODate(value) {
    const match = ISO_DATE.exec(String(value === null || value === undefined ? '' : value));
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (
      date.getFullYear() !== Number(match[1]) ||
      date.getMonth() !== Number(match[2]) - 1 ||
      date.getDate() !== Number(match[3])
    ) {
      return null; // mis. 2026-02-31
    }
    return date;
  }

  function isValidISODate(value) {
    return parseISODate(value) !== null;
  }

  function addDays(iso, days) {
    const date = parseISODate(iso);
    if (!date) return iso;
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  function startOfWeekISO(iso) {
    const date = parseISODate(iso);
    if (!date) return iso;
    const mondayOffset = (date.getDay() + 6) % 7; // Senin sebagai awal minggu
    date.setDate(date.getDate() - mondayOffset);
    return toISODate(date);
  }

  function endOfWeekISO(iso) {
    return addDays(startOfWeekISO(iso), 6);
  }

  function startOfMonthISO(iso) {
    return iso.slice(0, 8) + '01';
  }

  function endOfMonthISO(iso) {
    const date = parseISODate(iso);
    if (!date) return iso;
    return toISODate(new Date(date.getFullYear(), date.getMonth() + 1, 0));
  }

  function inRange(iso, from, to) {
    return typeof iso === 'string' && iso >= from && iso <= to;
  }

  function presetRange(preset, base) {
    const baseISO = base || todayISO();
    if (preset === 'week') {
      const from = startOfWeekISO(baseISO);
      return { preset, from, to: endOfWeekISO(from) };
    }
    if (preset === 'month') {
      return { preset, from: startOfMonthISO(baseISO), to: endOfMonthISO(baseISO) };
    }
    return { preset: 'today', from: baseISO, to: baseISO };
  }

  /* ------------------------------------------------------------------ */
  /* Format angka & tanggal (id-ID)                                     */
  /* ------------------------------------------------------------------ */

  const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const currencyFormat = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });
  const dateFormats = {
    short: new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
    long: new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
    full: new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
  };

  function fmtNumber(n) {
    return numberFormat.format(Number(n) || 0);
  }

  function fmtIDR(n) {
    return currencyFormat.format(Number(n) || 0).replace(/\u00a0/g, ' ');
  }

  // "Rp 12.000" atau "-Rp 12.000"
  function fmtSignedIDR(n) {
    const value = Number(n) || 0;
    return value < 0 ? '-' + fmtIDR(Math.abs(value)) : fmtIDR(value);
  }

  function fmtDate(iso, style) {
    const date = parseISODate(iso);
    if (!date) return '—';
    return (dateFormats[style] || dateFormats.short).format(date);
  }

  function dayOf(iso) {
    return parseISODate(iso).getDate();
  }

  function sameMonthYear(a, b) {
    return a.slice(0, 7) === b.slice(0, 7);
  }

  function fmtRange(from, to) {
    if (!isValidISODate(from) || !isValidISODate(to)) return '—';
    if (from === to) return fmtDate(to, 'short');
    if (sameMonthYear(from, to)) return dayOf(from) + '–' + fmtDate(to, 'short');
    return fmtDate(from, 'short') + ' – ' + fmtDate(to, 'short');
  }

  function fmtDateTime(isoDateTime) {
    const date = new Date(isoDateTime);
    if (Number.isNaN(date.getTime())) return '—';
    const time = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    return fmtDate(toISODate(date), 'short') + ' ' + time;
  }

  /* ------------------------------------------------------------------ */
  /* Uang & URL                                                         */
  /* ------------------------------------------------------------------ */

  // Menerima "25000", "25.000", "25,000", "Rp 25.000". Menolak desimal.
  function parseAmount(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number') {
      return Number.isSafeInteger(value) && value >= 0 ? value : null;
    }
    let text = String(value).trim();
    if (!text) return null;
    text = text.replace(/^rp\s*/i, '').replace(/\s+/g, '');
    if (/^\d{1,3}([.,]\d{3})+$/.test(text)) text = text.replace(/[.,]/g, '');
    if (!/^\d+$/.test(text)) return null;
    const number = Number(text);
    return Number.isSafeInteger(number) ? number : null;
  }

  // Hanya menerima URL http(s) atau path relatif di dalam proyek.
  function normalizeImageUrl(value) {
    const raw = String(value === null || value === undefined ? '' : value).trim();
    if (!raw) return '';
    if (/^(javascript|data|blob|file|vbscript):/i.test(raw)) return null;
    if (/^https?:\/\//i.test(raw)) {
      if (/\s/.test(raw)) return null;
      try {
        const url = new URL(raw);
        return url.protocol === 'http:' || url.protocol === 'https:' ? raw : null;
      } catch (err) {
        return null;
      }
    }
    const isRelativePath =
      /^[A-Za-z0-9][A-Za-z0-9._~!$&*+,;=:@%\/-]*$/.test(raw) && !raw.includes('..') && !raw.includes('//');
    return isRelativePath ? raw : null;
  }

  // Nomor WhatsApp dinormalisasi ke format internasional tanpa "+" (62xxx).
  function normalizeWhatsApp(value) {
    let digits = String(value === null || value === undefined ? '' : value).replace(/\D/g, '');
    if (!digits) return '';
    if (digits.charAt(0) === '0') digits = '62' + digits.slice(1);
    return /^[1-9]\d{8,14}$/.test(digits) ? digits : null;
  }

  function isValidWhatsApp(value) {
    const normalized = normalizeWhatsApp(value);
    return normalized !== null && normalized !== '';
  }

  function buildWhatsAppLink(number, text) {
    const normalized = normalizeWhatsApp(number);
    return normalized ? 'https://wa.me/' + normalized + '?text=' + encodeURIComponent(text) : '';
  }

  function buildOrderMessage(storeName, productName, quantity, unitPrice) {
    const qty = Math.max(1, Number(quantity) || 1);
    const lines = [
      'Halo ' + storeName + '!',
      '',
      'Saya ingin memesan:',
      '- ' + productName + ' x ' + qty,
      'Perkiraan total: ' + fmtIDR(unitPrice * qty),
      '',
      'Apakah masih tersedia? Terima kasih.'
    ];
    return lines.join('\n');
  }

  function excerpt(text, max) {
    const body = String(text || '').replace(/\s+/g, ' ').trim();
    if (body.length <= max) return body;
    return body.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  }

  /* ------------------------------------------------------------------ */
  /* Data contoh (dibuat relatif terhadap hari ini)                      */
  /* ------------------------------------------------------------------ */

  function seedSettings() {
    return {
      name: 'Rumah Rasa Bu Sari',
      description:
        'Makanan beku, kue, dan katering mini buatan rumahan di Sleman, Yogyakarta. Pesan H-1, ambil di rumah atau diantar seputar Sleman–Bantul.',
      whatsapp: '',
      updatedAt: nowISO()
    };
  }

  function seedProducts() {
    const stamp = nowISO();
    const make = (id, name, category, price, image, available, description) => ({
      id,
      name,
      category,
      price,
      image,
      available,
      description,
      createdAt: stamp,
      updatedAt: stamp
    });
    return [
      make(
        'p-risoles',
        'Risoles Ragout Ayam (isi 5)',
        'Makanan Beku',
        25000,
        'assets/img/risoles.svg',
        true,
        'Kulit lembut dengan isian ragout ayam dan wortel yang creamy. Dikirim beku, tinggal goreng 5 menit.'
      ),
      make(
        'p-bakso',
        'Bakso Sapi Homemade (500 g)',
        'Makanan Beku',
        45000,
        'assets/img/bakso.svg',
        true,
        'Bakso sapi kenyal tanpa pengenyal, sekitar 25 butir per pack, lengkap dengan bumbu kuah.'
      ),
      make(
        'p-dimsum',
        'Dimsum Ayam Udang (isi 10)',
        'Makanan Beku',
        35000,
        'assets/img/dimsum.svg',
        true,
        'Dimsum kukus ayam udang, setiap box sudah termasuk saus cabai dan bawang goreng.'
      ),
      make(
        'p-brownies',
        'Brownies Kukus Keju (loyang 20x20)',
        'Kue & Cemilan',
        95000,
        'assets/img/brownies.svg',
        true,
        'Brownies kukus cokelat legit dengan topping keju cheddar. Pemesanan paling lambat H-1.'
      ),
      make(
        'p-singkong',
        'Singkong Thailand Keju (box 5)',
        'Kue & Cemilan',
        20000,
        'assets/img/singkong.svg',
        false,
        'Singkong kukus dengan saus gula aren, keju parut, dan taburan wijen. Isi 5 potong per box.'
      ),
      make(
        'p-pastel',
        'Pastel Tutup Ayam (loyang 20x15)',
        'Kue & Cemilan',
        75000,
        'assets/img/pastel.svg',
        true,
        'Pastel tutup kentang creamy dengan isian ayam dan sayuran, cukup untuk 4–6 orang.'
      ),
      make(
        'p-esteh',
        'Es Teh Lemon Sereh (botol 350 ml)',
        'Minuman',
        15000,
        'assets/img/esteh.svg',
        true,
        'Teh melati seduh dengan lemon dan sereh, pilihan less sugar. Dianjurkan minum dingin.'
      ),
      make(
        'p-nasi',
        'Nasi Ayam Bakar Betutu',
        'Paket Makan',
        28000,
        'assets/img/nasi.svg',
        true,
        'Paket makan siang: nasi, ayam bakar bumbu betutu, sambal, lalapan, dan kerupuk.'
      )
    ];
  }

  function seedOrders(base) {
    const day = (n) => addDays(base, -n);
    const line = (productId, name, unitPrice, quantity) => ({ productId, name, unitPrice, quantity });
    const stamp = nowISO();
    const make = (id, customerName, orderDate, items, status, paymentDate, note) => ({
      id,
      customerName,
      orderDate,
      items,
      status,
      paymentDate,
      note: note || '',
      createdAt: stamp,
      updatedAt: stamp
    });
    const names = {
      risoles: 'Risoles Ragout Ayam (isi 5)',
      bakso: 'Bakso Sapi Homemade (500 g)',
      dimsum: 'Dimsum Ayam Udang (isi 10)',
      brownies: 'Brownies Kukus Keju (loyang 20x20)',
      singkong: 'Singkong Thailand Keju (box 5)',
      pastel: 'Pastel Tutup Ayam (loyang 20x15)',
      esteh: 'Es Teh Lemon Sereh (botol 350 ml)',
      nasi: 'Nasi Ayam Bakar Betutu'
    };
    return [
      make(
        'o-01',
        'Ibu Ratna Dewi',
        day(0),
        [line('p-risoles', names.risoles, 25000, 2), line('p-dimsum', names.dimsum, 35000, 1)],
        ORDER_STATUS.UNPAID,
        null,
        'Ambil sendiri sore sekitar jam 16.00.'
      ),
      make('o-02', 'Pak Hendra Wibisono', day(1), [line('p-brownies', names.brownies, 95000, 1)], ORDER_STATUS.PAID, day(0)),
      make(
        'o-03',
        'Mba Anisa Putri',
        day(2),
        [line('p-bakso', names.bakso, 45000, 1), line('p-esteh', names.esteh, 15000, 4)],
        ORDER_STATUS.PAID,
        day(1)
      ),
      make(
        'o-04',
        'Ibu Siti Aminah',
        day(5),
        [line('p-pastel', names.pastel, 75000, 2)],
        ORDER_STATUS.PAID,
        day(4),
        'Untuk arisan, tolong diantar sebelum jam 10.'
      ),
      make(
        'o-05',
        'Pak Joko Prasetyo',
        day(8),
        [line('p-nasi', names.nasi, 28000, 10)],
        ORDER_STATUS.PAID,
        day(7),
        'Rapat kantor, diantar pukul 12.00.'
      ),
      make(
        'o-06',
        'Ibu Maya Anggraini',
        day(12),
        [line('p-risoles', names.risoles, 25000, 1), line('p-singkong', names.singkong, 20000, 2)],
        ORDER_STATUS.PAID,
        day(12)
      ),
      make(
        'o-07',
        'Pak Dedi Kurniawan',
        day(15),
        [line('p-bakso', names.bakso, 45000, 2), line('p-dimsum', names.dimsum, 35000, 1)],
        ORDER_STATUS.UNPAID,
        null,
        'Dibayar Jumat bersamaan dengan pengambilan barang.'
      ),
      make(
        'o-08',
        'Ibu Lestari Hapsari',
        day(20),
        [line('p-brownies', names.brownies, 95000, 1)],
        ORDER_STATUS.CANCELED,
        null,
        'Dibatalkan pembeli karena jadwal acara mundur.'
      ),
      make(
        'o-09',
        'Bu Nora Silviana',
        day(25),
        [line('p-nasi', names.nasi, 28000, 5), line('p-esteh', names.esteh, 15000, 5)],
        ORDER_STATUS.PAID,
        day(24)
      ),
      make('o-10', 'Pak Herman Susanto', day(40), [line('p-pastel', names.pastel, 75000, 1)], ORDER_STATUS.PAID, day(39))
    ];
  }

  function seedExpenses(base) {
    const day = (n) => addDays(base, -n);
    const make = (id, date, category, amount, note) => ({ id, date, category, amount, note });
    return [
      make('e-01', day(0), 'Gas & Listrik', 45000, 'Isi gas 3 kg dan token listrik'),
      make('e-02', day(1), 'Bahan Baku', 185000, 'Ayam, tepung terigu, dan keju cheddar'),
      make('e-03', day(3), 'Kemasan', 60000, 'Plastik vacuum, paperbag, dan stiker label'),
      make('e-04', day(6), 'Bahan Baku', 120000, 'Daging sapi giling untuk bakso'),
      make('e-05', day(9), 'Transport', 35000, 'Ojek antar area Sleman'),
      make('e-06', day(13), 'Kemasan', 25000, 'Kardus dan lakban'),
      make('e-07', day(18), 'Bahan Baku', 210000, 'Telur, mentega, dan gula pasir'),
      make('e-08', day(27), 'Gas & Listrik', 50000, 'Isi gas 3 kg'),
      make('e-09', day(34), 'Lainnya', 15000, 'Servis mixer')
    ];
  }

  function seedPosts(base) {
    const noon = parseISODate(base).getTime() + 12 * 3600 * 1000;
    const moment = (daysAgo) => new Date(noon - daysAgo * DAY_MS).toISOString();
    const make = (id, title, body, status, daysAgo) => ({
      id,
      title,
      body,
      status,
      publishedAt: status === POST_STATUS.PUBLISHED ? moment(daysAgo) : null,
      createdAt: moment(daysAgo),
      updatedAt: moment(daysAgo)
    });
    return [
      make(
        'post-1',
        'Slot brownies minggu ini masih tersedia',
        'Kami masih menerima pesanan brownies kukus keju untuk akhir minggu ini. Pemesanan paling lambat H-1 untuk ukuran loyang 20x20 cm. Pemesanan dan konfirmasi pembayaran lewat WhatsApp ya, Kak.',
        POST_STATUS.PUBLISHED,
        1
      ),
      make(
        'post-2',
        'Menu baru: Dimsum Ayam Udang',
        'Dimsum ayam udang isi 10 kini bisa dipesan setiap hari Selasa dan Sabtu. Setiap box sudah termasuk saus cabai dan bawang goreng. Stok dibuat terbatas, jadi buruan pesan.',
        POST_STATUS.PUBLISHED,
        4
      ),
      make(
        'post-3',
        'Aturan pengantaran area Sleman dan Bantul',
        'Pengantaran gratis untuk pesanan di atas Rp 100.000 pada area Sleman dan Bantul. Di luar area itu, ongkir mengikuti jarak. Pengantaran setiap hari pukul 09.00 sampai 13.00.',
        POST_STATUS.PUBLISHED,
        9
      ),
      make(
        'post-4',
        'Ide: paket lengkapan keluarga',
        'Rencana paket nasi ayam bakar, es teh, dan risoles untuk keluarga kecil. Hitung harga pokok dulu sebelum diterbitkan.',
        POST_STATUS.DRAFT,
        3
      )
    ];
  }

  function isSeeded() {
    return readRaw(KEYS.settings) !== null;
  }

  // Isi data contoh hanya jika belum ada sama sekali (pertama kali dipakai).
  function ensureSeed() {
    const base = todayISO();
    const seeds = {
      [KEYS.settings]: seedSettings,
      [KEYS.products]: seedProducts,
      [KEYS.orders]: () => seedOrders(base),
      [KEYS.expenses]: () => seedExpenses(base),
      [KEYS.posts]: () => seedPosts(base)
    };
    Object.keys(seeds).forEach((key) => {
      if (readRaw(key) === null) {
        writeRaw(key, seeds[key]());
      }
    });
  }

  function resetDemoData() {
    const base = todayISO();
    writeRaw(KEYS.settings, seedSettings());
    writeRaw(KEYS.products, seedProducts());
    writeRaw(KEYS.orders, seedOrders(base));
    writeRaw(KEYS.expenses, seedExpenses(base));
    writeRaw(KEYS.posts, seedPosts(base));
    emit('change', { key: 'reset', external: false });
  }

  /* ------------------------------------------------------------------ */
  /* Event perubahan                                                    */
  /* ------------------------------------------------------------------ */

  const listeners = new Set();

  function emit(type, detail) {
    listeners.forEach((listener) => {
      try {
        listener(type, detail);
      } catch (err) {
        /* jangan biarkan satu pendengar menghentikan yang lain */
      }
    });
  }

  function onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  global.addEventListener('storage', (event) => {
    if (event.key && event.key.indexOf(NS) === 0) {
      emit('change', { key: event.key.slice(NS.length), external: true });
    }
  });

  /* ------------------------------------------------------------------ */
  /* Pengaturan toko                                                    */
  /* ------------------------------------------------------------------ */

  function getSettings() {
    const stored = readObject(KEYS.settings);
    return stored || seedSettings();
  }

  function validateSettings(raw) {
    const errors = {};
    const value = {
      name: cleanText(raw.name, LIMITS.storeName),
      description: cleanText(raw.description, LIMITS.storeDescription),
      whatsapp: cleanText(raw.whatsapp, 32)
    };
    if (!value.name) errors.name = 'Nama toko wajib diisi.';
    else if (value.name.length < 2) errors.name = 'Nama toko minimal 2 karakter.';
    if (raw.whatsapp && raw.whatsapp.trim() && normalizeWhatsApp(value.whatsapp) === null) {
      errors.whatsapp = 'Nomor WhatsApp tidak valid. Contoh: 081234567890 atau 6281234567890.';
    }
    return { ok: Object.keys(errors).length === 0, errors, value };
  }

  function saveSettings(raw) {
    const result = validateSettings(raw);
    if (!result.ok) throw result.errors;
    const settings = Object.assign(getSettings(), result.value, {
      whatsapp: normalizeWhatsApp(result.value.whatsapp) || '',
      updatedAt: nowISO()
    });
    persist(KEYS.settings, settings);
    return settings;
  }

  /* ------------------------------------------------------------------ */
  /* Produk                                                             */
  /* ------------------------------------------------------------------ */

  function sanitizeProduct(product) {
    if (!product || typeof product !== 'object') return null;
    if (typeof product.id !== 'string' || !product.id) return null;
    const name = cleanText(product.name, LIMITS.productName);
    const price = parseAmount(product.price);
    if (!name || price === null) return null;
    const image = normalizeImageUrl(product.image) || '';
    return {
      id: product.id,
      name,
      description: cleanText(product.description, LIMITS.productDescription),
      category: cleanText(product.category, LIMITS.category) || 'Lainnya',
      price,
      image,
      available: Boolean(product.available),
      createdAt: typeof product.createdAt === 'string' ? product.createdAt : nowISO(),
      updatedAt: typeof product.updatedAt === 'string' ? product.updatedAt : nowISO()
    };
  }

  function loadProducts() {
    const list = readList(KEYS.products);
    const safe = (list || []).map(sanitizeProduct).filter(Boolean);
    return safe;
  }

  function listProducts() {
    return loadProducts();
  }

  function getProduct(id) {
    return loadProducts().find((product) => product.id === id) || null;
  }

  function listCategories() {
    const seen = [];
    loadProducts().forEach((product) => {
      if (product.category && seen.indexOf(product.category) === -1) seen.push(product.category);
    });
    return seen;
  }

  function validateProduct(raw) {
    const errors = {};
    const name = cleanText(raw.name, LIMITS.productName);
    const category = cleanText(raw.category, LIMITS.category);
    const price = parseAmount(raw.price);
    const imageRaw = raw.image === undefined || raw.image === null ? '' : String(raw.image).trim();
    const image = imageRaw ? normalizeImageUrl(imageRaw) : '';
    if (!name) errors.name = 'Nama produk wajib diisi.';
    else if (name.length < 2) errors.name = 'Nama produk minimal 2 karakter.';
    if (!category) errors.category = 'Kategori wajib diisi.';
    if (price === null) errors.price = 'Harga harus berupa angka bulat rupiah, tanpa desimal.';
    else if (price < 1) errors.price = 'Harga minimal Rp 1.';
    else if (price > LIMITS.price) errors.price = 'Harga maksimal Rp 999.999.999.';
    if (imageRaw && image === null) {
      errors.image = 'Gambar harus URL http(s) atau path relatif yang valid, mis. assets/img/bakso.svg.';
    }
    return {
      ok: Object.keys(errors).length === 0,
      errors,
      value: {
        name,
        description: cleanText(raw.description, LIMITS.productDescription),
        category,
        price,
        image,
        available: Boolean(raw.available)
      }
    };
  }

  function saveProduct(raw) {
    const result = validateProduct(raw);
    if (!result.ok) throw result.errors;
    const products = loadProducts();
    const stamp = nowISO();
    let product;
    if (raw.id) {
      const index = products.findIndex((item) => item.id === raw.id);
      if (index === -1) throw { id: 'Produk tidak ditemukan.' };
      product = Object.assign({}, products[index], result.value, { updatedAt: stamp });
      products[index] = product;
    } else {
      product = Object.assign({ id: newId('p', products), createdAt: stamp, updatedAt: stamp }, result.value);
      products.push(product);
    }
    persist(KEYS.products, products);
    return clone(product);
  }

  function deleteProduct(id) {
    const products = loadProducts().filter((product) => product.id !== id);
    persist(KEYS.products, products);
  }

  /* ------------------------------------------------------------------ */
  /* Pesanan                                                            */
  /* ------------------------------------------------------------------ */

  function orderTotal(order) {
    if (!order || !Array.isArray(order.items)) return 0;
    return order.items.reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0), 0);
  }

  function sanitizeOrder(order) {
    if (!order || typeof order !== 'object') return null;
    if (typeof order.id !== 'string' || !order.id) return null;
    if (!Array.isArray(order.items) || order.items.length === 0) return null;
    const items = order.items
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const unitPrice = parseAmount(item.unitPrice);
        const quantity = Number(item.quantity);
        const name = cleanText(item.name, LIMITS.productName);
        if (name === '' || unitPrice === null || !Number.isInteger(quantity) || quantity < 1) return null;
        return {
          productId: typeof item.productId === 'string' ? item.productId : '',
          name,
          unitPrice,
          quantity: Math.min(quantity, 999999)
        };
      })
      .filter(Boolean);
    if (items.length === 0) return null;
    const status = ORDER_STATUS_LIST.indexOf(order.status) !== -1 ? order.status : ORDER_STATUS.UNPAID;
    // Tanggal pembayaran disimpan untuk pesanan Lunas dan Dibatalkan (tidak dihitung
    // sebagai kas saat dibatalkan), sehingga pembatalan tidak menghapus catatan pembayaran.
    const paymentDate = isValidISODate(order.paymentDate) ? order.paymentDate : null;
    const counted = status === ORDER_STATUS.PAID || status === ORDER_STATUS.CANCELED;
    return {
      id: order.id,
      customerName: cleanText(order.customerName, LIMITS.customerName) || 'Pelanggan',
      orderDate: isValidISODate(order.orderDate) ? order.orderDate : todayISO(),
      items,
      status,
      paymentDate: paymentDate && counted ? paymentDate : null,
      note: cleanText(order.note, LIMITS.note),
      createdAt: typeof order.createdAt === 'string' ? order.createdAt : nowISO(),
      updatedAt: typeof order.updatedAt === 'string' ? order.updatedAt : nowISO()
    };
  }

  function loadOrders() {
    const list = readList(KEYS.orders);
    return (list || []).map(sanitizeOrder).filter(Boolean);
  }

  function listOrders() {
    return loadOrders().sort((a, b) => {
      if (a.orderDate !== b.orderDate) return a.orderDate < b.orderDate ? 1 : -1;
      return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
    });
  }

  function getOrder(id) {
    return loadOrders().find((order) => order.id === id) || null;
  }

  function validateOrder(raw) {
    const errors = {};
    const today = todayISO();
    const customerName = cleanText(raw.customerName, LIMITS.customerName);
    if (!customerName) errors.customerName = 'Nama pelanggan wajib diisi.';

    const orderDate = cleanText(raw.orderDate, 10);
    if (!isValidISODate(orderDate)) errors.orderDate = 'Tanggal pesanan tidak valid.';
    else if (orderDate > today) errors.orderDate = 'Tanggal pesanan tidak boleh di masa depan.';

    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    if (rawItems.length === 0) errors.items = 'Tambahkan minimal satu produk.';
    else if (rawItems.length > LIMITS.lines) errors.items = 'Maksimal ' + LIMITS.lines + ' baris produk per pesanan.';

    const items = [];
    rawItems.forEach((rawItem, index) => {
      const lineErrors = {};
      const product = rawItem && rawItem.productId ? getProduct(rawItem.productId) : null;
      // Snapshot nama dan harga diambil dari katalog saat pesanan disimpan.
      const name = product ? product.name : cleanText(rawItem && rawItem.name, LIMITS.productName);
      const unitPrice = product ? product.price : parseAmount(rawItem && rawItem.unitPrice);
      const quantity = Number(rawItem && rawItem.quantity);
      if (!product && !rawItem.productId) lineErrors.product = 'Pilih produk.';
      if (!name) lineErrors.product = 'Produk tidak ditemukan. Pilih ulang produknya.';
      if (unitPrice === null || unitPrice < 0) lineErrors.unitPrice = 'Harga satuan tidak valid.';
      if (!Number.isInteger(quantity) || quantity < 1) lineErrors.quantity = 'Jumlah minimal 1.';
      else if (quantity > LIMITS.quantity) lineErrors.quantity = 'Jumlah maksimal ' + LIMITS.quantity + '.';
      if (Object.keys(lineErrors).length) {
        Object.keys(lineErrors).forEach((field) => {
          errors['items.' + index + '.' + field] = lineErrors[field];
        });
      }
      items.push({ productId: product ? product.id : (rawItem && rawItem.productId) || '', name, unitPrice: unitPrice || 0, quantity: Number.isInteger(quantity) ? quantity : 0 });
    });

    return {
      ok: Object.keys(errors).length === 0,
      errors,
      value: { customerName, orderDate, items, note: cleanText(raw.note, LIMITS.note) }
    };
  }

  function saveOrder(raw) {
    const result = validateOrder(raw);
    if (!result.ok) throw result.errors;
    const orders = loadOrders();
    const stamp = nowISO();
    let order;
    if (raw.id) {
      const index = orders.findIndex((item) => item.id === raw.id);
      if (index === -1) throw { id: 'Pesanan tidak ditemukan.' };
      const previous = orders[index];
      order = Object.assign({}, previous, result.value, { updatedAt: stamp });
      if (previous.status === ORDER_STATUS.PAID) {
        // Pesanan lunas: snapshot item tidak boleh berubah, hanya data pelanggan,
        // tanggal pesanan, dan catatan. (Kas mengikuti tanggal pembayaran.)
        order.items = previous.items;
      }
    } else {
      order = Object.assign(
        { id: newId('o', orders), createdAt: stamp, updatedAt: stamp },
        result.value,
        { status: ORDER_STATUS.UNPAID, paymentDate: null }
      );
      orders.push(order);
    }
    persist(KEYS.orders, orders);
    return clone(order);
  }

  // Idempoten: pesanan yang sudah lunas tidak berubah dan tidak menambah kas.
  function markOrderPaid(id, paymentDate) {
    const orders = loadOrders();
    const index = orders.findIndex((order) => order.id === id);
    if (index === -1) throw new Error('Pesanan tidak ditemukan.');
    const order = orders[index];
    if (order.status === ORDER_STATUS.PAID) return clone(order);
    const date = cleanText(paymentDate, 10) || todayISO();
    if (!isValidISODate(date)) throw { paymentDate: 'Tanggal pembayaran tidak valid.' };
    if (date > todayISO()) throw { paymentDate: 'Tanggal pembayaran tidak boleh di masa depan.' };
    orders[index] = Object.assign({}, order, {
      status: ORDER_STATUS.PAID,
      paymentDate: date,
      updatedAt: nowISO()
    });
    persist(KEYS.orders, orders);
    return clone(orders[index]);
  }

  // Koreksi pembayaran: ubah tanggal diterima. Laporan dihitung ulang otomatis.
  function updatePaymentDate(id, paymentDate) {
    const orders = loadOrders();
    const index = orders.findIndex((order) => order.id === id);
    if (index === -1) throw new Error('Pesanan tidak ditemukan.');
    const order = orders[index];
    if (order.status !== ORDER_STATUS.PAID) throw new Error('Pesanan ini belum dibayar.');
    const date = cleanText(paymentDate, 10);
    if (!isValidISODate(date)) throw { paymentDate: 'Tanggal pembayaran tidak valid.' };
    if (date > todayISO()) throw { paymentDate: 'Tanggal pembayaran tidak boleh di masa depan.' };
    orders[index] = Object.assign({}, order, { paymentDate: date, updatedAt: nowISO() });
    persist(KEYS.orders, orders);
    return clone(orders[index]);
  }

  // Koreksi pembayaran: batalkan pencatatan pembayaran yang salah (kembali Belum Dibayar).
  function clearPayment(id) {
    const orders = loadOrders();
    const index = orders.findIndex((order) => order.id === id);
    if (index === -1) throw new Error('Pesanan tidak ditemukan.');
    const order = orders[index];
    if (order.status !== ORDER_STATUS.PAID) return clone(order);
    orders[index] = Object.assign({}, order, {
      status: ORDER_STATUS.UNPAID,
      paymentDate: null,
      updatedAt: nowISO()
    });
    persist(KEYS.orders, orders);
    return clone(orders[index]);
  }

  // Pembatalan pesanan — terpisah dari koreksi pembayaran.
  function cancelOrder(id) {
    const orders = loadOrders();
    const index = orders.findIndex((order) => order.id === id);
    if (index === -1) throw new Error('Pesanan tidak ditemukan.');
    const order = orders[index];
    if (order.status === ORDER_STATUS.CANCELED) return clone(order);
    orders[index] = Object.assign({}, order, { status: ORDER_STATUS.CANCELED, updatedAt: nowISO() });
    persist(KEYS.orders, orders);
    return clone(orders[index]);
  }

  function restoreOrder(id) {
    const orders = loadOrders();
    const index = orders.findIndex((order) => order.id === id);
    if (index === -1) throw new Error('Pesanan tidak ditemukan.');
    const order = orders[index];
    if (order.status !== ORDER_STATUS.CANCELED) return clone(order);
    const wasPaid = Boolean(order.paymentDate);
    orders[index] = Object.assign({}, order, {
      status: wasPaid ? ORDER_STATUS.PAID : ORDER_STATUS.UNPAID,
      updatedAt: nowISO()
    });
    persist(KEYS.orders, orders);
    return clone(orders[index]);
  }

  function deleteOrder(id) {
    const orders = loadOrders().filter((order) => order.id !== id);
    persist(KEYS.orders, orders);
  }

  /* ------------------------------------------------------------------ */
  /* Pengeluaran                                                        */
  /* ------------------------------------------------------------------ */

  function sanitizeExpense(expense) {
    if (!expense || typeof expense !== 'object') return null;
    if (typeof expense.id !== 'string' || !expense.id) return null;
    const amount = parseAmount(expense.amount);
    if (amount === null) return null;
    return {
      id: expense.id,
      date: isValidISODate(expense.date) ? expense.date : todayISO(),
      category: EXPENSE_CATEGORIES.indexOf(expense.category) !== -1 ? expense.category : 'Lainnya',
      amount,
      note: cleanText(expense.note, LIMITS.note),
      createdAt: typeof expense.createdAt === 'string' ? expense.createdAt : nowISO(),
      updatedAt: typeof expense.updatedAt === 'string' ? expense.updatedAt : nowISO()
    };
  }

  function loadExpenses() {
    const list = readList(KEYS.expenses);
    return (list || []).map(sanitizeExpense).filter(Boolean);
  }

  function listExpenses() {
    return loadExpenses().sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.createdAt < b.createdAt ? 1 : -1;
    });
  }

  function getExpense(id) {
    return loadExpenses().find((expense) => expense.id === id) || null;
  }

  function validateExpense(raw) {
    const errors = {};
    const date = cleanText(raw.date, 10);
    const category = cleanText(raw.category, LIMITS.category);
    const amount = parseAmount(raw.amount);
    if (!isValidISODate(date)) errors.date = 'Tanggal tidak valid.';
    else if (date > todayISO()) errors.date = 'Tanggal tidak boleh di masa depan.';
    if (EXPENSE_CATEGORIES.indexOf(category) === -1) errors.category = 'Pilih salah satu kategori.';
    if (amount === null) errors.amount = 'Jumlah harus berupa angka bulat rupiah, tanpa desimal.';
    else if (amount < 1) errors.amount = 'Jumlah minimal Rp 1.';
    else if (amount > LIMITS.amount) errors.amount = 'Jumlah terlalu besar.';
    return {
      ok: Object.keys(errors).length === 0,
      errors,
      value: { date, category, amount, note: cleanText(raw.note, LIMITS.note) }
    };
  }

  function saveExpense(raw) {
    const result = validateExpense(raw);
    if (!result.ok) throw result.errors;
    const expenses = loadExpenses();
    const stamp = nowISO();
    let expense;
    if (raw.id) {
      const index = expenses.findIndex((item) => item.id === raw.id);
      if (index === -1) throw { id: 'Pengeluaran tidak ditemukan.' };
      expense = Object.assign({}, expenses[index], result.value, { updatedAt: stamp });
      expenses[index] = expense;
    } else {
      expense = Object.assign({ id: newId('e', expenses), createdAt: stamp, updatedAt: stamp }, result.value);
      expenses.push(expense);
    }
    persist(KEYS.expenses, expenses);
    return clone(expense);
  }

  function deleteExpense(id) {
    const expenses = loadExpenses().filter((expense) => expense.id !== id);
    persist(KEYS.expenses, expenses);
  }

  /* ------------------------------------------------------------------ */
  /* Postingan (mikroblog)                                               */
  /* ------------------------------------------------------------------ */

  function sanitizePost(post) {
    if (!post || typeof post !== 'object') return null;
    if (typeof post.id !== 'string' || !post.id) return null;
    const title = cleanText(post.title, LIMITS.title);
    if (!title) return null;
    return {
      id: post.id,
      title,
      body: cleanText(post.body, LIMITS.body),
      status: post.status === POST_STATUS.PUBLISHED ? POST_STATUS.PUBLISHED : POST_STATUS.DRAFT,
      publishedAt: typeof post.publishedAt === 'string' ? post.publishedAt : null,
      createdAt: typeof post.createdAt === 'string' ? post.createdAt : nowISO(),
      updatedAt: typeof post.updatedAt === 'string' ? post.updatedAt : nowISO()
    };
  }

  function loadPosts() {
    const list = readList(KEYS.posts);
    return (list || []).map(sanitizePost).filter(Boolean);
  }

  function listPosts() {
    return loadPosts().sort((a, b) => {
      const key = (post) => (post.status === POST_STATUS.PUBLISHED ? post.publishedAt || post.createdAt : post.createdAt) || '';
      return key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0;
    });
  }

  // Hanya postingan berstatus "published" yang tampil di halaman publik.
  function listPublishedPosts() {
    return listPosts()
      .filter((post) => post.status === POST_STATUS.PUBLISHED)
      .sort((a, b) => (a.publishedAt || '') < (b.publishedAt || '') ? 1 : -1);
  }

  function getPost(id) {
    return loadPosts().find((post) => post.id === id) || null;
  }

  function validatePost(raw) {
    const errors = {};
    const title = cleanText(raw.title, LIMITS.title);
    const body = cleanText(raw.body, LIMITS.body);
    const status = raw.status === POST_STATUS.PUBLISHED ? POST_STATUS.PUBLISHED : POST_STATUS.DRAFT;
    if (!title) errors.title = 'Judul wajib diisi.';
    if (!body) errors.body = 'Isi postingan wajib diisi.';
    return { ok: Object.keys(errors).length === 0, errors, value: { title, body, status } };
  }

  function savePost(raw) {
    const result = validatePost(raw);
    if (!result.ok) throw result.errors;
    const posts = loadPosts();
    const stamp = nowISO();
    const index = raw.id ? posts.findIndex((item) => item.id === raw.id) : -1;
    if (raw.id && index === -1) throw { id: 'Postingan tidak ditemukan.' };
    const previous = index === -1 ? null : posts[index];
    const nowPublished = result.value.status === POST_STATUS.PUBLISHED;
    const wasPublished = previous !== null && previous.status === POST_STATUS.PUBLISHED;
    const post = Object.assign({}, previous || {}, result.value, {
      id: previous ? previous.id : newId('post', posts),
      createdAt: previous ? previous.createdAt : stamp,
      updatedAt: stamp,
      publishedAt: nowPublished ? (wasPublished ? previous.publishedAt || stamp : stamp) : null
    });
    if (index === -1) posts.push(post);
    else posts[index] = post;
    persist(KEYS.posts, posts);
    return clone(post);
  }

  function setPostStatus(id, status) {
    const post = getPost(id);
    if (!post) throw new Error('Postingan tidak ditemukan.');
    return savePost({ id, title: post.title, body: post.body, status });
  }

  function deletePost(id) {
    const posts = loadPosts().filter((post) => post.id !== id);
    persist(KEYS.posts, posts);
  }

  /* ------------------------------------------------------------------ */
  /* Laporan kas (selalu dihitung ulang dari data)                        */
  /* ------------------------------------------------------------------ */

  function cashReport(from, to) {
    const safeFrom = isValidISODate(from) ? from : todayISO();
    const safeTo = isValidISODate(to) ? to : safeFrom;
    const [lo, hi] = safeFrom <= safeTo ? [safeFrom, safeTo] : [safeTo, safeFrom];

    const orders = listOrders();
    const expenses = listExpenses();

    // Kas diterima = pesanan LUNAS, berdasarkan tanggal pembayaran.
    const paidOrders = orders.filter(
      (order) => order.status === ORDER_STATUS.PAID && inRange(order.paymentDate, lo, hi)
    );
    const received = paidOrders.reduce((sum, order) => sum + orderTotal(order), 0);

    // Kas dikeluarkan = pengeluaran, berdasarkan tanggal pengeluaran.
    const expensesInRange = expenses.filter((expense) => inRange(expense.date, lo, hi));
    const spent = expensesInRange.reduce((sum, expense) => sum + expense.amount, 0);

    // Pesanan belum dibayar, berdasarkan tanggal pesanan dalam rentang ini.
    const unpaidOrders = orders.filter(
      (order) => order.status === ORDER_STATUS.UNPAID && inRange(order.orderDate, lo, hi)
    );
    const unpaidAmount = unpaidOrders.reduce((sum, order) => sum + orderTotal(order), 0);

    const byCategory = {};
    expensesInRange.forEach((expense) => {
      byCategory[expense.category] = (byCategory[expense.category] || 0) + expense.amount;
    });
    const expensesByCategory = EXPENSE_CATEGORIES.filter((category) => byCategory[category]).map(
      (category) => ({
        category,
        amount: byCategory[category],
        share: spent > 0 ? Math.round((byCategory[category] / spent) * 100) : 0
      })
    );

    const recent = paidOrders
      .map((order) => ({
        kind: 'in',
        id: order.id,
        date: order.paymentDate,
        label: order.customerName,
        detail: 'Pesanan lunas',
        amount: orderTotal(order)
      }))
      .concat(
        expensesInRange.map((expense) => ({
          kind: 'out',
          id: expense.id,
          date: expense.date,
          label: expense.category,
          detail: expense.note || 'Pengeluaran',
          amount: expense.amount
        }))
      )
      .sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return a.kind === b.kind ? 0 : a.kind === 'in' ? -1 : 1;
      })
      .slice(0, 8);

    return {
      from: lo,
      to: hi,
      received,
      spent,
      net: received - spent,
      paidCount: paidOrders.length,
      expenseCount: expensesInRange.length,
      unpaidCount: unpaidOrders.length,
      unpaidAmount,
      expensesByCategory,
      recent
    };
  }

  /* ------------------------------------------------------------------ */
  /* Sesi demo                                                          */
  /* ------------------------------------------------------------------ */

  function getSession() {
    return readObject(KEYS.session);
  }

  function login(name) {
    const clean = cleanText(name, 60);
    if (!clean) throw { name: 'Isi nama untuk masuk ke demo.' };
    const session = { name: clean, loggedInAt: nowISO(), demo: true };
    writeRaw(KEYS.session, session);
    return session;
  }

  function logout() {
    memory.set(KEYS.session, 'null');
    if (persistent) {
      try {
        global.localStorage.removeItem(NS + KEYS.session);
      } catch (err) {
        /* abaikan */
      }
    }
    emit('change', { key: KEYS.session, external: false });
  }

  /* ------------------------------------------------------------------ */
  /* Ekspor                                                              */
  /* ------------------------------------------------------------------ */

  KU.store = {
    KEYS,
    ORDER_STATUS,
    ORDER_STATUS_LIST,
    EXPENSE_CATEGORIES,
    POST_STATUS,
    POST_STATUS_LIST,
    LIMITS,
    DEFAULT_IMAGE,
    isPersistent,
    hadWriteFailure,
    onChange,
    ensureSeed,
    isSeeded,
    resetDemoData,

    // pengaturan toko
    getSettings,
    saveSettings,
    normalizeWhatsApp,
    isValidWhatsApp,
    buildWhatsAppLink,
    buildOrderMessage,

    // produk
    listProducts,
    getProduct,
    listCategories,
    saveProduct,
    deleteProduct,
    normalizeImageUrl,

    // pesanan
    listOrders,
    getOrder,
    saveOrder,
    markOrderPaid,
    updatePaymentDate,
    clearPayment,
    cancelOrder,
    restoreOrder,
    deleteOrder,
    orderTotal,

    // pengeluaran
    listExpenses,
    getExpense,
    saveExpense,
    deleteExpense,

    // postingan
    listPosts,
    listPublishedPosts,
    getPost,
    savePost,
    setPostStatus,
    deletePost,

    // laporan
    cashReport,

    // sesi
    getSession,
    login,
    logout,

    // tanggal
    todayISO,
    parseISODate,
    isValidISODate,
    addDays,
    startOfWeekISO,
    endOfWeekISO,
    startOfMonthISO,
    endOfMonthISO,
    presetRange
  };

  KU.util = {
    cleanText,
    escapeHtml,
    clone,
    nowISO,
    parseAmount,
    excerpt,
    inRange
  };

  KU.fmt = {
    number: fmtNumber,
    idr: fmtIDR,
    signedIDR: fmtSignedIDR,
    date: fmtDate,
    range: fmtRange,
    dateTime: fmtDateTime
  };
})(window);
