import { ESPLoader, Transport } from 'esptool-js';
import { SerialConnector } from './SerialConnector.js';
import { FirmwareDownloader } from './FirmwareDownloader.js';
import { Errors } from './Errors.js';

const DEFAULT_MODE_LABELS = {
  full: 'Full flash (recommended for new devices, erases stored data)',
  app: 'App update only (preserves your saved settings)',
};

export class Flasher {
  constructor({ config, ui }) {
    this.config = config;
    this.ui = ui;
    this.serial = new SerialConnector();
    this.downloader = new FirmwareDownloader();
    this.manifest = null;
    this.modes = [];
    this._wire();
  }

  async init() {
    try {
      this.manifest = await this._loadManifest();
      this.modes = this.manifest.modes;
      if (this.modes.length === 0) throw Errors.noValidMode;
      this.ui.setModeOptions(this.modes);
      this._renderVersion(this._currentMode());
    } catch (e) {
      this.ui.error(e);
      this.ui.setBusy(true);
      this.ui.setVersion('Firmware: unknown');
    }
  }

  async _loadManifest() {
    let res;
    try {
      res = await fetch('./manifest.json', { cache: 'no-cache' });
    } catch {
      throw Errors.manifestMissing;
    }
    if (res.status === 404) throw Errors.manifestMissing;
    if (!res.ok) throw Errors.network;
    try {
      const m = await res.json();
      if (typeof m.version !== 'string' || !Array.isArray(m.modes) || m.modes.length === 0) {
        throw new Error('missing fields');
      }
      for (const mode of m.modes) {
        if (
          typeof mode.id !== 'string' ||
          typeof mode.filename !== 'string' ||
          typeof mode.size !== 'number' ||
          typeof mode.sha256 !== 'string' ||
          typeof mode.offset !== 'string' ||
          typeof mode.eraseAll !== 'boolean'
        ) {
          throw new Error('invalid mode');
        }
        mode.address = parseInt(mode.offset, 16);
        if (!Number.isFinite(mode.address)) throw new Error('invalid offset');
        if (!mode.label) mode.label = DEFAULT_MODE_LABELS[mode.id] || mode.id;
      }
      return m;
    } catch {
      throw Errors.manifestCorrupt;
    }
  }

  _wire() {
    this.ui.connectBtn.addEventListener('click', () => this.connect());
    this.ui.flashBtn.addEventListener('click', () => this.flash());
    if (this.ui.modeSelectEl) {
      this.ui.modeSelectEl.addEventListener('change', () => {
        this._renderVersion(this._currentMode());
      });
    }
  }

  _currentMode() {
    const id = this.ui.getSelectedModeId();
    return this.modes.find((m) => m.id === id) || this.modes[0];
  }

  _renderVersion(mode) {
    if (!mode) {
      this.ui.setVersion('Firmware: unknown');
      return;
    }
    const kb = (mode.size / 1024).toFixed(0);
    this.ui.setVersion(`Firmware ${this.manifest.version} — ${mode.label} (${kb} KB)`);
  }

  async connect() {
    let success = false;
    try {
      this.ui.reset();
      this.ui.setBusy(true);
      this.ui.setStatus('Selecting port…');

      SerialConnector.checkSupport();
      await this.serial.request();

      success = true;
      const mode = this._currentMode();
      this.ui.setStatus(`Connected. Click "Flash" to install ${this.manifest?.version ?? 'the firmware'} (${mode?.label ?? 'selected mode'}).`);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.ui.setConnected(success);
      this.ui.setBusy(false);
    }
  }

  async flash() {
    if (!this.manifest) {
      this.ui.error(Errors.manifestMissing);
      return;
    }
    const mode = this._currentMode();
    if (!mode) {
      this.ui.error(Errors.noValidMode);
      return;
    }

    let transport = null;
    try {
      this.ui.reset();
      this.ui.setBusy(true);
      this.ui.setStatus('Downloading firmware…');
      this.ui.log(`Mode: ${mode.label}`);
      this.ui.log(`File: ${mode.filename} (${mode.size.toLocaleString()} bytes)`);
      this.ui.log(`Offset: ${mode.offset}, eraseAll: ${mode.eraseAll}`);
      this.ui.log(`Expected SHA-256: ${mode.sha256}`);

      const data = await this.downloader.download(
        `./${mode.filename}`,
        (received, total) => {
          this.ui.setProgress((received / total) * 0.5);
          this.ui.setStatus(`Downloading… ${(received / 1024).toFixed(0)} / ${(total / 1024).toFixed(0)} KB`);
        }
      );

      this.ui.setStatus('Verifying checksum…');
      const { ok, actual } = await this.downloader.verifySha256(data, mode.sha256);
      if (!ok) {
        this.ui.log(`Expected: ${mode.sha256}`);
        this.ui.log(`Actual:   ${actual}`);
        throw Errors.checksumMismatch;
      }
      this.ui.log('Checksum OK.');

      this.ui.setStatus('Putting device into download mode…');
      await this._triggerUsbCdcDownloadMode();

      this.ui.setStatus('Connecting to chip…');
      transport = new Transport(this.serial.getPort());
      const esploader = new ESPLoader({
        transport,
        baudrate: this.config.flash.baud,
        terminal: this._terminal(),
        debugLogging: false,
      });

      const chip = await esploader.main('no_reset');
      this.ui.log(`Chip: ${chip}`);
      if (!chip.toLowerCase().includes(this.config.expectedChip.toLowerCase())) {
        throw Errors.wrongChip;
      }

      this.ui.setStatus('Writing flash…');
      await esploader.writeFlash({
        fileArray: [{ data: new Uint8Array(data), address: mode.address }],
        flashMode: this.config.flash.mode,
        flashFreq: this.config.flash.freq,
        flashSize: this.config.flash.size,
        eraseAll: mode.eraseAll,
        compress: true,
        reportProgress: (fileIndex, written, total) => {
          this.ui.setProgress(0.5 + (written / total) * 0.5);
          this.ui.setStatus(`Writing… ${(written / 1024).toFixed(0)} / ${(total / 1024).toFixed(0)} KB`);
        },
      });

      await esploader.after('hard_reset');
      this.ui.setProgress(1);
      this.ui.setStatus('Done. Unplug the USB cable for ~5 seconds, then plug it back in — ESP32-S3 boards with native USB-CDC do not always honor the in-band post-flash reset.');
      this.ui.log('Flash complete. Power-cycle the device to boot into the new firmware.');
    } catch (e) {
      this.ui.error(e);
    } finally {
      if (transport) {
        try { await transport.disconnect(); } catch {}
      }
      this.ui.setConnected(false);
      this.ui.setBusy(false);
    }
  }

  _terminal() {
    const log = (line) => this.ui.log(line);
    return {
      clean: () => this.ui.clearLog(),
      writeLine: (line) => log(line),
      write: (chunk) => log(chunk.replace(/\r/g, '\r')),
    };
  }

  async _triggerUsbCdcDownloadMode() {
    const port = this.serial.getPort();
    try {
      await port.open({ baudRate: 1200 });
    } catch (e) {
      this.ui.log(`Note: 1200-baud open rejected (${e.name}); relying on esptool-js reset.`);
    }
    try { await port.close(); } catch {}
    await new Promise((r) => setTimeout(r, 1500));
  }
}
