const paceOptions = document.querySelectorAll(".pace-option");
const paceInfoButton = document.querySelector(".pace-info-trigger");
const paceInfoDialog = document.querySelector(".pace-info");
const paceInfoNote = document.querySelector(".pace-info-note");
const breathingCanvas = document.querySelector("canvas");
const breathPhase = document.querySelector(".breath-phase");
const breathCount = document.querySelector(".breath-count");
const breathTimer = document.querySelector(".breath-timer");
const defaultDuration = Number.parseFloat(
  getComputedStyle(document.documentElement).getPropertyValue(
    "--breath-duration",
  ),
);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const pauseDuration = Number(document.body.dataset.pauseDuration);
const selectedOption = Array.from(paceOptions).find(
  (option) => option.getAttribute("aria-pressed") === "true",
);
let selectedDuration = Number(selectedOption?.dataset.duration);
const phases = [
  { label: "Inhale", isPause: false },
  { label: "Pause", isPause: true },
  { label: "Exhale", isPause: false },
  { label: "Pause", isPause: true },
];
let phaseIndex = 0;
let phaseStartedAt = performance.now();
let activeAnimationTime = 0;
let lastShaderTime = Number.NaN;
let dialogPauseStartedAt = null;

if (!Number.isFinite(defaultDuration) || defaultDuration <= 0) {
  throw new Error("Default breathing duration is invalid.");
}

if (!Number.isFinite(pauseDuration) || pauseDuration <= 0) {
  throw new Error("Breathing pause duration is invalid.");
}

if (!Number.isFinite(selectedDuration) || selectedDuration <= 0) {
  throw new Error("Selected breathing preset has an invalid duration.");
}

paceInfoNote.textContent = `A ${pauseDuration}-second pause follows each inhale and exhale. Do not force the pause; breathe naturally if it feels uncomfortable.`;

const setBreathingAnimations = () => {
  const shouldPause =
    phases[phaseIndex].isPause || reducedMotion.matches || paceInfoDialog.open;
  document.getAnimations().forEach((animation) => {
    if (animation.effect?.getTiming().iterations === Infinity) {
      animation.currentTime = activeAnimationTime;
      if (shouldPause) {
        animation.pause();
      } else {
        animation.play();
      }
    }
  });
};

const updateShaderTime = (now) => {
  if (paceInfoDialog.open) {
    return;
  }

  const phase = phases[phaseIndex];
  const phaseElapsed = activePhaseElapsed(now);
  const activeTime =
    phase.isPause || reducedMotion.matches
      ? activeAnimationTime
      : activeAnimationTime +
        Math.min(phaseElapsed, selectedDuration * 1000);
  const shaderTime =
    ((activeTime / 1000) * (defaultDuration / selectedDuration)) % 20;

  if (shaderTime !== lastShaderTime) {
    sandbox.setUniform("u_motion_time", shaderTime);
    lastShaderTime = shaderTime;
  }
};

const currentPhaseDuration = () =>
  (phases[phaseIndex].isPause ? pauseDuration : selectedDuration) * 1000;

const activePhaseElapsed = (now) => {
  if (!reducedMotion.matches) {
    const canvasAnimation = breathingCanvas
      .getAnimations()
      .find((animation) => animation.effect?.getTiming().iterations === Infinity);

    if (canvasAnimation && typeof canvasAnimation.currentTime === "number") {
      return Math.max(0, canvasAnimation.currentTime - activeAnimationTime);
    }
  }

  return Math.max(0, now - phaseStartedAt);
};

const currentPhaseElapsed = (now) =>
  phases[phaseIndex].isPause
    ? Math.max(0, now - phaseStartedAt)
    : activePhaseElapsed(now);

const enterCurrentPhase = () => {
  breathPhase.textContent = phases[phaseIndex].label;
  setBreathingAnimations();
  updateShaderTime(phaseStartedAt);
};

const startBreathingCycle = (now) => {
  phaseIndex = 0;
  phaseStartedAt = now;
  activeAnimationTime = 0;
  if (paceInfoDialog.open) {
    dialogPauseStartedAt = now;
  }
  breathCount.textContent = String(selectedDuration);
  enterCurrentPhase();
};

const updateBreathTimer = (now) => {
  if (paceInfoDialog.open) {
    requestAnimationFrame(updateBreathTimer);
    return;
  }

  while (currentPhaseElapsed(now) >= currentPhaseDuration()) {
    const phaseDuration = currentPhaseDuration();

    if (!phases[phaseIndex].isPause && !reducedMotion.matches) {
      activeAnimationTime += selectedDuration * 1000;
    }

    phaseStartedAt = now;
    phaseIndex = (phaseIndex + 1) % phases.length;
    enterCurrentPhase();
  }

  const phaseDuration = currentPhaseDuration();
  const phaseElapsed = currentPhaseElapsed(now);
  const secondsRemaining = Math.max(
    1,
    Math.ceil((phaseDuration - phaseElapsed) / 1000),
  );

  if (breathCount.textContent !== String(secondsRemaining)) {
    breathCount.textContent = String(secondsRemaining);
  }

  breathTimer.setAttribute(
    "aria-label",
    `${phases[phaseIndex].label}: ${secondsRemaining} ${
      secondsRemaining === 1 ? "second" : "seconds"
    } remaining`,
  );

  updateShaderTime(now);
  requestAnimationFrame(updateBreathTimer);
};

startBreathingCycle(phaseStartedAt);
requestAnimationFrame(updateBreathTimer);

reducedMotion.addEventListener("change", () => {
  startBreathingCycle(performance.now());
});

paceInfoButton.addEventListener("click", () => {
  const now = performance.now();
  updateShaderTime(now);
  dialogPauseStartedAt = now;

  document.getAnimations().forEach((animation) => {
    if (animation.effect?.getTiming().iterations === Infinity) {
      animation.pause();
      if (!phases[phaseIndex].isPause && !reducedMotion.matches) {
        animation.currentTime =
          activeAnimationTime +
          Math.min(activePhaseElapsed(now), selectedDuration * 1000);
      }
    }
  });

  paceInfoDialog.showModal();
});

paceInfoDialog.addEventListener("close", () => {
  if (dialogPauseStartedAt === null) {
    return;
  }

  phaseStartedAt += performance.now() - dialogPauseStartedAt;
  dialogPauseStartedAt = null;

  if (!phases[phaseIndex].isPause && !reducedMotion.matches) {
    document.getAnimations().forEach((animation) => {
      if (animation.effect?.getTiming().iterations === Infinity) {
        animation.play();
      }
    });
  }
});

paceInfoDialog.addEventListener("click", (event) => {
  if (event.target === paceInfoDialog) {
    paceInfoDialog.close();
  }
});

paceOptions.forEach((option) => {
  option.addEventListener("click", () => {
    const duration = Number(option.dataset.duration);

    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("Breathing preset has an invalid duration.");
    }

    document.documentElement.style.setProperty(
      "--breath-duration",
      `${duration}s`,
    );
    selectedDuration = duration;
    startBreathingCycle(performance.now());

    paceOptions.forEach((paceOption) => {
      paceOption.setAttribute(
        "aria-pressed",
        String(paceOption === option),
      );
    });
  });
});
