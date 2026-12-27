import { radialConstructionAxes } from "./radialConstructionAxes.js";

const FRAME_COLOR = 0x8888ff;

function rectangle(halfWidth, halfDepth, y) {
  return [
    [-halfWidth, y, -halfDepth],
    [halfWidth, y, -halfDepth],
    [halfWidth, y, halfDepth],
    [-halfWidth, y, halfDepth]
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

function cubicPlateFrame(side, height, sectionAtPlateTop = false) {
  const halfSide = side / 2;
  const bottom = -height / 2;
  const top = bottom + side;
  const lower = rectangle(halfSide, halfSide, bottom);
  const upper = rectangle(halfSide, halfSide, top);
  const positions = boxEdges(lower, upper);
  addDiagonals(positions, lower);
  if (!sectionAtPlateTop) addDiagonals(positions, upper);
  const topIndices = [];
  for (let index = 1; index < positions.length; index += 3) {
    if (positions[index] === top) topIndices.push(index);
  }
  if (sectionAtPlateTop) {
    const section = rectangle(halfSide, halfSide, height / 2);
    section.forEach((corner, i) => {
      positions.push(...corner, ...section[(i + 1) % section.length]);
    });
    addDiagonals(positions, section);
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
    cubicPlateFrame(diameter, height, true),
    ...radialConstructionAxes(radius, -halfHeight, halfHeight, [-halfHeight, halfHeight])
  ];
}

export function squarePlateConstruction({ side, height }) {
  return [cubicPlateFrame(side, height)];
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
