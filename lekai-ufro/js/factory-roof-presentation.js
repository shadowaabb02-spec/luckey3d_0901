// Temporary presentation transform only. The source model and architectural materials stay unchanged.
export function createRoofPresentation({THREE, model, manifest, spec, camera, invalidateShadows}) {
    const roof = model.getObjectByName('roof');
    const originalPosition = roof?.position.clone();
    const originalRoofBox = roof ? new THREE.Box3().setFromObject(roof) : null;
    const equipmentBounds = new THREE.Box3();
    for (const row of [...manifest.bindings, ...manifest.auxiliary]) {
        const object = model.getObjectByName(row.node);
        if (object) equipmentBounds.expandByObject(object);
    }
    // Fixed original equipment/floor bounds: lifting the roof must never enlarge the fit volume.
    equipmentBounds.expandByPoint(new THREE.Vector3(0, 0, -spec.axisSpans[1]));
    equipmentBounds.expandByPoint(new THREE.Vector3(spec.axisSpans[0], 0, spec.enclosure.southExtensionMeters || 0));
    let active = false, lift = 0;
    function sync() {
        if (!active || !roof) return false;
        // Lift monotonically during the visit so zoom/pan never makes the ceiling cross the camera.
        const required = Math.max(lift, camera.position.y + 2 - originalRoofBox.min.y);
        if (required - lift < .001) return false;
        lift = required;
        const worldOffset = new THREE.Vector3(0, lift, 0);
        const parent = roof.parent;
        parent.updateMatrixWorld(true);
        const origin = parent.getWorldPosition(new THREE.Vector3());
        const localOffset = parent.worldToLocal(origin.clone().add(worldOffset));
        roof.position.copy(originalPosition).add(localOffset);
        roof.updateMatrixWorld(true);
        // The presentation light stays below both the original and lifted ceiling.
        // Invalidate once on entry/exit; moving the roof above the light does not change floor shadows.
        return true;
    }
    function setActive(value) {
        if (active === value) { if (active) sync(); return; }
        active = value;
        if (active) sync();
        else if (roof) { roof.position.copy(originalPosition); roof.updateMatrixWorld(true); lift = 0; }
        invalidateShadows();
    }
    return {equipmentBounds, sync, setActive,
        state: () => ({active, liftMeters: lift, originalPosition: originalPosition?.toArray(),
            roofPosition: roof?.position.toArray(), roofBottom: originalRoofBox ? originalRoofBox.min.y + lift : null,
            equipmentBounds: {min:equipmentBounds.min.toArray(), max:equipmentBounds.max.toArray()}})};
}
