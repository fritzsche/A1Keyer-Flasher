export class FirmwareDownloader {
  async download(url, onProgress) {
    let res;
    try {
      res = await fetch(url);
    } catch {
      throw new Error('Firmware download failed (network)');
    }
    if (!res.ok) throw new Error(`Firmware download ${res.status}`);

    const total = parseInt(res.headers.get('content-length') || '0', 10);
    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      if (onProgress) onProgress(received, total);
    }

    const out = new Uint8Array(received);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.byteLength;
    }
    return out.buffer;
  }

  async verifySha256(arrayBuffer, expectedHex) {
    const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
    const actual = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toLowerCase();
    return { ok: actual === expectedHex.toLowerCase(), actual };
  }
}
