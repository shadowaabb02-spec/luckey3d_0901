// Lossless transport only: decompression reproduces the complete original GLB.
// Content-addressed gzip chunks are ordinary binary files, with no Content-Encoding header.
const sha256 = async buffer => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)),
    byte => byte.toString(16).padStart(2, '0')).join('');
export const MODEL_CACHE_NAME = 'luckey-3d-compressed-v1';
const absoluteUrl = url => new URL(url, globalThis.location?.href || 'http://localhost/').href;

function progress(callback, event) {
    if (typeof callback === 'function') callback(event);
}

async function openModelCache(asset, metrics) {
    if (!globalThis.caches?.open) { metrics.cacheUnavailable = 'CacheStorage unavailable';return null; }
    try {
        const cache = await caches.open(MODEL_CACHE_NAME);
        metrics.cacheAvailable = true;
        // Clear only prior versions of THIS asset in THIS application's cache.
        // Other assets, origins, cache namespaces and browser data are untouched.
        const active = new Set(asset.parts.map(part => absoluteUrl(part.url)));
        const current = new URL(asset.parts[0].url, globalThis.location?.href || 'http://localhost/');
        const directory = current.pathname.slice(0, current.pathname.lastIndexOf('/') + 1);
        const namePattern = new RegExp('^' + asset.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.[a-f0-9]{16}\\.glb\\.gz\\.part\\d+(?:\\.bin)?$');
        try {
            for (const request of await cache.keys()) {
                const url = new URL(request.url);
                if (url.origin === current.origin && url.pathname.startsWith(directory)
                    && namePattern.test(url.pathname.slice(directory.length)) && !active.has(url.href)) {
                    await cache.delete(request);metrics.removedStaleCacheEntries += 1;
                }
            }
        } catch (_) { metrics.cacheReadErrors += 1; }
        return cache;
    } catch (error) {
        metrics.cacheUnavailable = String(error?.name || 'CacheStorage blocked');
        return null;
    }
}

async function validPart(bytes, part) {
    if (part.bytes != null && bytes.byteLength !== part.bytes) return false;
    return !part.sha256 || await sha256(bytes) === part.sha256;
}

async function fetchChunks(parts, {asset, mode, signal, onProgress, cache, metrics}) {
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, {once: true});
    let loadedBytes = 0, completedParts = 0;
    try {
        return await Promise.all(parts.map(async part => {
            let bytes, invalidCache = false;
            const key = absoluteUrl(part.url);
            if (cache) {
                try {
                    const saved = await cache.match(key);
                    if (saved) {
                        const candidate = await saved.arrayBuffer();
                        if (await validPart(candidate, part)) {
                            bytes = candidate;metrics.cacheHits += 1;metrics.cachedBytes += bytes.byteLength;
                        } else {
                            invalidCache = true;metrics.corruptCacheEntries += 1;
                            await cache.delete(key);
                        }
                    }
                } catch (_) { metrics.cacheReadErrors += 1; }
                if (!bytes) metrics.cacheMisses += 1;
            }
            if (!bytes) {
                metrics.networkRequests += 1;
                const response = await fetch(part.url, {cache: invalidCache ? 'reload' : 'force-cache', signal: controller.signal});
                if (!response.ok) throw new Error(`模型资源 HTTP ${response.status}: ${part.url}`);
                bytes = await response.arrayBuffer();metrics.networkBytes += bytes.byteLength;
                if (!await validPart(bytes, part)) throw new Error('模型压缩分片校验不一致');
                if (cache) {
                    try {
                        await cache.put(key, new Response(bytes, {headers: {'Content-Type': 'application/octet-stream',
                            'Cache-Control': 'public, max-age=31536000, immutable'}}));
                        metrics.cacheWrites += 1;
                    } catch (_) { metrics.cacheWriteErrors += 1; }
                }
            }
            loadedBytes += bytes.byteLength;completedParts += 1;
            progress(onProgress, {assetId: asset.id, mode, phase: 'download', completedParts, totalParts: parts.length, loadedBytes});
            return bytes;
        }));
    } catch (error) {
        controller.abort(error);
        throw error;
    } finally {
        signal?.removeEventListener('abort', abort);
    }
}

function chunksStream(chunks) {
    // Avoid a second full-size concatenated copy of the compressed input.
    let index = 0;
    return new ReadableStream({pull(controller) {
        if (index < chunks.length) controller.enqueue(new Uint8Array(chunks[index++]));
        else controller.close();
    }});
}

async function verify(buffer, asset) {
    if (buffer.byteLength !== asset.decodedBytes) throw new Error('模型解压后大小不一致');
    if (await sha256(buffer) !== asset.sha256) throw new Error('模型完整性校验不一致');
    return buffer;
}

/**
 * Fetch content-addressed gzip, decode and verify the ORIGINAL GLB; fall back to existing URLs.
 * asset comes from MODEL_DELIVERY; fallbackUrls retains formal single-file or public chunk paths.
 * onProgress receives assetId, mode, phase, and (during download) counts and bytes.
 */
export async function loadModelBuffer({asset, fallbackUrls, onProgress, signal}) {
    if (!asset?.sha256 || !Array.isArray(asset.parts) || !Array.isArray(fallbackUrls) || !fallbackUrls.length) {
        throw new TypeError('模型传输配置不完整');
    }
    const started = performance.now(), metrics = {assetId: asset.id, originalBytes: asset.decodedBytes, encodedBytes: asset.encodedBytes,
        sourceSha256: asset.sha256, mode: 'gzip', fallbackReason: null, verified: false,
        cacheNamespace: MODEL_CACHE_NAME, cacheAvailable: false, cacheHits: 0, cacheMisses: 0, cachedBytes: 0,
        cacheWrites: 0, cacheReadErrors: 0, cacheWriteErrors: 0, corruptCacheEntries: 0, removedStaleCacheEntries: 0,
        networkRequests: 0, networkBytes: 0};
    const diagnostics = globalThis.__modelDelivery ||= {};
    diagnostics[asset.id] = metrics;
    let buffer;
    try {
        if (typeof DecompressionStream !== 'function') throw new Error('浏览器不支持原生gzip解压，改用原始模型');
        if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
        const cache = await openModelCache(asset, metrics);
        const parts = await fetchChunks(asset.parts, {asset, mode: 'gzip', signal, onProgress, cache, metrics});
        metrics.downloadMs = performance.now() - started;
        progress(onProgress, {assetId: asset.id, mode: 'gzip', phase: 'decode'});
        const decodeStarted = performance.now();
        buffer = await new Response(chunksStream(parts).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        metrics.decodeMs = performance.now() - decodeStarted;
        await verify(buffer, asset);
    } catch (error) {
        if (signal?.aborted) throw signal.reason || error;
        metrics.mode = 'original';metrics.fallbackReason = String(error?.message || error);
        progress(onProgress, {assetId: asset.id, mode: 'original', phase: 'fallback'});
        const parts = await fetchChunks(fallbackUrls.map(url => ({url})), {asset, mode: 'original', signal, onProgress, cache: null, metrics});
        buffer = await new Response(chunksStream(parts)).arrayBuffer();
        await verify(buffer, asset);
    }
    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
    metrics.verified = true;metrics.totalMs = performance.now() - started;
    progress(onProgress, {assetId: asset.id, mode: metrics.mode, phase: 'ready'});
    return buffer;
}
