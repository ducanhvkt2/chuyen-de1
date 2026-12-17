let scene, camera, renderer, controls, instrumentGroup;
    let raycaster, pointer;
    let pulseScale = 1.0;

    function initThreeStage() {
      const canvas = document.getElementById('xr-canvas');
      const container = canvas ? canvas.parentElement : null;
      if (!canvas || !container || typeof THREE === 'undefined') return;

      scene = new THREE.Scene();

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 420;

      camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 2.2, 5.4);

      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height, false);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.xr.enabled = true;

      const ambient = new THREE.AmbientLight(0xfff1dc, 0.65);
      scene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xffd28d, 1.35);
      keyLight.position.set(4, 6, 4);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(0xc93b2b, 1.2, 14);
      rimLight.position.set(-3.5, 2.2, -3);
      scene.add(rimLight);

      const indigoLight = new THREE.PointLight(0x6b8afd, 0.9, 12);
      indigoLight.position.set(3, 1.5, -2.5);
      scene.add(indigoLight);

      const pedestalGroup = new THREE.Group();
      const baseMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.95, 0.18, 48),
        new THREE.MeshStandardMaterial({
          color: 0x1e1612,
          roughness: 0.35,
          metalness: 0.55,
        })
      );
      baseMesh.position.y = -1.15;
      pedestalGroup.add(baseMesh);

      const goldRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.78, 0.025, 16, 64),
        new THREE.MeshStandardMaterial({
          color: 0xd4a359,
          roughness: 0.25,
          metalness: 0.85,
        })
      );
      goldRing.rotation.x = Math.PI / 2;
      goldRing.position.y = -1.05;
      pedestalGroup.add(goldRing);
      scene.add(pedestalGroup);

      instrumentGroup = new THREE.Group();
      scene.add(instrumentGroup);

      if (THREE.OrbitControls) {
        controls = new THREE.OrbitControls(camera, canvas);
        controls.enableDamping = true;
        controls.dampingFactor = 0.07;
        controls.autoRotate = state.autoRotate;
        controls.autoRotateSpeed = 1.4;
        controls.minDistance = 2.4;
        controls.maxDistance = 10;
        controls.target.set(0, 0.1, 0);
      }

      raycaster = new THREE.Raycaster();
      pointer = new THREE.Vector2();

      canvas.addEventListener('pointerdown', (event) => {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(instrumentGroup.children, true);
        if (hits.length > 0) {
          const inst = INSTRUMENTS[state.selectedIndex];
          const notePick = inst.notes[Math.floor(Math.random() * inst.notes.length)];
          AudioEngine.playNote(inst, notePick, { vibrato: true });
          const hudInfo = document.getElementById('hud-raycast-info');
          if (hudInfo) {
            hudInfo.textContent = `Đã chạm mô hình ${inst.name} · Phát âm ${notePick.label}!`;
          }
        }
      });

      window.addEventListener('resize', handleResize);
      checkWebXRSupport();
      buildInstrumentGeometry(INSTRUMENTS[state.selectedIndex]);

      renderer.setAnimationLoop(() => {
        if (controls) {
          controls.autoRotate = state.autoRotate;
          controls.update();
        }
        if (pulseScale > 1.0) {
          pulseScale = Math.max(1.0, pulseScale - 0.015);
        }
        if (instrumentGroup) {
          instrumentGroup.scale.setScalar(pulseScale);
        }
        renderer.render(scene, camera);
      });
    }

    function trigger3DPulse() {
      pulseScale = 1.055;
    }

    function handleResize() {
      const canvas = document.getElementById('xr-canvas');
      const container = canvas ? canvas.parentElement : null;
      if (!canvas || !container || !camera || !renderer) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }

    function resetCameraView() {
      if (!camera || !controls) return;
      camera.position.set(0, 2.2, 5.4);
      controls.target.set(0, 0.1, 0);
      controls.update();
      showToast('Đã đưa góc nhìn 3D về vị trí chuẩn.');
    }

    function toggleAutoRotate() {
      state.autoRotate = !state.autoRotate;
      const btn = document.getElementById('btn-toggle-spin');
      if (btn) {
        btn.classList.toggle('is-on', state.autoRotate);
        btn.innerHTML = `<i class="fa-solid fa-arrows-rotate"></i><span>Tự xoay: ${state.autoRotate ? 'Bật' : 'Tắt'}</span>`;
      }
    }

    function toggleExplodeView() {
      state.exploded = !state.exploded;
      const btn = document.getElementById('btn-explode-model');
      if (btn) {
        btn.classList.toggle('is-on', state.exploded);
        btn.innerHTML = `<i class="fa-solid fa-layer-group" style="color: var(--accent-bronze);"></i><span>${state.exploded ? 'Ghép cấu trúc' : 'Tách cấu trúc'}</span>`;
      }
      buildInstrumentGeometry(INSTRUMENTS[state.selectedIndex]);
      showToast(
        state.exploded
          ? 'Đang tách các bộ phận mô phỏng 3D để quan sát cấu trúc.'
          : 'Đã ghép gọn mô hình 3D.'
      );
    }

    function buildInstrumentGeometry(inst) {
      if (!instrumentGroup || typeof THREE === 'undefined') return;

      while (instrumentGroup.children.length > 0) {
        instrumentGroup.remove(instrumentGroup.children[0]);
      }

      const spread = state.exploded ? 0.35 : 0.0;
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b4c24, roughness: 0.42, metalness: 0.15 });
      const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3a1e12, roughness: 0.35, metalness: 0.25 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a359, roughness: 0.25, metalness: 0.85 });
      const bambooMat = new THREE.MeshStandardMaterial({ color: 0xb7a668, roughness: 0.5, metalness: 0.1 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xead8b1, roughness: 0.65, metalness: 0.05 });

      const id = inst.id;

      if (id === 'dan-bau') {
        instrumentGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.32, 0.68), woodMat));

        const gourd = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), bambooMat);
        gourd.scale.set(1.15, 0.9, 1.0);
        gourd.position.set(-1.15, 0.28 + spread, 0);
        instrumentGroup.add(gourd);

        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1.25, 16), goldMat);
        rod.position.set(1.15, 0.65 + spread * 1.4, 0);
        rod.rotation.z = -0.18;
        instrumentGroup.add(rod);

        const stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.3, 12), goldMat);
        stringMesh.rotation.z = Math.PI / 2;
        stringMesh.position.set(0, 0.24 + spread * 0.6, 0);
        instrumentGroup.add(stringMesh);
      } else if (id === 'dan-tranh') {
        instrumentGroup.add(new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 1.15), woodMat));

        for (let i = 0; i < 6; i++) {
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 1.05), goldMat);
          bridge.position.set(-1.1 + i * 0.44, 0.16 + spread * 0.5, 0);
          instrumentGroup.add(bridge);
        }

        for (let s = 0; s < 8; s++) {
          const str = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.95, 8), goldMat);
          str.rotation.z = Math.PI / 2;
          str.position.set(0, 0.22 + spread, -0.42 + s * 0.12);
          instrumentGroup.add(str);
        }
      } else if (id === 'dan-nguyet') {
        const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.26, 40), darkWoodMat);
        drumBody.rotation.x = Math.PI / 2;
        drumBody.position.set(0, -0.15, 0);
        instrumentGroup.add(drumBody);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.03, 16, 48), goldMat);
        rim.position.set(0, -0.15, 0.13 + spread * 0.4);
        instrumentGroup.add(rim);

        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 0.12), woodMat);
        neck.position.set(0, 1.35 + spread, 0);
        instrumentGroup.add(neck);
      } else if (id === 'dan-trung') {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.25), darkWoodMat);
        frame.position.set(0, 0.85 + spread, 0);
        instrumentGroup.add(frame);

        for (let i = 0; i < 7; i++) {
          const len = 1.65 - i * 0.14;
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, len, 20), bambooMat);
          tube.position.set(-0.95 + i * 0.32, 0.85 - len * 0.45, 0);
          instrumentGroup.add(tube);
        }
      } else if (id === 'sao-truc') {
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 28), bambooMat);
        flute.rotation.z = Math.PI / 2;
        flute.position.set(0, 0.15, 0);
        instrumentGroup.add(flute);

        for (let i = 0; i < 5; i++) {
          const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 16), darkWoodMat);
          hole.position.set(-0.2 + i * 0.28, 0.25 + spread * 0.8, 0);
          instrumentGroup.add(hole);
        }
      } else if (id === 'trong-cai') {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.35, 36), darkWoodMat);
        barrel.position.set(0, 0.05, 0);
        instrumentGroup.add(barrel);

        const topSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.06, 36), skinMat);
        topSkin.position.set(0, 0.74 + spread, 0);
        instrumentGroup.add(topSkin);

        const botSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.06, 36), skinMat);
        botSkin.position.set(0, -0.64 - spread, 0);
        instrumentGroup.add(botSkin);

        const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.4, 14), goldMat);
        mallet.position.set(0.75, 1.15 + spread, 0.35);
        mallet.rotation.z = -0.65;
        instrumentGroup.add(mallet);
      } else if (id === 'cong-chieng') {
        const gongDisk = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.08, 48), goldMat);
        gongDisk.rotation.x = Math.PI / 2;
        gongDisk.position.set(0, 0.15, 0);
        instrumentGroup.add(gongDisk);

        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), woodMat);
        boss.scale.set(1, 1, 0.7);
        boss.position.set(0, 0.15, 0.12 + spread * 0.9);
        instrumentGroup.add(boss);
      } else {
        const box = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.55, 28), skinMat);
        box.position.set(0, -0.45, 0);
        instrumentGroup.add(box);

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.35, 18), darkWoodMat);
        stem.position.set(0, 0.45 + spread * 0.5, 0);
        instrumentGroup.add(stem);

        const bow = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.03, 0.04), goldMat);
        bow.position.set(0.15, -0.15, 0.38 + spread);
        bow.rotation.z = 0.25;
        instrumentGroup.add(bow);
      }
    }

    async function checkWebXRSupport() {
      const detailEl = document.getElementById('xr-support-detail');
      const btnLabel = document.getElementById('webxr-btn-label');

      if (!navigator.xr || !navigator.xr.isSessionSupported) {
        state.xrSupported = false;
        if (detailEl) detailEl.textContent = '3D tương tác trên trình duyệt';
        if (btnLabel) btnLabel.textContent = 'Mô Phỏng XR';
        return;
      }

      try {
        const vrOk = await navigator.xr.isSessionSupported('immersive-vr');
        const arOk = await navigator.xr.isSessionSupported('immersive-ar');
        state.xrSupported = Boolean(vrOk || arOk);

        if (detailEl) {
          detailEl.textContent = state.xrSupported
            ? `Hỗ trợ WebXR (${vrOk ? 'VR ' : ''}${arOk ? 'AR' : ''})`
            : 'WebXR API sẵn sàng · Chế độ 3D';
        }
        if (btnLabel) {
          btnLabel.textContent = state.xrSupported ? 'Vào Phiên WebXR' : 'Mô Phỏng XR';
        }
      } catch (_) {
        state.xrSupported = false;
        if (detailEl) detailEl.textContent = '3D tương tác trên trình duyệt';
      }
    }

    async function handleWebXRButton() {
      if (state.xrSession) {
        await state.xrSession.end();
        state.xrSession = null;
        document.getElementById('xr-mode-badge').textContent = '3D STAGE · WEBXR READY';
        showToast('Đã thoát phiên WebXR.');
        return;
      }

      if (state.xrSupported && navigator.xr && renderer) {
        try {
          const mode = (await navigator.xr.isSessionSupported('immersive-vr')) ? 'immersive-vr' : 'immersive-ar';
          const session = await navigator.xr.requestSession(mode, {
            optionalFeatures: ['local-floor', 'bounded-floor'],
          });
          state.xrSession = session;
          renderer.xr.setSession(session);
          document.getElementById('xr-mode-badge').textContent = `WEBXR ACTIVE (${mode.toUpperCase()})`;
          session.addEventListener('end', () => {
            state.xrSession = null;
            document.getElementById('xr-mode-badge').textContent = '3D STAGE · WEBXR READY';
          });
          showToast(`Đang mở phiên ${mode}.`);
          return;
        } catch (_) {
          showToast('Không mở được kính XR trực tiếp, chuyển sang mô phỏng không gian 3D.');
        }
      }

      if (camera && controls) {
        camera.position.set(1.8, 1.55, 3.3);
        controls.target.set(0, 0.15, 0);
        controls.update();
      }
      showToast('Chế độ Mô Phỏng XR: xoay/chạm mô hình 3D & thử âm thanh trực tiếp.', 'fa-solid fa-glasses');
    }
