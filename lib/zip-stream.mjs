import {crc32} from 'node:zlib';

// STORE avoids recompressing PDF/ZIP files. Only central directory records
// stay in memory after a student attachment has been written.
export async function* zipChunks(entries) {
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for await (const {path, data} of entries) {
    const name = Buffer.from(path, 'utf8');
    const next = offset + 30 + name.length + data.length;
    directorySize += 46 + name.length;
    if (directory.length >= 65534 || name.length > 65535 ||
        next + directorySize + 22 >= 0xffffffff) {
      throw new RangeError('Export exceeds ZIP32 limits');
    }

    // Version, flags, method, DOS time/date, CRC, sizes and name length
    // are identical in the local and central headers.
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); // UTF-8
    local.writeUInt16LE(0x21, 12); // fixed valid DOS date, not a submission date
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    directory.push(central);
    offset = next;
    yield local;
    yield data;
  }
  yield* directory;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(directory.length, 8);
  end.writeUInt16LE(directory.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);
  yield end;
}
