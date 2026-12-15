/*!
 * Katalog Usaha — js/admin-posts.js
 * Mikroblog dashboard: tulis/ubah/hapus postingan dengan status Draf atau Terbitkan.
 * Hanya postingan berstatus "published" yang tampil di halaman utama (browser ini).
 */
(function (global) {
  'use strict';

  const KU = global.KU;
  const store = KU.store;
  const fmt = KU.fmt;
  const esc = KU.util.escapeHtml;
  const ui = KU.ui;
  const admin = KU.admin;

  const SECTION = 'postingan';
  const POST = store.POST_STATUS;
  const byId = (id) => document.getElementById(id);
  let editing = null;

  const form = byId('post-form');
  const dlg = byId('post-dialog');
  const field = (name) => form.elements.namedItem(name);

  function cardHTML(post) {
    const id = esc(post.id);
    const published = post.status === POST.PUBLISHED;
    return (
      '<article class="post-card' + (published ? '' : ' is-draft') + '" aria-labelledby="post-' + id + '">' +
      '<div class="post-head"><h2 id="post-' + id + '">' + esc(post.title) + '</h2>' +
      (published ? '<span class="badge badge-ok">Terbit</span>' : '<span class="badge badge-muted">Draf</span>') + '</div>' +
      '<p class="post-excerpt">' + esc(KU.util.excerpt(post.body, 180)) + '</p>' +
      '<p class="post-meta">' +
      (published ? 'Diterbitkan ' + fmt.dateTime(post.publishedAt) : 'Belum diterbitkan') + ' · diperbarui ' + fmt.dateTime(post.updatedAt) +
      '</p>' +
      '<div class="post-actions">' +
      '<button type="button" class="btn btn-sm" data-action="edit" data-id="' + id + '">' + ui.icon('pencil', 16) + 'Ubah</button>' +
      '<button type="button" class="btn btn-sm" data-action="toggle" data-id="' + id + '">' +
      (published ? 'Jadikan draf' : 'Terbitkan') + '</button>' +
      '<button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete" data-id="' + id + '">' + ui.icon('trash', 16) + 'Hapus</button>' +
      '</div></article>'
    );
  }

  function emptyHTML() {
    return (
      '<div class="empty"><span aria-hidden="true">' + ui.icon('pencil', 32) + '</span>' +
      '<strong>Belum ada postingan.</strong><span>Tulis kabar toko, misalnya jadwal pre-order atau menu baru.</span>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Postingan baru</button></div>'
    );
  }

  function fillList() {
    const posts = store.listPosts();
    byId('post-list').innerHTML = posts.length
      ? posts.map(cardHTML).join('')
      : emptyHTML();
    const published = store.listPublishedPosts().length;
    byId('post-meta').textContent = posts.length
      ? posts.length + ' postingan · ' + published + ' terbit di halaman utama (browser ini)'
      : 'Belum ada postingan.';
  }

  function renderPosts(container) {
    container.innerHTML =
      '<div class="section-head-admin">' +
      '<div><h1 tabindex="-1">Postingan</h1><p>Postingan yang diterbitkan tampil di bagian "Pembaruan Terbaru" halaman utama, di browser ini.</p></div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="new">' + ui.icon('plus', 16) + 'Postingan baru</button></div>' +
      '<p class="result-meta" id="post-meta" aria-live="polite"></p>' +
      '<div class="post-list" id="post-list"></div>';
    fillList();
  }

  /* ------------------------------------------------------------------ */
  /* Formulir                                                            */
  /* ------------------------------------------------------------------ */

  function openForm(post) {
    editing = post || null;
    ui.clearErrors(form);
    form.reset();
    byId('post-dialog-title').textContent = post ? 'Ubah postingan' : 'Postingan baru';
    byId('post-submit').textContent = post ? 'Simpan perubahan' : 'Simpan postingan';
    field('title').value = post ? post.title : '';
    field('body').value = post ? post.body : '';
    const status = post ? post.status : POST.DRAFT;
    const radios = form.querySelectorAll('input[name="status"]');
    radios.forEach((radio) => {
      radio.checked = radio.value === status;
    });
    ui.openDialog(dlg, '#post-title');
  }

  function submit(event) {
    event.preventDefault();
    ui.clearErrors(form);
    const status = form.querySelector('input[name="status"]:checked');
    let saved;
    try {
      saved = store.savePost({
        id: editing ? editing.id : undefined,
        title: field('title').value,
        body: field('body').value,
        status: status ? status.value : POST.DRAFT
      });
    } catch (errors) {
      admin.handleError(errors, form);
      return;
    }
    ui.closeDialog(dlg);
    ui.toast(
      saved.status === POST.PUBLISHED
        ? 'Postingan "' + saved.title + '" diterbitkan dan tampil di halaman utama (browser ini).'
        : 'Postingan "' + saved.title + '" disimpan sebagai draf.'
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
    const post = store.getPost(button.getAttribute('data-id'));
    if (!post) {
      ui.toast('Postingan tidak ditemukan. Daftar dimuat ulang.', 'error');
      admin.refresh();
      return;
    }
    if (action === 'edit') {
      openForm(post);
      return;
    }
    try {
      if (action === 'toggle') {
        const publish = post.status !== POST.PUBLISHED;
        store.setPostStatus(post.id, publish ? POST.PUBLISHED : POST.DRAFT);
        ui.toast(
          publish
            ? 'Postingan "' + post.title + '" diterbitkan dan tampil di halaman utama (browser ini).'
            : 'Postingan "' + post.title + '" dikembalikan menjadi draf dan tidak tampil di halaman utama.'
        );
      } else if (action === 'delete') {
        const ok = await ui.confirm({
          title: 'Hapus postingan?',
          message: 'Postingan "' + post.title + '" dihapus dari dashboard dan dari halaman utama (browser ini).',
          confirmLabel: 'Hapus postingan',
          danger: true
        });
        if (!ok) return;
        store.deletePost(post.id);
        ui.toast('Postingan "' + post.title + '" dihapus.');
      }
    } catch (errors) {
      admin.handleError(errors, null);
    }
  }

  function init() {
    ui.initDialog(dlg);
    form.addEventListener('submit', submit);
    admin.bindView('click', '[data-action="new"], #post-list [data-action]', onAction);
  }

  admin.register(SECTION, { render: renderPosts, openForm });
  init();
})(window);
