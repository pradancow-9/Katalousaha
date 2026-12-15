/*!
 * Katalog Usaha — js/admin-products.js
 * CRUD produk di dashboard: daftar + pencarian, tambah/ubah (nama, deskripsi,
 * kategori, harga bulat rupiah, gambar, ketersediaan), dan hapus dengan konfirmasi.
 */
(function (global) {
  'use strict';

  const KU = global.KU;
  const store = KU.store;
  const fmt = KU.fmt;
  const esc = KU.util.escapeHtml;
  const ui = KU.ui;
  const admin = KU.admin;

  const SECTION = 'produk';
  const byId = (id) => document.getElementById(id);
  let editing = null;

  /* ------------------------------------------------------------------ */
  /* Daftar                                                               */
  /* ------------------------------------------------------------------ */

  function filteredProducts() {
    const all = store.listProducts();
    const query = admin.state.productQuery.trim().toLowerCase();
    if (!query) return all;
    return all.filter((product) =>
      (product.name + ' ' + product.category + ' ' + (product.description || '')).toLowerCase().indexOf(query) !== -1
    );
  }

  function cardHTML(product) {
    const id = esc(product.id);
    const image = product.image || store.DEFAULT_IMAGE;
    return (
      '<article class="manage-card' + (product.available ? '' : ' is-unavailable') + '" aria-labelledby="prod-' + id + '">' +
      '<div class="manage-media"><img src="' + esc(image) + '" alt="" width="64" height="64" loading="lazy" decoding="async">' +
      '<div><h2 id="prod-' + id + '">' + esc(product.name) + '</h2>' +
      '<p class="small muted">' + esc(product.category) + '</p></div></div>' +
      '<div class="manage-meta"><strong>' + fmt.idr(product.price) + '</strong>' +
      (product.available ? '<span class="badge badge-ok">Tersedia</span>' : '<span class="badge badge-muted">Tidak tersedia</span>') +
      '</div>' +
      (product.description ? '<p class="small muted manage-desc">' + esc(KU.util.excerpt(product.description, 140)) + '</p>' : '') +
      '<div class="manage-actions">' +
      '<button type="button" class="btn btn-sm" data-action="edit" data-id="' + id + '">' + ui.icon('pencil', 16) + 'Ubah</button>' +
      '<button type="button" class="btn btn-sm" data-action="toggle" data-id="' + id + '">' +
      (product.available ? 'Tandai habis' : 'Tandai tersedia') + '</button>' +
      '<button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete" data-id="' + id + '">Hapus</button>' +
      '</div></article>'
    );
  }

  function listHTML(list, allCount) {
    if (!allCount) {
      return (
        '<div class="empty"><span aria-hidden="true">' + ui.icon('box', 32) + '</span>' +
        '<strong>Belum ada produk.</strong><span>Tambahkan produk pertama agar tampil di katalog.</span>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Produk baru</button></div>'
      );
    }
    if (!list.length) {
      return (
        '<div class="empty"><span aria-hidden="true">' + ui.icon('search', 32) + '</span>' +
        '<strong>Tidak ada produk yang cocok.</strong><span>Coba kata kunci lain.</span>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="clear-search">Hapus pencarian</button></div>'
      );
    }
    return list.map(cardHTML).join('');
  }

  function fillList() {
    const all = store.listProducts();
    const list = filteredProducts();
    byId('manage-grid').innerHTML = listHTML(list, all.length);
    byId('product-meta').textContent = all.length
      ? list.length + ' dari ' + all.length + ' produk ditampilkan'
      : 'Belum ada produk.';
  }

  function renderProducts(container) {
    container.innerHTML =
      '<div class="section-head-admin">' +
      '<div><h1 tabindex="-1">Produk</h1><p>Perubahan langsung tampil di katalog pada browser ini.</p></div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Produk baru</button></div>' +
      '<div class="toolbar"><div class="search-field">' + ui.icon('search', 20) +
      '<label class="sr-only" for="product-search">Cari produk</label>' +
      '<input class="input" id="product-search" type="search" placeholder="Cari produk, mis. bakso" autocomplete="off" value="' +
      esc(admin.state.productQuery) + '"></div>' +
      '<p class="result-meta" id="product-meta" aria-live="polite"></p></div>' +
      '<div class="manage-grid" id="manage-grid"></div>';
    fillList();
  }

  /* ------------------------------------------------------------------ */
  /* Formulir tambah/ubah                                                 */
  /* ------------------------------------------------------------------ */

  const form = byId('product-form');
  const dlg = byId('product-dialog');
  const field = (name) => form.elements.namedItem(name);

  function updatePreview() {
    const img = byId('p-image-preview');
    const raw = field('image').value.trim();
    const safe = raw ? store.normalizeImageUrl(raw) : '';
    img.src = safe || store.DEFAULT_IMAGE;
    img.hidden = false;
  }

  function openForm(product) {
    editing = product || null;
    ui.clearErrors(form);
    form.reset();
    byId('product-dialog-title').textContent = product ? 'Ubah produk' : 'Produk baru';
    byId('product-submit').textContent = product ? 'Simpan perubahan' : 'Simpan produk';
    byId('p-categories').innerHTML = store
      .listCategories()
      .map((category) => '<option value="' + esc(category) + '"></option>')
      .join('');
    field('name').value = product ? product.name : '';
    field('category').value = product ? product.category : '';
    field('description').value = product ? product.description || '' : '';
    field('price').value = product ? String(product.price) : '';
    field('image').value = product ? product.image || '' : '';
    field('available').checked = product ? Boolean(product.available) : true;
    updatePreview();
    field('price').dispatchEvent(new global.Event('input', { bubbles: true }));
    ui.openDialog(dlg, '#p-name');
  }

  function submit(event) {
    event.preventDefault();
    ui.clearErrors(form);
    let saved;
    try {
      saved = store.saveProduct({
        id: editing ? editing.id : undefined,
        name: field('name').value,
        description: field('description').value,
        category: field('category').value,
        price: field('price').value,
        image: field('image').value,
        available: field('available').checked
      });
    } catch (errors) {
      admin.handleError(errors, form);
      return;
    }
    ui.closeDialog(dlg);
    ui.toast('Produk "' + saved.name + '" disimpan dan sudah tampil di katalog.');
  }

  /* ------------------------------------------------------------------ */
  /* Aksi daftar                                                          */
  /* ------------------------------------------------------------------ */

  async function onAction(event, button) {
    if (admin.state.current !== SECTION) return;
    const action = button.getAttribute('data-action');
    if (action === 'new') {
      openForm(null);
      return;
    }
    if (action === 'clear-search') {
      admin.state.productQuery = '';
      admin.refresh();
      const search = byId('product-search');
      if (search) search.focus();
      return;
    }
    const product = store.getProduct(button.getAttribute('data-id'));
    if (!product) {
      ui.toast('Produk tidak ditemukan. Daftar dimuat ulang.', 'error');
      admin.refresh();
      return;
    }
    if (action === 'edit') {
      openForm(product);
    } else if (action === 'toggle') {
      try {
        const updated = store.saveProduct(Object.assign({}, product, { available: !product.available }));
        ui.toast(updated.available ? 'Produk "' + updated.name + '" ditandai tersedia.' : 'Produk "' + updated.name + '" ditandai tidak tersedia.');
      } catch (errors) {
        admin.handleError(errors, null);
      }
    } else if (action === 'delete') {
      const ok = await ui.confirm({
        title: 'Hapus produk?',
        message: 'Produk "' + product.name + '" akan dihapus dari katalog di browser ini. Pesanan yang sudah dicatat tetap tersimpan.',
        confirmLabel: 'Hapus produk',
        danger: true
      });
      if (!ok) return;
      try {
        store.deleteProduct(product.id);
        ui.toast('Produk "' + product.name + '" dihapus.');
      } catch (errors) {
        admin.handleError(errors, null);
      }
    }
  }

  function init() {
    ui.initDialog(dlg);
    form.addEventListener('submit', submit);
    field('image').addEventListener('input', updatePreview);
    byId('p-image-preview').addEventListener('error', (event) => {
      event.target.src = store.DEFAULT_IMAGE;
    });
    admin.bindView('click', '[data-action="new"], #manage-grid [data-action]', onAction);
    admin.bindView(
      'input',
      '#product-search',
      ui.debounce((event, input) => {
        if (admin.state.current !== SECTION) return;
        admin.state.productQuery = input.value;
        fillList();
      }, 120)
    );
  }

  admin.register(SECTION, { render: renderProducts, openForm });
  init();
})(window);
