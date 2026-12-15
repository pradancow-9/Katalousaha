/*!
 * Katalog Usaha — js/admin.js
 * Kerangka dashboard pemilik: login demo, navigasi, Ringkasan (KPI + filter tanggal +
 * rincian pengeluaran per kategori), dan Pengaturan toko. Modul lain
 * (admin-products.js, admin-orders.js, admin-expenses.js, admin-posts.js)
 * mendaftarkan bagiannya ke KU.admin.
 */
(function (global) {
  'use strict';

  const KU = global.KU;
  const store = KU.store;
  const fmt = KU.fmt;
  const esc = KU.util.escapeHtml;
  const ui = KU.ui;

  const SECTIONS = [
    { id: 'ringkasan', label: 'Ringkasan', icon: 'home', title: 'Ringkasan' },
    { id: 'pesanan', label: 'Pesanan', icon: 'cart', title: 'Pesanan' },
    { id: 'produk', label: 'Produk', icon: 'box', title: 'Produk' },
    { id: 'kas', label: 'Kas', icon: 'wallet', title: 'Pengeluaran' },
    { id: 'postingan', label: 'Postingan', icon: 'pencil', title: 'Postingan' },
    { id: 'pengaturan', label: 'Atur', icon: 'gear', title: 'Pengaturan' }
  ];
  const PRESET_LABELS = { today: 'Hari ini', week: 'Minggu ini', month: 'Bulan ini', custom: 'Kustom' };

  const registry = Object.create(null);
  const bound = new Set();
  let hadSession = null;
  const state = {
    current: 'ringkasan',
    range: store.presetRange('today'),
    orderFilter: 'semua',
    orderQuery: '',
    productQuery: '',
    expenseFilter: 'semua',
    expenseQuery: ''
  };

  const byId = (id) => document.getElementById(id);
  const CAT_COLORS = {
    'Bahan Baku': '#D87355',
    Kemasan: '#8B865C',
    'Gas & Listrik': '#1B2A4D',
    Transport: '#B59F80',
    Lainnya: '#5E6A84'
  };

  const admin = KU.admin || (KU.admin = {});
  Object.assign(admin, {
    state,
    sections: SECTIONS,
    register(id, section) {
      registry[id] = section;
    },
    refresh() {
      if (!store.getSession()) return;
      // Pertahankan fokus pada isian di dalam #view (mis. kolom pencarian) saat
      // bagian dimuat ulang karena perubahan data.
      const active = document.activeElement;
      const textLike = active && (active.tagName === 'TEXTAREA' || /^(text|search|url|tel|password)$/.test(active.type));
      const keep =
        active && active.id && byId('view').contains(active) && textLike
          ? { id: active.id, start: active.selectionStart, end: active.selectionEnd }
          : null;
      renderCurrent(false);
      if (keep) {
        const again = byId(keep.id);
        if (again) {
          again.focus();
          try {
            again.setSelectionRange(keep.start, keep.end);
          } catch (err) {
            /* isian tanpa seleksi teks */
          }
        }
      }
    },
    // Pendengar terdelegasi sekali untuk #view (isi #view dibuat ulang setiap render).
    bindView(type, selector, handler) {
      const key = type + '|' + selector;
      if (bound.has(key)) return;
      bound.add(key);
      ui.on(byId('view'), type, selector, handler);
    },
    // Kesalahan validasi ({field: pesan}) tampil inline; kesalahan lain lewat toast.
    handleError(errors, form) {
      if (errors instanceof Error) {
        ui.toast(errors.message || 'Gagal menyimpan. Coba lagi.', 'error');
        return;
      }
      if (form) ui.showErrors(form, errors);
      else ui.toast('Perubahan tidak valid. Periksa isian lalu coba lagi.', 'error');
    },
    categoryColor(category) {
      return CAT_COLORS[category] || '#8B865C';
    },
    openOrderForm(order) {
      if (registry.pesanan) registry.pesanan.openForm(order || null);
    },
    openExpenseForm(expense) {
      if (registry.kas) registry.kas.openForm(expense || null);
    },
    openProductForm(product) {
      if (registry.produk) registry.produk.openForm(product || null);
    },
    openPostForm(post) {
      if (registry.postingan) registry.postingan.openForm(post || null);
    },
    isDemo() {
      return Boolean(store.getSession());
    }
  });

  /* ------------------------------------------------------------------ */
  /* Login demo & keluar                                                  */
  /* ------------------------------------------------------------------ */

  function syncAuth(announceWelcome) {
    const session = store.getSession();
    hadSession = Boolean(session);
    byId('login-view').hidden = Boolean(session);
    byId('app-view').hidden = !session;
    if (session) {
      byId('admin-user').textContent = session.name;
      if (announceWelcome) ui.toast('Selamat datang, ' + session.name + '. Anda masuk ke mode demo.');
      route(false);
    } else {
      byId('view').innerHTML = '';
    }
  }

  function initAuth() {
    const form = byId('login-form');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      ui.clearErrors(form);
      const input = form.elements.namedItem('name');
      try {
        store.login(input.value);
      } catch (errors) {
        ui.showErrors(form, errors);
        return;
      }
      input.value = '';
      syncAuth(true);
      const heading = byId('view').querySelector('h1');
      if (heading) heading.focus();
    });
    byId('logout-btn').addEventListener('click', () => {
      store.logout();
      ui.toast('Anda telah keluar dari demo. Data tetap tersimpan di browser ini.');
      byId('login-name').focus();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Navigasi                                                             */
  /* ------------------------------------------------------------------ */

  function renderNav() {
    byId('admin-nav').innerHTML = SECTIONS.map(
      (section) =>
        '<a href="#' + section.id + '" data-nav="' + section.id + '"' +
        (section.id === state.current ? ' aria-current="page"' : '') + '>' +
        ui.icon(section.icon) + '<span>' + section.label + '</span></a>'
    ).join('');
  }

  function renderCurrent(focusHeading) {
    const section = registry[state.current];
    const view = byId('view');
    if (!section) {
      view.innerHTML = '<p class="empty">Memuat…</p>';
      return;
    }
    view.innerHTML = '';
    section.render(view);
    if (focusHeading) {
      const heading = view.querySelector('h1');
      if (heading) heading.focus();
    }
  }

  function route(fromHashChange) {
    const id = (global.location.hash || '#ringkasan').replace('#', '');
    state.current = SECTIONS.some((section) => section.id === id) ? id : 'ringkasan';
    const section = SECTIONS.find((item) => item.id === state.current);
    document.title = section.title + ' — Dashboard Pemilik (Demo) — Katalog Usaha';
    renderNav();
    renderCurrent(fromHashChange);
  }

  /* ------------------------------------------------------------------ */
  /* Lembar aksi cepat (tombol +)                                        */
  /* ------------------------------------------------------------------ */

  function initSheet() {
    const items = [
      { icon: 'cart', label: 'Catat pesanan', hint: 'Pesanan pelanggan yang sudah dikonfirmasi', run: () => admin.openOrderForm() },
      { icon: 'wallet', label: 'Catat pengeluaran', hint: 'Belanja bahan, kemasan, transport', run: () => admin.openExpenseForm() },
      { icon: 'box', label: 'Tambah produk', hint: 'Produk baru untuk katalog', run: () => admin.openProductForm() },
      { icon: 'pencil', label: 'Tulis postingan', hint: 'Kabar toko untuk halaman utama', run: () => admin.openPostForm() }
    ];
    const list = byId('sheet-list');
    const sheet = byId('sheet-dialog');
    list.innerHTML = items
      .map(
        (item, index) =>
          '<button type="button" data-sheet="' + index + '">' + ui.icon(item.icon) +
          '<span>' + item.label + '<small>' + item.hint + '</small></span></button>'
      )
      .join('');
    byId('fab').addEventListener('click', () => ui.openDialog(sheet));
    list.addEventListener('click', (event) => {
      const button = event.target.closest('[data-sheet]');
      if (!button) return;
      const item = items[Number(button.getAttribute('data-sheet'))];
      ui.closeDialog(sheet);
      if (item) setTimeout(item.run, 60);
    });
    ui.initDialog(sheet);
  }

  /* ------------------------------------------------------------------ */
  /* Ringkasan                                                            */
  /* ------------------------------------------------------------------ */

  function kpiHTML(className, label, valueHTML, sub) {
    return (
      '<article class="kpi ' + className + '"><h2 class="kpi-label">' + label + '</h2>' +
      '<p class="kpi-value">' + valueHTML + '</p><p class="kpi-sub">' + sub + '</p></article>'
    );
  }

  function renderOverview(container) {
    const settings = store.getSettings();
    const range = state.range;
    const report = store.cashReport(range.from, range.to);
    const today = store.todayISO();
    const presets = ['today', 'week', 'month', 'custom'];

    container.innerHTML =
      '<div class="section-head-admin">' +
      '<div><h1 tabindex="-1">Ringkasan</h1><p>' + esc(settings.name) + ' · mode demo</p></div>' +
      '<div class="cluster"><button type="button" class="btn btn-primary btn-sm" data-action="new-order">' + ui.icon('plus', 16) + 'Pesanan</button>' +
      '<button type="button" class="btn btn-sm" data-action="new-expense">' + ui.icon('plus', 16) + 'Pengeluaran</button></div></div>' +

      '<form class="range-filter" id="range-form" novalidate>' +
      '<div class="segmented" role="group" aria-label="Rentang tanggal laporan">' +
      presets.map((preset) =>
        '<button type="button" data-preset="' + preset + '" aria-pressed="' + (range.preset === preset) + '">' + PRESET_LABELS[preset] + '</button>'
      ).join('') +
      '</div>' +
      '<div class="range-custom"' + (range.preset === 'custom' ? '' : ' hidden') + '>' +
      '<div class="field"><label for="range-from">Dari tanggal</label><input type="date" id="range-from" name="from" value="' + range.from + '" max="' + today + '"></div>' +
      '<div class="field"><label for="range-to">Sampai tanggal</label><input type="date" id="range-to" name="to" value="' + range.to + '" max="' + today + '"><p class="field-error" data-error-for="to" hidden></p></div>' +
      '<button type="submit" class="btn btn-secondary">Terapkan</button>' +
      '</div>' +
      '<p class="range-label" id="range-label" aria-live="polite">' + PRESET_LABELS[range.preset] + ' · ' + fmt.range(range.from, range.to) + '</p>' +
      '</form>' +

      '<div class="kpi-grid">' +
      kpiHTML('kpi-in', 'Pemasukan', fmt.idr(report.received), report.paidCount + ' pesanan lunas, dibayar di rentang ini') +
      kpiHTML('kpi-out', 'Pengeluaran', fmt.idr(report.spent), report.expenseCount + ' catatan pengeluaran') +
      kpiHTML('kpi-net', 'Selisih Kas', '<span class="' + (report.net < 0 ? 'is-negative' : '') + '">' + fmt.signedIDR(report.net) + '</span>', 'Arus kas: pemasukan − pengeluaran') +
      kpiHTML('kpi-warn', 'Pesanan Belum Dibayar', String(report.unpaidCount), fmt.idr(report.unpaidAmount) + ' belum diterima, dari pesanan di rentang ini') +
      '</div>' +

      '<div class="two-col" style="margin-top:16px">' +
      '<section class="panel" aria-labelledby="h-cat"><h2 id="h-cat">Pengeluaran per kategori</h2>' + categoryListHTML(report) + '</section>' +
      '<section class="panel" aria-labelledby="h-recent"><h2 id="h-recent">Transaksi terbaru</h2>' + recentListHTML(report) + '</section>' +
      '</div>' +
      '<p class="hint" style="margin-top:14px">Pemasukan dihitung dari pesanan lunas berdasarkan tanggal pembayaran; pengeluaran dari tanggal pengeluaran. Selisih kas menunjukkan arus kas, bukan laba. Perhitungan laba berada di luar cakupan demo ini.</p>';

    const form = byId('range-form');
    ui.on(form, 'click', '[data-preset]', (event, button) => applyPreset(button.getAttribute('data-preset')));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      ui.clearErrors(form);
      const from = form.elements.namedItem('from').value;
      const to = form.elements.namedItem('to').value;
      let error = '';
      if (!store.isValidISODate(from) || !store.isValidISODate(to)) error = 'Isi kedua tanggal dengan format yang valid.';
      else if (from > to) error = 'Tanggal mulai harus sebelum atau sama dengan tanggal akhir.';
      else if (to > today) error = 'Tanggal akhir tidak boleh di masa depan.';
      if (error) {
        ui.showErrors(form, { to: error });
        return;
      }
      state.range = { preset: 'custom', from, to };
      renderCurrent(false);
      const toInput = byId('range-to');
      if (toInput) toInput.focus();
    });
    admin.bindView('click', '[data-action="new-order"]', () => {
      if (state.current === 'ringkasan') admin.openOrderForm();
    });
    admin.bindView('click', '[data-action="new-expense"]', () => {
      if (state.current === 'ringkasan') admin.openExpenseForm();
    });
  }

  function applyPreset(preset) {
    state.range = preset === 'custom'
      ? { preset: 'custom', from: state.range.from, to: state.range.to }
      : store.presetRange(preset);
    renderCurrent(false);
    const button = byId('range-form').querySelector('[data-preset="' + preset + '"]');
    if (button) button.focus();
  }

  function categoryListHTML(report) {
    if (!report.expensesByCategory.length) {
      return '<p class="empty"><strong>Belum ada pengeluaran di rentang ini.</strong>Catat belanja bahan, kemasan, atau operasional untuk melihat rinciannya.</p>';
    }
    return (
      '<ul class="cat-list">' +
      report.expensesByCategory.map((row) =>
        '<li class="cat-row"><span>' + esc(row.category) + '</span><span class="cat-amount">' + fmt.idr(row.amount) + ' · ' + row.share + '%</span>' +
        '<div class="cat-bar"><span style="--pct:' + row.share + '%;--bar-color:' + (CAT_COLORS[row.category] || '#8B865C') + '"></span></div></li>'
      ).join('') +
      '</ul><div class="cat-total"><span>Total pengeluaran</span><span>' + fmt.idr(report.spent) + '</span></div>'
    );
  }

  function recentListHTML(report) {
    if (!report.recent.length) {
      return '<p class="empty"><strong>Belum ada transaksi di rentang ini.</strong>Tandai pesanan lunas atau catat pengeluaran.</p>';
    }
    return (
      '<ul class="tx-list">' +
      report.recent.map((tx) =>
        '<li class="tx' + (tx.kind === 'out' ? ' tx-out' : '') + '"><span class="tx-icon">' + ui.icon(tx.kind === 'in' ? 'arrow' : 'wallet', 18) + '</span>' +
        '<div class="tx-text"><div class="tx-label">' + esc(tx.label) + '</div><div class="tx-detail">' + esc(tx.detail) + ' · ' + fmt.date(tx.date) + '</div></div>' +
        '<span class="tx-amount">' + (tx.kind === 'in' ? '+ ' : '− ') + fmt.idr(tx.amount) + '</span></li>'
      ).join('') +
      '</ul>'
    );
  }

  admin.register('ringkasan', { render: renderOverview });

  /* ------------------------------------------------------------------ */
  /* Pengaturan                                                           */
  /* ------------------------------------------------------------------ */

  function waStatusHTML(settings) {
    if (store.isValidWhatsApp(settings.whatsapp)) {
      const digits = store.normalizeWhatsApp(settings.whatsapp);
      return '<span class="badge badge-ok">Nomor tersimpan</span> +' + digits.slice(0, 2) + ' ' + digits.slice(2).replace(/(\d{4})(?=\d)/g, '$1-') + ' — tombol WhatsApp di katalog membuka wa.me.';
    }
    return '<span class="badge badge-warn">Belum diatur</span> Tombol WhatsApp di katalog menampilkan pratinjau pesan demo.';
  }

  function renderSettings(container) {
    const settings = store.getSettings();
    container.innerHTML =
      '<div class="section-head-admin"><div><h1 tabindex="-1">Pengaturan</h1><p>Nama, deskripsi, dan nomor WhatsApp toko.</p></div></div>' +
      '<div class="two-col">' +
      '<form id="settings-form" class="panel" novalidate>' +
      '<h2>Profil toko</h2><div class="form-grid">' +
      '<div class="field"><label for="s-name">Nama toko</label><input class="input" id="s-name" name="name" maxlength="60" required><p class="field-error" data-error-for="name" hidden></p></div>' +
      '<div class="field"><label for="s-desc">Deskripsi toko</label><textarea id="s-desc" name="description" maxlength="300" rows="3"></textarea><p class="hint">Tampil di katalog pelanggan. Maksimal 300 karakter.</p></div>' +
      '<div class="field"><label for="s-wa">Nomor WhatsApp toko <span class="opt">(opsional)</span></label><input class="input" id="s-wa" name="whatsapp" type="tel" inputmode="tel" autocomplete="off" placeholder="mis. 081234567890">' +
      '<p class="hint">Kosongkan untuk tetap memakai pratinjau pesan demo. Nomor hanya dipakai untuk tautan wa.me; tidak dikirim ke mana pun.</p><p class="field-error" data-error-for="whatsapp" hidden></p></div>' +
      '<p class="hint" id="wa-status">' + waStatusHTML(settings) + '</p>' +
      '</div><div class="form-actions"><button type="submit" class="btn btn-primary">Simpan pengaturan</button></div>' +
      '</form>' +
      '<section class="panel" aria-labelledby="h-demo-notes"><h2 id="h-demo-notes">Cara kerja demo ini</h2><ul class="notes-list">' +
      '<li>Semua data disimpan di <strong>localStorage browser ini</strong>. Tidak ada server dan tidak ada data yang dikirim ke mana pun.</li>' +
      '<li>Perubahan dari dashboard <strong>langsung tampil di katalog</strong> pada browser dan origin yang sama (buka tab lain).</li>' +
      '<li>Perubahan <strong>tidak dipublikasikan</strong> ke perangkat lain dan <strong>tidak dibagikan</strong> ke pelanggan. Setiap perangkat melihat data miliknya sendiri.</li>' +
      '<li>Layanan nyata untuk banyak usaha memerlukan <strong>backend, autentikasi yang aman, dan penyimpanan data bersama</strong>.</li>' +
      '</ul><a class="btn btn-outline" href="catalog.html" target="_blank" rel="noopener">Buka katalog di tab baru</a></section>' +
      '</div>' +
      '<section class="panel danger-zone" style="margin-top:16px" aria-labelledby="h-reset"><h2 id="h-reset">Reset data contoh</h2>' +
      '<p class="small muted">Mengembalikan produk, pengaturan, pesanan, pengeluaran, dan postingan ke kondisi awal demo. Semua perubahan di browser ini akan hilang.</p>' +
      '<div class="form-actions" style="justify-content:flex-start"><button type="button" class="btn btn-danger-ghost" data-action="reset-data">Reset data contoh</button></div></section>';

    const form = byId('settings-form');
    form.elements.namedItem('name').value = settings.name;
    form.elements.namedItem('description').value = settings.description || '';
    form.elements.namedItem('whatsapp').value = settings.whatsapp || '';
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      ui.clearErrors(form);
      try {
        store.saveSettings({
          name: form.elements.namedItem('name').value,
          description: form.elements.namedItem('description').value,
          whatsapp: form.elements.namedItem('whatsapp').value
        });
      } catch (errors) {
        ui.showErrors(form, errors);
        return;
      }
      ui.toast('Pengaturan toko disimpan.');
      renderCurrent(false);
    });
    admin.bindView('click', '[data-action="reset-data"]', async () => {
      if (state.current !== 'pengaturan') return;
      const ok = await ui.confirm({
        title: 'Reset data contoh?',
        message: 'Produk, pesanan, pengeluaran, postingan, dan pengaturan akan kembali ke kondisi awal demo. Perubahan di browser ini hilang.',
        confirmLabel: 'Ya, reset',
        danger: true
      });
      if (!ok) return;
      store.resetDemoData();
      ui.toast('Data contoh dikembalikan ke kondisi awal.');
    });
  }

  admin.register('pengaturan', { render: renderSettings });

  /* ------------------------------------------------------------------ */
  /* Inisialisasi                                                         */
  /* ------------------------------------------------------------------ */

  function init() {
    store.ensureSeed();
    byId('storage-notice').innerHTML = ui.storageNoticeHTML();
    initAuth();
    initSheet();
    global.addEventListener('hashchange', () => route(true));
    store.onChange((type, detail) => {
      byId('storage-notice').innerHTML = ui.storageNoticeHTML();
      const hasSession = Boolean(store.getSession());
      if (hasSession !== hadSession) {
        syncAuth(false);
        return;
      }
      if (!hasSession || (detail && detail.key === 'session')) return;
      admin.refresh();
    });
    syncAuth(false);
  }

  // Jalankan setelah semua modul bagian (defer) mendaftarkan dirinya.
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);
})(window);
