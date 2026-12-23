const paceOptions = document.querySelectorAll(".pace-option");
const paceInfoButton = document.querySelector(".pace-info-trigger");
const paceInfoDialog = document.querySelector(".pace-info");
const paceInfoNote = document.querySelector(".pace-info-note");
const breathingCanvas = document.querySelector("canvas");
const breathPhase = document.querySelector(".breath-phase");
const breathCount = document.querySelector(".breath-count");
const breathTimer = document.querySelector(".breath-timer");
const sessionDurationSelect = document.querySelector(".session-duration-select");
const sessionStatus = document.querySelector(".session-status");
const sessionRemaining = document.querySelector(".session-remaining");
const sessionToggleButton = document.querySelector(".session-toggle");
const sessionToggleLabel = document.querySelector(".session-toggle-label");
const sessionPauseIcon = document.querySelector(".session-pause-icon");
const sessionResumeIcon = document.querySelector(".session-resume-icon");
const sessionStopButton = document.querySelector(".session-stop");
const sessionCompletion = document.querySelector(".session-completion");
const sessionRestartButton = document.querySelector(".session-restart");
const defaultDuration = Number.parseFloat(
  getComputedStyle(document.documentElement).getPropertyValue(
    "--breath-duration",
  ),
);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let activeReducedMotion = reducedMotion.matches;
const pauseDuration = Number(document.body.dataset.pauseDuration);
const selectedOption = Array.from(paceOptions).find(
  (option) => option.getAttribute("aria-pressed") === "true",
);
let selectedDuration = Number(selectedOption?.dataset.duration);
let selectedSessionDuration = Number(sessionDurationSelect.value) * 60_000;
let sessionState = "ready";
let sessionRemainingMs = selectedSessionDuration;
let sessionStartedAt = null;
let sessionPausedAt = null;
let pausedPhaseElapsed = 0;
const phases = [
  { label: "Inhale", isPause: false },
  { label: "Pause", isPause: true },
  { label: "Exhale", isPause: false },
  { label: "Pause", isPause: true },
];
let phaseIndex = 0;
let phaseStartedAt = performance.now();
let activeAnimationTime = 0;
let reducedPhaseOffset = 0;
let lastShaderTime = Number.NaN;
let dialogPauseStartedAt = null;
let breathTimerFrame = null;

if (!Number.isFinite(defaultDuration) || defaultDuration <= 0) {
  throw new Error("Default breathing duration is invalid.");
}

if (!Number.isFinite(pauseDuration) || pauseDuration <= 0) {
  throw new Error("Breathing pause duration is invalid.");
}

if (!Number.isFinite(selectedDuration) || selectedDuration <= 0) {
  throw new Error("Selected breathing preset has an invalid duration.");
}

if (!Number.isFinite(selectedSessionDuration) || selectedSessionDuration <= 0) {
  throw new Error("Selected session duration is invalid.");
}

paceInfoNote.textContent = `A ${pauseDuration}-second pause follows each inhale and exhale. Do not force the pause; breathe naturally if it feels uncomfortable.`;

