// Check at both ingress and the object boundary. A request accepted by an older
// ingress worker can still deliver RPC after the object has switched versions.
export function legacyWritesFenced(env) {
  const mode = env.MEDORA_LEGACY_WRITES_FENCED;
  return mode !== undefined && mode !== "false";
}

const fenceBackoffKey = "__medora_fence_backoff_ms";
const minFenceBackoffMs = 60_000;
const maxFenceBackoffMs = 60 * 60_000;

export function fencedObject(Base) {
  class Guarded extends Base {}
  for (const method of Object.getOwnPropertyNames(Base.prototype)) {
    const descriptor = Object.getOwnPropertyDescriptor(Base.prototype, method);
    if (method === "constructor" || typeof descriptor.value !== "function")
      continue;
    Object.defineProperty(Guarded.prototype, method, {
      ...descriptor,
      value: function (...args) {
        if (!legacyWritesFenced(this.env))
          return descriptor.value.apply(this, args);
        // Workerd consumes an alarm on dispatch. Leave business state alone
        // and reschedule with exponential backoff (60s -> 60m) to avoid alarm storms (H-12).
        if (method === "alarm") {
          return (async () => {
            const current = await this.ctx.storage.get(fenceBackoffKey);
            const delay =
              typeof current === "number" && current >= minFenceBackoffMs
                ? Math.min(current * 2, maxFenceBackoffMs)
                : minFenceBackoffMs;
            await this.ctx.storage.put(fenceBackoffKey, delay);
            await this.ctx.storage.setAlarm(Date.now() + delay);
          })();
        }
        return Promise.reject(new Error("legacy_writer_fenced"));
      },
    });
  }
  return Guarded;
}
