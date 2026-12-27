import { radialConstructionAxes } from "./radialConstructionAxes.js";

const FRAME_COLOR = 0x8888ff;

function rectangle(halfWidth, halfDepth, y, centerX = 0) {
  return [
    [centerX - halfWidth, y, -halfDepth],
    [centerX + halfWidth, y, -halfDepth],
    [centerX + halfWidth, y, halfDepth],
    [centerX - halfWidth, y, halfDepth]
  ];
}

function boxEdges(lower, upper) {
  const positions = [];
  lower.forEach((corner, i) => {
    const next = (i + 1) % lower.length;
    positions.push(...corner, ...lower[next], ...upper[i], ...upper[next], ...corner, ...upper[i]);
  });
  return positions;
}

function addDiagonals(positions, corners) {
  positions.push(...corners[0], ...corners[2], ...corners[1], ...corners[3]);
}

function addBaseGuides(positions, corners, centerLines) {
  addDiagonals(positions, corners);
  if (centerLines) {
    const [left, y, front] = corners[0];
    const [right, , back] = corners[2];
    const centerX = (left + right) / 2;
    const centerZ = (front + back) / 2;
    positions.push(left, y, centerZ, right, y, centerZ, centerX, y, front, centerX, y, back);
  }
}

function triangularFrameCenter(side) {
  // Place the triangle's straight side on the square's positive X edge.
  return side * (Math.sqrt(3) / 6 - 0.5);
}

function prismFrame(side, length, centerX = 0) {
  const halfSide = side / 2;
  const lower = rectangle(halfSide, halfSide, -length / 2, centerX);
  const upper = rectangle(halfSide, halfSide, length / 2, centerX);
  const positions = boxEdges(lower, upper);
  addBaseGuides(positions, lower, true);
  addBaseGuides(positions, upper, true);
  return [{ color: FRAME_COLOR, positions }];
}

export function triangularPrismConstruction({ side, length }) {
  return prismFrame(side, length, triangularFrameCenter(side));
}

export function hexagonalPrismConstruction({ vertexDistance, length }) {
  const acrossFlats = vertexDistance * Math.sqrt(3) / 2;
  return prismFrame(acrossFlats, length);
}

export function coneConstruction({ diameter, height }) {
  const radius = diameter / 2;
  const bottom = -height / 2;
  const top = height / 2;
  const lower = rectangle(radius, radius, bottom);
  const upper = rectangle(radius, radius, top);
  const positions = boxEdges(lower, upper);
  addDiagonals(positions, lower);
  addDiagonals(positions, upper);
  return [
    { color: FRAME_COLOR, positions },
    ...radialConstructionAxes(radius, bottom, top, [bottom])
  ];
}

function cubicPlateFrame(side, height, { sectionAtPlateTop = false, centerX = 0, centerLines = false } = {}) {
  const halfSide = side / 2;
  const bottom = -height / 2;
  const top = bottom + side;
  const lower = rectangle(halfSide, halfSide, bottom, centerX);
  const upper = rectangle(halfSide, halfSide, top, centerX);
  const positions = boxEdges(lower, upper);
  addBaseGuides(positions, lower, centerLines);
  if (!sectionAtPlateTop) addDiagonals(positions, upper);
  const topIndices = [];
  for (let index = 1; index < positions.length; index += 3) {
    if (positions[index] === top) topIndices.push(index);
  }
  if (sectionAtPlateTop) {
    const section = rectangle(halfSide, halfSide, height / 2, centerX);
    section.forEach((corner, i) => {
      positions.push(...corner, ...section[(i + 1) % section.length]);
    });
    addBaseGuides(positions, section, centerLines);
  }

  function updatePositions(positions, figureMatrix) {
    const m = figureMatrix.elements;
    const baseScale = Math.hypot(m[0], m[1], m[2]);
    const thicknessScale = Math.hypot(m[4], m[5], m[6]);
    const top = Math.fround(bottom + side * baseScale / thicknessScale);
    if (positions[topIndices[0]] === top) return false;
    for (const index of topIndices) positions[index] = top;
    return true;
  }

  return { color: FRAME_COLOR, positions, updatePositions };
}

export function roundPlateConstruction({ diameter, height }) {
  const radius = diameter / 2;
  const halfHeight = height / 2;
  return [
    cubicPlateFrame(diameter, height, { sectionAtPlateTop: true }),
    ...radialConstructionAxes(radius, -halfHeight, halfHeight, [-halfHeight, halfHeight])
  ];
}

export function squarePlateConstruction({ side, height }) {
  return [cubicPlateFrame(side, height)];
}

export function triangularPlateConstruction({ side, length }) {
  return [cubicPlateFrame(side, length, {
    sectionAtPlateTop: true, centerX: triangularFrameCenter(side), centerLines: true
  })];
}

export function hexagonalPlateConstruction({ acrossFlats, length }) {
  return [cubicPlateFrame(acrossFlats, length, { sectionAtPlateTop: true, centerLines: true })];
}

export function rectangularPlateConstruction({ depth, length, height }) {
  const bottom = -depth / 2;
  const top = bottom + height;
  const lower = rectangle(height / 2, length / 2, bottom);
  const upper = rectangle(height / 2, length / 2, top);
  const positions = boxEdges(lower, upper);
  addDiagonals(positions, [lower[0], lower[1], upper[1], upper[0]]);
  addDiagonals(positions, [lower[2], lower[3], upper[3], upper[2]]);

  // The plate's local Z is its thickness. Keep the lower frame face on the plate
  // and compensate the upper face for changes to that scale.
  const topIndices = [];
  for (let index = 0; index < positions.length; index += 3) {
    const level = positions[index + 1];
    positions[index + 1] = positions[index + 2];
    positions[index + 2] = level;
    if (level === top) topIndices.push(index + 2);
  }

  function updatePositions(positions, figureMatrix) {
    const m = figureMatrix.elements;
    const thicknessScale = Math.hypot(m[8], m[9], m[10]);
    const top = Math.fround(bottom + height / thicknessScale);
    if (positions[topIndices[0]] === top) return false;
    for (const index of topIndices) positions[index] = top;
    return true;
  }

  return [{ color: FRAME_COLOR, positions, updatePositions }];
}
