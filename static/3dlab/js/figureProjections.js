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
  const secondLabel = secondPane.querySelector("span");
  const up = new THREE.Vector3(0, 1, 0);
  const rotateButton = document.getElementById("figureSplitRotateTest");

  const axonCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const sideCamera = axonCamera.clone();
  const secondCamera = axonCamera.clone();

  const canvasSize = new THREE.Vector2();
  const oldViewport = new THREE.Vector4();
  const oldScissor = new THREE.Vector4();
  let diameter = 1;
  let mode = "perspective";
  let zoomFactor = 1;
  let root = null;
  let options = {};
  let layoutSize = { width: 0, height: 0 };
  const initialRotation = new THREE.Quaternion();
  const measuredRotation = new THREE.Quaternion();
  const panOffset = new THREE.Vector2();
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
  }

  function pointSecondCamera() {
    const axis = up.clone().applyQuaternion(root.quaternion);
    if (options.splitFront && Math.abs(axis.dot(up)) < 0.1) {
      pointCamera(secondCamera, axis);
      secondLabel.textContent = "Вид спереди";
    } else {
      const planarUp = sideCamera.position.clone().setY(0).normalize().negate();
      pointCamera(secondCamera, up, planarUp);
      secondLabel.textContent = "Вид сверху";
    }
  }

  function reset(nextRoot, nextOptions = {}) {
    setMode("perspective");
    root = nextRoot;
    options = nextOptions;
    measurementsValid = false;
    currentArrangement = null;
    zoomFactor = 1;
    panOffset.set(0, 0);

    if (root) {
      initialRotation.copy(root.quaternion);
      diameter = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere()).radius * 2;
      pointCamera(axonCamera, new THREE.Vector3(-1, 1, 1).applyAxisAngle(up, root.rotation.y));
      const axis = up.clone().applyQuaternion(root.quaternion);
      const side = Math.abs(axis.dot(up)) < 0.1
        ? axis.cross(up)
        : new THREE.Vector3(0, 0, 1).applyAxisAngle(up, root.rotation.y);
      pointCamera(sideCamera, side);
      pointSecondCamera();
    }
  }

  function setMode(nextMode) {
    const wasSplit = mode === "split";
    mode = nextMode;
    const split = mode === "split";
    layout.hidden = !split;
    wrapper.classList.toggle("figure-split-active", split);
    rotateButton.hidden = !split || !options.canTestSplitRotation;
    if (wasSplit && !split && rotatedForTest) {
      root.quaternion.copy(initialRotation);
      rotatedForTest = false;
      rotateButton.setAttribute("aria-pressed", "false");
      measurementsValid = false;
    }
    if (wasSplit !== split) onViewportChange();
  }

  rotateButton.addEventListener("click", () => {
    if (!root || mode !== "split" || !options.canTestSplitRotation) return;
    rotatedForTest = !rotatedForTest;
    root.quaternion.copy(initialRotation);
    if (rotatedForTest) {
      const axis = up.clone().applyQuaternion(initialRotation).cross(up).normalize();
      root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2));
    }
    rotateButton.setAttribute("aria-pressed", String(rotatedForTest));
  });

  function zoom(delta) {
    if (mode === "perspective") return false;
    zoomFactor = THREE.MathUtils.clamp(zoomFactor * figureZoomMultiplier(delta), 0.4, 8);
    return true;
  }

  function pan(dx, dy) {
    if (mode !== "axonometry") return false;
    panOffset.x -= dx;
    panOffset.y += dy;
    return true;
  }

  function measureProjection(camera, size) {
    camera.updateMatrixWorld();
    localToView.multiplyMatrices(camera.matrixWorldInverse, transform);
    const positions = root.geometry.attributes.position;
    bounds.makeEmpty();
    for (let index = 0; index < positions.count; index += 1) {
      vertex.fromBufferAttribute(positions, index).applyMatrix4(localToView);
      bounds.expandByPoint(vertex);
    }
    bounds.getSize(size);
  }

  function chooseLayout(width, height) {
    const shapeChanged = !measurementsValid || !measuredRotation.equals(root.quaternion);
    if (!shapeChanged && width === layoutSize.width && height === layoutSize.height) return;
    if (shapeChanged) {
      pointSecondCamera();
      // Measure a representative slider stop, so the divider stays put as the size changes.
      transform.compose(root.position, root.quaternion, options.splitLayoutScale);
      measureProjection(sideCamera, sideSize);
      measureProjection(secondCamera, secondSize);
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
    const centerX = camera === axonCamera ? panOffset.x * unitsPerPixel : 0;
    const centerY = camera === axonCamera ? panOffset.y * unitsPerPixel : 0;
    camera.right = centerX + width * unitsPerPixel / 2;
    camera.left = centerX - width * unitsPerPixel / 2;
    camera.top = centerY + height * unitsPerPixel / 2;
    camera.bottom = centerY - height * unitsPerPixel / 2;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    outline?.render(renderer, scene, camera, outlineSlot);
  }

  function render(renderer, scene, outline) {
    if (mode === "perspective") return false;

    const toolbarBottom = toolbar.offsetTop + toolbar.offsetHeight + 4;
    if (mode === "axonometry") {
      // Keep the existing zoom calibration while drawing behind the controls.
      renderer.getSize(canvasSize);
      const referenceSize = Math.min(canvasSize.x, canvasSize.y - toolbarBottom - 62);
      const unitsPerPixel = diameter * 1.15 * zoomFactor / Math.max(2, referenceSize);
      renderView(renderer, scene, outline, axonCamera, canvasSize.x, canvasSize.y, unitsPerPixel);
      return true;
    }

    const canvasRect = canvas.getBoundingClientRect();
    if (layout.style.top !== `${toolbarBottom}px`) layout.style.top = `${toolbarBottom}px`;
    const available = layout.getBoundingClientRect();
    if (available.width < 2 || available.height < 2) return true;
    chooseLayout(Math.round(available.width), Math.round(available.height));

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
    const unitsPerPixel = diameter * 1.15 * zoomFactor / referenceSize;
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
