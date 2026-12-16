// Exact Float32 outputs of the existing Three r171 pool-edge algorithm; optional and fail-open.
const VERSION = '20261025-pool1';
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), value => value.toString(16).padStart(2, '0')).join('');
const bytesOf = attribute => attribute ? new Uint8Array(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength) : null;

export async function fetchFacilityEdgeCache() {
    if (!globalThis.crypto?.subtle || !globalThis.DecompressionStream) return null;
    try {
        const signal = AbortSignal.timeout(15000);
        const [metadataResponse, binaryResponse] = await Promise.all([
            fetch(new URL(`../models/facility_detail_edges.json?v=${VERSION}`, import.meta.url), {cache:'force-cache', signal}),
            fetch(new URL(`../models/facility-detail-edges-f32-gzip.bin?v=${VERSION}`, import.meta.url), {cache:'force-cache', signal})
        ]);
        if (!metadataResponse.ok || !binaryResponse.ok) return null;
        const [metadata, compressed] = await Promise.all([metadataResponse.json(), binaryResponse.arrayBuffer()]);
        if (metadata.schema !== 'facility-detail-edges-f32-v1' || metadata.version !== VERSION
            || compressed.byteLength !== metadata.binary?.compressedBytes
            || await digest(compressed) !== metadata.binary.compressedSha256) return null;
        const binary = await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        if (binary.byteLength !== metadata.binary.decodedBytes || await digest(binary) !== metadata.binary.decodedSha256) return null;
        return {metadata, binary};
    } catch { return null; }
}

export async function verifyFacilityEdgeCache(THREE, model, cache) {
    const verified = new WeakMap(), audit = {version:VERSION, verifiedCount:0, segmentCount:0, cachedNodes:[], fallbackNodes:[]};
    const metadata=cache?.metadata, binary=cache?.binary, parameters=metadata?.parameters;
    if (!globalThis.crypto?.subtle || metadata?.schema !== 'facility-detail-edges-f32-v1'
        || metadata.version !== VERSION || metadata.threeRevision !== THREE.REVISION
        || parameters?.thresholdAngle !== 32 || parameters.maxSegments !== 96
        || parameters.preserveDetailedTopology !== true || parameters.roofOcclusionBoxCount !== 0
        || !(binary instanceof ArrayBuffer) || binary.byteLength !== metadata.binary?.decodedBytes) return {verified,audit};
    await Promise.all(Array.from({length:7}, async (_,index) => {
        const name=`污水池${index+1}`, mesh=model.getObjectByName(name), entry=metadata.nodes?.[name];
        const position=mesh?.geometry?.getAttribute('position'), indices=mesh?.geometry?.getIndex();
        const fallback=()=>audit.fallbackNodes.push(name);
        if (!mesh?.isMesh || !position || position.isInterleavedBufferAttribute || indices?.isInterleavedBufferAttribute
            || !entry || entry.source?.positionCount !== position.count || entry.source.indexCount !== (indices?.count||0)
            || !Number.isSafeInteger(entry.byteOffset) || entry.byteOffset<0 || entry.byteOffset%4
            || !Number.isSafeInteger(entry.floatCount) || entry.floatCount<=0 || entry.floatCount%6
            || entry.byteOffset+entry.floatCount*4>binary.byteLength
            || entry.audit?.thresholdAngle!==32 || entry.audit.preservedDetailedTopology!==true
            || entry.audit.outputSegments!==entry.floatCount/6
            || mesh.children.some(child=>child.isMesh&&child.userData.siteRoofRepair)) {fallback();return;}
        try {
            const positions=new Float32Array(binary,entry.byteOffset,entry.floatCount);
            if (!positions.every(Number.isFinite)) {fallback();return;}
            const [sourcePosition,sourceIndex,output] = await Promise.all([
                digest(bytesOf(position)), indices?digest(bytesOf(indices)):Promise.resolve(null),
                digest(new Uint8Array(binary,entry.byteOffset,entry.floatCount*4))
            ]);
            if(sourcePosition!==entry.source.positionSha256 || sourceIndex!==entry.source.indexSha256 || output!==entry.positionsSha256){fallback();return;}
            verified.set(mesh,{positions,audit:entry.audit});audit.verifiedCount++;audit.segmentCount+=entry.floatCount/6;audit.cachedNodes.push(name);
        } catch {fallback();}
    }));
    audit.cachedNodes.sort();audit.fallbackNodes.sort();return {verified,audit};
}
