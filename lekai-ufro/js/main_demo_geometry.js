import { GLTFLoader } from '../vendor/three-r171/jsm/loaders/GLTFLoader.js';

export const DEMONSTRATION_REPAIR_VERSION = '20260913-demo2';

// The source node uses local -Z as up. Keeping its original height datum makes
// the existing functional-building height transform apply to all repaired faces.
export async function applyDemonstrationGeometryRepair(model) {
    if (model.userData.demonstrationGeometryRepair) return model.userData.demonstrationGeometryRepair;
    const target = model.getObjectByName('图4');
    if (!target?.isMesh) throw new Error('缺少水膜示范线建筑源模型');
    const source = target.geometry;
    const sourceTriangles = (source.index?.count ?? source.attributes.position.count) / 3;
    if (sourceTriangles !== 26228) throw new Error('水膜示范线建筑源模型版本不匹配');
    source.computeBoundingBox();
    const sourceBounds = source.boundingBox;
    const url = new URL(`../models/demonstration-repairs-20260913/node10-repaired.glb?v=${DEMONSTRATION_REPAIR_VERSION}`, import.meta.url);
    const asset = await new GLTFLoader().loadAsync(url.href);
    const body = asset.scene.getObjectByName('body');
    if (!body?.isMesh || body.position.lengthSq() !== 0 || body.scale.toArray().some(v => v !== 1)
        || body.quaternion.x !== 0 || body.quaternion.y !== 0 || body.quaternion.z !== 0 || body.quaternion.w !== 1) {
        throw new Error('水膜示范线修复资产坐标不匹配');
    }
    const geometry = body.geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    if (!position || !normal || position.count !== normal.count) throw new Error('水膜示范线修复资产缺少顶点或法线');
    for (const attribute of Object.values(geometry.attributes)) {
        if (attribute.count !== position.count) throw new Error('水膜示范线修复资产属性数量不匹配');
        for (const value of attribute.array) if (!Number.isFinite(value)) throw new Error('水膜示范线修复资产包含无效顶点');
    }
    const count = geometry.index?.count ?? position.count;
    if (count % 3) throw new Error('水膜示范线修复资产三角面不完整');
    if (geometry.index) for (const index of geometry.index.array) {
        if (index < 0 || index >= position.count) throw new Error('水膜示范线修复资产索引越界');
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    if (sourceBounds.min.distanceTo(geometry.boundingBox.min) > 1e-7
        || sourceBounds.max.distanceTo(geometry.boundingBox.max) > 1e-7) {
        throw new Error('水膜示范线修复资产超出原模型范围');
    }
    // Commit only after all checks; source material, node transform and name stay.
    target.userData.heightReferenceZ = sourceBounds.max.z;
    target.geometry = geometry;
    const result = {
        version: DEMONSTRATION_REPAIR_VERSION,
        node: target.name,
        sourceTriangles,
        repairedTriangles: count / 3,
        heightReferenceZ: sourceBounds.max.z,
        scope: '原模型局部地坪不规则裂缝修整；保留原开敞结构'
    };
    target.userData.demonstrationGeometryRepair = result;
    model.userData.demonstrationGeometryRepair = result;
    return result;
}
