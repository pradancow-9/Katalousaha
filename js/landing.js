/*!
 * Katalog Usaha — js/landing.js
 * Halaman publik: pratinjau hero, produk toko contoh, pembaruan dari dashboard,
 * animasi reveal saat scroll, dan paralaks ringan. Semua teks dari data
 * dilewatkan melalui escapeHtml sebelum dirender.
 */
(function (global) {
  'use strict';

  const KU = global.KU;
  const store = KU.store;
  const fmt = KU.fmt;
  const esc = KU.util.escapeHtml;
  const ui = KU.ui;

  const motionQuery = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduceMotion = () => Boolean(motionQuery && motionQuery.matches);

  function byId(id) {
    return document.getElementById(id);
  }

  function imageSrc(product) {
    return product.image || store.DEFAULT_IMAGE;
  }

  /* ---------- Hero: pratinjau katalog & dashboard ---------- */
  function renderHero() {
    const products = store.listProducts();
    const product = products.find((item) => item.available) || products[0];
    const img = byId('mock-product-img');
    const name = byId('mock-product-name');
    const price = byId('mock-product-price');
    const link = byId('mock-catalog');
    if (img && name && price && product) {
      img.src = imageSrc(product);
      img.alt = 'Ilustrasi ' + product.name;
      name.textContent = product.name;
      price.textContent = fmt.idr(product.price);
      link.setAttribute('aria-label', 'Lihat katalog toko contoh: ' + product.name + ', ' + fmt.idr(product.price));
    }
    const range = store.presetRange('month');
    const report = store.cashReport(range.from, range.to);
    const fields = [
      ['mock-in', report.received],
      ['mock-out', report.spent],
      ['mock-net', report.net]
    ];
    fields.forEach(([id, value]) => {
      const el = byId(id);
      if (el) el.textContent = fmt.signedIDR(value);
    });
  }

  /* ---------- Toko contoh ---------- */
  function renderShowcase() {
    const grid = byId('showcase-grid');
    const desc = byId('showcase-desc');
    if (!grid) return;
    const settings = store.getSettings();
    if (desc) {
      desc.textContent =
        settings.name +
        (settings.description ? ' — ' + KU.util.excerpt(settings.description, 110) : '') +
        '. Produk diambil dari data toko contoh di browser ini.';
    }
    const products = store.listProducts();
    const picks = products.filter((item) => item.available).slice(0, 4);
    const list = picks.length ? picks : products.slice(0, 4);
    grid.setAttribute('aria-busy', 'false');
    if (!list.length) {
      grid.innerHTML =
        '<div class="empty" style="grid-column:1/-1"><strong>Belum ada produk di toko contoh.</strong>' +
        'Tambahkan produk lewat dashboard pemilik.<a class="btn btn-outline btn-sm" href="admin.html#produk">Buka dashboard</a></div>';
      return;
    }
    grid.innerHTML = list
      .map(
        (product) =>
          '<article class="mini-product reveal' +
          (reduceMotion() ? ' is-in' : '') +
          '">' +
          '<img src="' +
          esc(imageSrc(product)) +
          '" alt="Ilustrasi ' +
          esc(product.name) +
          '" width="300" height="300" loading="lazy" decoding="async">' +
          '<div class="mini-product-body">' +
          '<p class="mini-product-cat">' +
          esc(product.category) +
          '</p>' +
          '<h3 class="mini-product-name">' +
          esc(product.name) +
          '</h3>' +
          '<p class="mini-product-price">' +
          fmt.idr(product.price) +
          (product.available ? '' : '<span class="badge badge-muted">Stok habis</span>') +
          '</p>' +
          '</div></article>'
      )
      .join('');
    observeReveals();
  }

  /* ---------- Pembaruan dari dashboard ---------- */
  function renderUpdates() {
    const list = byId('update-list');
    if (!list) return;
    const posts = store.listPublishedPosts().slice(0, 3);
    list.setAttribute('aria-busy', 'false');
    if (!posts.length) {
      list.innerHTML =
        '<div class="empty" style="grid-column:1/-1"><strong>Belum ada pembaruan yang diterbitkan.</strong>' +
        'Pemilik toko dapat menerbitkan postingan lewat dashboard.<a class="btn btn-outline btn-sm" href="admin.html#postingan">Kelola postingan</a></div>';
      return;
    }
    list.innerHTML = posts
      .map((post) => {
        const date = (post.publishedAt || '').slice(0, 10);
        return (
          '<button type="button" class="update-card reveal' +
          (reduceMotion() ? ' is-in' : '') +
          '" data-post="' +
          esc(post.id) +
          '" aria-haspopup="dialog">' +
          '<time datetime="' +
          esc(post.publishedAt || '') +
          '">' +
          esc(fmt.date(date)) +
          '</time>' +
          '<h3>' +
          esc(post.title) +
          '</h3>' +
          '<p>' +
          esc(KU.util.excerpt(post.body, 140)) +
          '</p>' +
          '<span class="more">Baca selengkapnya</span></button>'
        );
      })
      .join('');
    observeReveals();
  }

  function openPost(id) {
    const post = store.getPost(id);
    const dlg = byId('post-dialog');
    if (!post || !dlg) return;
    const date = (post.publishedAt || '').slice(0, 10);
    byId('post-dialog-title').textContent = post.title;
    byId('post-dialog-date').textContent = post.status === store.POST_STATUS.PUBLISHED ? 'Diterbitkan ' + fmt.date(date, 'long') : 'Draf';
    byId('post-dialog-body').textContent = post.body;
    ui.initDialog(dlg);
    ui.openDialog(dlg, '[data-close]');
  }

  /* ---------- Reveal saat scroll ---------- */
  let observer = null;
  function initObserver() {
    if (observer || !('IntersectionObserver' in global)) return;
    observer = new global.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
  }

  function observeReveals() {
    const nodes = document.querySelectorAll('.reveal:not(.is-in)');
    if (reduceMotion() || !observer) {
      nodes.forEach((node) => node.classList.add('is-in'));
      return;
    }
    nodes.forEach((node) => observer.observe(node));
  }

  /* ---------- Paralaks ringan untuk kartu hero ---------- */
  function initParallax() {
    const hero = document.querySelector('.hero');
    if (!hero || reduceMotion()) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const progress = Math.min(1, (global.scrollY || 0) / 560);
      hero.style.setProperty('--scroll', progress.toFixed(3));
    };
    global.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          global.requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    update();
  }

  function renderAll() {
    renderHero();
    renderShowcase();
    renderUpdates();
  }

  function init() {
    store.ensureSeed();
    byId('storage-notice').innerHTML = ui.storageNoticeHTML();
    const year = byId('year');
    if (year) year.textContent = String(new Date().getFullYear());
    ui.initNavToggle();
    initObserver();
    renderAll();
    ui.initDialog(byId('post-dialog'));
    ui.on(byId('update-list'), 'click', '[data-post]', (event, target) => {
      event.preventDefault();
      openPost(target.getAttribute('data-post'));
    });
    observeReveals();
    initParallax();
    store.onChange(renderAll);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
