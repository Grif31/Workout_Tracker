/**
 * three's WebGLRenderer makes a FinalizationRegistry, which Hermes lacks. It
 * only tidies the renderer's bookkeeping after garbage collection, and
 * Badge3D disposes everything itself on unmount, so one that never fires is
 * enough. Imported before three.
 */
type Registry = { register: () => void; unregister: () => boolean };
const g = globalThis as unknown as { FinalizationRegistry?: new (cb: unknown) => Registry };
if (typeof g.FinalizationRegistry === 'undefined') {
  g.FinalizationRegistry = class {
    register() {}
    unregister() { return false; }
  };
}
