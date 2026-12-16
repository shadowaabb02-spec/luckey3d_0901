const HEADER_BYTES = 88;
const MAGIC = 'LEKLOD01';

function readBounds(THREE, view, offset) {
    const values = [];
    for (let i = 0; i < 6; i++) values.push(view.getFloat32(offset + i * 4, true));
    if (values.some(value => !Number.isFinite(value))
        || values[0] >= values[3] || values[1] >= values[4] || values[2] >= values[5]) {
        throw new Error('厂区轻量预览的定位范围无效');
    }
    return new THREE.Box3(new THREE.Vector3(...values.slice(0, 3)), new THREE.Vector3(...values.slice(3)));
}

function srgbToLinear(value) {
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export async function loadPlantPreview(THREE, url, { signal } = {}) {
    const response = await fetch(url, { signal, priority: 'high' });
    if (!response.ok) throw new Error(`厂区轻量预览请求失败（HTTP ${response.status}）`);
    let payload = await response.arrayBuffer();
    const signature = new Uint8Array(payload, 0, Math.min(payload.byteLength, 2));
    if (signature[0] === 0x1f && signature[1] === 0x8b) {
        if (typeof DecompressionStream !== 'function') throw new Error('浏览器无法解压厂区轻量预览');
        const stream = new Blob([payload]).stream().pipeThrough(new DecompressionStream('gzip'));
        payload = await new Response(stream).arrayBuffer();
    }
    signal?.throwIfAborted();
    const bytes = new Uint8Array(payload);
    if (bytes.byteLength < HEADER_BYTES || new TextDecoder().decode(bytes.subarray(0, 8)) !== MAGIC) {
        throw new Error('厂区轻量预览文件格式无效');
    }
    const view = new DataView(payload);
    const vertexCount = view.getUint32(8, true);
    const indexCount = view.getUint32(12, true);
    const shortIndices = vertexCount <= 65535;
    const indexStride = shortIndices ? 2 : 4;
    const colorStart = HEADER_BYTES + vertexCount * 6;
    const indexStart = colorStart + vertexCount * 3;
    if (!vertexCount || !indexCount || indexCount % 3
        || bytes.byteLength !== indexStart + indexCount * indexStride) {
        throw new Error('厂区轻量预览文件长度无效');
    }
    const bounds = readBounds(THREE, view, 16);
    const projectBounds = readBounds(THREE, view, 40);
    const packingBounds = readBounds(THREE, view, 64);
    const origin = packingBounds.min.toArray();
    const span = packingBounds.getSize(new THREE.Vector3()).toArray();
    const linearColor = Array.from({ length: 256 }, (_, value) => srgbToLinear(value / 255));
    const positions = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);
    for (let i = 0; i < positions.length; i++) {
        const axis = i % 3;
        positions[i] = origin[axis] + span[axis] * view.getUint16(HEADER_BYTES + i * 2, true) / 65535;
        colors[i] = linearColor[bytes[colorStart + i]];
    }
    const indices = shortIndices ? new Uint16Array(indexCount) : new Uint32Array(indexCount);
    for (let i = 0; i < indexCount; i++) {
        const offset = indexStart + i * indexStride;
        const vertex = shortIndices ? view.getUint16(offset, true) : view.getUint32(offset, true);
        if (vertex >= vertexCount) throw new Error('厂区轻量预览网格索引无效');
        indices[i] = vertex;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.boundingBox = packingBounds;
    geometry.computeBoundingSphere();
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
    const object = new THREE.Mesh(geometry, material);
    object.name = 'plant-loading-preview';
    return { object, bounds, projectBounds, triangleCount: indexCount / 3 };
}
