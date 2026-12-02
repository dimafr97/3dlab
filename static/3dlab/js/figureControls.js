import { isolateRangeDrag } from "./rangeInput.js";

function formatRatio(denominator) {
  return `1:${String(denominator).replace(".", ",")}`;
}

export function initFigureControls() {
  const row = document.getElementById("figureProportionsRow");
  if (!row) return;

  const slider = row.querySelector("input");
  const initialRatio = document.getElementById("figureInitialRatio");
  const currentRatio = document.getElementById("figureCurrentRatio");
  let figure = null;

  function updateCurrentRatio() {
    const ratio = formatRatio(figure.ratioDenominators[figure.presetIndex]);
    currentRatio.value = ratio;
    slider.setAttribute("aria-valuetext", ratio);
  }

  isolateRangeDrag(slider);
  slider.addEventListener("input", () => {
    if (!figure) return;
    figure.setPreset(slider.valueAsNumber);
    updateCurrentRatio();
  });

  return {
    show(nextFigure) {
      figure = nextFigure;
      slider.setAttribute("aria-label", figure.ratioLabel);
      slider.max = figure.ratioDenominators.length - 1;
      slider.value = figure.presetIndex;
      initialRatio.textContent = formatRatio(figure.ratioDenominators[figure.initialIndex]);
      updateCurrentRatio();
      row.hidden = false;
    },
    hide() {
      row.hidden = true;
      figure = null;
    }
  };
}
