/*!
 * Katalog Usaha — js/ui.js
 * Helper antarmuka bersama: toast, dialog konfirmasi, dialog formulir, pesan error
 * inline, pratinjau uang, dan menu navigasi seluler. JavaScript murni.
 */
(function (global) {
  'use strict';

  const KU = global.KU || (global.KU = {});
  const esc = KU.util.escapeHtml;

  /* ------------------------------------------------------------------ */
  /* Util                                                                */
  /* ------------------------------------------------------------------ */

  function debounce(fn, wait) {
    let timer = null;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(null, args), wait || 150);
    };
  }

  function on(root, type, selector, handler) {
    root.addEventListener(type, (event) => {
      const target = event.target.closest(selector);
      if (target && root.contains(target)) handler(event, target);
    });
  }

  function escapeSelector(value) {
    if (global.CSS && typeof CSS.escape === 'function') return CSS.escape(value);
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function announce(message) {
    let region = document.getElementById('live-region');
    if (!region) {
      region = document.createElement('div');
      region.id = 'live-region';
      region.className = 'sr-only';
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    region.textContent = '';
    setTimeout(() => {
      region.textContent = message;
    }, 30);
  }

  /* ------------------------------------------------------------------ */
  /* Toast                                                               */
  /* ------------------------------------------------------------------ */

  function toast(message, type) {
    let region = document.getElementById('toast-region');
    if (!region) {
      region = document.createElement('div');
      region.id = 'toast-region';
      region.className = 'toast-region';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast-' + type : '');
    el.innerHTML =
      '<span class="toast-dot" aria-hidden="true"></span><span class="toast-msg">' + esc(message) + '</span>';
    region.appendChild(el);
    while (region.children.length > 3) region.removeChild(region.firstElementChild);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 350);
    }, 4200);
  }

  /* ------------------------------------------------------------------ */
  /* Dialog                                                              */
  /* ------------------------------------------------------------------ */

  function supportsNativeDialog() {
    return (
      typeof global.HTMLDialogElement !== 'undefined' &&
      typeof global.HTMLDialogElement.prototype.showModal === 'function'
    );
  }

  function syncBodyLock() {
    document.body.classList.toggle('has-dialog', Boolean(document.querySelector('dialog[open]')));
  }

  function openDialog(dlg, focusSelector) {
    if (!dlg || dlg.open) return;
    if (supportsNativeDialog()) {
      try {
        dlg.showModal();
      } catch (err) {
        dlg.setAttribute('open', '');
      }
    } else {
      dlg.setAttribute('open', '');
    }
    syncBodyLock();
    const target =
      (focusSelector && dlg.querySelector(focusSelector)) ||
      dlg.querySelector('[data-autofocus]') ||
      dlg.querySelector('input:not([type=hidden]):not([disabled]), select, textarea, button');
    if (!target) return;
    target.focus();
    const activeAfterFocus = document.activeElement;
    // Beberapa browser menunda fokus sampai frame berikutnya, jadi ulangi sebentar lagi.
    // Jika fokus sudah dipindahkan ke elemen lain (mis. pengguna menyentuh kolom lain),
    // jangan dicuri kembali, sebab teks berikutnya akan masuk ke kolom yang salah.
    setTimeout(() => {
      if (!dlg.open || !target.isConnected) return;
      if (document.activeElement !== activeAfterFocus) return;
      target.focus();
    }, 10);
  }

  function closeDialog(dlg) {
    if (!dlg || !dlg.open) return;
    let closed = false;
    if (supportsNativeDialog()) {
      try {
        dlg.close();
        closed = true;
      } catch (err) {
        /* fallthrough */
      }
    }
    if (!closed) {
      dlg.removeAttribute('open');
      dlg.dispatchEvent(new global.Event('close'));
    }
    syncBodyLock();
  }

  function initDialog(dlg) {
    if (!dlg || dlg.dataset.dialogReady) return;
    dlg.dataset.dialogReady = '1';
    // Tombol dengan data-close menutup dialog tanpa menyimpan.
    on(dlg, 'click', '[data-close]', () => closeDialog(dlg));
    // Klik latar belakang menutup dialog non-formulir (konfirmasi, pratinjau).
    dlg.addEventListener('click', (event) => {
      if (event.target === dlg && !dlg.hasAttribute('data-static')) closeDialog(dlg);
    });
    if (!supportsNativeDialog()) {
      dlg.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeDialog(dlg);
        }
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Konfirmasi (mengembalikan Promise<boolean>)                         */
  /* ------------------------------------------------------------------ */

  function getConfirmDialog() {
    let dlg = document.getElementById('confirm-dialog');
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'confirm-dialog';
    dlg.className = 'dialog dialog-sm';
    dlg.setAttribute('aria-labelledby', 'confirm-title');
    dlg.setAttribute('aria-describedby', 'confirm-desc');
    dlg.innerHTML =
      '<div class="dialog-inner">' +
      '<h2 class="dialog-title" id="confirm-title">Konfirmasi</h2>' +
      '<p class="dialog-text" id="confirm-desc"></p>' +
      '<div class="dialog-actions">' +
      '<button type="button" class="btn" id="confirm-cancel" data-close>Batal</button>' +
      '<button type="button" class="btn btn-primary" id="confirm-ok">Ya, lanjutkan</button>' +
      '</div></div>';
    document.body.appendChild(dlg);
    return dlg;
  }

  function confirm(options) {
    const opts = typeof options === 'string' ? { message: options } : options || {};
    return new Promise((resolve) => {
      const dlg = getConfirmDialog();
      initDialog(dlg);
      dlg.querySelector('#confirm-title').textContent = opts.title || 'Konfirmasi';
      const desc = dlg.querySelector('#confirm-desc');
      desc.textContent = opts.message || '';
      desc.hidden = !opts.message;
      const ok = dlg.querySelector('#confirm-ok');
      ok.textContent = opts.confirmLabel || 'Ya, lanjutkan';
      ok.className = 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary');
      const cancel = dlg.querySelector('#confirm-cancel');
      cancel.textContent = opts.cancelLabel || 'Batal';
      let settled = false;
      const onOk = () => finish(true);
      const onClose = () => finish(false);
      const finish = (value) => {
        if (settled) return;
        settled = true;
        ok.removeEventListener('click', onOk);
        dlg.removeEventListener('close', onClose);
        resolve(value);
      };
      ok.addEventListener('click', () => {
        finish(true);
        closeDialog(dlg);
      });
      dlg.addEventListener('close', onClose);
      // Untuk aksi destruktif fokus awal di "Batal", bukan di tombol berbahaya.
      openDialog(dlg, opts.danger ? '#confirm-cancel' : '#confirm-ok');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Error inline pada formulir                                          */
  /* ------------------------------------------------------------------ */

  function errorElement(form, key) {
    return form.querySelector('[data-error-for="' + escapeSelector(key) + '"]');
  }

  function clearErrors(form) {
    form.querySelectorAll('.field-error').forEach((el) => {
      el.hidden = true;
      el.textContent = '';
    });
    form.querySelectorAll('[aria-invalid="true"]').forEach((field) => {
      field.removeAttribute('aria-invalid');
      field.classList.remove('is-invalid');
    });
    const summary = form.querySelector('.form-error');
    if (summary) {
      summary.hidden = true;
      summary.textContent = '';
    }
  }

  function showErrors(form, errors) {
    clearErrors(form);
    const keys = Object.keys(errors || {});
    let firstField = null;
    let generic = [];
    keys.forEach((key) => {
      const message = typeof errors[key] === 'string' ? errors[key] : 'Nilai tidak valid.';
      const named = form.elements && form.elements.namedItem ? form.elements.namedItem(key) : null;
      const field = named && typeof named.setAttribute === 'function' ? named : form.querySelector('[name="' + escapeSelector(key) + '"]');
      const holder = errorElement(form, key);
      if (field && holder) {
        holder.textContent = message;
        holder.hidden = false;
        holder.id = holder.id || 'err-' + Math.random().toString(36).slice(2, 8);
        field.setAttribute('aria-invalid', 'true');
        field.classList.add('is-invalid');
        const describedBy = (field.getAttribute('aria-describedby') || '')
          .split(/\s+/)
          .filter((id) => id && id !== holder.id);
        describedBy.push(holder.id);
        field.setAttribute('aria-describedby', describedBy.join(' '));
        firstField = firstField || field;
      } else {
        generic.push(message);
      }
    });
    const summary = form.querySelector('.form-error');
    if (summary && generic.length) {
      summary.textContent = generic.join(' ');
      summary.hidden = false;
      firstField = firstField || summary;
    }
    if (firstField) firstField.focus();
    return keys.length === 0;
  }

  // Menampilkan error untuk baris pesanan: key berbentuk "items.0.quantity"
  function lineErrorHolder(key) {
    return '<p class="field-error" data-error-for="' + esc(key) + '" hidden></p>';
  }

  /* ------------------------------------------------------------------ */
  /* Pratinjau uang (input teks -> rupiah)                               */
  /* ------------------------------------------------------------------ */

  function attachMoneyPreview(input) {
    if (!input || input.dataset.moneyReady) return;
    input.dataset.moneyReady = '1';
    const preview = input
      .closest('.field')
      .querySelector('[data-money-preview]');
    const update = () => {
      if (!preview) return;
      const raw = input.value.trim();
      if (!raw) {
        preview.textContent = '';
        preview.classList.remove('is-invalid');
        return;
      }
      const parsed = KU.util.parseAmount(raw);
      preview.textContent = parsed === null ? 'Belum berupa angka bulat yang valid' : KU.fmt.idr(parsed);
      preview.classList.toggle('is-invalid', parsed === null);
    };
    input.addEventListener('input', update);
    update();
  }

  /* ------------------------------------------------------------------ */
  /* Badge status                                                        */
  /* ------------------------------------------------------------------ */

  function badgeClass(status) {
    const S = KU.store.ORDER_STATUS;
    if (status === S.PAID || status === KU.store.POST_STATUS.PUBLISHED) return 'badge-ok';
    if (status === S.CANCELED) return 'badge-muted';
    return 'badge-warn';
  }

  function badge(status) {
    return '<span class="badge ' + badgeClass(status) + '">' + esc(status) + '</span>';
  }

  /* ------------------------------------------------------------------ */
  /* Spanduk penyimpanan & navigasi seluler                             */
  /* ------------------------------------------------------------------ */

  function storageNoticeHTML() {
    if (KU.store.isPersistent() && !KU.store.hadWriteFailure()) return '';
    return (
      '<div class="banner banner-warn" role="alert">' +
      '<strong>Penyimpanan browser tidak tersedia atau penuh.</strong> ' +
      'Perubahan hanya bertahan selama halaman ini terbuka dan tidak terlihat di tab atau perangkat lain. ' +
      'Izinkan situs ini menyimpan data di pengaturan browser, lalu muat ulang.</div>'
    );
  }

  function initNavToggle() {
    const header = document.querySelector('[data-site-header]');
    if (!header || header.dataset.navReady) return;
    header.dataset.navReady = '1';
    const toggle = header.querySelector('.nav-toggle');
    const nav = header.querySelector('.site-nav');
    if (!toggle || !nav) return;
    const setOpen = (open) => {
      header.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      nav.setAttribute('aria-hidden', String(!open));
    };
    toggle.addEventListener('click', () => setOpen(!header.classList.contains('nav-open')));
    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });
    document.addEventListener('click', (event) => {
      if (header.classList.contains('nav-open') && !header.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && header.classList.contains('nav-open')) {
        setOpen(false);
        toggle.focus();
      }
    });
    global.addEventListener('resize', () => {
      if (window.innerWidth > 860) setOpen(false);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Ikon (SVG inline, stroke currentColor)                             */
  /* ------------------------------------------------------------------ */

  const ICONS = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.5 11h11L21 7H6"/>',
    box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M3 10h18M16 15h2"/>',
    pencil: '<path d="M4 20h4l11-11-4-4L4 16z"/><path d="M13 7l4 4"/>',
    gear: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.5-4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    whatsapp:
      '<path d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5z"/><path d="M9 8.5c-.3 1.6.4 3.4 1.8 4.9s3.3 2.2 4.7 2.1c.6-1 .3-1.7-.5-2.1-.8-.4-1.4-.3-1.8.2-.6-.2-1.5-1-1.9-1.9.5-.4.6-1 .2-1.8-.4-.8-1.1-1.1-2.5-1.4z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    logout: '<path d="M10 4H5v16h5M14 12h7M18 8l4 4-4 4"/>',
    inbox: '<path d="M3.5 13h5l1.5 3h4l1.5-3h5"/><rect x="3.5" y="5" width="17" height="14" rx="2.5"/>',
    minus: '<path d="M5 12h14"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
    trash: '<path d="M4 7h16M9.5 11v6M14.5 11v6"/><path d="M6.5 7l.8 13h9.4l.8-13"/><path d="M9.5 7V4h5v3"/>'
  };

  function icon(name, size) {
    const body = ICONS[name] || ICONS.box;
    return (
      '<svg class="icon" width="' +
      (size || 20) +
      '" height="' +
      (size || 20) +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body +
      '</svg>'
    );
  }

  KU.ui = {
    debounce,
    on,
    announce,
    toast,
    initDialog,
    openDialog,
    closeDialog,
    confirm,
    clearErrors,
    showErrors,
    lineErrorHolder,
    attachMoneyPreview,
    badge,
    badgeClass,
    storageNoticeHTML,
    initNavToggle,
    icon
  };
})(window);
