import * as THREE from "three";

function figureZoomMultiplier(delta) {
  return Math.exp(delta * 0.4);
}

export function createFigureProjections(canvas, onViewportChange, gizmo) {
  const wrapper = canvas.closest(".viewer-wrapper");
  const toolbar = wrapper.querySelector(".viewer-toolbar");
  const layout = document.getElementById("figureSplitViews");
  const sidePane = document.getElementById("figureSideView");
  const secondPane = document.getElementById("figureSecondView");
  const up = new THREE.Vector3(0, 1, 0);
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
    axonometry: { zoom: 1, goalZoom: 1, fitOnRender: false, pan: new THREE.Vector3() },
    split: { zoom: 1 }
  };
  let root = null;
  let options = {};
  let layoutSize = { width: 0, height: 0 };
  const measuredRotation = new THREE.Quaternion();
  const panAxis = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const framedRotation = new THREE.Quaternion();
  const framedScale = new THREE.Vector3();
  const sideCenter = new THREE.Vector3();
  const secondCenter = new THREE.Vector3();
  const splitPanes = [sideCenter, secondCenter].map((center) => ({
    center, bounds: new THREE.Box3(), anchor: new THREE.Vector2(), screenPivot: new THREE.Vector2()
  }));
  const worldPivot = new THREE.Vector3();
  const viewPivot = new THREE.Vector3();
  let splitReferenceSize = 0;
  let splitFitUnits = 0;
  let framedArrangement = null;
  let axonUnitsPerPixel = 1;
  const transform = new THREE.Matrix4();
  const localToView = new THREE.Matrix4();
  const vertex = new THREE.Vector3();
  const bounds = new THREE.Box3();
  const sideSize = new THREE.Vector3();
  const secondSize = new THREE.Vector3();
  let measurementsValid = false;
  let currentArrangement = null;
  let activePane = 0;
  let renderedViews = [];

  function drawSplitGizmo(canvasRect) {
    const [camera, { x, y, width, height }, clip] = renderedViews[activePane];
    gizmo.draw(camera, { left: canvasRect.left + x, top: canvasRect.bottom - y - height, width, height }, clip);
  }

  function activatePaneAt(x, y) {
    if (mode !== "split" || !options.canRotateWithGizmo || gizmo.isDragging()) return;
    const next = renderedViews.findIndex(([, , rect]) => (
      x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom
    ));
    if (next < 0 || next === activePane) return;
    activePane = next;
    // Update the hit area before the canvas sees the same pointerdown.
    if (gizmo.isOpen()) drawSplitGizmo(canvas.getBoundingClientRect());
  }

  wrapper.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.target === canvas || layout.contains(event.target)) activatePaneAt(event.clientX, event.clientY);
  }, { capture: true, passive: true });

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
    // Keep the top view's horizontal axis aligned with the elevation it accompanies.
    topUp.copy(viewsInPanes.includes("front") ? frontDirection : sideDirection).negate();
    [sideCamera, secondCamera].forEach((camera, index) => {
      switch (viewsInPanes[index]) {
        case "side": pointCamera(camera, sideDirection); break;
        case "front": pointCamera(camera, frontDirection); break;
        case "top": pointCamera(camera, up, topUp); break;
      }
    });
    measurementsValid = false;
    splitReferenceSize = 0;
    framedScale.set(0, 0, 0);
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
    splitReferenceSize = 0;
    activePane = 0;
    const { axonometry, split } = framingByMode;
    axonometry.zoom = 1;
    axonometry.goalZoom = 1;
    axonometry.fitOnRender = false;
    axonometry.pan.set(0, 0, 0);
    split.zoom = 1;
    framedScale.set(0, 0, 0);
    sideCenter.set(0, 0, 0);
    secondCenter.set(0, 0, 0);

    if (root) {
      diameter = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere()).radius * 2;
      pointCamera(axonCamera, new THREE.Vector3(-1, 1, 1).applyAxisAngle(up, root.rotation.y));
      const axis = up.clone().applyQuaternion(root.quaternion);
      const side = Math.abs(axis.dot(up)) < 0.1
        ? axis.cross(up)
        : new THREE.Vector3(0, 0, 1).applyAxisAngle(up, root.rotation.y);
      sideDirection.copy(side).normalize();
      frontDirection.crossVectors(up, sideDirection);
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
    if (wasSplit !== split) {
      renderedViews = [];
      onViewportChange();
    }
  }

  function zoom(delta) {
    const framing = framingByMode[mode];
    if (!framing) return false;
    framing.zoom = THREE.MathUtils.clamp(framing.zoom * figureZoomMultiplier(delta), 0.4, Math.max(8, framing.goalZoom ?? 0));
    if (mode === "axonometry") framing.goalZoom = framing.zoom;
    return true;
  }

  function pan(dx, dy) {
    if (mode !== "axonometry") return false;
    const { pan } = framingByMode.axonometry;
    panAxis.setFromMatrixColumn(axonCamera.matrixWorld, 0);
    pan.addScaledVector(panAxis, -dx * axonUnitsPerPixel);
    panAxis.setFromMatrixColumn(axonCamera.matrixWorld, 1);
    pan.addScaledVector(panAxis, dy * axonUnitsPerPixel);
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

  function measureSplitFraming() {
    const scaleChanged = !framedScale.equals(root.scale);
    if (!scaleChanged && framedRotation.equals(root.quaternion)) return;
    if (scaleChanged) splitFitUnits = 0;
    framedScale.copy(root.scale);
    framedRotation.copy(root.quaternion);
    // Measure around the figure origin so any world-space translation remains visible.
    transform.compose(origin, root.quaternion, root.scale);
    [sideCamera, secondCamera].forEach((view, index) => {
      const pane = splitPanes[index];
      measureProjection(view);
      if (options.canRotateWithGizmo) {
        viewPivot.copy(origin).applyMatrix4(view.matrixWorldInverse);
        pane.bounds.copy(bounds).translate(viewPivot.negate());
      } else {
        bounds.getCenter(pane.center);
      }
    });
  }

  function fitAfterRotation() {
    framingByMode.axonometry.fitOnRender = true;
  }

  function fitAxonZoom(baseUnits, width, height) {
    const framing = framingByMode.axonometry;
    if (framing.fitOnRender && !gizmo.isTurning()) {
      transform.compose(root.position, root.quaternion, root.scale);
      measureProjection(axonCamera);
      const x = panAxis.setFromMatrixColumn(axonCamera.matrixWorld, 0).dot(framing.pan);
      const y = panAxis.setFromMatrixColumn(axonCamera.matrixWorld, 1).dot(framing.pan);
      const fit = Math.max(
        Math.max(x - bounds.min.x, bounds.max.x - x) / (width * 0.45),
        Math.max(y - bounds.min.y, bounds.max.y - y) / (height * 0.45)
      ) / baseUnits;
      framing.goalZoom = Math.max(framing.goalZoom, fit);
      framing.fitOnRender = false;
    }
    if (!gizmo.isTurning()) {
      const gap = framing.goalZoom - framing.zoom;
      framing.zoom = gap < 0.001 ? framing.goalZoom : framing.zoom + gap * 0.22;
    }
    return baseUnits * framing.zoom;
  }

  function chooseLayout(width, height) {
    const viewportChanged = width !== layoutSize.width || height !== layoutSize.height;
    const shapeChanged = !measurementsValid || !measuredRotation.equals(root.quaternion);
    if (!shapeChanged && !viewportChanged) return;
    if (viewportChanged) splitReferenceSize = 0;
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

  function keepGizmoInside(anchor, start, size) {
    const inset = Math.min(gizmo.viewportInset, size / 2);
    return THREE.MathUtils.clamp(anchor, start + inset, start + size - inset);
  }

  function frameSplitPivots(views, baseUnits, zoom, resetFit) {
    if (resetFit) splitFitUnits = 0;
    const resetAnchors = resetFit || framedArrangement !== currentArrangement;
    framedArrangement = currentArrangement;

    let requiredUnits = baseUnits;
    for (const [index, [, { x, y, width, height }]] of views.entries()) {
      const { anchor, screenPivot, bounds } = splitPanes[index];
      const middleX = x + width / 2;
      const middleY = y + height / 2;
      if (resetAnchors) anchor.set(middleX, middleY);
      screenPivot.x = currentArrangement ? keepGizmoInside(anchor.x, x, width) : middleX;
      screenPivot.y = currentArrangement ? middleY : keepGizmoInside(anchor.y, y, height);

      const margin = Math.min(10, width / 4, height / 4);
      requiredUnits = Math.max(requiredUnits,
        -bounds.min.x / (screenPivot.x - x - margin), bounds.max.x / (x + width - screenPivot.x - margin),
        -bounds.min.y / (screenPivot.y - y - margin), bounds.max.y / (y + height - screenPivot.y - margin));
    }
    // Fit both views at the same scale. Retain any needed clearance through successive turns.
    splitFitUnits = Math.max(splitFitUnits, requiredUnits);
    const unitsPerPixel = splitFitUnits * zoom;

    root.getWorldPosition(worldPivot);
    for (const [index, [view, { x, y, width, height }]] of views.entries()) {
      const { screenPivot, center } = splitPanes[index];
      viewPivot.copy(worldPivot).applyMatrix4(view.matrixWorldInverse);
      center.set(viewPivot.x + (x + width / 2 - screenPivot.x) * unitsPerPixel,
        viewPivot.y + (y + height / 2 - screenPivot.y) * unitsPerPixel, 0);
    }
    return unitsPerPixel;
  }

  function renderView(renderer, scene, outline, camera, width, height, unitsPerPixel, outlineSlot = 0) {
    const { pan } = framingByMode[mode];
    const center = camera === sideCamera ? sideCenter : camera === secondCamera ? secondCenter : origin;
    const centerX = center.x + (pan ? panAxis.setFromMatrixColumn(camera.matrixWorld, 0).dot(pan) : 0);
    const centerY = center.y + (pan ? panAxis.setFromMatrixColumn(camera.matrixWorld, 1).dot(pan) : 0);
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
    if (!framing || !root) return false;

    const toolbarBottom = toolbar.offsetTop + toolbar.offsetHeight + 4;
    if (mode === "axonometry") {
      // Keep the existing zoom calibration while drawing behind the controls.
      renderer.getSize(canvasSize);
      const referenceSize = Math.min(canvasSize.x, canvasSize.y - toolbarBottom - 62);
      const baseUnits = diameter * 1.15 / Math.max(2, referenceSize);
      axonUnitsPerPixel = fitAxonZoom(baseUnits, canvasSize.x, canvasSize.y);
      renderView(renderer, scene, outline, axonCamera, canvasSize.x, canvasSize.y, axonUnitsPerPixel);
      if (gizmo.isOpen()) gizmo.draw(axonCamera, canvas.getBoundingClientRect());
      return true;
    }

    const canvasRect = canvas.getBoundingClientRect();
    if (layout.style.top !== `${toolbarBottom}px`) layout.style.top = `${toolbarBottom}px`;
    const available = layout.getBoundingClientRect();
    if (available.width < 2 || available.height < 2) return true;
    if (!gizmo.isTurning() || currentArrangement === null) {
      chooseLayout(Math.round(available.width), Math.round(available.height));
      measureSplitFraming();
    }

    const viewport = (rect) => {
      const x = Math.round(rect.left - canvasRect.left);
      const y = Math.round(canvasRect.bottom - rect.bottom);
      return {
        x, y,
        width: Math.round(rect.right - canvasRect.left) - x,
        height: Math.round(canvasRect.bottom - rect.top) - y
      };
    };
    const views = [[sideCamera, sidePane], [secondCamera, secondPane]].map(([camera, pane]) => {
      const rect = pane.getBoundingClientRect();
      return [camera, viewport(rect), rect];
    });
    const [, sideViewport] = views[0];
    const [, secondViewport] = views[1];
    if (views.some(([, pane]) => pane.width < 2 || pane.height < 2)) return true;

    // Both panes share one scale even when a turn moves or flips the divider.
    const referenceSize = currentArrangement
      ? Math.min((sideViewport.width + secondViewport.width) / 2, sideViewport.height, secondViewport.height)
      : Math.min(sideViewport.width, secondViewport.width, (sideViewport.height + secondViewport.height) / 2);
    const resetFit = splitReferenceSize === 0;
    if (resetFit || !options.canRotateWithGizmo) splitReferenceSize = referenceSize;
    const baseUnits = diameter * 1.15 / splitReferenceSize;
    const unitsPerPixel = options.canRotateWithGizmo
      ? frameSplitPivots(views, baseUnits, framing.zoom, resetFit)
      : baseUnits * framing.zoom;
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
    renderedViews = views;
    if (gizmo.isOpen()) drawSplitGizmo(canvasRect);
    return true;
  }

  return { reset, setMode, zoom, pan, render, fitAfterRotation, activatePaneAt,
    isSplit: () => mode === "split", hasFixedCamera: () => mode !== "perspective" };
}
