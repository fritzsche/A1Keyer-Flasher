import { Errors } from './Errors.js';

export class SerialConnector {
  static isSupported() {
    return 'serial' in navigator;
  }

  static isInsecureContext() {
    return !window.isSecureContext;
  }

  static checkSupport() {
    if (SerialConnector.isInsecureContext()) throw Errors.insecureContext;
    if (!SerialConnector.isSupported()) throw Errors.unsupportedBrowser;
  }

  async request() {
    try {
      this.port = await navigator.serial.requestPort();
    } catch (e) {
      if (e.name === 'NotFoundError') throw Errors.userCancelled;
      throw e;
    }
  }

  // Replace the held port with a different one (used after a USB-CDC
  // device re-enumerates and the old port path is stale). Returns
  // false if the granted-port list is empty.
  async refreshFromGranted() {
    const ports = await navigator.serial.getPorts();
    if (ports.length === 0) return false;
    this.port = ports[0];
    return true;
  }

  async close() {
    if (this.port) {
      try { await this.port.close(); } catch {}
    }
    this.port = null;
  }

  getPort() {
    return this.port;
  }
}
