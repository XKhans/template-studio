/* Small ZIP writer. Store only (no compression), which is correct for PNGs. */
(function () {
  var TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(buf) {
    var c = 0xffffffff;
    for (var i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function ZipStore() {
    this.files = [];
  }

  ZipStore.prototype.add = function (name, data) {
    this.files.push({ name: new TextEncoder().encode(name), data: data, crc: crc32(data) });
  };

  ZipStore.prototype.toBytes = function () {
    var chunks = [];
    var central = [];
    var offset = 0;
    var d = new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | ((d.getSeconds() / 2) | 0);
    var date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

    for (var i = 0; i < this.files.length; i++) {
      var f = this.files[i];

      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true);
      lh.setUint16(10, time, true);
      lh.setUint16(12, date, true);
      lh.setUint32(14, f.crc, true);
      lh.setUint32(18, f.data.length, true);
      lh.setUint32(22, f.data.length, true);
      lh.setUint16(26, f.name.length, true);
      lh.setUint16(28, 0, true);

      chunks.push(new Uint8Array(lh.buffer), f.name, f.data);

      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true);
      ch.setUint16(12, time, true);
      ch.setUint16(14, date, true);
      ch.setUint32(16, f.crc, true);
      ch.setUint32(20, f.data.length, true);
      ch.setUint32(24, f.data.length, true);
      ch.setUint16(28, f.name.length, true);
      ch.setUint16(30, 0, true);
      ch.setUint16(32, 0, true);
      ch.setUint16(34, 0, true);
      ch.setUint16(36, 0, true);
      ch.setUint32(38, 0, true);
      ch.setUint32(42, offset, true);

      central.push(new Uint8Array(ch.buffer), f.name);
      offset += 30 + f.name.length + f.data.length;
    }

    var centralSize = central.reduce(function (a, c) { return a + c.length; }, 0);

    var eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(8, this.files.length, true);
    eocd.setUint16(10, this.files.length, true);
    eocd.setUint32(12, centralSize, true);
    eocd.setUint32(16, offset, true);

    var all = chunks.concat(central, [new Uint8Array(eocd.buffer)]);
    var total = 0;
    for (var j = 0; j < all.length; j++) total += all[j].length;
    var out = new Uint8Array(total);
    var at = 0;
    for (var k = 0; k < all.length; k++) {
      out.set(all[k], at);
      at += all[k].length;
    }
    return out;
  };

  ZipStore.prototype.finish = function () {
    return new Blob([this.toBytes()], { type: 'application/zip' });
  };

  window.ZipStore = ZipStore;
})();
