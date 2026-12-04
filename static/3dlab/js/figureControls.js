import { isolateRangeDrag } from "./rangeInput.js";

function formatRatio(figure, index) {
  return figure.ratioLabels?.[index] ?? `1:${String(figure.ratioDenominators[index]).replace(".", ",")}`;
}

export function initFigureControls() {
  const row = document.getElementById("figureProportionsRow");
  if (!row) return;

  const slider = row.querySelector("input");
  const initialRatio = document.getElementById("figureInitialRatio");
  const currentRatio = document.getElementById("figureCurrentRatio");
  let figure = null;

  function updateCurrentRatio() {
    const ratio = formatRatio(figure, figure.presetIndex);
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
      initialRatio.textContent = formatRatio(figure, figure.initialIndex);
      updateCurrentRatio();
      row.hidden = false;
    },
    hide() {
      row.hidden = true;
      figure = null;
    }
  };
}
