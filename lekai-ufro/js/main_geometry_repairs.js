import { GLTFLoader } from '../vendor/three-r171/jsm/loaders/GLTFLoader.js';

export const SITE_REPAIR_VERSION = '20260913-geometry-v2';

const REPAIRS = {
    workshop: new URL(`../models/repairs-20260913/node29-local-repaired.glb?v=${SITE_REPAIR_VERSION}`, import.meta.url).href,
    reclaimedRoof: new URL(`../models/repairs-20260913/node37-roof-repaired.glb?v=${SITE_REPAIR_VERSION}`, import.meta.url).href
};

function onlyMesh(root, label) {
    const meshes = [];
    root.traverse((object) => { if (object.isMesh) meshes.push(object); });
    if (meshes.length !== 1) throw new Error(`${label}必须包含一个网格，实际为${meshes.length}`);
    return meshes[0];
}

function validateGeometry(geometry, label) {
    const position = geometry?.getAttribute('position');
    const normal = geometry?.getAttribute('normal');
    if (!position || position.count < 3 || !normal || normal.count !== position.count) {
        throw new Error(`${label}缺少有效顶点或法线`);
    }
    for (const attribute of [position, normal]) {
        for (let index = 0; index < attribute.array.length; index += 1) {
            if (!Number.isFinite(attribute.array[index])) throw new Error(`${label}包含非有限坐标`);
        }
    }
    const count = geometry.index?.count ?? position.count;
    if (count % 3 !== 0) throw new Error(`${label}的三角面索引不完整`);
    if (geometry.index) {
        for (const index of geometry.index.array) {
            if (index >= position.count) throw new Error(`${label}的顶点索引越界`);
        }
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return count / 3;
}

/** Apply isolated, versioned geometry assets before scene normalization/materials.
 * Original model parts remain untouched. Repair assets use the original local
 * coordinate system; their export-node transforms must not be applied again.
 */
export async function applySiteGeometryRepairs(model) {
    const workshop = model.getObjectByName('片基事业部一部1');
    const reclaimed = model.getObjectByName('中水回收1');
    if (!workshop?.isMesh || !reclaimed?.isMesh) throw new Error('厂区修复目标节点不匹配');
    if (model.userData.siteGeometryRepairs) return model.userData.siteGeometryRepairs;

    const loader = new GLTFLoader();
    const [workshopAsset, roofAsset] = await Promise.all([
        loader.loadAsync(REPAIRS.workshop),
        loader.loadAsync(REPAIRS.reclaimedRoof)
    ]);
    const corrected = onlyMesh(workshopAsset.scene, '片基楼局部修复资产');
    const roof = onlyMesh(roofAsset.scene, '中水回收补建屋面');
    const workshopTriangles = validateGeometry(corrected.geometry, '片基楼局部修复资产');
    const roofTriangles = validateGeometry(roof.geometry, '中水回收补建屋面');

    // Validate both assets before changing the loaded scene.
    workshop.geometry.computeBoundingBox();
    reclaimed.geometry.computeBoundingBox();
    const originalBox = workshop.geometry.boundingBox;
    const repairedBox = corrected.geometry.boundingBox;
    const tolerance = Math.max(originalBox.max.distanceTo(originalBox.min) * 0.015, 1e-7);
    if (originalBox.min.distanceTo(repairedBox.min) > tolerance
        || originalBox.max.distanceTo(repairedBox.max) > tolerance) {
        throw new Error('片基楼修复资产的局部坐标或外形范围不匹配');
    }

    workshop.geometry = corrected.geometry;
    workshop.userData.localGeometryRepair = SITE_REPAIR_VERSION;
    // Keep the source building transform on the parent only.
    roof.removeFromParent();
    roof.position.set(0, 0, 0);
    roof.quaternion.identity();
    roof.scale.set(1, 1, 1);
    roof.updateMatrix();
    roof.name = '中水回收_补建屋面';
    roof.userData.heightReferenceZ = reclaimed.geometry.boundingBox.max.z;
    roof.userData.siteRoofRepair = 'display-reconstruction-from-existing-beam-ring';
    reclaimed.add(roof);

    const result = {
        version: SITE_REPAIR_VERSION,
        correctedNodes: [workshop.name],
        addedNodes: [roof.name],
        workshopTriangles,
        roofTriangles,
        roofBasis: '现有梁圈定位及现场视频平檐参考；构造待图纸复核'
    };
    model.userData.siteGeometryRepairs = result;
    return result;
}
