import * as THREE from "three";
import { cylinderConstruction } from "./cylinderConstruction.js";
import {
  blockConstruction, coneConstruction, cubeConstruction, hexagonalPlateConstruction,
  hexagonalPrismConstruction, pyramidConstruction, rectangularPlateConstruction, roundPlateConstruction, squarePlateConstruction,
  triangularPlateConstruction, triangularPrismConstruction
} from "./figureConstructions.js";

function extrudeBase(shape, length) {
  // Center the extrusion and align its length with the mesh's local Y axis.
  return new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false })
    .translate(0, 0, -length / 2)
    .rotateX(-Math.PI / 2);
}

function createTriangularGeometry({ side, length }) {
  const altitude = side * Math.sqrt(3) / 2;
  const triangle = new THREE.Shape();
  triangle.moveTo(-2 * altitude / 3, 0);
  triangle.lineTo(altitude / 3, side / 2);
  triangle.lineTo(altitude / 3, -side / 2);
  triangle.closePath();

  return extrudeBase(triangle, length);
}

function createHexagonalGeometry({ vertexDistance, length }) {
  const radius = vertexDistance / 2;
  const vertices = Array.from({ length: 6 }, (_, index) => {
    const angle = index * Math.PI / 3;
    return new THREE.Vector2(radius * Math.sin(angle), radius * Math.cos(angle));
  });
  return extrudeBase(new THREE.Shape(vertices), length);
}

