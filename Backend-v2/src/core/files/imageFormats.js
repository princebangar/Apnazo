import { Worker } from 'node:worker_threads';

/**
 * Picture formats that sharp cannot read by itself: HEIC/HEIF (iPhone and some Android phones) and BMP. Each is decoded to plain
 * pixels, which storage.js then turns into WebP like every other picture. Both throw when the bytes are not a readable picture.
 */
const MAX_PIXELS = 50_000_000; // a 48 MP phone photo fits; the pixels are held in memory while decoding
const HEIC_TIMEOUT_MS = 30_000;

/** The brands in the "ftyp" box at the start of a HEIC or AVIF file ([] for anything else). */
const brands = (b) => {
    if (b.length < 16 || b.toString('latin1', 4, 8) !== 'ftyp') return [];
    const end = Math.min(b.readUInt32BE(0), b.length, 256);
    const out = [b.toString('latin1', 8, 12)];
    for (let i = 16; i + 4 <= end; i += 4) out.push(b.toString('latin1', i, i + 4));
    return out;
};
export const isAvif = (b) => brands(b).some((x) => x === 'avif' || x === 'avis');
export const isHeic = (b) => !isAvif(b) && brands(b).some((x) => ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(x));
export const isTiff = (b) => ['49492a00', '4d4d002a'].includes(b.toString('hex', 0, 4));
export const isBmp = (b) => b.length > 54 && b.toString('latin1', 0, 2) === 'BM' && [40, 52, 56, 108, 124].includes(b.readUInt32LE(14));

const heicInWorker = (buffer) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./heicWorker.js', import.meta.url), { workerData: { buffer, maxPixels: MAX_PIXELS } });
    const done = (settle, value) => { clearTimeout(timer); settle(value); worker.terminate(); };
    const timer = setTimeout(() => done(reject, new Error('Decoding took too long')), HEIC_TIMEOUT_MS);
    worker.once('message', ({ width, height, data }) => done(resolve, { data: Buffer.from(data.buffer, data.byteOffset, data.byteLength), raw: { width, height, channels: 4 } }));
    worker.once('error', (err) => done(reject, err));
    worker.once('exit', () => done(reject, new Error('Decoding stopped')));
});

// One at a time: a decoded phone photo takes 50 to 200 MB.
let queue = Promise.resolve();
const decodeHeic = (buffer) => {
    const run = queue.then(() => heicInWorker(buffer));
    queue = run.catch(() => {});
    return run;
};

/** Uncompressed BMP with 8, 24 or 32 bits per pixel, which is what Windows programs save. */
const decodeBmp = (b) => {
    const start = b.readUInt32LE(10);
    const headerSize = b.readUInt32LE(14);
    const width = b.readInt32LE(18);
    const rows = b.readInt32LE(22); // negative: the top row comes first
    const height = Math.abs(rows);
    const bits = b.readUInt16LE(28);
    const compression = b.readUInt32LE(30);
    const plain = compression === 0 || (compression === 3 && bits === 32 && b.readUInt32LE(54) === 0xff0000 && b.readUInt32LE(58) === 0xff00 && b.readUInt32LE(62) === 0xff);
    if (!plain || ![8, 24, 32].includes(bits) || width < 1 || height < 1 || width * height > MAX_PIXELS) throw new Error('Unsupported BMP');
    const step = bits / 8;
    const stride = Math.ceil((width * step) / 4) * 4;
    if (start + stride * height > b.length) throw new Error('Incomplete BMP');
    const palette = 14 + headerSize;
    const data = Buffer.allocUnsafe(width * height * 3);
    let to = 0;
    for (let y = 0; y < height; y += 1) {
        let from = start + stride * (rows < 0 ? y : height - 1 - y);
        for (let x = 0; x < width; x += 1, from += step) {
            const at = bits === 8 ? palette + b[from] * 4 : from; // stored as blue, green, red
            data[to] = b[at + 2]; data[to + 1] = b[at + 1]; data[to + 2] = b[at];
            to += 3;
        }
    }
    return { data, raw: { width, height, channels: 3 } };
};

/** What sharp should read for a picture of this type: `{ data, raw? }`. */
export const readable = async (buffer, type) => {
    if (type === 'image/heic') return decodeHeic(buffer);
    if (type === 'image/bmp') return decodeBmp(buffer);
    return { data: buffer };
};
