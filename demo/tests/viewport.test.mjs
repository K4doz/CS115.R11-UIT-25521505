import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HUD_SCALE_MIN,
  HUD_SCALE_MAX,
  HUD_SCALE_DEFAULT,
  clampHudScale,
  classifyAspectRatio,
  classifyDevice,
  resolveViewportProfile,
  computeStageBox,
} from '../js/viewport.js';

test('clampHudScale bounds values safely and handles non-finite inputs', () => {
  assert.equal(clampHudScale(0.2), HUD_SCALE_MIN);
  assert.equal(clampHudScale(2.5), HUD_SCALE_MAX);
  assert.equal(clampHudScale(1.156), 1.16);
  assert.equal(clampHudScale(Number.NaN), HUD_SCALE_DEFAULT);
  assert.equal(clampHudScale(undefined), HUD_SCALE_DEFAULT);
});

test('classifyAspectRatio identifies 21:9, 19.5:9, 16:9, and 4:3 in both orientations', () => {
  assert.equal(classifyAspectRatio(2560, 1080).ratioKey, '21:9');
  assert.equal(classifyAspectRatio(2560, 1080).orientation, 'landscape');

  assert.equal(classifyAspectRatio(844, 390).ratioKey, '19.5:9');
  assert.equal(classifyAspectRatio(390, 844).ratioKey, '19.5:9');
  assert.equal(classifyAspectRatio(390, 844).orientation, 'portrait');

  assert.equal(classifyAspectRatio(1920, 1080).ratioKey, '16:9');
  assert.equal(classifyAspectRatio(375, 667).ratioKey, '16:9');

  assert.equal(classifyAspectRatio(1024, 768).ratioKey, '4:3');
  assert.equal(classifyAspectRatio(768, 1024).ratioKey, '4:3');
  assert.equal(classifyAspectRatio(1600, 1200).ratioKey, '4:3');
});

test('classifyDevice distinguishes Desktop, Tablet, and Phone cleanly', () => {
  // Phones
  assert.equal(classifyDevice(390, 844), 'phone');
  assert.equal(classifyDevice(844, 390), 'phone');
  assert.equal(classifyDevice(375, 667), 'phone');
  assert.equal(classifyDevice(667, 375), 'phone');

  // Tablets
  assert.equal(classifyDevice(768, 1024), 'tablet');
  assert.equal(classifyDevice(1024, 768), 'tablet');
  assert.equal(classifyDevice(820, 1180), 'tablet');
  assert.equal(classifyDevice(1133, 744), 'tablet');

  // Desktops
  assert.equal(classifyDevice(1280, 720), 'desktop');
  assert.equal(classifyDevice(1440, 900), 'desktop');
  assert.equal(classifyDevice(1920, 1080), 'desktop');
  assert.equal(classifyDevice(2560, 1080), 'desktop');
  assert.equal(classifyDevice(1600, 1200), 'desktop');
});

test('resolveViewportProfile assigns appropriate layoutMode and auto-framing', () => {
  // Auto 16:9 Desktop
  const desk16 = resolveViewportProfile(1440, 900);
  assert.equal(desk16.isFramed, false);
  assert.equal(desk16.device, 'desktop');
  assert.equal(desk16.ratioKey, '16:9');
  assert.equal(desk16.layoutMode, 'split-standard');

  // Auto 21:9 Ultrawide Desktop
  const desk21 = resolveViewportProfile(2560, 1080);
  assert.equal(desk21.ratioKey, '21:9');
  assert.equal(desk21.layoutMode, 'split-wide');

  // Auto 4:3 Desktop projector
  const desk43 = resolveViewportProfile(1400, 1050);
  assert.equal(desk43.ratioKey, '4:3');
  assert.equal(desk43.layoutMode, 'split-4x3');

  // Auto 19.5:9 Phone Landscape
  const phoneLand = resolveViewportProfile(844, 390);
  assert.equal(phoneLand.device, 'phone');
  assert.equal(phoneLand.ratioKey, '19.5:9');
  assert.equal(phoneLand.layoutMode, 'split-compact');

  // Auto 19.5:9 Phone Portrait
  const phonePort = resolveViewportProfile(390, 844);
  assert.equal(phonePort.device, 'phone');
  assert.equal(phonePort.layoutMode, 'stacked');

  // Preview mode: Phone 19.5:9 on a 1920x1080 desktop monitor
  const previewPhone = resolveViewportProfile(1920, 1080, {
    deviceMode: 'phone',
    ratioMode: '19.5:9',
    orientationMode: 'portrait',
    hudScale: 1.1,
  });
  assert.equal(previewPhone.isFramed, true);
  assert.equal(previewPhone.device, 'phone');
  assert.equal(previewPhone.orientation, 'portrait');
  assert.equal(previewPhone.layoutMode, 'stacked');
  assert.ok(previewPhone.frameW <= 440);
  assert.ok(previewPhone.frameH <= 1080);
  assert.ok(Math.abs(previewPhone.frameH / previewPhone.frameW - 19.5 / 9) < 0.05);
});

test('computeStageBox keeps particle stage within bounds without overlapping HUD', () => {
  const virtH = 1080;

  // Stacked portrait phone (19.5:9 -> virtW = (390/844)*1080 ≈ 499)
  const phonePort = resolveViewportProfile(390, 844);
  const portraitVirtW = (390 / 844) * virtH;
  const boxPort = computeStageBox(portraitVirtW, virtH, phonePort, false);
  assert.ok(Math.abs(boxPort.cx - portraitVirtW * 0.5) < 1e-6);
  assert.ok(boxPort.cy < virtH * 0.40);
  assert.ok(boxPort.radius > 0 && boxPort.radius < portraitVirtW * 0.5);

  // 4:3 Desktop shifts right of editorial column
  const desk43 = resolveViewportProfile(1400, 1050);
  const box43 = computeStageBox(1440, virtH, desk43, false);
  assert.ok(box43.cx > 1440 * 0.65);

  // HUD hidden centers stage
  const boxHidden = computeStageBox(1920, virtH, desk43, true);
  assert.equal(boxHidden.cx, 960);
});
