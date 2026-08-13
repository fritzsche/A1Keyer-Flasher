import { config } from './config.js';
import { Errors } from './Errors.js';
import { SerialConnector } from './SerialConnector.js';
import { ProgressReporter } from './ProgressReporter.js';
import { Flasher } from './Flasher.js';

const $ = (id) => document.getElementById(id);

document.addEventListener('DOMContentLoaded', () => {
  const ui = new ProgressReporter({
    statusEl: $('status'),
    versionEl: $('firmware-info'),
    progressEl: $('progress'),
    logEl: $('log'),
    bannerEl: $('banner'),
    connectBtn: $('connect'),
    flashBtn: $('flash'),
    modeSelectEl: $('mode'),
    modeRowEl: $('mode-row'),
    versionSelectEl: $('version'),
    versionRowEl: $('version-row'),
  });

  if (SerialConnector.isInsecureContext()) {
    ui.showBanner(Errors.insecureContext.title, Errors.insecureContext.hint);
    ui.setBusy(true);
  } else if (!SerialConnector.isSupported()) {
    ui.showBanner(Errors.unsupportedBrowser.title, Errors.unsupportedBrowser.hint);
    ui.setBusy(true);
  } else {
    ui.flashBtn.disabled = true;
  }

  const flasher = new Flasher({ config, ui });
  flasher.init();
});
