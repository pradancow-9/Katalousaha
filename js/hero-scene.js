/*!
 * Katalog Usaha — js/hero-scene.js
 * Hiasan hero dengan Three.js. Three.js dimuat dari CDN lewat satu import dinamis
 * (satu tag script), lalu memakai WebGPU bila didukung, jatuh ke WebGL2, dan
 * akhirnya ke gambar statis bila keduanya tidak tersedia atau CDN gagal.
 * Situs tetap berfungsi tanpa file ini.
 *
 * - prefers-reduced-motion: gambar statis dipakai dan Three.js tidak dimuat.
 * - Animation berhenti saat hero keluar layar atau tab tersembunyi.
 */
(function (global) {
  'use strict';

  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.175.0/build/three.webgpu.min.js';
  const motionQuery = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduceMotion = () => Boolean(motionQuery && motionQuery.matches);

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function webgl2Available() {
    try {
      const canvas = document.createElement('canvas');
      return Boolean(canvas.getContext('webgl2'));
    } catch (err) {
      return false;
    }
  }

  async function webgpuAdapterAvailable() {
    try {
      if (!global.navigator.gpu || typeof global.navigator.gpu.requestAdapter !== 'function') return false;
      const adapter = await global.navigator.gpu.requestAdapter();
      return Boolean(adapter);
    } catch (err) {
      return false;
    }
  }

  function freshCanvas(old) {
    const canvas = document.createElement('canvas');
    canvas.className = old.className;
    canvas.setAttribute('aria-hidden', 'true');
    old.replaceWith(canvas);
    return canvas;
  }

  async function createRenderer(THREE, canvas, useWebGPU) {
    const attempt = async (target, forceWebGL) => {
      const renderer = new THREE.WebGPURenderer({ canvas: target, antialias: true, alpha: true, forceWebGL });
      await renderer.init();
      return renderer;
    };
    if (useWebGPU) {
      try {
        return await attempt(canvas, false);
      } catch (err) {
        canvas = freshCanvas(canvas); // canvas bekas WebGPU tidak bisa dipakai WebGL
      }
    }
    return attempt(canvas, true);
  }

  function buildScene(THREE) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
    camera.position.set(0, 3.4, 9);
    camera.lookAt(0, -0.4, 0);

    scene.add(new THREE.HemisphereLight(0xfff5e8, 0x8b865c, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(4, 7, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xd87355, 0.8);
    rim.position.set(-5, 2, -4);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    const material = (color, roughness) =>
      new THREE.MeshStandardMaterial({ color, roughness: roughness === undefined ? 0.62 : roughness, metalness: 0.04 });
    const add = (geometry, color, position, options) => {
      const mesh = new THREE.Mesh(geometry, material(color, options && options.roughness));
      if (options && options.side) mesh.material.side = options.side;
      mesh.position.set(position[0], position[1], position[2]);
      group.add(mesh);
      return mesh;
    };

    // Piring datar (tampah) dengan pinggiran olive
    add(new THREE.CylinderGeometry(2.7, 2.7, 0.16, 64), 0xefe2d1, [0, -1.15, 0]);
    const rimRing = add(new THREE.TorusGeometry(2.7, 0.08, 12, 72), 0x8b865c, [0, -1.07, 0]);
    rimRing.rotation.x = Math.PI / 2;

    // Mangkuk besar terakota berisi kuah
    const bowlGeo = new THREE.SphereGeometry(1.3, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    add(bowlGeo, 0xd87355, [-1.05, 0.35, 0.25], { side: THREE.DoubleSide });
    const soup = add(new THREE.CircleGeometry(1.22, 40), 0xe9a24a, [-1.05, 0.36, 0.25]);
    soup.rotation.x = -Math.PI / 2;
    const bowlRim = add(new THREE.TorusGeometry(1.3, 0.07, 12, 48), 0xc96346, [-1.05, 0.35, 0.25]);
    bowlRim.rotation.x = Math.PI / 2;

    // Mangkuk kecil beige
    const smallBowl = add(bowlGeo, 0xd3bba3, [1.45, 0.45, -0.45], { side: THREE.DoubleSide });
    smallBowl.scale.setScalar(0.72);
    const smallRim = add(new THREE.TorusGeometry(1.3, 0.09, 12, 48), 0xb59f80, [1.45, 0.45, -0.45]);
    smallRim.scale.setScalar(0.72);
    smallRim.rotation.x = Math.PI / 2;

    // Piring kecil di depan
    add(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 48), 0xfffdf9, [1.7, -1.02, 1.25]);

    // Bola-bola olive melayang (biji / buah kecil)
    const floaters = [];
    const dotGeo = new THREE.SphereGeometry(0.26, 24, 16);
    const spots = [
      [-2.2, 1.5, 0.4],
      [-0.4, 1.9, 1.0],
      [1.1, 1.6, 0.6],
      [2.3, 1.1, 0.2],
      [0.4, 1.3, -1.2]
    ];
    spots.forEach((spot, index) => {
      const dot = add(dotGeo, index % 2 ? 0x8b865c : 0xa39c6e, spot);
      dot.userData.baseY = spot[1];
      dot.userData.phase = index * 1.3;
      floaters.push(dot);
    });

    // Cabai terakota tua
    const chili = add(new THREE.CapsuleGeometry(0.15, 0.75, 6, 14), 0xa94a30, [2.1, 0.1, 1.4]);
    chili.rotation.set(Math.PI / 2.4, 0, Math.PI / 5);
    const stem = add(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 8), 0x8b865c, [2.1, 0.1, 1.4]);
    stem.rotation.copy(chili.rotation);
    stem.position.y += 0.5;

    // Kue kecil di piring depan
    const cake = add(new THREE.BoxGeometry(0.62, 0.34, 0.62), 0x5a3a2a, [1.7, -0.8, 1.25]);
    cake.rotation.y = Math.PI / 5;
    const cheese = add(new THREE.BoxGeometry(0.64, 0.08, 0.64), 0xf2d06b, [1.7, -0.6, 1.25]);
    cheese.rotation.copy(cake.rotation);

    return { scene, camera, group, floaters };
  }

  async function init() {
    const visual = document.getElementById('hero-visual');
    const canvas = document.getElementById('hero-canvas');
    if (!visual || !canvas || visual.dataset.sceneReady) return;

    const setMode = (mode) => {
      visual.dataset.scene = mode;
    };
    setMode('static');

    // prefers-reduced-motion: tampilkan gambar statis, Three.js tidak dimuat.
    if (reduceMotion()) {
      if (motionQuery && motionQuery.addEventListener) {
        motionQuery.addEventListener('change', () => {
          if (!reduceMotion()) init();
        });
      }
      return;
    }

    const connection = global.navigator.connection || global.navigator.mozConnection || global.navigator.msConnection;
    const saveData = Boolean(connection && connection.saveData);
    const webgl2 = webgl2Available();
    const webgpu = !saveData && (await webgpuAdapterAvailable());
    // Tanpa GPU (atau saat pengguna menghemat kuota): gambar statis dipakai.
    if (saveData || (!webgpu && !webgl2)) return;
    visual.dataset.sceneReady = '1';

    try {
      const THREE = await import(THREE_URL);
      const renderer = await createRenderer(THREE, canvas, webgpu);
      setMode(webgpu && renderer.backend && renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl');

      const { scene, camera, group, floaters } = buildScene(THREE);
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(clamp(global.devicePixelRatio || 1, 1, 1.75));

      let scroll = 0;
      let inView = true;
      let running = false;
      const start = performance.now();

      const resize = () => {
        const width = visual.clientWidth || 1;
        const height = visual.clientHeight || 1;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };

      const renderFrame = () => {
        const time = (performance.now() - start) / 1000;
        group.rotation.y = time * 0.16 + scroll * 1.4;
        group.position.y = scroll * 1.5;
        floaters.forEach((dot, index) => {
          dot.position.y = dot.userData.baseY + Math.sin(time * 1.2 + dot.userData.phase) * 0.16;
          dot.rotation.y = time * 0.5 + index;
        });
        renderer.render(scene, camera);
      };

      const setRunning = (on) => {
        const next = on && !reduceMotion() && !document.hidden && inView;
        if (next === running) return;
        running = next;
        if (next) renderer.setAnimationLoop(renderFrame);
        else {
          renderer.setAnimationLoop(null);
          if (!document.hidden) renderFrame(); // frame terakhir yang statis
        }
      };

      const updateScroll = () => {
        const height = Math.max(1, visual.offsetHeight);
        const top = visual.getBoundingClientRect().top;
        scroll = clamp(-top / height, 0, 1);
      };
      let ticking = false;
      const onScroll = () => {
        if (ticking) return;
        ticking = true;
        global.requestAnimationFrame(() => {
          ticking = false;
          updateScroll();
          if (!running && !document.hidden) renderFrame();
        });
      };

      resize();
      updateScroll();
      renderFrame();
      visual.classList.add('is-ready');

      if ('ResizeObserver' in global) new global.ResizeObserver(() => { resize(); if (!running) renderFrame(); }).observe(visual);
      else global.addEventListener('resize', () => { resize(); if (!running) renderFrame(); });

      if ('IntersectionObserver' in global) {
        new global.IntersectionObserver((entries) => {
          inView = entries[0].isIntersecting;
          setRunning(inView);
        }, { rootMargin: '80px' }).observe(visual);
      } else {
        inView = true;
        setRunning(true);
      }
      document.addEventListener('visibilitychange', () => setRunning(inView));
      global.addEventListener('scroll', onScroll, { passive: true });

      if (motionQuery) {
        const onMotionChange = () => {
          updateScroll();
          setRunning(inView);
        };
        if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
        else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
      }

      global.addEventListener('pagehide', () => {
        renderer.setAnimationLoop(null);
        renderer.dispose();
      });

      setRunning(inView); // mulai animasi (atau tetap statis bila reduced motion)
    } catch (err) {
      // CDN gagal, WebGL/WebGPU tidak tersedia, atau error runtime: gambar statis tetap tampil.
      setMode('static');
      visual.classList.remove('is-ready');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
