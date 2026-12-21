import * as THREE from "three";

export function figureZoomMultiplier(delta) {
  return Math.exp(delta * 0.4);
}

export function createFigureProjections(canvas, onViewportChange) {
  const wrapper = canvas.closest(".viewer-wrapper");
  const toolbar = wrapper.querySelector(".viewer-toolbar");
  const layout = document.getElementById("figureSplitViews");
  const sidePane = document.getElementById("figureSideView");
  const secondPane = document.getElementById("figureSecondView");
  const up = new THREE.Vector3(0, 1, 0);
  const rotateButton = document.getElementById("figureSplitRotateTest");
  const controls = [sidePane.querySelector("select"), secondPane.querySelector("select")];
  const viewLabels = { side: "Вид сбоку", front: "Вид спереди", top: "Вид сверху" };
  const viewsInPanes = ["side", "top"];
  const sideDirection = new THREE.Vector3();
  const frontDirection = new THREE.Vector3();
  const topUp = new THREE.Vector3();

  const axonCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const sideCamera = axonCamera.clone();
  const secondCamera = axonCamera.clone();

  const canvasSize = new THREE.Vector2();
  const oldViewport = new THREE.Vector4();
  const oldScissor = new THREE.Vector4();
  let diameter = 1;
  let mode = "perspective";
  const framingByMode = {
    axonometry: { zoom: 1, pan: new THREE.Vector3() },
    split: { zoom: 1, pan: new THREE.Vector3() }
  };
  let root = null;
  let options = {};
  let layoutSize = { width: 0, height: 0 };
  const initialRotation = new THREE.Quaternion();
  const measuredRotation = new THREE.Quaternion();
  const panAxis = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const silhouetteRotation = new THREE.Quaternion();
  const silhouetteScale = new THREE.Vector3();
  const sideCenter = new THREE.Vector3();
  const secondCenter = new THREE.Vector3();
  let unitsPerPixel = 1;
  const transform = new THREE.Matrix4();
  const localToView = new THREE.Matrix4();
  const vertex = new THREE.Vector3();
  const bounds = new THREE.Box3();
  const sideSize = new THREE.Vector3();
  const secondSize = new THREE.Vector3();
  let rotatedForTest = false;
  let measurementsValid = false;
  let currentArrangement = null;

  function pointCamera(camera, direction, cameraUp = up) {
    camera.position.copy(direction).setLength(40);
    camera.up.copy(cameraUp);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  }

  function refreshViewControls() {
    controls.forEach((select, index) => {
      const current = viewsInPanes[index];
      const other = viewsInPanes[1 - index];
      select.replaceChildren(...Object.entries(viewLabels)
        .filter(([view]) => view !== other)
        .map(([view, label]) => new Option(label, view, false, view === current)));
    });
  }

  function pointPaneCameras() {
    [sideCamera, secondCamera].forEach((camera, index) => {
      switch (viewsInPanes[index]) {
        case "side": pointCamera(camera, sideDirection); break;
        case "front": pointCamera(camera, frontDirection); break;
        case "top": pointCamera(camera, up, topUp); break;
      }
    });
    measurementsValid = false;
    silhouetteScale.set(0, 0, 0);
    refreshViewControls();
  }

  controls.forEach((select, index) => {
    select.addEventListener("change", () => {
      if (!root || !Object.hasOwn(viewLabels, select.value) || select.value === viewsInPanes[1 - index]) {
        refreshViewControls();
        return;
      }
      viewsInPanes[index] = select.value;
      pointPaneCameras();
    });
  });

  function reset(nextRoot, nextOptions = {}) {
    setMode("perspective");
    root = nextRoot;
    options = nextOptions;
    measurementsValid = false;
    currentArrangement = null;
    for (const framing of Object.values(framingByMode)) {
      framing.zoom = 1;
      framing.pan.set(0, 0, 0);
    }
    rotatedForTest = false;
    silhouetteScale.set(0, 0, 0);
    rotateButton.hidden = !options.canTestSplitRotation;
    rotateButton.setAttribute("aria-pressed", "false");

    if (root) {
      initialRotation.copy(root.quaternion);
      diameter = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere()).radius * 2;
      pointCamera(axonCamera, new THREE.Vector3(-1, 1, 1).applyAxisAngle(up, root.rotation.y));
      const axis = up.clone().applyQuaternion(root.quaternion);
      const side = Math.abs(axis.dot(up)) < 0.1
        ? axis.cross(up)
        : new THREE.Vector3(0, 0, 1).applyAxisAngle(up, root.rotation.y);
      sideDirection.copy(side).normalize();
      frontDirection.crossVectors(up, sideDirection);
      topUp.copy(sideDirection).negate();
      viewsInPanes[0] = "side";
      viewsInPanes[1] = "top";
      pointPaneCameras();
    }
  }

  function setMode(nextMode) {
    const wasSplit = mode === "split";
    mode = nextMode;
    const split = mode === "split";
    layout.hidden = !split;
    wrapper.classList.toggle("figure-split-active", split);
    if (wasSplit !== split) onViewportChange();
  }

  rotateButton.addEventListener("click", () => {
    if (!root || !options.canTestSplitRotation) return;
    rotatedForTest = !rotatedForTest;
    root.quaternion.copy(initialRotation);
    if (rotatedForTest) {
      const axis = up.clone().applyQuaternion(initialRotation).cross(up).normalize();
      root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2));
    }
    rotateButton.setAttribute("aria-pressed", String(rotatedForTest));
  });

  function zoom(delta) {
    const framing = framingByMode[mode];
    if (!framing) return false;
    framing.zoom = THREE.MathUtils.clamp(framing.zoom * figureZoomMultiplier(delta), 0.4, 8);
    return true;
  }

  function pan(dx, dy, x, y) {
    const framing = framingByMode[mode];
    if (!framing) return false;
    let activeCamera = axonCamera;
    if (mode === "split") {
      const second = secondPane.getBoundingClientRect();
      activeCamera = x >= second.left && y >= second.top ? secondCamera : sideCamera;
    }
    panAxis.setFromMatrixColumn(activeCamera.matrixWorld, 0);
    framing.pan.addScaledVector(panAxis, -dx * unitsPerPixel);
    panAxis.setFromMatrixColumn(activeCamera.matrixWorld, 1);
    framing.pan.addScaledVector(panAxis, dy * unitsPerPixel);
    return true;
  }

  function measureProjection(camera) {
    camera.updateMatrixWorld();
    localToView.multiplyMatrices(camera.matrixWorldInverse, transform);
    const positions = root.geometry.attributes.position;
    bounds.makeEmpty();
    for (let index = 0; index < positions.count; index += 1) {
      vertex.fromBufferAttribute(positions, index).applyMatrix4(localToView);
      bounds.expandByPoint(vertex);
    }
  }

  function centerSplitSilhouettes() {
    if (silhouetteScale.equals(root.scale) && silhouetteRotation.equals(root.quaternion)) return;
    silhouetteScale.copy(root.scale);
    silhouetteRotation.copy(root.quaternion);
    // Measure around the figure origin so any world-space translation remains visible.
    transform.compose(origin, root.quaternion, root.scale);
    measureProjection(sideCamera);
    bounds.getCenter(sideCenter);
    measureProjection(secondCamera);
    bounds.getCenter(secondCenter);
  }

  function chooseLayout(width, height) {
    const shapeChanged = !measurementsValid || !measuredRotation.equals(root.quaternion);
    if (!shapeChanged && width === layoutSize.width && height === layoutSize.height) return;
    if (shapeChanged) {
      // Measure a representative slider stop, so the divider stays put as the size changes.
      transform.compose(root.position, root.quaternion, options.splitLayoutScale);
      measureProjection(sideCamera);
      bounds.getSize(sideSize);
      measureProjection(secondCamera);
      bounds.getSize(secondSize);
      measuredRotation.copy(root.quaternion);
      measurementsValid = true;
    }
    layoutSize = { width, height };

    const evaluate = (columns) => {
      const firstLength = columns ? sideSize.x : sideSize.y;
      const secondLength = columns ? secondSize.x : secondSize.y;
      const share = THREE.MathUtils.clamp(firstLength / (firstLength + secondLength), 0.32, 0.68);
      const score = Math.min(
        (columns ? width * share : width) / sideSize.x,
        (columns ? height : height * share) / sideSize.y,
        (columns ? width * (1 - share) : width) / secondSize.x,
        (columns ? height : height * (1 - share)) / secondSize.y
      );
      return { columns, share, score };
    };
    const rows = evaluate(false);
    const columns = evaluate(true);
    // Keep near ties steady while the mobile browser chrome is changing height.
    const preferred = (currentArrangement ?? width >= height) ? columns : rows;
    const alternative = preferred === columns ? rows : columns;
    const selected = alternative.score > preferred.score * 1.08 ? alternative : preferred;
    currentArrangement = selected.columns;
    layout.classList.toggle("figure-split-columns", selected.columns);
    layout.style.setProperty("--figure-split-first", `${selected.share * 100}%`);
  }

  function renderView(renderer, scene, outline, camera, width, height, unitsPerPixel, outlineSlot = 0) {
    const { pan } = framingByMode[mode];
    const center = camera === sideCamera ? sideCenter : camera === secondCamera ? secondCenter : origin;
    const centerX = center.x + panAxis.setFromMatrixColumn(camera.matrixWorld, 0).dot(pan);
    const centerY = center.y + panAxis.setFromMatrixColumn(camera.matrixWorld, 1).dot(pan);
    camera.right = centerX + width * unitsPerPixel / 2;
    camera.left = centerX - width * unitsPerPixel / 2;
    camera.top = centerY + height * unitsPerPixel / 2;
    camera.bottom = centerY - height * unitsPerPixel / 2;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    outline?.render(renderer, scene, camera, outlineSlot);
  }

  function render(renderer, scene, outline) {
    const framing = framingByMode[mode];
    if (!framing) return false;

    const toolbarBottom = toolbar.offsetTop + toolbar.offsetHeight + 4;
    if (mode === "axonometry") {
      // Keep the existing zoom calibration while drawing behind the controls.
      renderer.getSize(canvasSize);
      const referenceSize = Math.min(canvasSize.x, canvasSize.y - toolbarBottom - 62);
      unitsPerPixel = diameter * 1.15 * framing.zoom / Math.max(2, referenceSize);
      renderView(renderer, scene, outline, axonCamera, canvasSize.x, canvasSize.y, unitsPerPixel);
      return true;
    }

    const canvasRect = canvas.getBoundingClientRect();
    if (layout.style.top !== `${toolbarBottom}px`) layout.style.top = `${toolbarBottom}px`;
    const available = layout.getBoundingClientRect();
    if (available.width < 2 || available.height < 2) return true;
    chooseLayout(Math.round(available.width), Math.round(available.height));
    centerSplitSilhouettes();

    const viewport = (rect) => {
      const x = Math.round(rect.left - canvasRect.left);
      const y = Math.round(canvasRect.bottom - rect.bottom);
      return {
        x, y,
        width: Math.round(rect.right - canvasRect.left) - x,
        height: Math.round(canvasRect.bottom - rect.top) - y
      };
    };
    const views = [
      [sideCamera, viewport(sidePane.getBoundingClientRect())],
      [secondCamera, viewport(secondPane.getBoundingClientRect())],
    ];
    const [, sideViewport] = views[0];
    const [, secondViewport] = views[1];
    if (views.some(([, pane]) => pane.width < 2 || pane.height < 2)) return true;

    // Changing the pane shares does not independently zoom either camera.
    const referenceSize = currentArrangement
      ? Math.min((sideViewport.width + secondViewport.width) / 2, sideViewport.height, secondViewport.height)
      : Math.min(sideViewport.width, secondViewport.width, (sideViewport.height + secondViewport.height) / 2);
    unitsPerPixel = diameter * 1.15 * framing.zoom / referenceSize;
    const differentSizes = sideViewport.width !== secondViewport.width || sideViewport.height !== secondViewport.height;

    renderer.getViewport(oldViewport);
    renderer.getScissor(oldScissor);
    const oldScissorTest = renderer.getScissorTest();
    try {
      // Clear outside the panes once, then constrain both the models and their outlines.
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
      for (const [index, [viewCamera, { x, y, width, height }]] of views.entries()) {
        renderer.setViewport(x, y, width, height);
        renderer.setScissor(x, y, width, height);
        renderView(renderer, scene, outline, viewCamera, width, height, unitsPerPixel, differentSizes ? index : 0);
      }
    } finally {
      renderer.setViewport(oldViewport);
      renderer.setScissor(oldScissor);
      renderer.setScissorTest(oldScissorTest);
    }
    return true;
  }

  return { reset, setMode, zoom, pan, render, isSplit: () => mode === "split", hasFixedCamera: () => mode !== "perspective" };
}