function createPyramidGeometry({ side, height }) {
  const cone = new THREE.ConeGeometry(side * Math.SQRT1_2, height, 4)
    .rotateY(Math.PI / 4);
  const geometry = cone.toNonIndexed();
  cone.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

function oppositeBases(size) {
  return [new THREE.Vector3(0, size / 2, 0), new THREE.Vector3(0, -size / 2, 0)];
}

function lowerBase({ height }) {
  return [new THREE.Vector3(0, -height / 2, 0)];
}

const PLATE_RATIOS = [3 / 4, 1 / 2, 1 / 4, 1 / 6, 1 / 8];
const PLATE_START = 1 / 8;
const PLATE_SCALE = {
  length: 0.75,
  ratioDenominators: PLATE_RATIOS,
  ratioLabels: ["3:4", "1:2", "1:4", "1:6", "1:8"],
  initialDenominator: PLATE_START,
  yawOffset: -Math.PI / 2,
  roll: 0
};

const UNIFORM_SCALE = {
  referenceSize: 1,
  scaleFactors: [1, 1.5, 2],
  fitScale: 1.5,
  ratioLabel: "Коэффициент увеличения",
  roll: 0
};

const FIGURES = {
  cylinder: {
    length: 2,
    ratioDenominators: [6, 3, 2, 1.5, 1],
    initialDenominator: 2,
    ratioLabel: "Соотношение диаметра к длине",
    getDimensions: (diameter, length) => ({ diameter, length }),
    createConstruction: cylinderConstruction,
    createGeometry: ({ diameter, length }) =>
      new THREE.CylinderGeometry(diameter / 2, diameter / 2, length, 64)
  },
  cone: {
    ...UNIFORM_SCALE,
    getDimensions: (diameter) => ({ diameter, height: diameter * 1.5 }),
    getBaseCenters: lowerBase,
    createConstruction: coneConstruction,
    createGeometry: ({ diameter, height }) =>
      new THREE.ConeGeometry(diameter / 2, height, 64)
  },
  cube: {
    ...UNIFORM_SCALE,
    getDimensions: (side) => ({ side }),
    getBaseCenters: null,
    createConstruction: cubeConstruction,
    createGeometry: ({ side }) => new THREE.BoxGeometry(side, side, side)
  },
  parallelepiped: {
    length: 2,
    ratioDenominators: [6, 3, 2, 1.5],
    initialDenominator: 2,
    ratioLabel: "Соотношение ширины основания к длине",
    getDimensions: (width, length) => ({ width, height: width, length }),
    createConstruction: blockConstruction,
    // The shared horizontal pose places local X vertically and local Z across the base.
    createGeometry: ({ width, height, length }) => new THREE.BoxGeometry(height, length, width)
  },
  triangularPrism: {
    length: 2,
    ratioDenominators: [6, 3, 2, 1.5, 1],
    initialDenominator: 2,
    ratioLabel: "Соотношение стороны основания к длине",
    getDimensions: (side, length) => ({ side, length }),
    createConstruction: triangularPrismConstruction,
    createGeometry: createTriangularGeometry
  },
  pyramid: {
    ...UNIFORM_SCALE,
    getDimensions: (side) => ({ side, height: side * 1.5 }),
    getBaseCenters: lowerBase,
    createConstruction: pyramidConstruction,
    createGeometry: createPyramidGeometry
  },
  hexagonalPrism: {
    length: 2,
    ratioDenominators: [6, 3, 2, 1.5, 1],
    initialDenominator: 2,
    ratioLabel: "Соотношение расстояния между противоположными вершинами основания к длине",
    getDimensions: (vertexDistance, length) => ({ vertexDistance, length }),
    createConstruction: hexagonalPrismConstruction,
    createGeometry: createHexagonalGeometry
  },
  rectangularPlate: {
    ...PLATE_SCALE,
    length: 2,
    referenceSize: 1,
    ratioDenominators: PLATE_RATIOS.map((ratio) => 1 / ratio),
    initialDenominator: 1 / PLATE_START,
    ratioLabel: "Соотношение глубины торца к его высоте",
    pitch: -Math.PI / 2,
    yaw: Math.PI / 8,
    getDimensions: (depth, length, height) => ({ depth, length, height }),
    createConstruction: rectangularPlateConstruction,
    createGeometry: ({ depth, length, height }) => new THREE.BoxGeometry(height, length, depth),
    scaleBase: (scale, factor) => scale.set(1, 1, factor)
  },
  roundPlate: {
    ...PLATE_SCALE,
    ratioLabel: "Отношение высоты круглой пластины к высоте куба",
    getDimensions: (diameter, height) => ({ diameter, height }),
    getBaseCenters: ({ height }) => oppositeBases(height),
    createConstruction: roundPlateConstruction,
    createGeometry: ({ diameter, height }) =>
      new THREE.CylinderGeometry(diameter / 2, diameter / 2, height, 64)
  },
  squarePlate: {
    ...PLATE_SCALE,
    ratioLabel: "Отношение высоты квадратной пластины к высоте куба",
    getDimensions: (side, height) => ({ side, height }),
    getBaseCenters: ({ height }) => oppositeBases(height),
    createConstruction: squarePlateConstruction,
    createGeometry: ({ side, height }) => new THREE.BoxGeometry(side, height, side)
  },
  triangularPlate: {
    ...PLATE_SCALE,
    yaw: -3 * Math.PI / 8,
    ratioLabel: "Отношение толщины треугольной пластины к стороне куба",
    getDimensions: (side, length) => ({ side, length }),
    createConstruction: triangularPlateConstruction,
    createGeometry: createTriangularGeometry
  },
  hexagonalPlate: {
    ...PLATE_SCALE,
    yaw: -3 * Math.PI / 8,
    ratioLabel: "Отношение толщины шестигранной пластины к стороне куба",
    getDimensions: (acrossFlats, length) => ({ acrossFlats, length }),
    createConstruction: hexagonalPlateConstruction,
    createGeometry: ({ acrossFlats, length }) =>
      createHexagonalGeometry({ vertexDistance: 2 * acrossFlats / Math.sqrt(3), length })
  }
};

export function createFigure(figureId) {
  if (!Object.hasOwn(FIGURES, figureId)) return null;

  const {
    length, referenceSize = length, ratioDenominators, ratioLabels, initialDenominator, ratioLabel, scaleFactors,
    fitScale = 1,
    getDimensions, createGeometry, createConstruction,
    pitch = 0, yaw = -Math.PI / 8, roll = -Math.PI / 2, yawOffset = 0,
    getBaseCenters = ({ length }) => oppositeBases(length),
    scaleBase = (scale, factor) => scale.set(factor, 1, factor)
  } = FIGURES[figureId];
  const presetValues = scaleFactors ?? ratioDenominators;
  const presetLabels = scaleFactors
    ? scaleFactors.map((factor) => `×${String(factor).replace(".", ",")}`)
    : ratioLabels ?? ratioDenominators.map((denominator) => `1:${String(denominator).replace(".", ",")}`);
  const initialIndex = scaleFactors ? 0 : ratioDenominators.indexOf(initialDenominator);
  const baseSizeForPreset = (value) => scaleFactors ? referenceSize * value : referenceSize / value;
  const initialBaseSize = baseSizeForPreset(presetValues[initialIndex]);
  const applyScale = (scale, baseSize) => {
    const factor = baseSize / initialBaseSize;
    if (scaleFactors) scale.setScalar(factor);
    else scaleBase(scale, factor);
  };
  const splitLayoutScale = new THREE.Vector3();
  applyScale(splitLayoutScale, baseSizeForPreset(presetValues[Math.floor((presetValues.length - 1) / 2)]));

  let dimensions = getDimensions(initialBaseSize, length, referenceSize);
  let presetIndex = initialIndex;

  const geometry = createGeometry(dimensions);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 1,
    opacity: 0.5,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const root = new THREE.Mesh(geometry, material);

  // Apply yaw after the tilt, so a horizontal plate stays level at any starting yaw.
  root.rotation.set(pitch, yaw + yawOffset, roll, "YXZ");

  return {
    root,
    fitScale,
    splitLayoutScale,
    baseCenters: getBaseCenters?.(dimensions) ?? [],
    construction: createConstruction?.(dimensions),
    presetLabels,
    ratioLabel,
    initialIndex,
    get presetIndex() {
      return presetIndex;
    },
    get dimensions() {
      return dimensions;
    },
    get opacity() {
      return material.opacity;
    },
    setOpacity(value) {
      if (!Number.isFinite(value)) return;

      const opacity = THREE.MathUtils.clamp(value, 0, 1);
      const transparent = opacity < 1;
      material.opacity = opacity;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.depthWrite = !transparent;
        material.needsUpdate = true;
      }
    },
    setPreset(index) {
      const value = presetValues[index];
      if (!Number.isFinite(value) || value <= 0) return;

      const baseSize = baseSizeForPreset(value);
      applyScale(root.scale, baseSize);
      dimensions = getDimensions(baseSize, length, referenceSize);
      presetIndex = index;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
