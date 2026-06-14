import { Errors } from './Errors.js';

export class ProgressReporter {
  constructor({ statusEl, versionEl, progressEl, logEl, bannerEl, connectBtn, flashBtn, modeSelectEl, modeRowEl }) {
    this.statusEl = statusEl;
    this.versionEl = versionEl;
    this.progressEl = progressEl;
    this.logEl = logEl;
    this.bannerEl = bannerEl;
    this.connectBtn = connectBtn;
    this.flashBtn = flashBtn;
    this.modeSelectEl = modeSelectEl;
    this.modeRowEl = modeRowEl;
    this.connected = false;
    this.busy = false;
  }

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  setVersion(text) {
    this.versionEl.textContent = text;
  }

  setProgress(value) {
    this.progressEl.value = Math.max(0, Math.min(1, value));
  }

  log(line) {
    this.logEl.textContent += line + '\n';
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  clearLog() {
    this.logEl.textContent = '';
  }

  setConnected(connected) {
    this.connected = connected;
    this._syncButtons();
  }

  setBusy(busy) {
    this.busy = busy;
    this._syncButtons();
  }

  _syncButtons() {
    this.connectBtn.disabled = this.busy;
    this.flashBtn.disabled = this.busy || !this.connected;
  }

  setModeOptions(modes) {
    if (!this.modeSelectEl) return;
    this.modeSelectEl.innerHTML = '';
    for (const mode of modes) {
      const opt = document.createElement('option');
      opt.value = mode.id;
      opt.textContent = mode.label;
      this.modeSelectEl.appendChild(opt);
    }
    if (this.modeRowEl) {
      this.modeRowEl.hidden = modes.length < 2;
    }
  }

  getSelectedModeId() {
    return this.modeSelectEl ? this.modeSelectEl.value : null;
  }

  showBanner(title, hint) {
    this.bannerEl.innerHTML = '';
    const t = document.createElement('strong');
    t.textContent = title;
    const p = document.createElement('p');
    p.textContent = hint;
    this.bannerEl.appendChild(t);
    this.bannerEl.appendChild(p);
    this.bannerEl.hidden = false;
  }

  hideBanner() {
    this.bannerEl.hidden = true;
    this.bannerEl.innerHTML = '';
  }

  error(err) {
    const { title, hint } = Errors.toUser(err);
    this.showBanner(`Error: ${title}`, hint);
    this.setStatus('Failed.');
    this.setProgress(0);
    this.setBusy(false);
  }

  reset() {
    this.hideBanner();
    this.setProgress(0);
    this.setStatus('Ready.');
  }
}
