# A1Keyer Web Flasher

Firmware flasher for the [A1Keyer](https://github.com/fritzsche/A1Keyer) Morse
trainer. Lives at:

https://fritzsche.github.io/A1Keyer-Flasher/

A prebuilt binary (`a1keyer-cardputer-v0.2.0.bin` and a merged variant that
includes the bootloader and partition table at `a1keyer-cardputer-v0.2.0-merged.bin`)
is downloaded directly into the connected ESP32-S3 via `esptool-js` running
in the browser. No driver install, no command-line tool.

## Flash modes

The flasher offers two modes. Both produce identical running firmware —
the only difference is what they wipe from flash.

### Full flash (`a1keyer-cardputer-v0.2.0-merged.bin`, offset `0x0`)

Recommended for new devices and for recovering from a misconfiguration.

Erases the entire flash including the **NVS partition**, so all
**stored data is lost**:

- Keyer settings — WPM, side-tone frequency, volume, paddle/straight type,
  radio-keying enable/disable.
- Saved Wi-Fi credentials and the last association state. After this mode,
  press `C` on the device to scan and pick a network again.

### App update only (`a1keyer-cardputer-v0.2.0.bin`, offset `0x10000`)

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
