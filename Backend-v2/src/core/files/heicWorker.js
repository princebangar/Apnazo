import { parentPort, workerData } from 'node:worker_threads';
import heic from 'heic-decode';

// Runs in its own thread (imageFormats.js): decoding an iPhone photo takes a second or more and must not hold up the API.
const images = await heic.all({ buffer: workerData.buffer });
const { width, height, decode } = images[0];
if (width * height > workerData.maxPixels) throw new Error('The picture is too large');
const { data } = await decode();
parentPort.postMessage({ width, height, data }, [data.buffer]);
