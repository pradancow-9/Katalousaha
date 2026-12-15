/*!
 * Katalog Usaha — js/admin-orders.js
 * CRUD pesanan dan alur pembayaran di dashboard.
 *  - Pesanan baru selalu berstatus "Belum Dibayar"; tiap baris menyimpan snapshot
 *    nama + harga satuan saat pesanan disimpan.
 *  - "Tandai Lunas" mencatat SATU pembayaran penuh (tanggal) dan idempoten:
 *    menyimpan dua kali atau memuat ulang halaman tidak menggandakan kas.
 *  - Koreksi pembayaran (ubah / hapus tanggal bayar) dipisahkan dari pembatalan
 *    pesanan ("Batalkan pesanan").
 */
(function (global) {
  'use strict';

  const KU = global.KU;
  const store = KU.store;
  const fmt = KU.fmt;
  const esc = KU.util.escapeHtml;
  const ui = KU.ui;
  const admin = KU.admin;

  const SECTION = 'pesanan';
  const STATUS = store.ORDER_STATUS;
  const byId = (id) => document.getElementById(id);
  const clone = (value) => JSON.parse(JSON.stringify(value));

  const form = byId('order-form');
  const dlg = byId('order-dialog');
  const payForm = byId('pay-form');
  const payDlg = byId('pay-dialog');
  const payDateForm = byId('paydate-form');
  const payDateDlg = byId('paydate-dialog');
  const linesEl = byId('order-lines');

  let editingId = null; // null = pesanan baru
  let locked = false; // pesanan Lunas: snapshot item terkunci
  let lines = []; // draf baris { productId, name, unitPrice, quantity }
  let payTarget = null;
  let payDateTarget = null;

  const field = (name) => form.elements.namedItem(name);

  /* ------------------------------------------------------------------ */
  /* Daftar                                                               */
  /* ------------------------------------------------------------------ */

  function matches(order, filter, query) {
    if (filter !== 'semua' && order.status !== filter) return false;
    if (!query) return true;
    const haystack = (order.customerName + ' ' + order.items.map((item) => item.name).join(' ') + ' ' + (order.note || '')).toLowerCase();
    return haystack.indexOf(query) !== -1;
  }

  function paymentText(order) {
    if (order.status === STATUS.PAID) return 'Lunas · dibayar ' + fmt.date(order.paymentDate);
    if (order.status === STATUS.CANCELED) {
      return order.paymentDate
        ? 'Dibatalkan · pembayaran ' + fmt.date(order.paymentDate) + ' tidak dihitung sebagai kas'
        : 'Dibatalkan · tidak dihitung sebagai kas';
    }
    return 'Belum dibayar · ' + fmt.idr(store.orderTotal(order)) + ' belum diterima';
  }

  function actionsHTML(order, id) {
    const edit =
      '<button type="button" class="btn btn-sm" data-action="edit" data-id="' + id + '">' + ui.icon('pencil', 16) + 'Ubah</button>';
    const remove =
      '<button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete" data-id="' + id + '">Hapus</button>';
    if (order.status === STATUS.UNPAID) {
      return (
        '<button type="button" class="btn btn-primary btn-sm" data-action="pay" data-id="' + id + '">' + ui.icon('check', 16) + 'Tandai Lunas</button>' +
        edit +
        '<button type="button" class="btn btn-sm" data-action="cancel" data-id="' + id + '">Batalkan pesanan</button>' +
        remove
      );
    }
    if (order.status === STATUS.PAID) {
      return (
        '<button type="button" class="btn btn-sm" data-action="edit-pay" data-id="' + id + '">' + ui.icon('calendar', 16) + 'Ubah tanggal bayar</button>' +
        '<button type="button" class="btn btn-sm" data-action="clear-pay" data-id="' + id + '">Hapus pembayaran</button>' +
        edit +
        '<button type="button" class="btn btn-sm" data-action="cancel" data-id="' + id + '">Batalkan pesanan</button>' +
        remove
      );
    }
    return (
      '<button type="button" class="btn btn-primary btn-sm" data-action="restore" data-id="' + id + '">Aktifkan kembali</button>' + edit + remove
    );
  }

  function cardHTML(order) {
    const id = esc(order.id);
    return (
      '<article class="order-card' + (order.status === STATUS.CANCELED ? ' is-canceled' : '') + '" aria-labelledby="ord-' + id + '">' +
      '<div class="order-head"><div><h2 id="ord-' + id + '">' + esc(order.customerName) + '</h2>' +
      '<p class="small muted">Dipesan ' + fmt.date(order.orderDate) + ' · ' + order.items.length + ' item</p></div>' +
      ui.badge(order.status) + '</div>' +
      '<ul class="order-items">' +
      order.items.map(
        (item) =>
          '<li><span>' + esc(item.name) + ' <span class="line-qty">× ' + item.quantity + '</span></span>' +
          '<span class="line-price">' + fmt.idr(item.unitPrice) + ' / ' + fmt.idr(item.unitPrice * item.quantity) + '</span></li>'
      ).join('') +
      '</ul>' +
      (order.note ? '<p class="order-note">' + ui.icon('pencil', 14) + esc(order.note) + '</p>' : '') +
      '<div class="order-foot"><p class="order-total"><span>Total</span><strong>' + fmt.idr(store.orderTotal(order)) + '</strong></p>' +
      '<p class="order-pay">' + paymentText(order) + '</p></div>' +
      '<div class="order-actions">' + actionsHTML(order, id) + '</div>' +
      '</article>'
    );
  }

  function emptyHTML(hasOrders) {
    if (!hasOrders) {
      return (
        '<div class="empty"><span aria-hidden="true">' + ui.icon('cart', 32) + '</span>' +
        '<strong>Belum ada pesanan.</strong><span>Pesanan baru otomatis berstatus "Belum Dibayar" dan tidak menambah kas sebelum dibayar.</span>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Catat pesanan</button></div>'
      );
    }
    return (
      '<div class="empty"><span aria-hidden="true">' + ui.icon('search', 32) + '</span>' +
      '<strong>Tidak ada pesanan yang cocok.</strong><span>Coba kata kunci lain atau status lain.</span>' +
      '<button type="button" class="btn btn-outline btn-sm" data-action="clear-filters">Hapus filter</button></div>'
    );
  }

  function fillList() {
    const all = store.listOrders();
    const filter = admin.state.orderFilter;
    if (filter !== 'semua' && store.ORDER_STATUS_LIST.indexOf(filter) === -1) admin.state.orderFilter = 'semua';
    const query = admin.state.orderQuery.trim().toLowerCase();
    const list = all.filter((order) => matches(order, admin.state.orderFilter, query));

    const counts = { semua: all.length };
    store.ORDER_STATUS_LIST.forEach((status) => {
      counts[status] = all.filter((order) => order.status === status).length;
    });
    byId('order-filter').innerHTML = ['semua']
      .concat(store.ORDER_STATUS_LIST)
      .map(
        (key) =>
          '<button type="button" class="chip" data-filter="' + esc(key) + '" aria-pressed="' +
          (key === admin.state.orderFilter) + '">' +
          (key === 'semua' ? 'Semua' : esc(key)) + ' (' + counts[key] + ')</button>'
      )
      .join('');

    byId('order-list').innerHTML = list.length ? list.map(cardHTML).join('') : emptyHTML(all.length > 0);
    byId('order-meta').textContent = all.length
      ? list.length + ' dari ' + all.length + ' pesanan ditampilkan'
      : 'Belum ada pesanan.';
  }

  function renderOrders(container) {
    container.innerHTML =
      '<div class="section-head-admin">' +
      '<div><h1 tabindex="-1">Pesanan</h1><p>Pesanan baru berstatus "Belum Dibayar"; kas masuk hanya tercatat saat ditandai Lunas.</p></div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Catat pesanan</button></div>' +
      '<div class="toolbar"><div class="chips" id="order-filter" role="group" aria-label="Filter status pesanan"></div>' +
      '<div class="search-field">' + ui.icon('search', 20) + '<label class="sr-only" for="order-search">Cari pesanan</label>' +
      '<input class="input" id="order-search" type="search" placeholder="Cari pelanggan atau produk" autocomplete="off" value="' +
      esc(admin.state.orderQuery) + '"></div>' +
      '<p class="result-meta" id="order-meta" aria-live="polite"></p></div>' +
      '<div class="order-list" id="order-list"></div>';
    fillList();
  }

  /* ------------------------------------------------------------------ */
  /* Formulir pesanan                                                     */
  /* ------------------------------------------------------------------ */

  function blankLine() {
    return { productId: '', name: '', unitPrice: 0, quantity: 1 };
  }

  function optionsHTML(line) {
    const products = store.listProducts();
    let html = '<option value="">— Pilih produk —</option>';
    products.forEach(
      (product) =>
        (html +=
          '<option value="' + esc(product.id) + '"' + (product.id === line.productId ? ' selected' : '') + '>' +
          esc(product.name) + ' — ' + fmt.idr(product.price) + '</option>')
    );
    // Produk sudah dihapus dari katalog: snapshot nama + harga tetap bisa dipertahankan.
    if (line.productId && !products.some((product) => product.id === line.productId)) {
      html += '<option value="' + esc(line.productId) + '" selected>' + esc(line.name) + ' — ' + fmt.idr(line.unitPrice) + ' (tidak ada di katalog)</option>';
    }
    return html;
  }

  function renderLines() {
    linesEl.innerHTML = lines
      .map((line, index) => {
        const disabled = locked ? ' disabled' : '';
        return (
          '<div class="line-row' + (locked ? ' is-locked' : '') + '" data-index="' + index + '">' +
          '<div class="field field-product"><label for="line-product-' + index + '">Produk ke-' + (index + 1) + '</label>' +
          '<select id="line-product-' + index + '" name="items.' + index + '.product" data-line="product"' + disabled + '>' + optionsHTML(line) + '</select>' +
          '<p class="field-error" data-error-for="items.' + index + '.product" hidden></p>' +
          '<p class="field-error" data-error-for="items.' + index + '.unitPrice" hidden></p></div>' +
          '<div class="field field-qty"><label for="line-qty-' + index + '">Jumlah</label>' +
          '<input type="number" inputmode="numeric" id="line-qty-' + index + '" name="items.' + index + '.quantity" data-line="qty" min="1" max="' +
          store.LIMITS.quantity + '" step="1" value="' + line.quantity + '"' + disabled + '>' +
          '<p class="field-error" data-error-for="items.' + index + '.quantity" hidden></p></div>' +
          '<div class="line-sum"><span data-line="sum">' + fmt.idr(line.unitPrice * line.quantity) + '</span>' +
          (locked ? '' : '<button type="button" class="btn-link btn-danger-text" data-action="remove-line" data-index="' + index + '">Hapus baris</button>') +
          '</div></div>'
        );
      })
      .join('');
    const add = byId('add-line');
    add.hidden = locked;
    add.disabled = lines.length >= store.LIMITS.lines;
  }

  function updateTotals() {
    let total = 0;
    linesEl.querySelectorAll('.line-row').forEach((row) => {
      const index = Number(row.getAttribute('data-index'));
      const sum = lines[index].unitPrice * lines[index].quantity;
      total += sum;
      const out = row.querySelector('[data-line="sum"]');
      if (out) out.textContent = fmt.idr(sum);
    });
    byId('order-form-total').textContent = fmt.idr(total);
  }

  function openForm(order) {
    editingId = order ? order.id : null;
    locked = Boolean(order && order.status === STATUS.PAID);
    ui.clearErrors(form);
    form.reset();
    lines = order
      ? order.items.map((item) => ({ productId: item.productId || '', name: item.name, unitPrice: item.unitPrice, quantity: item.quantity }))
      : [blankLine()];
    byId('order-dialog-title').textContent = order ? 'Ubah pesanan' : 'Catat pesanan';
    byId('order-dialog-sub').textContent = order
      ? 'Status tetap "' + order.status + '". ' + (locked ? 'Produk dan jumlah terkunci karena pesanan sudah lunas.' : 'Total dihitung dari harga satuan × jumlah.')
      : 'Pesanan baru otomatis berstatus "Belum Dibayar" dan belum menambah kas.';
    byId('order-submit').textContent = order ? 'Simpan perubahan' : 'Simpan pesanan';
    byId('order-locked-note').hidden = !locked;
    field('customerName').value = order ? order.customerName : '';
    const dateInput = field('orderDate');
    dateInput.value = order ? order.orderDate : store.todayISO();
    dateInput.max = store.todayISO();
    field('note').value = order ? order.note || '' : '';
    renderLines();
    updateTotals();
    ui.openDialog(dlg, '#o-customer');
  }

  function submit(event) {
    event.preventDefault();
    ui.clearErrors(form);
    const existing = editingId ? store.getOrder(editingId) : null;
    // Pesanan Lunas: snapshot item yang tersimpan dipakai apa adanya.
    const items =
      existing && existing.status === STATUS.PAID
        ? clone(existing.items)
        : lines.map((line) => ({ productId: line.productId, name: line.name, unitPrice: line.unitPrice, quantity: line.quantity }));
    let saved;
    try {
      saved = store.saveOrder({
        id: editingId || undefined,
        customerName: field('customerName').value,
        orderDate: field('orderDate').value,
        note: field('note').value,
        items
      });
    } catch (errors) {
      admin.handleError(errors, form);
      return;
    }
    ui.closeDialog(dlg);
    ui.toast(
      (existing ? 'Pesanan "' : 'Pesanan baru "') + saved.customerName + '" disimpan. Status: ' + saved.status + ', total ' + fmt.idr(store.orderTotal(saved)) + '.'
    );
  }

  /* ------------------------------------------------------------------ */
  /* Tandai lunas & koreksi pembayaran                                   */
  /* ------------------------------------------------------------------ */

  function openPay(order) {
    if (order.status === STATUS.PAID) {
      ui.toast('Pesanan ini sudah lunas. Tidak ada kas yang ditambahkan.');
      return;
    }
    if (order.status === STATUS.CANCELED) {
      ui.toast('Aktifkan kembali pesanan ini sebelum menandai lunas.');
      return;
    }
    payTarget = order.id;
    ui.clearErrors(payForm);
    payForm.reset();
    byId('pay-summary').innerHTML =
      'Pesanan <strong>' + esc(order.customerName) + '</strong> · total <strong>' + fmt.idr(store.orderTotal(order)) + '</strong>. ' +
      'Tanggal di bawah menentukan periode laporan kas; menyimpan dua kali tidak menggandakan pemasukan.';
    const input = payForm.elements.namedItem('paymentDate');
    input.value = store.todayISO();
    input.max = store.todayISO();
    ui.openDialog(payDlg, '#pay-date');
  }

  function submitPay(event) {
    event.preventDefault();
    ui.clearErrors(payForm);
    let paid;
    try {
      paid = store.markOrderPaid(payTarget, payForm.elements.namedItem('paymentDate').value);
    } catch (errors) {
      admin.handleError(errors, payForm);
      return;
    }
    ui.closeDialog(payDlg);
    ui.toast('Pesanan "' + paid.customerName + '" ditandai Lunas. Pemasukan kas bertambah ' + fmt.idr(store.orderTotal(paid)) + ' pada ' + fmt.date(paid.paymentDate) + '.');
  }

  function openPayDate(order) {
    payDateTarget = order.id;
    ui.clearErrors(payDateForm);
    payDateForm.reset();
    byId('paydate-summary').textContent =
      'Pesanan "' + order.customerName + '", ' + fmt.idr(store.orderTotal(order)) + ', saat ini tercatat dibayar ' + fmt.date(order.paymentDate) + '.';
    const input = payDateForm.elements.namedItem('paymentDate');
    input.value = order.paymentDate || store.todayISO();
    input.max = store.todayISO();
    ui.openDialog(payDateDlg, '#paydate-date');
  }

  async function submitPayDate(event) {
    event.preventDefault();
    ui.clearErrors(payDateForm);
    const order = store.getOrder(payDateTarget);
    if (!order || order.status !== STATUS.PAID) {
      ui.closeDialog(payDateDlg);
      ui.toast('Pesanan ini sudah tidak berstatus Lunas. Daftar dimuat ulang.', 'error');
      return;
    }
    const date = payDateForm.elements.namedItem('paymentDate').value;
    if (!store.isValidISODate(date) || date > store.todayISO()) {
      ui.showErrors(payDateForm, { paymentDate: 'Isi tanggal yang valid, tidak di masa depan.' });
      return;
    }
    if (date === order.paymentDate) {
      ui.closeDialog(payDateDlg);
      return;
    }
    const ok = await ui.confirm({
      title: 'Ubah tanggal pembayaran?',
      message: 'Dari ' + fmt.date(order.paymentDate) + ' menjadi ' + fmt.date(date) + '. Laporan kas dihitung ulang otomatis.',
      confirmLabel: 'Ya, ubah tanggal'
    });
    if (!ok) return;
    let updated;
    try {
      updated = store.updatePaymentDate(order.id, date);
    } catch (errors) {
      admin.handleError(errors, payDateForm);
      return;
    }
    ui.closeDialog(payDateDlg);
    ui.toast('Tanggal pembayaran pesanan "' + updated.customerName + '" diubah menjadi ' + fmt.date(updated.paymentDate) + '. Laporan kas diperbarui.');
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
    if (action === 'clear-filters') {
      admin.state.orderFilter = 'semua';
      admin.state.orderQuery = '';
      admin.refresh();
      const search = byId('order-search');
      if (search) search.focus();
      return;
    }
    const order = store.getOrder(button.getAttribute('data-id'));
    if (!order) {
      ui.toast('Pesanan tidak ditemukan. Daftar dimuat ulang.', 'error');
      admin.refresh();
      return;
    }
    const total = fmt.idr(store.orderTotal(order));
    let ok;
    try {
      if (action === 'pay') {
        openPay(order);
      } else if (action === 'edit') {
        openForm(order);
      } else if (action === 'edit-pay') {
        openPayDate(order);
      } else if (action === 'clear-pay') {
        ok = await ui.confirm({
          title: 'Hapus pencatatan pembayaran?',
          message:
            'Pesanan "' + order.customerName + '" (' + total + ', dibayar ' + fmt.date(order.paymentDate) +
            ') akan kembali berstatus "Belum Dibayar" dan pemasukan kas periode itu berkurang ' + total +
            '. Pesanan tetap ada: ini koreksi pembayaran, bukan pembatalan pesanan.',
          confirmLabel: 'Hapus pembayaran',
          danger: true
        });
        if (!ok) return;
        const cleared = store.clearPayment(order.id);
        ui.toast('Pembayaran pesanan "' + cleared.customerName + '" dihapus. Pesanan kembali "Belum Dibayar".');
      } else if (action === 'cancel') {
        ok = await ui.confirm({
          title: 'Batalkan pesanan?',
          message:
            'Pesanan "' + order.customerName + '" (' + total + ') berstatus "Dibatalkan".' +
            (order.status === STATUS.PAID
              ? ' Kas ' + total + ' yang tercatat pada ' + fmt.date(order.paymentDate) + ' tidak lagi dihitung sebagai pemasukan.'
              : ' Pesanan ini tidak lagi dihitung sebagai tagihan belum dibayar.'),
          confirmLabel: 'Batalkan pesanan',
          danger: true
        });
        if (!ok) return;
        store.cancelOrder(order.id);
        ui.toast('Pesanan "' + order.customerName + '" dibatalkan. Pembatalan tidak sama dengan koreksi pembayaran.');
      } else if (action === 'restore') {
        const restored = store.restoreOrder(order.id);
        ui.toast(
          'Pesanan "' + restored.customerName + '" diaktifkan kembali sebagai "' + restored.status + '"' +
          (restored.paymentDate ? ' (dibayar ' + fmt.date(restored.paymentDate) + ').' : '.')
        );
      } else if (action === 'delete') {
        ok = await ui.confirm({
          title: 'Hapus permanen pesanan?',
          message:
            'Pesanan "' + order.customerName + '" (' + total + ') beserta catatan pembayarannya dihapus dari laporan kas di browser ini. ' +
            'Untuk membatalkan pesanan tanpa menghapusnya, gunakan "Batalkan pesanan".',
          confirmLabel: 'Hapus permanen',
          danger: true
        });
        if (!ok) return;
        store.deleteOrder(order.id);
        ui.toast('Pesanan "' + order.customerName + '" dihapus.');
      }
    } catch (errors) {
      admin.handleError(errors, null);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Inisialisasi                                                         */
  /* ------------------------------------------------------------------ */

  function init() {
    [dlg, payDlg, payDateDlg].forEach(ui.initDialog);
    form.addEventListener('submit', submit);
    payForm.addEventListener('submit', submitPay);
    payDateForm.addEventListener('submit', submitPayDate);

    ui.on(linesEl, 'change', '[data-line="product"]', (event, select) => {
      const index = Number(select.closest('.line-row').getAttribute('data-index'));
      const product = select.value ? store.getProduct(select.value) : null;
      if (product) lines[index] = { productId: product.id, name: product.name, unitPrice: product.price, quantity: lines[index].quantity };
      else lines[index] = blankLine();
      updateTotals();
    });
    ui.on(linesEl, 'input', '[data-line="qty"]', (event, input) => {
      const index = Number(input.closest('.line-row').getAttribute('data-index'));
      const quantity = parseInt(input.value, 10);
      if (!Number.isNaN(quantity)) lines[index].quantity = quantity;
      updateTotals();
    });
    ui.on(linesEl, 'click', '[data-action="remove-line"]', (event, button) => {
      if (locked || lines.length <= 1) return;
      lines.splice(Number(button.getAttribute('data-index')), 1);
      renderLines();
      updateTotals();
    });
    byId('add-line').addEventListener('click', () => {
      if (locked || lines.length >= store.LIMITS.lines) return;
      lines.push(blankLine());
      renderLines();
      updateTotals();
      const select = linesEl.querySelector('.line-row:last-child select');
      if (select) select.focus();
    });

    admin.bindView('click', '[data-action="new"], #order-list [data-action]', onAction);
    admin.bindView('click', '#order-filter [data-filter]', (event, chip) => {
      if (admin.state.current !== SECTION) return;
      admin.state.orderFilter = chip.getAttribute('data-filter');
      fillList();
      const active = byId('order-filter').querySelector('[aria-pressed="true"]');
      if (active) active.focus();
    });
    admin.bindView(
      'input',
      '#order-search',
      ui.debounce((event, input) => {
        if (admin.state.current !== SECTION) return;
        admin.state.orderQuery = input.value;
        fillList();
      }, 120)
    );
  }

  admin.register(SECTION, { render: renderOrders, openForm });
  init();
})(window);
