import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

/**
 * Downloads a picture from a link a partner typed (a bulk menu sheet). The link is not trusted: only http(s) on the usual ports, and
 * only public addresses, checked on the address actually connected to and again after every redirect, so a link cannot make this server
 * read its own database, Redis or cloud metadata. What comes back is only bytes; storage.put decides whether they are a picture.
 */
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 4;

const privateV4 = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
    ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) privateV4.addSubnet(ip, bits, 'ipv4');
const publicV6 = new net.BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
const tunnelV6 = new net.BlockList(); // these can carry a private IPv4 address inside
for (const [ip, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]]) tunnelV6.addSubnet(ip, bits, 'ipv6');

export const isPublicAddress = (ip) => {
    const v = net.isIP(ip);
    if (v === 4) return !privateV4.check(ip, 'ipv4');
    return v === 6 && publicV6.check(ip, 'ipv6') && !tunnelV6.check(ip, 'ipv6');
};

const get = (url, { maxBytes, allowAddress, signal }) => new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && !allowAddress(host)) { reject(new Error('This link is not allowed')); return; }
    const lookup = (name, options, done) => dns.lookup(name, { ...options, all: true }, (err, found) => {
        if (err) { done(err); return; }
        const ok = found.filter((a) => allowAddress(a.address));
        if (!ok.length) { done(new Error('This link is not allowed')); return; }
        if (options.all) done(null, ok); else done(null, ok[0].address, ok[0].family);
    });
    const req = (url.protocol === 'https:' ? https : http).get(url, { lookup, signal, agent: false, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ImageFetcher/1.0)', Accept: 'image/*' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.destroy(); resolve({ next: res.headers.location }); return; }
        if (res.statusCode !== 200) { res.destroy(); reject(new Error(`The link answered ${res.statusCode}`)); return; }
        const parts = []; let size = 0;
        res.on('data', (d) => {
            size += d.length;
            if (size > maxBytes) { res.destroy(); reject(new Error(`The picture is larger than ${Math.round(maxBytes / 1024 / 1024)} MB`)); return; }
            parts.push(d);
        });
        res.on('end', () => resolve({ body: Buffer.concat(parts) }));
        res.on('error', reject);
    });
    req.on('error', reject);
});

export const fetchImage = async (link, { maxBytes = 10 * 1024 * 1024, timeoutMs = TIMEOUT_MS, allowAddress = isPublicAddress, anyPort = false } = {}) => {
    const signal = AbortSignal.timeout(timeoutMs);
    let url = new URL(link);
    for (let i = 0; i <= MAX_REDIRECTS; i += 1) {
        if (!['http:', 'https:'].includes(url.protocol) || (url.port && !anyPort) || url.username || url.password) throw new Error('This link is not allowed');
        const { body, next } = await get(url, { maxBytes, allowAddress, signal });
        if (body) return body;
        url = new URL(next, url);
    }
    throw new Error('The link redirects too many times');
};
