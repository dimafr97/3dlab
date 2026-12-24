import * as THREE from "three";

const SIZE = 144;
const CENTER = SIZE / 2;
const RADIUS = 56;
const TAU = Math.PI * 2;
const STEP = Math.PI / 2;
const SAMPLES = 72;
const DRAG_FOLLOW_MS = 44;
const MAX_TURN_RATE = THREE.MathUtils.degToRad(630) / 1000;
const axes = [
  { axis: new THREE.Vector3(1, 0, 0), start: new THREE.Vector3(0, 1, 0), color: "#79ec57" },
  { axis: new THREE.Vector3(0, 1, 0), start: new THREE.Vector3(0, 0, 1), color: "#ff4e97" },
  { axis: new THREE.Vector3(0, 0, 1), start: new THREE.Vector3(1, 0, 0), color: "#47bfff" },
];

export function createFigureRotationGizmo(viewport, onCommit) {
  const overlay = document.getElementById("figureRotationOverlay");
  const toggle = document.getElementById("figureRotationToggle");
  const context = overlay.getContext("2d");
  const center = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const cameraRotation = new THREE.Matrix3();
  const rotation = new THREE.Quaternion();
  const pivot = { x: 0, y: 0 };
  const rings = axes.map(({ axis, start, color }) => ({
    axis: axis.clone(), start: start.clone(), color,
    perpendicular: new THREE.Vector3().crossVectors(axis, start),
    u: new THREE.Vector3(), v: new THREE.Vector3(), normal: new THREE.Vector3(),
    points: Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3()),
  }));
  let model = null;
  let opened = false;
  let visibleRect = null;
  let drag = null;
  let snap = null;
  let lastFrameTime = null;

  function show(open) {
    if (!open) finish();
    opened = open;
    overlay.hidden = true;
    visibleRect = null;
    toggle.setAttribute("aria-pressed", String(open));
    toggle.setAttribute("aria-label", open ? "Скрыть гизму вращения" : "Показать гизму вращения");
  }

  function setModel(next) {
    show(false);
    model = next;
    toggle.hidden = !model;
    if (!model) return;
    // Keep an upright axis and align the horizontal ones with the figure's starting pose.
    rings.forEach((ring, index) => {
      const { axis, start } = axes[index];
      ring.axis.copy(axis).applyAxisAngle(up, model.rotation.y);
      ring.start.copy(start).applyAxisAngle(up, model.rotation.y);
      ring.perpendicular.crossVectors(ring.axis, ring.start);
    });
  }

  toggle.addEventListener("click", () => show(!opened));

  function sample(ring, angle, vector) {
    return vector.copy(ring.u).multiplyScalar(Math.cos(angle)).addScaledVector(ring.v, Math.sin(angle));
  }

  function isFrontSegment(a, b) {
    return a.z + b.z >= -1e-8;
  }

  function drawRing(ring, front, opacity, active) {
    context.globalAlpha = opacity;
    context.strokeStyle = ring.color;
    context.lineWidth = active ? 4 : front ? 3 : 1.6;
    context.beginPath();
    const points = ring.points;
    for (let index = 0; index < SAMPLES; index += 1) {
      const a = points[index];
      const b = points[index + 1];
      if (front !== isFrontSegment(a, b)) continue;
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
    }
    context.stroke();
  }

  const marker = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const ringPointer = new THREE.Vector2();
  const ringMotion = new THREE.Vector2();

  function drawArrow(ring, active) {
    const gesture = drag?.ring ? drag : snap;
    const depth = Math.hypot(ring.u.z, ring.v.z);
    const nearest = depth < 0.1 ? Math.PI / 4 : Math.atan2(ring.v.z, ring.u.z);
    const angle = active ? gesture.startAngle + gesture.angle : nearest;
    sample(ring, angle, marker);
    sample(ring, angle + Math.PI / 2, tangent);
    // At the tip of an edge-on ellipse its projected tangent tends to zero.
    if (Math.hypot(tangent.x, tangent.y) < 10) return;
    context.save();
    context.translate(marker.x, marker.y);
    context.rotate(Math.atan2(tangent.y, tangent.x));
    context.beginPath();
    context.moveTo(6, 0);
    context.lineTo(-5, -4.5);
    context.lineTo(-5, 4.5);
    context.closePath();
    context.fillStyle = ring.color;
    context.fill();
    context.restore();
  }

  function draw(camera, rect, inputRect = rect) {
    if (!opened || !model) return;
    if (!camera || rect.width < 2 || rect.height < 2) {
      overlay.hidden = true;
      visibleRect = null;
      return;
    }
    camera.updateMatrixWorld();
    model.getWorldPosition(center).project(camera);
    pivot.x = rect.left + (center.x + 1) * rect.width / 2;
    pivot.y = rect.top + (1 - center.y) * rect.height / 2;
    const left = pivot.x - CENTER;
    const top = pivot.y - CENTER;
    const intersects = center.z >= -1 && center.z <= 1 && left + SIZE > inputRect.left && left < inputRect.right
      && top + SIZE > inputRect.top && top < inputRect.bottom;
    overlay.hidden = !intersects;
    visibleRect = intersects ? inputRect : null;
    if (!intersects) return;
    const parent = overlay.parentElement.getBoundingClientRect();
    overlay.style.transform = `translate(${left - parent.left}px, ${top - parent.top}px)`;
    const clip = [inputRect.top - top, left + SIZE - inputRect.right,
      top + SIZE - inputRect.bottom, inputRect.left - left];
    overlay.style.clipPath = `inset(${clip.map((amount) => `${Math.max(0, amount)}px`).join(" ")})`;

    const pixels = Math.round(SIZE * Math.min(window.devicePixelRatio || 1, 2));
    if (overlay.width !== pixels || overlay.height !== pixels) {
      overlay.width = pixels;
      overlay.height = pixels;
    }
    const density = pixels / SIZE;
    context.setTransform(density, 0, 0, density, pixels / 2, pixels / 2);
    context.clearRect(-CENTER, -CENTER, SIZE, SIZE);
    context.lineCap = "round";

    // Rotate the 3D circle bases with the view before projecting them at a constant screen scale.
    cameraRotation.setFromMatrix4(camera.matrixWorldInverse);
    const gesture = drag?.ring ? drag : snap;
    for (const ring of rings) {
      ring.u.copy(ring.start).applyMatrix3(cameraRotation).multiplyScalar(RADIUS);
      ring.v.copy(ring.perpendicular).applyMatrix3(cameraRotation).multiplyScalar(RADIUS);
      ring.normal.copy(ring.axis).applyMatrix3(cameraRotation).multiplyScalar(RADIUS);
      ring.u.y *= -1;
      ring.v.y *= -1;
      ring.normal.y *= -1;
      ring.points.forEach((point, index) => sample(ring, index * TAU / SAMPLES, point));
    }

    context.globalAlpha = 1;
    context.beginPath();
    context.arc(0, 0, RADIUS, 0, TAU);
    context.fillStyle = "rgba(10,10,14,.32)";
    context.fill();
    context.strokeStyle = "rgba(235,235,255,.32)";
    context.lineWidth = 1.4;
    context.stroke();
    for (const ring of rings) {
      const active = gesture?.ring === ring;
      drawRing(ring, false, active ? 0.5 : 0.23, false);
      context.globalAlpha = gesture && !active ? 0.26 : 0.62;
      context.strokeStyle = ring.color;
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(ring.normal.x * 0.88, ring.normal.y * 0.88);
      context.stroke();
    }
    for (const ring of rings) {
      if (gesture?.ring === ring) continue;
      drawRing(ring, true, gesture ? 0.32 : 0.95, false);
      drawArrow(ring, false);
    }
    if (gesture) {
      drawRing(gesture.ring, true, 1, true);
      drawArrow(gesture.ring, true);
    }
    context.globalAlpha = 1;
    context.beginPath();
    context.arc(0, 0, 4.5, 0, TAU);
    context.fillStyle = "#f6f7ff";
    context.fill();
  }

  function hitRings(x, y, tolerance) {
    const hits = [];
    for (const ring of rings) {
      let best = null;
      for (let index = 0; index < SAMPLES; index += 1) {
        const a = ring.points[index];
        const b = ring.points[index + 1];
        // The faded half is a visual guide and must not capture rotation gestures.
        if (!isFrontSegment(a, b)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lengthSquared = dx * dx + dy * dy;
        if (lengthSquared < 1e-8) continue;
        const share = THREE.MathUtils.clamp(((x - a.x) * dx + (y - a.y) * dy) / lengthSquared, 0, 1);
        const distance = Math.hypot(x - a.x - share * dx, y - a.y - share * dy);
        if (distance > tolerance) continue;
        if (!best || distance < best.score) {
          const angle = (index + share) * TAU / SAMPLES;
          const direction = sample(ring, angle + Math.PI / 2, new THREE.Vector3()).setZ(0).normalize();
          best = { ring, angle, score: distance, direction };
        }
      }
      if (best) hits.push(best);
    }
    return hits.sort((a, b) => a.score - b.score);
  }

  function ringCoordinates(x, y, { u, v, determinant }, out) {
    return out.set((x * v.y - y * v.x) / determinant, (u.x * y - u.y * x) / determinant);
  }

  function followRingPointer(gesture, x, y) {
    const { u, v, lastRingPoint } = gesture;
    ringCoordinates(x, y, gesture, ringPointer);
    ringMotion.subVectors(ringPointer, lastRingPoint);
    const travel = ringMotion.lengthSq();
    if (travel === 0) return;

    const angleDelta = ringPointer.angle() - lastRingPoint.angle();
    const polarDelta = THREE.MathUtils.euclideanModulo(angleDelta + Math.PI, TAU) - Math.PI;
    const closest = THREE.MathUtils.clamp(-lastRingPoint.dot(ringMotion) / travel, 0, 1);
    const radius = Math.hypot(lastRingPoint.x + closest * ringMotion.x, lastRingPoint.y + closest * ringMotion.y);
    const polarWeight = THREE.MathUtils.smoothstep(radius, 0.3, 0.7);

    // A swipe across the center has no reliable polar angle. Follow its motion along the local arc.
    const phase = gesture.startAngle + gesture.angle;
    const tangentX = v.x * Math.cos(phase) - u.x * Math.sin(phase);
    const tangentY = v.y * Math.cos(phase) - u.y * Math.sin(phase);
    const dx = u.x * ringMotion.x + v.x * ringMotion.y;
    const dy = u.y * ringMotion.x + v.y * ringMotion.y;
    const tangentDelta = (dx * tangentX + dy * tangentY)
      / Math.max(tangentX * tangentX + tangentY * tangentY, (RADIUS / 2) ** 2);
    gesture.angle += THREE.MathUtils.lerp(tangentDelta, polarDelta, polarWeight);
    lastRingPoint.copy(ringPointer);
  }

  function apply(gesture, angle) {
    model.quaternion.copy(gesture.start).premultiply(rotation.setFromAxisAngle(gesture.ring.axis, angle));
  }

  function lockRing(hit) {
    drag.ring = hit.ring;
    drag.startAngle = hit.angle;
    drag.tangent = hit.direction;
    drag.u = hit.ring.u.clone();
    drag.v = hit.ring.v.clone();
    drag.determinant = drag.u.x * drag.v.y - drag.u.y * drag.v.x;
    if (Math.abs(drag.determinant) > RADIUS * RADIUS * 0.24) {
      drag.lastRingPoint = ringCoordinates(drag.x - drag.pivot.x, drag.y - drag.pivot.y, drag, new THREE.Vector2());
    }
  }

  viewport.addEventListener("pointerdown", (event) => {
    if (!visibleRect || drag || snap || !event.isPrimary || event.button !== 0) return;
    if (event.clientX < visibleRect.left || event.clientX > visibleRect.right
      || event.clientY < visibleRect.top || event.clientY > visibleRect.bottom) return;
    const x = event.clientX - pivot.x;
    const y = event.clientY - pivot.y;
    const touch = event.pointerType === "touch";
    const hits = hitRings(x, y, touch ? 16 : 9);
    if (!hits.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    viewport.setPointerCapture(event.pointerId);
    drag = {
      pointer: event.pointerId, start: model.quaternion.clone(), angle: 0, displayedAngle: 0,
      x: event.clientX, y: event.clientY, pivot: { ...pivot },
      candidates: hits.filter((hit) => hit.score - hits[0].score <= (touch ? 6 : 3.5)),
      directionSlop: touch ? 5 : 3,
    };
    if (drag.candidates.length === 1) lockRing(hits[0]);
    viewport.style.cursor = "grabbing";
  });

  function trackPointer(event) {
    if (drag?.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.ring) {
      const length = Math.hypot(dx, dy);
      if (length < drag.directionSlop) return;
      // At a crossing, use the initial direction as well as proximity, then keep the selected axis.
      let best = null;
      let bestScore = Infinity;
      for (const candidate of drag.candidates) {
        const alignment = Math.abs(dx * candidate.direction.x + dy * candidate.direction.y) / length;
        const score = candidate.score + 12 * (1 - alignment);
        if (score >= bestScore) continue;
        best = candidate;
        bestScore = score;
      }
      lockRing(best);
    }
    if (!drag.lastRingPoint) {
      // An edge-on ring has too little projected area to infer an angle from its ellipse.
      drag.angle = (dx * drag.tangent.x + dy * drag.tangent.y) / RADIUS;
      return;
    }
    followRingPointer(drag, event.clientX - drag.pivot.x, event.clientY - drag.pivot.y);
  }

  viewport.addEventListener("pointermove", trackPointer);

  function release(event, canceled = false) {
    if (drag?.pointer !== event.pointerId) return;
    if (!canceled) trackPointer(event);
    if (drag.ring) {
      const target = canceled ? 0 : Math.round(drag.angle / STEP) * STEP;
      const travel = Math.abs(target - drag.displayedAngle);
      if (travel > 0.001 || Math.abs(drag.angle - target) > 0.001) {
        snap = { ...drag, from: drag.angle, target, time: performance.now(),
          duration: THREE.MathUtils.clamp(180 + travel * 65, 180, 300) };
      } else {
        apply(drag, target);
        if (target % TAU !== 0) onCommit();
      }
    }
    drag = null;
    viewport.style.cursor = "";
  }

  viewport.addEventListener("pointerup", (event) => release(event));
  viewport.addEventListener("pointercancel", (event) => release(event, true));
  viewport.addEventListener("lostpointercapture", (event) => release(event, true));

  function finish() {
    if (drag) {
      const { pointer } = drag;
      model.quaternion.copy(drag.start);
      drag = null;
      viewport.style.cursor = "";
      if (viewport.hasPointerCapture(pointer)) viewport.releasePointerCapture(pointer);
    }
    if (snap) {
      const { target } = snap;
      apply(snap, target);
      snap = null;
      if (Math.abs(target) % TAU > 0) onCommit();
    }
  }

  function update(time) {
    const elapsed = lastFrameTime === null ? 0 : THREE.MathUtils.clamp(time - lastFrameTime, 0, 40);
    lastFrameTime = time;
    if (drag?.ring) {
      const gap = drag.angle - drag.displayedAngle;
      const limit = MAX_TURN_RATE * elapsed;
      drag.displayedAngle += THREE.MathUtils.clamp(gap * -Math.expm1(-elapsed / DRAG_FOLLOW_MS), -limit, limit);
      apply(drag, drag.displayedAngle);
    }
    if (!snap) return;
    const progress = THREE.MathUtils.clamp((time - snap.time) / snap.duration, 0, 1);
    if (progress === 1) finish();
    else {
      snap.angle = THREE.MathUtils.lerp(snap.from, snap.target, 1 - (1 - progress) ** 3);
      const ease = THREE.MathUtils.smoothstep(progress, 0, 1);
      apply(snap, THREE.MathUtils.lerp(snap.displayedAngle, snap.target, ease));
    }
  }

  return { setModel, draw, update, finish, viewportInset: CENTER,
    isOpen: () => opened, isDragging: () => !!drag, isTurning: () => !!(drag || snap) };
}
