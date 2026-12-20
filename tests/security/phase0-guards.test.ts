import { describe, expect, it, vi } from "vitest";
vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));
import { applyFamilyChange } from "../../packages/server-shared/src/family/care.mjs";
import { safePromotionUrl } from "../../apps/web/product-assets/public/medication/features/promotions/creative.js";
import { validateReminders } from "../../apps/compat-worker/src/operations/backup-validation.mjs";
import { subscriptionId } from "../../packages/domain/src/browser/subscription-id.js";

describe("H-01: cycleLocalOnly privacy enforcement in delegated care", () => {
  const baseSnapshot = (cycleLocalOnly: boolean, existingDay?: number) => ({
    settings: { gender: "female", cycleEnabled: true, cycleLocalOnly },
    medicines: {},
    doses: {},
    visits: {},
    routines: {},
    routineLogs: {},
    sleepRecords: {},
    cycleDays: {},
    cycleRecords: existingDay !== undefined ? { [existingDay]: { end: null, flow: "light" } } : {},
    water: [],
    waterOrder: [],
    scheduleHistory: {},
  });

  it("rejects delegated cycle writes on empty and existing days when cycleLocalOnly is true", () => {
    const today = Math.floor(Date.now() / 86_400_000);
    const emptyDayResult = applyFamilyChange(
      baseSnapshot(true),
      { action: "record", kind: "cycle", day: today, end: null, flow: "light", note: "" },
      "actor-1",
      "UTC",
      Date.now(),
    );
    const existingDayResult = applyFamilyChange(
      baseSnapshot(true, today),
      { action: "record", kind: "cycle", day: today, end: null, flow: "medium", note: "" },
      "actor-1",
      "UTC",
      Date.now(),
    );
    expect(emptyDayResult).toBe("invalid");
    expect(existingDayResult).toBe("invalid");
  });

  it("still permits delegated cycle writes when cycleLocalOnly is false", () => {
    const today = Math.floor(Date.now() / 86_400_000);
    const result = applyFamilyChange(
      baseSnapshot(false),
      { action: "record", kind: "cycle", day: today, end: null, flow: "light", note: "" },
      "actor-1",
      "UTC",
      Date.now(),
    );
    expect(typeof result).toBe("object");
    expect((result as { cycleRecords: Record<number, { flow: string }> }).cycleRecords[today]?.flow).toBe("light");
  });
});

describe("H-18: safePromotionUrl validation", () => {
  it("allows https click-through URLs and same-origin media paths only", () => {
    expect(safePromotionUrl("https://medorapp.ir/info")).toBe("https://medorapp.ir/info");
    expect(safePromotionUrl("javascript:alert(1)")).toBeNull();
    expect(safePromotionUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safePromotionUrl("http://example.com/ad")).toBeNull();
    expect(safePromotionUrl("https://user:pass@example.com/ad")).toBeNull();

    expect(
      safePromotionUrl("/api/v2/promotion/media/abc-123", { allowSameOriginMedia: true }),
    ).toBe("/api/v2/promotion/media/abc-123");
    expect(
      safePromotionUrl("/api/admin/promotion/media/abc-123", { allowSameOriginMedia: true }),
    ).toBe("/api/admin/promotion/media/abc-123");
    expect(
      safePromotionUrl("/api/v2/promotion/media/abc-123", { allowSameOriginMedia: false }),
    ).toBeNull();
    expect(
      safePromotionUrl("https://evil.example/api/v2/promotion/media/abc", { allowSameOriginMedia: true }),
    ).toBe("https://evil.example/api/v2/promotion/media/abc");
  });
});

describe("C-01: validateReminders accepts all 7 reminder kinds", () => {
  it("accepts sleepBed, sleepWake, and cycle and rejects unknown kinds", async () => {
    const keyPair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveBits"],
    );
    const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey));
    const b64u = (bytes: Uint8Array) =>
      Buffer.from(bytes).toString("base64").replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    const auth = b64u(crypto.getRandomValues(new Uint8Array(16)));
    const subscription = {
      endpoint: "https://fcm.googleapis.com/fcm/send/abcdefghijklmnop123456",
      expirationTime: null,
      keys: { p256dh: b64u(rawKey), auth },
    };
    const id = await subscriptionId(subscription);
    const buildEntry = (kinds: string[]) => [
      {
        id,
        state: {
          revision: 1,
          plan: {
            subscription,
            language: "fa",
            zone: "UTC",
            rules: [],
            routineRules: [],
            appointments: [],
            water: null,
            sleepRules: [],
            cycleTimes: [],
          },
          next: { at: Date.now() + 60_000, day: 20000, kinds },
        },
      },
    ];

    await expect(
      validateReminders(buildEntry(["dose", "water", "appointment", "routine", "sleepBed", "sleepWake", "cycle"])),
    ).resolves.toBeUndefined();
    await expect(validateReminders(buildEntry(["unknownKind"]))).rejects.toThrow("invalid_backup");
  });
});
