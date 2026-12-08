// generate-icons.mjs: makes the app's icon files (placeholder design: two gold rings on maroon).
//
// Run it with:  npm run icons
// You only need to run it again if the icon design below changes.
//
// How it works, step by step:
//   1. The icon is drawn once as an SVG (a "vector" drawing written as text, sharp at any size).
//   2. Playwright's Chromium (already installed for tests) opens it and takes exact-size
//      screenshots, giving the PNG files phones need. No extra drawing library required.
//
// Files created:
//   public/favicon.svg                 browser tab icon
//   public/icons/icon-192.png          Android home screen (small)
//   public/icons/icon-512.png          Android home screen (large) and splash screen
//   public/icons/icon-maskable-512.png Android "adaptive" icon (Android may crop it to a circle)
//   public/icons/apple-touch-icon.png  iPhone home screen (180 x 180)

import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

// The app's colours (same as src/styles.css).
const MAROON = '#7a1f3d';
const GOLD = '#e9b949';

// Draws the icon. "rounded" = rounded corners (normal icon);
// "scale" shrinks the rings so they stay inside Android's crop circle for maskable icons.
function iconSvg({ rounded, scale }) {
  const corner = rounded ? 96 : 0;
  // The rings are drawn around the centre (256, 256) of a 512 x 512 canvas.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${corner}" fill="${MAROON}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)"
     fill="none" stroke="${GOLD}" stroke-width="28">
    <circle cx="206" cy="270" r="104"/>
    <circle cx="306" cy="270" r="104"/>
    <path d="M306 118 l-26 -34 h52 z" fill="${GOLD}" stroke-width="6"/>
  </g>
</svg>`;
}

// The list of files to make: [file path, size in pixels, design options].
const PNG_ICONS = [
  ['public/icons/icon-192.png', 192, { rounded: true, scale: 1 }],
  ['public/icons/icon-512.png', 512, { rounded: true, scale: 1 }],
  // Maskable: square corners, rings shrunk to fit the 80% "safe zone" Android keeps.
  ['public/icons/icon-maskable-512.png', 512, { rounded: false, scale: 0.75 }],
  // iPhone rounds the corners itself, so give it a full square.
  ['public/icons/apple-touch-icon.png', 180, { rounded: false, scale: 0.85 }],
];

// Step 1: write the SVG favicon (browsers can use SVG directly).
await mkdir('public/icons', { recursive: true });
await writeFile('public/favicon.svg', iconSvg({ rounded: true, scale: 1 }) + '\n');

// Step 2: open a headless (invisible) Chromium and screenshot each PNG size.
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [filePath, size, options] of PNG_ICONS) {
    // Make the browser window exactly the icon size.
    await page.setViewportSize({ width: size, height: size });
    // Show the SVG filling the whole window, with no margins.
    const svgBase64 = Buffer.from(iconSvg(options)).toString('base64');
    await page.setContent(
      `<html><body style="margin:0"><img src="data:image/svg+xml;base64,${svgBase64}" ` +
        `width="${size}" height="${size}" style="display:block"></body></html>`,
    );
    // omitBackground keeps the rounded corners transparent instead of white.
    await page.screenshot({ path: filePath, omitBackground: true });
    console.log(`Created ${filePath} (${size} x ${size})`);
  }
} finally {
  // Always close the browser, even if something failed.
  await browser.close();
}
