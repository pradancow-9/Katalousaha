/*!
 * Katalog Usaha — js/catalog.js
 * Katalog pelanggan: informasi toko, pencarian, filter kategori, pemilih jumlah,
 * dan tombol "Pesan via WhatsApp". Tombol tersebut HANYA membuka draf pesan di
 * WhatsApp (atau pratinjau bila nomor toko belum diatur). File ini tidak pernah
 * menulis pesanan atau mengubah data kas.
 */
(function (global) {
  'use strict';

  const KU = global.KU;
  const store = KU.store;
  const fmt = KU.fmt;
  const esc = KU.util.escapeHtml;
  const ui = KU.ui;

  const MAX_QTY = 99;
  const state = { query: '', category: 'semua', qty: Object.create(null) };
  let currentMessage = '';

  const byId = (id) => document.getElementById(id);
  const imageSrc = (product) => product.image || store.DEFAULT_IMAGE;
  const waConfigured = () => store.isValidWhatsApp(store.getSettings().whatsapp);

  function qtyOf(product) {
    const value = Number(state.qty[product.id]);
    return Number.isInteger(value) && value >= 1 ? Math.min(value, MAX_QTY) : 1;
  }

  function setQty(product, value) {
    const qty = Number(value);
    state.qty[product.id] = Number.isInteger(qty) && qty >= 1 ? Math.min(qty, MAX_QTY) : 1;
  }

  function filteredProducts() {
    const query = state.query.trim().toLowerCase();
    return store.listProducts().filter((product) => {
      if (state.category !== 'semua' && product.category !== state.category) return false;
      if (!query) return true;
      return (product.name + ' ' + product.description + ' ' + product.category).toLowerCase().indexOf(query) !== -1;
    });
  }

  /* ---------- Toko ---------- */
  function renderStore() {
    const settings = store.getSettings();
    byId('store-name').textContent = settings.name;
    byId('store-desc').textContent = settings.description || 'Toko ini belum menulis deskripsi.';
    document.title = settings.name + ' — Katalog toko contoh — Katalog Usaha';
    const configured = waConfigured();
    const badge = byId('store-wa-badge');
    badge.hidden = !configured;
    if (configured) {
      const digits = store.normalizeWhatsApp(settings.whatsapp);
      badge.textContent = 'WhatsApp: +' + digits.slice(0, 2) + ' ' + digits.slice(2).replace(/(\d{4})(?=\d)/g, '$1-');
    }
    const banner = byId('demo-banner');
    banner.innerHTML = configured
      ? '<strong>Toko contoh.</strong> Usaha fiktif ini hanya untuk presentasi Katalog Usaha. Tombol WhatsApp membuka draf pesan ke nomor toko — draf tidak otomatis menjadi pesanan; pemilik mencatatnya setelah konfirmasi.'
      : '<strong>Toko contoh — demo.</strong> Usaha fiktif ini hanya untuk presentasi Katalog Usaha. Nomor WhatsApp toko belum diatur, jadi tombolnya menampilkan pratinjau pesan dan tidak mengirim apa pun.';
  }

  /* ---------- Filter ---------- */
  function renderChips() {
    const categories = store.listCategories();
    if (state.category !== 'semua' && categories.indexOf(state.category) === -1) state.category = 'semua';
    byId('category-chips').innerHTML = ['semua']
      .concat(categories)
      .map(
        (category) =>
          '<button type="button" class="chip" data-category="' +
          esc(category) +
          '" aria-pressed="' +
          (category === state.category) +
          '">' +
          (category === 'semua' ? 'Semua' : esc(category)) +
          '</button>'
      )
      .join('');
  }

  /* ---------- Kartu produk ---------- */
  function stepperHTML(product, qty, available) {
    const disabled = available ? '' : ' disabled';
    return (
      '<div class="qty-row"><span class="qty-label" id="qty-label-' + esc(product.id) + '">Jumlah</span>' +
      '<div class="qty-stepper">' +
      '<button type="button" class="qty-btn" data-action="dec" data-id="' + esc(product.id) + '" aria-label="Kurangi jumlah ' + esc(product.name) + '"' +
      (available && qty > 1 ? '' : ' disabled') + '>' + ui.icon('minus', 18) + '</button>' +
      '<input type="number" inputmode="numeric" min="1" max="' + MAX_QTY + '" step="1" value="' + qty + '" data-action="qty" data-id="' + esc(product.id) + '"' +
      ' aria-label="Jumlah ' + esc(product.name) + ' yang dipesan"' + disabled + '>' +
      '<button type="button" class="qty-btn" data-action="inc" data-id="' + esc(product.id) + '" aria-label="Tambah jumlah ' + esc(product.name) + '"' +
      (available && qty < MAX_QTY ? '' : ' disabled') + '>' + ui.icon('plus', 18) + '</button>' +
      '</div></div>'
    );
  }

  function cardHTML(product) {
    const qty = qtyOf(product);
    const available = product.available;
    const message = store.buildOrderMessage(store.getSettings().name, product.name, qty, product.price);
    const link = available ? store.buildWhatsAppLink(store.getSettings().whatsapp, message) : '';
    const labelId = 'name-' + product.id;
    let orderBox;
    if (!available) {
      orderBox =
        stepperHTML(product, 1, false) +
        '<button type="button" class="btn btn-outline btn-block" disabled aria-disabled="true">' +
        ui.icon('inbox', 18) + 'Tidak tersedia</button>' +
        '<p class="hint">Produk ini sedang tidak dijual. Coba cek lagi nanti.</p>';
    } else if (link) {
      orderBox =
        stepperHTML(product, qty, true) +
        '<p class="hint" id="qty-hint-' + esc(product.id) + '">Perkiraan total: <strong data-sum="' + esc(product.id) + '">' + fmt.idr(product.price * qty) + '</strong></p>' +
        '<a class="btn btn-primary btn-block" data-wa="' + esc(product.id) + '" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' +
        ui.icon('whatsapp', 20) + 'Pesan via WhatsApp</a>' +
        '<button type="button" class="btn-link" data-action="preview" data-id="' + esc(product.id) + '">Lihat pratinjau pesan</button>';
    } else {
      orderBox =
        stepperHTML(product, qty, true) +
        '<p class="hint" id="qty-hint-' + esc(product.id) + '">Perkiraan total: <strong data-sum="' + esc(product.id) + '">' + fmt.idr(product.price * qty) + '</strong></p>' +
        '<button type="button" class="btn btn-primary btn-block" data-action="preview" data-id="' + esc(product.id) + '">' +
        ui.icon('whatsapp', 20) + 'Pesan via WhatsApp</button>' +
        '<button type="button" class="btn-link" data-action="preview" data-id="' + esc(product.id) + '">Lihat pratinjau pesan</button>';
    }
    return (
      '<article class="product-card' + (available ? '' : ' is-unavailable') + '" aria-labelledby="' + labelId + '">' +
      '<div class="product-media"><img src="' + esc(imageSrc(product)) + '" alt="Ilustrasi ' + esc(product.name) + '" width="400" height="400" loading="lazy" decoding="async">' +
      (available ? '<span class="badge badge-ok">Tersedia</span>' : '<span class="badge badge-muted">Stok habis</span>') +
      '</div>' +
      '<div class="product-body">' +
      '<p class="product-cat">' + esc(product.category) + '</p>' +
      '<h2 class="product-name" id="' + labelId + '">' + esc(product.name) + '</h2>' +
      '<p class="product-desc">' + esc(product.description || '') + '</p>' +
      '<p class="product-price">' + fmt.idr(product.price) + '</p>' +
      '<div class="order-box">' + orderBox + '</div>' +
      '</div></article>'
    );
  }

  function updateCard(card, product, syncInput) {
    const qty = qtyOf(product);
    const input = card.querySelector('[data-action="qty"]');
    if (input && syncInput && String(input.value) !== String(qty)) input.value = qty;
    const dec = card.querySelector('[data-action="dec"]');
    const inc = card.querySelector('[data-action="inc"]');
    if (dec) dec.disabled = qty <= 1;
    if (inc) inc.disabled = qty >= MAX_QTY;
    const sum = card.querySelector('[data-sum]');
    if (sum) sum.textContent = fmt.idr(product.price * qty);
    const link = card.querySelector('[data-wa]');
    if (link) {
      const message = store.buildOrderMessage(store.getSettings().name, product.name, qty, product.price);
      link.setAttribute('href', store.buildWhatsAppLink(store.getSettings().whatsapp, message));
    }
  }

  function emptyHTML(title, text, showReset) {
    return (
      '<div class="empty" style="grid-column:1/-1"><span aria-hidden="true">' + ui.icon('search', 32) + '</span>' +
      '<strong>' + esc(title) + '</strong><span>' + esc(text) + '</span>' +
      (showReset ? '<button type="button" class="btn btn-outline btn-sm" data-action="reset-filters">Hapus pencarian dan filter</button>' : '') +
      '</div>'
    );
  }

  function renderGrid() {
    const grid = byId('product-grid');
    const all = store.listProducts();
    const list = filteredProducts();
    grid.setAttribute('aria-busy', 'false');
    if (!all.length) {
      grid.innerHTML = emptyHTML('Belum ada produk.', 'Toko ini belum menambahkan produk ke katalog.', false);
    } else if (!list.length) {
      grid.innerHTML = emptyHTML('Tidak ada produk yang cocok.', 'Coba kata kunci lain atau pilih kategori "Semua".', true);
    } else {
      grid.innerHTML = list.map(cardHTML).join('');
    }
    byId('result-meta').textContent = all.length ? list.length + ' dari ' + all.length + ' produk ditampilkan' : 'Belum ada produk.';
    ui.announce(all.length ? list.length + ' dari ' + all.length + ' produk ditampilkan' : 'Belum ada produk');
  }

  /* ---------- Pratinjau pesan ---------- */
  function openPreview(product) {
    const qty = qtyOf(product);
    const settings = store.getSettings();
    const message = store.buildOrderMessage(settings.name, product.name, qty, product.price);
    const dlg = byId('wa-dialog');
    byId('wa-dialog-sub').textContent = product.name + ' · jumlah ' + qty + ' · ' + fmt.idr(product.price * qty);
    byId('wa-dialog-message').textContent = message;
    const note = byId('wa-dialog-note');
    if (waConfigured()) {
      note.className = 'banner banner-info';
      note.innerHTML =
        'Tombol WhatsApp membuka <strong>wa.me</strong> dengan draf pesan ini. Anda yang menekan tombol kirim di WhatsApp; pesanan dicatat pemilik setelah dikonfirmasi.';
    } else {
      note.className = 'banner banner-warn';
      note.innerHTML =
        '<strong>Demo:</strong> nomor WhatsApp toko belum diatur oleh pemilik, jadi pesan ini hanya pratinjau dan tidak dikirim ke siapa pun. Pemilik dapat mengatur nomor di Dashboard, menu Pengaturan.';
    }
    const link = store.buildWhatsAppLink(settings.whatsapp, message);
    const openLink = byId('wa-open');
    openLink.hidden = !link;
    if (link) openLink.setAttribute('href', link);
    currentMessage = message;
    ui.initDialog(dlg);
    ui.openDialog(dlg, '[data-close]');
  }

  async function copyMessage() {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentMessage);
      } else {
        const pre = byId('wa-dialog-message');
        const range = document.createRange();
        range.selectNodeContents(pre);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        const ok = document.execCommand && document.execCommand('copy');
        selection.removeAllRanges();
        if (!ok) throw new Error('copy failed');
      }
      ui.toast('Pesan disalin. Tempel di chat WhatsApp ya.');
    } catch (err) {
      ui.toast('Tidak dapat menyalin otomatis. Blok teks pesan lalu salin manual.', 'error');
    }
  }

  /* ---------- Inisialisasi ---------- */
  function resetFilters() {
    state.query = '';
    state.category = 'semua';
    byId('search').value = '';
    renderChips();
    renderGrid();
    byId('search').focus();
  }

  function init() {
    store.ensureSeed();
    byId('storage-notice').innerHTML = ui.storageNoticeHTML();
    const year = byId('year');
    if (year) year.textContent = String(new Date().getFullYear());
    ui.initNavToggle();

    const grid = byId('product-grid');
    const chips = byId('category-chips');
    const search = byId('search');
    const dlg = byId('wa-dialog');

    renderStore();
    renderChips();
    renderGrid();
    ui.initDialog(dlg);

    byId('wa-copy').addEventListener('click', copyMessage);

    search.addEventListener(
      'input',
      ui.debounce(() => {
        state.query = search.value;
        renderGrid();
      }, 120)
    );

    chips.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-category]');
      if (!chip) return;
      state.category = chip.getAttribute('data-category');
      renderChips();
      renderGrid();
      const active = chips.querySelector('[aria-pressed="true"]');
      if (active) active.focus();
    });

    grid.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      if (action === 'reset-filters') {
        resetFilters();
        return;
      }
      const product = store.getProduct(target.getAttribute('data-id'));
      if (!product || !product.available) return;
      const card = target.closest('.product-card');
      if (action === 'inc') {
        setQty(product, qtyOf(product) + 1);
        updateCard(card, product, true);
      } else if (action === 'dec') {
        setQty(product, qtyOf(product) - 1);
        updateCard(card, product, true);
      } else if (action === 'preview') {
        openPreview(product);
      }
    });

    grid.addEventListener('input', (event) => {
      const input = event.target.closest('[data-action="qty"]');
      if (!input || input.disabled) return;
      const product = store.getProduct(input.getAttribute('data-id'));
      if (!product) return;
      const value = parseInt(input.value, 10);
      if (!Number.isNaN(value)) setQty(product, value);
      updateCard(input.closest('.product-card'), product, false);
    });

    grid.addEventListener(
      'blur',
      (event) => {
        const input = event.target.closest('[data-action="qty"]');
        if (!input || input.disabled) return;
        const product = store.getProduct(input.getAttribute('data-id'));
        if (product) updateCard(input.closest('.product-card'), product, true);
      },
      true
    );

    // Gambar rusak diganti ilustrasi bawaan.
    grid.addEventListener(
      'error',
      (event) => {
        const img = event.target;
        if (img.tagName === 'IMG' && img.getAttribute('src') !== store.DEFAULT_IMAGE) img.src = store.DEFAULT_IMAGE;
      },
      true
    );

    // Perubahan dari dashboard (tab lain atau halaman yang sama) langsung tercermin.
    store.onChange(() => {
      renderStore();
      renderChips();
      renderGrid();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
