class AppError extends Error {
  constructor(title, hint) {
    super(title);
    this.title = title;
    this.hint = hint;
  }
}

export class Errors {
  static unsupportedBrowser = new AppError(
    'Browser not supported',
    'A1Keyer Web Flasher needs Chrome or Edge (desktop or Android with the WebSerial polyfill). Firefox and Safari do not support WebSerial.'
  );

  static insecureContext = new AppError(
    'Insecure context',
    'This page must be served over HTTPS or from http://localhost. file:// URLs and other schemes do not expose WebSerial.'
  );

  static userCancelled = new AppError(
    'No device selected',
    'You dismissed the device picker. Click "Connect" again and choose your Cardputer ADV.'
  );

  static manifestMissing = new AppError(
    'manifest.json not found',
    'The flasher could not load its manifest. Make sure you are serving the flasher folder (not opening the HTML file directly), and that manifest.json is present.'
  );

  static manifestCorrupt = new AppError(
    'manifest.json is invalid',
    'The manifest file is not valid JSON. Try re-running scripts/vendor.sh, or pull the latest flasher version.'
  );

  static checksumMismatch = new AppError(
    'Checksum mismatch',
    'The downloaded firmware does not match the SHA-256 in manifest.json. Try re-running scripts/vendor.sh and reloading this page.'
  );

  static noValidMode = new AppError(
    'No flash modes in manifest',
    'The manifest lists no flash modes. This is a build error — re-run scripts/vendor.sh, or pull the latest flasher version.'
  );

  static network = new AppError(
    'Network error',
    'Could not load manifest.json or firmware.bin. Check your connection and try again.'
  );

  static wrongChip = new AppError(
    'Wrong chip',
    'A1Keyer is built for the ESP32-S3 (M5Stack Cardputer ADV). The connected device reports a different chip.'
  );

  static flashFailed(cause) {
    return new AppError(
      'Flash failed',
      `The firmware could not be written: ${cause?.message || cause}. Make sure the device is in download mode (hold BOOT while pressing RESET) and try again.`
    );
  }

  static chipSyncFailed = new AppError(
    'Device did not respond',
    'esptool-js could not reach the ESP32-S3 ROM bootloader. The Cardputer ADV exposes its native USB-Serial-JTAG (no UART, no DTR/RTS lines), so the browser cannot reset it from software — esptool.py normally does this via a USB bus reset, but WebSerial cannot.\n\n' +
    'Put the device in download mode manually:\n' +
    '  1. Hold the BOOT button on the Cardputer.\n' +
    '  2. While holding BOOT, press and release RESET.\n' +
    '  3. Release BOOT.\n' +
    'The device should stay enumerated as a serial port. Click "Flash" again — the flash will proceed without a software reset.'
  );

  static downloadModeResetFailed(cause) {
    return new AppError(
      'Could not enter download mode',
      `The 1200-baud open is what reboots the Cardputer ADV into the ROM download-mode bootloader. It failed: ${cause?.message || cause}. Close any other app that might be holding the serial port (Arduino IDE, esptool.py, screen, a previous tab) and try again.`
    );
  }

  static deviceLostAfterReset = new AppError(
    'Device did not reappear after reset',
    'After the 1200-baud reset the device should re-enumerate within ~1.5 s. It did not. Unplug the USB cable, plug it back in, and try again. If it still fails, hold BOOT while pressing RESET, release RESET, then release BOOT to enter download mode manually.'
  );

  static toUser(err) {
    if (err instanceof AppError) {
      return { title: err.title, hint: err.hint };
    }
    return { title: 'Unexpected error', hint: String(err?.message || err) };
  }
}
