/**
 * Pure viewport classification, aspect-ratio framing (21:9, 19.5:9, 16:9, 4:3),
 * device adaptation (Desktop, Tablet, Phone), HUD scale clamping, and particle stage geometry.
 */

export const HUD_SCALE_MIN = 0.5;
export const HUD_SCALE_MAX = 2.5;
export const HUD_SCALE_STEP = 0.1;
// 140% of the original HUD reads better on a projector; the readout shows it as 140%
export const HUD_SCALE_DEFAULT = 1.4;

export const ASPECT_RATIOS = Object.freeze({
  '21:9': 21 / 9,
  '19.5:9': 19.5 / 9,
  '16:9': 16 / 9,
  '4:3': 4 / 3,
});

export function clampHudScale(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return HUD_SCALE_DEFAULT;
  }
  const clamped = Math.max(HUD_SCALE_MIN, Math.min(HUD_SCALE_MAX, value));
  return Math.round(clamped * 100) / 100;
}

export function classifyAspectRatio(width, height) {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const longSide = Math.max(safeW, safeH);
  const shortSide = Math.min(safeW, safeH);
  const ratio = longSide / shortSide;
  const orientation = safeW >= safeH ? 'landscape' : 'portrait';

  let ratioKey = '4:3';
  if (ratio >= 2.25) ratioKey = '21:9';
  else if (ratio >= 1.96) ratioKey = '19.5:9';
  else if (ratio >= 1.56) ratioKey = '16:9';

  return Object.freeze({
    ratioKey,
    orientation,
    numericRatio: safeW / safeH,
  });
}

export function classifyDevice(width, height) {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const shortSide = Math.min(safeW, safeH);
  const longSide = Math.max(safeW, safeH);

  if (shortSide <= 520) return 'phone';
  if (safeW < safeH && safeW <= 920) return 'tablet';
  if (longSide <= 1180 && shortSide <= 860) return 'tablet';
  return 'desktop';
}

function fitPreviewFrame(windowW, windowH, targetAspect, device, orientation) {
  const padW = Math.max(240, windowW - 24);
  const padH = Math.max(240, windowH - 24);

  let maxW = padW;
  let maxH = padH;
  if (device === 'phone') {
    if (orientation === 'portrait') {
      maxW = Math.min(padW, 430);
      maxH = Math.min(padH, 932);
    } else {
      maxW = Math.min(padW, 932);
      maxH = Math.min(padH, 430);
    }
  } else if (device === 'tablet') {
    if (orientation === 'portrait') {
      maxW = Math.min(padW, 834);
      maxH = Math.min(padH, 1180);
    } else {
      maxW = Math.min(padW, 1180);
      maxH = Math.min(padH, 834);
    }
  }

  let frameW = maxW;
  let frameH = frameW / targetAspect;
  if (frameH > maxH) {
    frameH = maxH;
    frameW = frameH * targetAspect;
  }

  return {
    frameW: Math.round(Math.min(windowW, Math.max(180, frameW))),
    frameH: Math.round(Math.min(windowH, Math.max(180, frameH))),
  };
}

function computeAutoScale(device, ratioKey, orientation, frameH) {
  let base = 1.0;
  if (device === 'phone') {
    base = orientation === 'portrait' ? 0.86 : 0.75;
  } else if (device === 'tablet') {
    base = orientation === 'portrait' ? 0.94 : 0.88;
  } else if (ratioKey === '21:9') {
    base = 1.05;
  } else if (ratioKey === '4:3') {
    base = 0.92;
  }

  if (orientation === 'landscape' && frameH < 720 && device !== 'phone') {
    base *= Math.max(0.8, frameH / 720);
  }
  return Math.round(base * 100) / 100;
}

export function resolveViewportProfile(windowW, windowH, settings = {}) {
  const safeW = Math.max(280, windowW);
  const safeH = Math.max(280, windowH);
  const {
    deviceMode = 'auto',
    ratioMode = 'auto',
    orientationMode = 'auto',
    hudScale = HUD_SCALE_DEFAULT,
  } = settings;

  const userScale = clampHudScale(hudScale);
  const detectedRatio = classifyAspectRatio(safeW, safeH);
  const detectedDevice = classifyDevice(safeW, safeH);

  const isFramed = deviceMode !== 'auto' || ratioMode !== 'auto' || orientationMode !== 'auto';
  const device = deviceMode !== 'auto' ? deviceMode : detectedDevice;
  const ratioKey = ratioMode !== 'auto' ? ratioMode : detectedRatio.ratioKey;

  let orientation = detectedRatio.orientation;
  if (orientationMode !== 'auto') {
    orientation = orientationMode;
  } else if (isFramed) {
    orientation = device === 'phone' ? 'portrait' : 'landscape';
  }

  let frameW = safeW;
  let frameH = safeH;
  if (isFramed) {
    const baseAspect = ASPECT_RATIOS[ratioKey] ?? ASPECT_RATIOS['16:9'];
    const targetAspect = orientation === 'portrait' ? 1 / baseAspect : baseAspect;
    const fitted = fitPreviewFrame(safeW, safeH, targetAspect, device, orientation);
    frameW = fitted.frameW;
    frameH = fitted.frameH;
  }

  let layoutMode = 'split-standard';
  if (orientation === 'portrait') {
    layoutMode = 'stacked';
  } else if (device === 'phone' || frameH <= 520 || (ratioKey === '4:3' && frameW <= 1100)) {
    layoutMode = 'split-compact';
  } else if (ratioKey === '21:9' && frameW >= 1200) {
    layoutMode = 'split-wide';
  } else if (ratioKey === '4:3') {
    layoutMode = 'split-4x3';
  }

  const autoScale = computeAutoScale(device, ratioKey, orientation, frameH);
  const effectiveScale = Math.round(Math.max(0.4, Math.min(2.7, autoScale * userScale)) * 1000) / 1000;

  return Object.freeze({
    device,
    ratioKey,
    orientation,
    layoutMode,
    isFramed,
    frameW,
    frameH,
    autoScale,
    userScale,
    effectiveScale,
  });
}

export function computeStageBox(virtW, virtH, profile, hudHidden = false) {
  if (hudHidden || !profile) {
    return Object.freeze({
      cx: virtW * 0.5,
      cy: virtH * 0.51,
      radius: Math.max(160, Math.min(virtW * 0.4, virtH * 0.37)),
    });
  }

  if (profile.layoutMode === 'stacked') {
    return Object.freeze({
      cx: virtW * 0.5,
      cy: virtH * 0.295,
      radius: Math.max(130, Math.min(virtW * 0.38, virtH * 0.215)),
    });
  }

  if (profile.layoutMode === 'split-wide') {
    return Object.freeze({
      cx: virtW * 0.625,
      cy: virtH * 0.51,
      radius: Math.max(200, Math.min(virtW * 0.28, virtH * 0.37)),
    });
  }

  if (profile.layoutMode === 'split-4x3' || profile.ratioKey === '4:3') {
    return Object.freeze({
      cx: virtW * 0.68,
      cy: virtH * 0.51,
      radius: Math.max(170, Math.min(virtW * 0.265, virtH * 0.315)),
    });
  }

  if (profile.layoutMode === 'split-compact') {
    return Object.freeze({
      cx: virtW * 0.675,
      cy: virtH * 0.525,
      radius: Math.max(160, Math.min(virtW * 0.28, virtH * 0.34)),
    });
  }

  return Object.freeze({
    cx: virtW * 0.655,
    cy: virtH * 0.51,
    radius: Math.max(200, Math.min(virtW * 0.31, virtH * 0.355)),
  });
}
