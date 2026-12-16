// Building outlines derived from the current mesh, never from a replacement box.
// Coordinates stay local to the mesh, so callers can attach the result directly.

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function distance(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

// The original site model is local-Z-down (+90deg X on the source node).
// An added roof owns the outline of its footprint. Remove only old outline
// intervals inside that footprint and above/near its underside, not wall lines.
function subtractRoofFootprints(segments, roofBoxes, scale, padding) {
    const boxes = roofBoxes.map(box => ({
        min: [box.min.x - padding, box.min.y - padding, -Infinity],
        max: [box.max.x + padding, box.max.y + padding, box.max.z + padding]
    }));
    let affected = 0, removed = 0;
    const output = [];
    for (const segment of segments) {
        let pieces = [segment];
        let changed = false;
        for (const box of boxes) {
            const next = [];
            for (const piece of pieces) {
                const delta = piece.b.map((value, axis) => value - piece.a[axis]);
                let enter = 0, exit = 1, intersects = true;
                for (let axis = 0; axis < 3; axis++) {
                    if (Math.abs(delta[axis]) < scale * 1e-12) {
                        if (piece.a[axis] < box.min[axis] || piece.a[axis] > box.max[axis]) { intersects = false; break; }
                    } else {
                        const lo = (box.min[axis] - piece.a[axis]) / delta[axis];
                        const hi = (box.max[axis] - piece.a[axis]) / delta[axis];
                        enter = Math.max(enter, Math.min(lo, hi));
                        exit = Math.min(exit, Math.max(lo, hi));
                        if (exit <= enter) { intersects = false; break; }
                    }
                }
                if (!intersects || exit - enter <= 1e-9) { next.push(piece); continue; }
                changed = true;
                for (const [from, to] of [[0, enter], [exit, 1]]) {
                    if (to - from <= 1e-9) continue;
                    const a = piece.a.map((value, axis) => value + delta[axis] * from);
                    const b = piece.a.map((value, axis) => value + delta[axis] * to);
                    const length = distance(a, b);
                    // Discard tiny clipping stubs rather than introduce new bright
                    // dashes at the seam of the old wall and reconstructed roof.
                    if (length >= scale * 0.003) next.push({ ...piece, a, b, length });
                }
            }
            pieces = next;
        }
        if (changed) { affected++; if (!pieces.length) removed++; }
        output.push(...pieces);
    }
    return { segments: output, affected, removed };
}

function horizontalBasis(segments) {
    const bins = Array(36).fill(0);
    const horizontal = [];
    for (const segment of segments) {
        const [dx, dy, dz] = segment.delta;
        if (Math.abs(dz) > segment.length * 0.08) continue;
        let angle = Math.atan2(dy, dx) % (Math.PI / 2);
        if (angle < 0) angle += Math.PI / 2;
        const bin = Math.round(angle / (Math.PI / 2) * bins.length) % bins.length;
        const weight = segment.length * segment.length;
        bins[bin] += weight;
        horizontal.push({ angle, bin, weight });
    }
    let best = 0;
    for (let index = 1; index < bins.length; index++) if (bins[index] > bins[best]) best = index;
    let cosine = 0, sine = 0;
    for (const entry of horizontal) {
        const separation = Math.abs(entry.bin - best);
        if (Math.min(separation, bins.length - separation) > 1) continue;
        cosine += Math.cos(entry.angle * 4) * entry.weight;
        sine += Math.sin(entry.angle * 4) * entry.weight;
    }
    const angle = horizontal.length ? Math.atan2(sine, cosine) / 4 : 0;
    return [[Math.cos(angle), Math.sin(angle), 0], [-Math.sin(angle), Math.cos(angle), 0], [0, 0, 1]];
}

/**
 * Keep long structural edges, merging only nearby collinear source intervals.
 * Returns BufferGeometry, with an audit in geometry.userData.structuralEdgeAudit.
 * No bounding-box lines are generated. No source geometry is mutated.
 */
export function createStructuralEdgeGeometry(THREE, sourceGeometry, options = {}) {
    const thresholdAngle = options.thresholdAngle ?? 32;
    const maxSegments = Math.max(12, Math.round(options.maxSegments ?? 96));
    const edges = new THREE.EdgesGeometry(sourceGeometry, thresholdAngle);
    const position = edges.getAttribute('position');
    // Pools contain curved walls and pipework, not building elevations. Keep
    // their existing outlines rather than force them onto architectural axes.
    if (options.preserveDetailedTopology) {
        edges.userData.structuralEdgeAudit = {
            inputSegments: position.count / 2, outputSegments: position.count / 2,
            thresholdAngle, preservedDetailedTopology: true,
            policy: 'original non-building outlines retained'
        };
        return edges;
    }
    const segments = [];
    for (let index = 0; index < position.count; index += 2) {
        const a = [position.getX(index), position.getY(index), position.getZ(index)];
        const b = [position.getX(index + 1), position.getY(index + 1), position.getZ(index + 1)];
        if (![...a, ...b].every(Number.isFinite)) continue;
        const length = distance(a, b);
        if (length > 0) segments.push({ a, b, length, delta: b.map((value, axis) => value - a[axis]) });
    }
    edges.dispose();
    const basis = horizontalBasis(segments);
    const lower = [Infinity, Infinity, Infinity], upper = [-Infinity, -Infinity, -Infinity];
    for (const segment of segments) {
        segment.localA = basis.map(axis => dot(segment.a, axis));
        segment.localB = basis.map(axis => dot(segment.b, axis));
        for (let axis = 0; axis < 3; axis++) {
            lower[axis] = Math.min(lower[axis], segment.localA[axis], segment.localB[axis]);
            upper[axis] = Math.max(upper[axis], segment.localA[axis], segment.localB[axis]);
        }
    }
    const extents = upper.map((value, axis) => value - lower[axis]);
    const scale = Math.max(...extents.filter(Number.isFinite), 1e-9);
    const lineTolerance = scale * (options.lineToleranceRatio ?? 0.0008);
    const gapTolerance = scale * (options.gapToleranceRatio ?? 0.00075);
    const cosineTolerance = Math.cos(THREE.MathUtils.degToRad(options.directionTolerance ?? 5));
    const buckets = new Map(), clusters = [], oblique = [];
    let rejectedDirection = 0;

    // Process the longest source edge first, so a tiny fragment cannot shift an
    // established structural line. Search neighbouring bins to avoid seam splits.
    segments.sort((a, b) => b.length - a.length);
    for (const segment of segments) {
        const delta = segment.localB.map((value, axis) => value - segment.localA[axis]);
        const axis = delta.reduce((best, value, index) => Math.abs(value) > Math.abs(delta[best]) ? index : best, 0);
        const other = [0, 1, 2].filter(index => index !== axis);
        const transverseDrift = Math.hypot(delta[other[0]], delta[other[1]]);
        if (Math.abs(delta[axis]) / segment.length < cosineTolerance || transverseDrift > lineTolerance * 2) {
            // Preserve genuinely long sloping roof/perimeter edges. Short oblique
            // window triangulation is deliberately excluded from the outline.
            if (segment.length >= scale * 0.16) oblique.push(segment);
            else rejectedDirection++;
            continue;
        }
        const anchor = other.map(index => (segment.localA[index] + segment.localB[index]) / 2);
        const cell = anchor.map(value => Math.round(value / lineTolerance));
        let cluster;
        for (let x = -1; x <= 1 && !cluster; x++) for (let y = -1; y <= 1 && !cluster; y++) {
            const candidates = buckets.get(`${axis}:${cell[0] + x}:${cell[1] + y}`) || [];
            cluster = candidates.find(item => Math.hypot(item.anchor[0] - anchor[0], item.anchor[1] - anchor[1]) <= lineTolerance);
        }
        if (!cluster) {
            cluster = { axis, other, anchor, intervals: [] };
            clusters.push(cluster);
            const key = `${axis}:${cell[0]}:${cell[1]}`;
            if (!buckets.has(key)) buckets.set(key, []);
            buckets.get(key).push(cluster);
        }
        cluster.intervals.push([Math.min(segment.localA[axis], segment.localB[axis]), Math.max(segment.localA[axis], segment.localB[axis])]);
    }

    const merged = [];
    const toSource = point => [0, 1, 2].map(axis => basis.reduce((value, vector, index) => value + vector[axis] * point[index], 0));
    const emit = (cluster, lo, hi) => {
        const a = [0, 0, 0], b = [0, 0, 0];
        a[cluster.axis] = lo; b[cluster.axis] = hi;
        cluster.other.forEach((axis, index) => { a[axis] = b[axis] = cluster.anchor[index]; });
        const minimum = cluster.axis === 2
            ? Math.max(scale * 0.014, extents[2] * 0.28)
            : Math.max(scale * 0.045, extents[cluster.axis] * 0.12);
        const outer = cluster.other.some((axis, index) => Math.min(Math.abs(cluster.anchor[index] - lower[axis]), Math.abs(cluster.anchor[index] - upper[axis])) <= scale * 0.018);
        merged.push({ a: toSource(a), b: toSource(b), localA: a, localB: b, length: hi - lo, axis: cluster.axis, minimum, outer });
    };
    for (const cluster of clusters) {
        cluster.intervals.sort((a, b) => a[0] - b[0]);
        let [lo, hi] = cluster.intervals[0];
        for (const interval of cluster.intervals.slice(1)) {
            if (interval[0] <= hi + gapTolerance) hi = Math.max(hi, interval[1]);
            else { emit(cluster, lo, hi); [lo, hi] = interval; }
        }
        emit(cluster, lo, hi);
    }
    let candidates = merged.filter(segment => segment.length >= segment.minimum);
    let relaxed = false;
    // A sparse valid object must retain useful lines. Relax only the length
    // threshold; never manufacture a box or reintroduce all triangle edges.
    if (candidates.length < 8 && merged.length) {
        candidates = merged.filter(segment => segment.length >= segment.minimum * 0.4);
        relaxed = true;
    }
    candidates.push(...oblique.map(segment => ({ ...segment, axis: 3, outer: false })));
    const score = segment => segment.length * (segment.outer ? 2.5 : 1);
    candidates.sort((a, b) => score(b) - score(a));
    const chosen = [], chosenSet = new Set();
    // Reserve coverage for each principal direction, so long roof lines cannot
    // use the entire budget and erase the building's vertical corner structure.
    for (let axis = 0; axis < 3; axis++) {
        for (const segment of candidates.filter(item => item.axis === axis).slice(0, Math.max(2, Math.floor(maxSegments / 8)))) {
            chosen.push(segment); chosenSet.add(segment);
        }
    }
    for (const segment of candidates) {
        if (chosen.length >= maxSegments) break;
        if (!chosenSet.has(segment)) { chosen.push(segment); chosenSet.add(segment); }
    }
    const roofBoxes = options.roofOcclusionBoxes || [];
    const roofPadding = lineTolerance * 2;
    const clipped = roofBoxes.length ? subtractRoofFootprints(chosen, roofBoxes, scale, roofPadding) : { segments: chosen, affected: 0, removed: 0 };
    const visibleSegments = clipped.segments;
    const output = new THREE.BufferGeometry();
    output.setAttribute('position', new THREE.Float32BufferAttribute(visibleSegments.flatMap(segment => [...segment.a, ...segment.b]), 3));
    output.userData.structuralEdgeAudit = {
        inputSegments: segments.length, mergedAxisSegments: merged.length,
        longCandidates: candidates.length, outputSegments: visibleSegments.length,
        preRoofClipSegments: chosen.length, roofClippedSourceSegments: clipped.affected,
        roofRemovedSourceSegments: clipped.removed, roofOcclusionBoxCount: roofBoxes.length,
        roofClipPadding: roofBoxes.length ? roofPadding : 0,
        principalDirectionCounts: [0, 1, 2, 3].map(axis => visibleSegments.filter(item => item.axis === axis).length),
        rejectedShortOblique: rejectedDirection, thresholdAngle, maxSegments,
        lineTolerance, gapTolerance, relaxedLengthFilter: relaxed,
        sourceExtents: extents.map(value => Number.isFinite(value) ? value : 0),
        basis, policy: 'actual mesh edges; principal directions; short-edge filter; local collinear merge; no synthetic box'
    };
    return output;
}

/** Affine local-Z stretch with Three's inverse-transpose normals and tangents. */
export function applyHeightScale(THREE, geometry, factor, baseZ) {
    if (!Number.isFinite(factor) || factor <= 0 || !Number.isFinite(baseZ)) throw new Error('Invalid building height transform');
    const transform = new THREE.Matrix4().makeScale(1, 1, factor);
    transform.elements[14] = baseZ * (1 - factor);
    geometry.applyMatrix4(transform);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
