/*!
 * Katalog Usaha — js/admin-expenses.js
 * CRUD pengeluaran di dashboard: tanggal, kategori tetap, jumlah bulat rupiah,
 * catatan opsional. Laporan kas selalu dihitung ulang dari data ini.
 */
(function (global) {
  'use strict';

  const KU = global.KU;
  const store = KU.store;
  const fmt = KU.fmt;
  const esc = KU.util.escapeHtml;
  const ui = KU.ui;
  const admin = KU.admin;

  const SECTION = 'kas';
  const byId = (id) => document.getElementById(id);
  let editing = null;

  const form = byId('expense-form');
  const dlg = byId('expense-dialog');
  const field = (name) => form.elements.namedItem(name);

  /* ------------------------------------------------------------------ */
  /* Daftar                                                               */
  /* ------------------------------------------------------------------ */

  function matches(expense) {
    if (admin.state.expenseFilter !== 'semua' && expense.category !== admin.state.expenseFilter) return false;
    const query = admin.state.expenseQuery.trim().toLowerCase();
    if (!query) return true;
    return (expense.note + ' ' + expense.category).toLowerCase().indexOf(query) !== -1;
  }

  function rowHTML(expense) {
    const id = esc(expense.id);
    return (
      '<div class="expense-row"><span class="expense-dot" style="--dot:' + admin.categoryColor(expense.category) + '" aria-hidden="true"></span>' +
      '<div class="expense-text"><p class="expense-cat">' + esc(expense.category) + ' · ' + fmt.date(expense.date) + '</p>' +
      '<p class="expense-note">' + esc(expense.note || 'Tanpa catatan') + '</p></div>' +
      '<span class="expense-amount">' + fmt.idr(expense.amount) + '</span>' +
      '<div class="expense-actions">' +
      '<button type="button" class="btn btn-sm" data-action="edit" data-id="' + id + '">' + ui.icon('pencil', 16) + 'Ubah</button>' +
      '<button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete" data-id="' + id + '">' + ui.icon('trash', 16) + 'Hapus</button>' +
      '</div></div>'
    );
  }

  function emptyHTML(hasExpenses) {
    if (!hasExpenses) {
      return (
        '<div class="empty"><span aria-hidden="true">' + ui.icon('wallet', 32) + '</span>' +
        '<strong>Belum ada pengeluaran.</strong><span>Catat belanja bahan, kemasan, atau operasional untuk melihat arus kas.</span>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Catat pengeluaran</button></div>'
      );
    }
    return (
      '<div class="empty"><span aria-hidden="true">' + ui.icon('search', 32) + '</span>' +
      '<strong>Tidak ada pengeluaran yang cocok.</strong><span>Coba kata kunci atau kategori lain.</span>' +
      '<button type="button" class="btn btn-outline btn-sm" data-action="clear-filters">Hapus filter</button></div>'
    );
  }

  function fillList() {
    const all = store.listExpenses();
    const categories = store.EXPENSE_CATEGORIES;
    if (admin.state.expenseFilter !== 'semua' && categories.indexOf(admin.state.expenseFilter) === -1) admin.state.expenseFilter = 'semua';
    const list = all.filter(matches);
    byId('expense-category').innerHTML = ['semua']
      .concat(categories)
      .map(
        (category) =>
          '<option value="' + esc(category) + '"' + (category === admin.state.expenseFilter ? ' selected' : '') + '>' +
          (category === 'semua' ? 'Semua kategori' : esc(category)) + '</option>'
      )
      .join('');
    byId('expense-list').innerHTML = list.length ? list.map(rowHTML).join('') : emptyHTML(all.length > 0);
    const shown = list.reduce((sum, expense) => sum + expense.amount, 0);
    byId('expense-meta').textContent = all.length
      ? list.length + ' dari ' + all.length + ' pengeluaran · total ' + fmt.idr(shown)
      : 'Belum ada pengeluaran.';
  }

  function renderExpenses(container) {
    container.innerHTML =
      '<div class="section-head-admin">' +
      '<div><h1 tabindex="-1">Pengeluaran</h1><p>Uang keluar untuk bahan, kemasan, dan operasional. Rekap per periode ada di Ringkasan.</p></div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Catat pengeluaran</button></div>' +
      '<div class="toolbar"><div class="field">' +
      '<label class="sr-only" for="expense-category">Filter kategori</label><select class="input" id="expense-category"></select></div>' +
      '<div class="search-field">' + ui.icon('search', 20) + '<label class="sr-only" for="expense-search">Cari pengeluaran</label>' +
      '<input class="input" id="expense-search" type="search" placeholder="Cari catatan" autocomplete="off" value="' +
      esc(admin.state.expenseQuery) + '"></div>' +
      '<p class="result-meta" id="expense-meta" aria-live="polite"></p></div>' +
      '<div class="expense-list" id="expense-list"></div>';
    fillList();
  }

  /* ------------------------------------------------------------------ */
  /* Formulir                                                            */
  /* ------------------------------------------------------------------ */

  function fillCategorySelect() {
    field('category').innerHTML = '<option value="">— Pilih kategori —</option>' +
      store.EXPENSE_CATEGORIES.map((category) => '<option value="' + esc(category) + '">' + esc(category) + '</option>').join('');
  }

  function openForm(expense) {
    editing = expense || null;
    ui.clearErrors(form);
    form.reset();
    fillCategorySelect();
    byId('expense-dialog-title').textContent = expense ? 'Ubah pengeluaran' : 'Catat pengeluaran';
    byId('expense-submit').textContent = expense ? 'Simpan perubahan' : 'Simpan pengeluaran';
    const date = field('date');
    date.value = expense ? expense.date : store.todayISO();
    date.max = store.todayISO();
    field('category').value = expense ? expense.category : '';
    field('amount').value = expense ? String(expense.amount) : '';
    field('note').value = expense ? expense.note || '' : '';
    field('amount').dispatchEvent(new global.Event('input', { bubbles: true }));
    ui.openDialog(dlg, '#e-date');
  }

  function submit(event) {
    event.preventDefault();
    ui.clearErrors(form);
    let saved;
    try {
      saved = store.saveExpense({
        id: editing ? editing.id : undefined,
        date: field('date').value,
        category: field('category').value,
        amount: field('amount').value,
        note: field('note').value
      });
    } catch (errors) {
      admin.handleError(errors, form);
      return;
    }
    ui.closeDialog(dlg);
    ui.toast(
      (editing ? 'Pengeluaran diperbarui: ' : 'Pengeluaran dicatat: ') + fmt.idr(saved.amount) + ' untuk ' + saved.category + ' pada ' + fmt.date(saved.date) + '.'
    );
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
      admin.state.expenseFilter = 'semua';
      admin.state.expenseQuery = '';
      admin.refresh();
      const search = byId('expense-search');
      if (search) search.focus();
      return;
    }
    const expense = store.getExpense(button.getAttribute('data-id'));
    if (!expense) {
      ui.toast('Pengeluaran tidak ditemukan. Daftar dimuat ulang.', 'error');
      admin.refresh();
      return;
    }
    if (action === 'edit') {
      openForm(expense);
    } else if (action === 'delete') {
      const ok = await ui.confirm({
        title: 'Hapus pengeluaran?',
        message: 'Pengeluaran ' + fmt.idr(expense.amount) + ' untuk ' + expense.category + ' pada ' + fmt.date(expense.date) + ' dihapus. Laporan kas dihitung ulang.',
        confirmLabel: 'Hapus pengeluaran',
        danger: true
      });
      if (!ok) return;
      try {
        store.deleteExpense(expense.id);
        ui.toast('Pengeluaran ' + fmt.idr(expense.amount) + ' dihapus.');
      } catch (errors) {
        admin.handleError(errors, null);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Inisialisasi                                                         */
  /* ------------------------------------------------------------------ */

  function init() {
    ui.initDialog(dlg);
    form.addEventListener('submit', submit);
    ui.attachMoneyPreview(field('amount'));

    admin.bindView('click', '[data-action="new"], #expense-list [data-action]', onAction);
    admin.bindView('change', '#expense-category', (event, select) => {
      if (admin.state.current !== SECTION) return;
      admin.state.expenseFilter = select.value;
      fillList();
      const again = byId('expense-category');
      if (again) again.focus();
    });
    admin.bindView(
      'input',
      '#expense-search',
      ui.debounce((event, input) => {
        if (admin.state.current !== SECTION) return;
        admin.state.expenseQuery = input.value;
        fillList();
      }, 120)
    );
  }

  admin.register(SECTION, { render: renderExpenses, openForm });
  init();
})(window);
