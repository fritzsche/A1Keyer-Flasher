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