const setBreathingAnimations = () => {
  const shouldPause =
    phases[phaseIndex].isPause ||
    reducedMotion.matches ||
    paceInfoDialog.open ||
    sessionState !== "running";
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
  const activeTime = reducedMotion.matches
    ? activeAnimationTime + reducedPhaseOffset
    : phase.isPause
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

const activePhaseElapsed = (now, useReducedMotion = activeReducedMotion) => {
  if (!useReducedMotion) {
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

const formatSessionTime = (durationMs) => {
  const totalSeconds = Math.ceil(Math.max(0, durationMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
};

const remainingSessionTime = (now) =>
  sessionState === "running" && sessionStartedAt !== null
    ? Math.max(0, sessionRemainingMs - (now - sessionStartedAt))
    : sessionRemainingMs;

const updateSessionClock = (remainingMs) => {
  const time = formatSessionTime(remainingMs);
  if (sessionRemaining.textContent !== time) {
    sessionRemaining.textContent = time;
    sessionRemaining.setAttribute("aria-label", `Session time remaining: ${time}`);
  }
};

const updateSessionControls = () => {
  const isActive = sessionState === "running" || sessionState === "paused";
  const isCompleted = sessionState === "completed";

  document.body.dataset.sessionState = sessionState;
  sessionDurationSelect.disabled = isActive;
  paceOptions.forEach((option) => {
    option.disabled = isActive;
  });
  sessionStatus.textContent = {
    ready: "Ready",
    running: "In session",
    paused: "Paused",
    completed: "Complete",
  }[sessionState];
  sessionRemaining.hidden = !isActive;
  sessionToggleButton.hidden = isCompleted;
  sessionToggleLabel.hidden = isActive || isCompleted;
  sessionPauseIcon.toggleAttribute("hidden", sessionState !== "running");
  sessionResumeIcon.toggleAttribute("hidden", sessionState !== "paused");
  if (sessionState === "running") {
    sessionToggleButton.setAttribute("aria-label", "Pause breathing session");
  } else if (sessionState === "paused") {
    sessionToggleButton.setAttribute("aria-label", "Resume breathing session");
  } else {
    sessionToggleButton.removeAttribute("aria-label");
  }
  sessionStopButton.hidden = !isActive;
  sessionCompletion.hidden = !isCompleted;
};

const pauseBreathingAnimationsAtCurrentTime = (now) => {
  updateShaderTime(now);
  const isActivePhase = !phases[phaseIndex].isPause && !reducedMotion.matches;
  const animationTime = isActivePhase
    ? activeAnimationTime +
      Math.min(activePhaseElapsed(now), selectedDuration * 1000)
    : activeAnimationTime;

  document.getAnimations().forEach((animation) => {
    if (animation.effect?.getTiming().iterations === Infinity) {
      animation.pause();
      if (isActivePhase) {
        animation.currentTime = animationTime;
      }
    }
  });
};

const resumeBreathingAnimations = (restorePausedPhase = false) => {
  if (
    sessionState !== "running" ||
    phases[phaseIndex].isPause ||
    reducedMotion.matches ||
    paceInfoDialog.open
  ) {
    return;
  }

  document.getAnimations().forEach((animation) => {
    if (animation.effect?.getTiming().iterations === Infinity) {
      if (restorePausedPhase) {
        animation.currentTime =
          activeAnimationTime +
          Math.min(pausedPhaseElapsed, selectedDuration * 1000);
      }
      animation.play();
    }
  });
  pausedPhaseElapsed = 0;
};

const enterCurrentPhase = () => {
  breathPhase.textContent = phases[phaseIndex].label;
  setBreathingAnimations();
  updateShaderTime(phaseStartedAt);
};

const startBreathingCycle = (now) => {
  phaseIndex = 0;
  phaseStartedAt = now;
  activeAnimationTime = 0;
  reducedPhaseOffset = 0;
  pausedPhaseElapsed = 0;
  if (paceInfoDialog.open) {
    dialogPauseStartedAt = now;
  }
  breathCount.textContent = String(selectedDuration);
  enterCurrentPhase();
};

const resetBreathingCycle = (now) => {
  phaseIndex = 0;
  phaseStartedAt = now;
  activeAnimationTime = 0;
  reducedPhaseOffset = 0;
  pausedPhaseElapsed = 0;
  breathPhase.textContent = "Ready";
  breathCount.textContent = "—";
  breathTimer.setAttribute("aria-label", "Waiting for session to start");
  setBreathingAnimations();
  updateShaderTime(now);
};

const startSession = () => {
  const now = performance.now();
  sessionState = "running";
  sessionRemainingMs = selectedSessionDuration;
  sessionStartedAt = now;
  sessionPausedAt = null;
  updateSessionControls();
  updateSessionClock(sessionRemainingMs);
  startBreathingCycle(now);
  scheduleBreathTimer();
};

const pauseSession = () => {
  const now = performance.now();
  stopBreathTimer();
  sessionRemainingMs = remainingSessionTime(now);
  sessionStartedAt = null;
  sessionPausedAt = now;
  pausedPhaseElapsed = phases[phaseIndex].isPause
    ? 0
    : activePhaseElapsed(now);
  sessionState = "paused";
  pauseBreathingAnimationsAtCurrentTime(now);
  updateSessionControls();
  updateSessionClock(sessionRemainingMs);
};

const resumeSession = () => {
  const now = performance.now();
  if (sessionPausedAt !== null) {
    if (phases[phaseIndex].isPause) {
      phaseStartedAt += now - sessionPausedAt;
    } else if (reducedMotion.matches) {
      phaseStartedAt = now - pausedPhaseElapsed;
    }
  }
  sessionState = "running";
  sessionStartedAt = now;
  sessionPausedAt = null;
  resumeBreathingAnimations(true);
  updateSessionControls();
  scheduleBreathTimer();
};

const stopSession = () => {
  stopBreathTimer();
  sessionState = "ready";
  sessionRemainingMs = selectedSessionDuration;
  sessionStartedAt = null;
  sessionPausedAt = null;
  updateSessionControls();
  resetBreathingCycle(performance.now());
};

const completeSession = (now) => {
  sessionState = "completed";
  sessionRemainingMs = 0;
  sessionStartedAt = null;
  sessionPausedAt = null;
  pauseBreathingAnimationsAtCurrentTime(now);
  breathPhase.textContent = "Complete";
  breathCount.textContent = "—";
  breathTimer.setAttribute("aria-label", "Session complete");
  updateSessionControls();
};

const updateBreathTimer = (now) => {
  breathTimerFrame = null;
  if (paceInfoDialog.open || sessionState !== "running") {
    return;
  }

  const sessionTimeRemaining = remainingSessionTime(now);
  if (sessionTimeRemaining <= 0) {
    completeSession(now);
    return;
  }
  updateSessionClock(sessionTimeRemaining);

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
  scheduleBreathTimer();
};

const scheduleBreathTimer = () => {
  if (
    breathTimerFrame === null &&
    sessionState === "running" &&
    !paceInfoDialog.open
  ) {
    breathTimerFrame = requestAnimationFrame(updateBreathTimer);
  }
};

const stopBreathTimer = () => {
  if (breathTimerFrame !== null) {
    cancelAnimationFrame(breathTimerFrame);
    breathTimerFrame = null;
  }
};

updateSessionControls();
resetBreathingCycle(phaseStartedAt);
updateSessionClock(sessionRemainingMs);

reducedMotion.addEventListener("change", () => {
  const now = performance.now();
  const wasReducedMotion = activeReducedMotion;
  const isReducedMotion = reducedMotion.matches;
  stopBreathTimer();

  if (sessionState === "running" || sessionState === "paused") {
    const phaseNow =
      sessionState === "paused" && sessionPausedAt !== null
        ? sessionPausedAt
        : paceInfoDialog.open && dialogPauseStartedAt !== null
          ? dialogPauseStartedAt
          : now;
    const phaseElapsed =
      sessionState === "paused"
        ? phases[phaseIndex].isPause
          ? Math.max(0, phaseNow - phaseStartedAt)
          : pausedPhaseElapsed
        : phases[phaseIndex].isPause
          ? Math.max(0, phaseNow - phaseStartedAt)
          : activePhaseElapsed(phaseNow, wasReducedMotion);

    activeReducedMotion = isReducedMotion;
    phaseStartedAt = phaseNow - phaseElapsed;
    if (sessionState === "paused") {
      pausedPhaseElapsed = phaseElapsed;
    }
    reducedPhaseOffset =
      isReducedMotion && !wasReducedMotion && !phases[phaseIndex].isPause
        ? phaseElapsed
        : isReducedMotion
          ? reducedPhaseOffset
          : 0;

    document.getAnimations().forEach((animation) => {
      if (animation.effect?.getTiming().iterations === Infinity) {
        animation.currentTime =
          activeAnimationTime +
          (phases[phaseIndex].isPause ? 0 : phaseElapsed);
        animation.pause();
      }
    });

    if (
      sessionState === "running" &&
      !isReducedMotion &&
      !paceInfoDialog.open
    ) {
      resumeBreathingAnimations();
    }
    if (sessionState === "running" && !paceInfoDialog.open) {
      updateShaderTime(now);
    }
    scheduleBreathTimer();
  } else if (sessionState === "ready") {
    activeReducedMotion = isReducedMotion;
    reducedPhaseOffset = 0;
    resetBreathingCycle(now);
  } else {
    activeReducedMotion = isReducedMotion;
    reducedPhaseOffset = 0;
    document.getAnimations().forEach((animation) => {
      if (animation.effect?.getTiming().iterations === Infinity) {
        animation.pause();
      }
    });
  }
});

paceInfoButton.addEventListener("click", () => {
  const now = performance.now();
  stopBreathTimer();
  dialogPauseStartedAt = now;
  pauseBreathingAnimationsAtCurrentTime(now);
  paceInfoDialog.showModal();
});

paceInfoDialog.addEventListener("close", () => {
  if (dialogPauseStartedAt === null) {
    return;
  }

  const pausedFor = performance.now() - dialogPauseStartedAt;
  phaseStartedAt += pausedFor;
  if (sessionStartedAt !== null) {
    sessionStartedAt += pausedFor;
  }
  if (sessionPausedAt !== null) {
    sessionPausedAt += pausedFor;
  }
  dialogPauseStartedAt = null;
  resumeBreathingAnimations();
  scheduleBreathTimer();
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
    if (sessionState === "running") {
      startBreathingCycle(performance.now());
    } else if (sessionState === "ready") {
      resetBreathingCycle(performance.now());
    }

    paceOptions.forEach((paceOption) => {
      paceOption.setAttribute(
        "aria-pressed",
        String(paceOption === option),
      );
    });
  });
});

sessionDurationSelect.addEventListener("change", () => {
  const durationMinutes = Number(sessionDurationSelect.value);
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new Error("Session duration must be a positive number.");
  }

  selectedSessionDuration = durationMinutes * 60_000;
  sessionRemainingMs = selectedSessionDuration;
  updateSessionClock(sessionRemainingMs);
});

sessionToggleButton.addEventListener("click", () => {
  if (sessionState === "running") {
    pauseSession();
  } else if (sessionState === "paused") {
    resumeSession();
  } else if (sessionState === "ready") {
    startSession();
  }
});

sessionStopButton.addEventListener("click", stopSession);
sessionRestartButton.addEventListener("click", startSession);
