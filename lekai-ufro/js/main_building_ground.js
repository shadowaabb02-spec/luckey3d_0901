import { GLTFLoader } from '../vendor/three-r171/jsm/loaders/GLTFLoader.js';

export const BUILDING_GROUND_VERSION = '20260913-plinth2';

const TARGETS = [
    { name: '厂房建筑3', triangles: 9901, file: 'node3-plinth-repaired.glb' },
    { name: '厂房建筑4', triangles: 9901, file: 'node4-plinth-repaired.glb' }
];

function validateMesh(mesh, label) {
    if (!mesh?.isMesh) throw new Error(`${label}缺少网格`);
    const geometry = mesh.geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    if (!position || position.count < 3 || !normal || normal.count !== position.count) {
        throw new Error(`${label}缺少完整顶点或法线`);
    }
    for (const attribute of [position, normal]) {
        for (const value of attribute.array) if (!Number.isFinite(value)) throw new Error(`${label}包含无效坐标`);
    }
    const index = geometry.index;
    const count = index?.count ?? position.count;
    if (count % 3) throw new Error(`${label}三角面不完整`);
    if (index) for (const value of index.array) {
        if (value < 0 || value >= position.count) throw new Error(`${label}索引越界`);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return count / 3;
}

/** Keep original node coordinates and all established facility relationships.
 * Only the reviewed workshop footings are replaced. Flat aprons remain a
 * separate material surface, never a global flattening of low model vertices.
 */
export async function applyBuildingGroundRepairs(model) {
    if (model.userData.buildingGroundRepair) return model.userData.buildingGroundRepair;
    const loader = new GLTFLoader();
    const plans = await Promise.all(TARGETS.map(async definition => {
        const target = model.getObjectByName(definition.name);
        if (!target?.isMesh) throw new Error(`缺少墙地修复目标：${definition.name}`);
        const sourceTriangles = (target.geometry.index?.count ?? target.geometry.attributes.position.count) / 3;
        if (sourceTriangles !== definition.triangles) throw new Error(`${definition.name}源几何版本不匹配`);
        const url = new URL(`../models/plinth-repairs-20260913/${definition.file}?v=${BUILDING_GROUND_VERSION}`, import.meta.url);
        const asset = await loader.loadAsync(url.href);
        const body = asset.scene.getObjectByName('body');
        const ground = asset.scene.getObjectByName('ground');
        const bodyTriangles = validateMesh(body, `${definition.name}主体`);
        const groundTriangles = validateMesh(ground, `${definition.name}地坪`);
        target.geometry.computeBoundingBox();
        const sourceBounds = target.geometry.boundingBox;
        const fixedBounds = body.geometry.boundingBox.clone().union(ground.geometry.boundingBox);
        const tolerance = Math.max(sourceBounds.min.distanceTo(sourceBounds.max) * 0.0001, 1e-7);
        if (sourceBounds.min.distanceTo(fixedBounds.min) > tolerance
            || sourceBounds.max.distanceTo(fixedBounds.max) > tolerance) {
            throw new Error(`${definition.name}墙地修复超出原建筑范围`);
        }
        return { target, body, ground, definition, sourceTriangles, bodyTriangles, groundTriangles };
    }));

    // All assets must validate before any source node is changed.
    for (const { target, body, ground } of plans) {
        target.geometry = body.geometry;
        target.userData.buildingGroundRepair = BUILDING_GROUND_VERSION;
        ground.removeFromParent();
        ground.position.set(0, 0, 0);
        ground.quaternion.identity();
        ground.scale.set(1, 1, 1);
        ground.updateMatrix();
        ground.name = `${target.name}_独立地坪`;
        ground.userData.siteGroundSurface = true;
        ground.userData.buildingGroundRepair = BUILDING_GROUND_VERSION;
        // The untextured apron must not inherit the original building map.
        for (const material of Array.isArray(ground.material) ? ground.material : [ground.material]) {
            material.map = null;
        }
        target.add(ground);
    }
    const result = {
        version: BUILDING_GROUND_VERSION,
        nodes: plans.map(({ definition, sourceTriangles, bodyTriangles, groundTriangles }) => ({
            name: definition.name, sourceTriangles, bodyTriangles, groundTriangles
        })),
        basis: '按原墙体截面修直墙脚、平整原足印范围内地坪；保留上部原几何'
    };
    model.userData.buildingGroundRepair = result;
    return result;
}
