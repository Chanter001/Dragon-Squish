import test from "node:test";
import assert from "node:assert/strict";
import { CharacterAnimationController } from "../src/animation.js";

test("full-canvas rendering preserves affine shear through scaled and rotated ancestors", () => {
  const previousWindow = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  try {
    const controller = new CharacterAnimationController({ classList: { add() {}, remove() {} } });
    const element = { style: {} };
    const geometry = { canvasWidth: 1254, canvasHeight: 1254, pivotX: 584, pivotY: 228 };
    assert.equal(controller.registerBone("head", element, "neck", geometry), true);
    const bind = controller.bones.get("head").bind;

    controller.rig.setLocal("spine", { scaleX: 1.25, scaleY: 0.78, rotation: 13 });
    controller.rig.setLocal("neck", { rotation: -21 });
    controller.rig.setLocal("head", { rotation: 17, x: 4, y: -6 });
    controller.renderRig();

    const match = /matrix\(([^)]+)\)/.exec(element.style.transform);
    assert.ok(match, "renderer must emit a CSS affine matrix");
    const actual = match[1].split(",").map(Number);
    const world = controller.rig.getWorld("head");
    const determinant = bind.a * bind.d - bind.b * bind.c;
    const inverse = {
      a: bind.d / determinant,
      b: -bind.b / determinant,
      c: -bind.c / determinant,
      d: bind.a / determinant
    };
    const delta = {
      a: world.a * inverse.a + world.c * inverse.b,
      b: world.b * inverse.a + world.d * inverse.b,
      c: world.a * inverse.c + world.c * inverse.d,
      d: world.b * inverse.c + world.d * inverse.d
    };
    delta.x = world.x - delta.a * bind.x - delta.c * bind.y;
    delta.y = world.y - delta.b * bind.x - delta.d * bind.y;

    const px = geometry.pivotX - geometry.canvasWidth / 2;
    const py = geometry.pivotY - geometry.canvasHeight / 2;
    const expected = [
      delta.a, delta.b, delta.c, delta.d,
      delta.x - px + delta.a * px + delta.c * py,
      delta.y - py + delta.b * px + delta.d * py
    ];
    assert.equal(actual.length, 6);
    for (let i = 0; i < 6; i++) {
      assert.ok(Math.abs(actual[i] - expected[i]) < 1e-5,
        `matrix component ${i}: expected ${expected[i]}, received ${actual[i]}`);
    }

    const columnDot = actual[0] * actual[2] + actual[1] * actual[3];
    assert.ok(Math.abs(columnDot) > 1e-3,
      "non-uniform parent scale plus child rotation must retain shear instead of decomposing it away");

    controller.reset();
    const reset = /matrix\(([^)]+)\)/.exec(element.style.transform);
    assert.ok(reset);
    const resetValues = reset[1].split(",").map(Number);
    assert.deepEqual(resetValues, [1, 0, 0, 1, 0, 0],
      "reset must restore the exact neutral affine transform");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});


test("animation controller can be constructed when the window global is unavailable", () => {
  const previousWindow = globalThis.window;
  try {
    delete globalThis.window;
    const controller = new CharacterAnimationController(null);
    assert.equal(controller.reducedMotion, false);
    assert.equal(controller.state, "idle");
    assert.equal(controller.bones.size, 0);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
