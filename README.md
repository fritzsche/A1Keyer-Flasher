# A1Keyer Web Flasher

Firmware flasher for the [A1Keyer](https://github.com/fritzsche/A1Keyer) Morse
trainer. Lives at:

https://fritzsche.github.io/A1Keyer-Flasher/

A prebuilt binary (`a1keyer-cardputer-v0.5.0.bin` and a merged variant that
includes the bootloader and partition table at `a1keyer-cardputer-v0.5.0-merged.bin`)
is downloaded directly into the connected ESP32-S3 via `esptool-js` running
in the browser. No driver install, no command-line tool.

Older releases (`v0.1.0`, `v0.2.0`, `v0.3.0`) are selectable from the version
dropdown — useful when downgrading to test a bug, or when a device
was shipped with an older image and you want to skip the
intermediate releases.

## Flash modes

The flasher offers two modes. Both produce identical running firmware —
the only difference is what they wipe from flash.

### Full flash (`a1keyer-cardputer-vX.Y.Z-merged.bin`, offset `0x0`)

Recommended for new devices and for recovering from a misconfiguration.

Erases the entire flash including the **NVS partition**, so all
**stored data is lost**:

- Keyer settings — WPM, side-tone frequency, volume, paddle/straight type,
  radio-keying enable/disable.
- Saved Wi-Fi credentials and the last association state. After this mode,
  press `C` on the device to scan and pick a network again.

### App update only (`a1keyer-cardputer-vX.Y.Z.bin`, offset `0x10000`)

Recommended for upgrading an already-configured device.

Writes only the application partition. The NVS partition is preserved,
so:

- Keyer settings are kept.
- Saved Wi-Fi credentials are kept; the device re-joins its network on
  the first boot without any user action.

## On-device Wi-Fi configuration

Wi-Fi is configured entirely from the Cardputer keyboard — no rebuild,
no phone app, no compiled-in `secrets.h`. Press `C` from the decoder to
open the network configuration flow; the device starts an asynchronous AP
scan immediately and the keyer stays responsive while the scan is in
flight.

### Scan list

Results are presented as a scrolling list with four rows per page on the
240×135 display.

| Key | Action |
|---|---|
| `;` / `.` | Move the selection up / down (the viewport follows). |
| `Enter` | Select. Open networks connect directly; encrypted networks go to password entry. |
| `Esc` | Cancel the scan and return to the decoder. |

### Password entry

Characters are masked by default.

| Key | Action |
|---|---|
| printable | Append (clamped at 63 characters). |
| `Backspace` | Delete the last character. |
| `Shift+Space` | Toggle between masked and plaintext. |
| `Enter` | Save the credentials and start connecting. |
| `Esc` | Abandon and return to the scan list. |

Credentials are written to NVS **only after the association succeeds** —
a typo never becomes the stored credential.

### Network information

Press `N` from the decoder to see the current state, the SSID, the
DHCP address, and — when the last attempt failed — the reason.

| Key | Action |
|---|---|
| `X` | Disconnect and forget the stored credentials. |
| `R` | Retry the connection. |
| `Esc` / `Enter` | Return to the decoder. |

### Credential storage

Credentials live in NVS, namespace **`net`**, with up to **4 slots**
(`ssid0…ssid3`, `pass0…pass3`). The passphrase is stored in plaintext.
This is deliberate: protecting it properly requires NVS encryption,
which in turn requires flash encryption and secure boot — burning eFuses
that would break the web-flasher distribution model. The threat model
("someone holding my keyer could read the password off my router") does
not justify that cost. The driver's own shadow copy of the credentials
is disabled via `esp_wifi_set_storage(WIFI_STORAGE_RAM)` so the `net`
namespace is the single source of truth and the forget action is
genuinely effective.

Full design — NVS schema, state machine, error reporting, boot
ordering — is in `docs/network.md` in the A1Keyer repository.

## Flashing the firmware

The Cardputer ADV exposes its native **USB-Serial-JTAG** peripheral
(`ARDUINO_USB_MODE=1` in the A1Keyer firmware build — no UART, no real
DTR/RTS lines). esptool.py normally resets these boards by issuing a
USB bus reset via libusb, which WebSerial cannot replicate. So the
browser cannot put the device into download mode on its own; you have
to do it manually. The "How to flash" panel at the top of the flasher
page has the steps in expanded form.

### Step-by-step

1. Plug the USB-C cable into the Cardputer. Open the flasher URL in
   Chrome or Edge (desktop — or Chrome on Android with the WebSerial
   polyfill). Firefox and Safari do not support WebSerial.
2. Click **Connect device** and pick the Cardputer's serial port from
   the browser's picker.
3. **Put the device in download mode** by holding the <kbd>BOOT</kbd>
   button, pressing and releasing <kbd>RESET</kbd>, then releasing
   <kbd>BOOT</kbd>. The screen may go blank — that is expected.
4. Click **Flash**. The flash proceeds without a software reset.
5. After the flash completes, press <kbd>RESET</kbd> once on the device
   to boot into the new firmware. (The post-flash reset is also done
   by the user, not the browser, for the same reason.)
6. If the flash fails with "Device did not respond", the chip probably
   rebooted back into the application between step 3 and step 4. Redo
   the BOOT+RESET dance and click **Flash** again.

### First-flash exception

On a brand-new device that has never been flashed, the application
isn't running yet and the chip is already in download mode. You can
skip the BOOT+RESET dance on the first flash. From the second flash
onwards, follow steps 3–4 each time.

### Why this isn't fixable in software

For comparison: esptool.py's `hard_reset` for ESP32-S3 (when
`uses_usb_otg=True`) does a watchdog reset only if the GPIO0 strapping
register is low — which requires the user to hold BOOT anyway. The
actual USB bus reset is the one operation the browser cannot perform,
because:

- WebSerial's `setDTR`/`setRTS` translate to USB CDC control signals
  that the ESP32-S3 ROM ignores on USB-Serial-JTAG.
- The 1200-baud open-before-close trick is a UART-bootloader concept
  and does not work on USB-Serial-JTAG.
- WebUSB could theoretically issue a USB bus reset, but the OS CDC
  driver claims the device (USB class 0x02), so browsers block
  WebUSB access to it.
- Even [esp-web-tools](https://github.com/esphome/esp-web-tools), the
  Espressif-blessed reference flasher, falls back to the same
  "hold BOOT" instruction for ESP32-S3 with native USB.

In short: every browser-based flasher for the Cardputer ADV today
requires the user to do the BOOT+RESET dance, and that will not
change until either the chip gains a register-controlled soft reset
that esptool-js knows about, or browsers expose a path to the
device's USB bus reset through a non-CDC API.
