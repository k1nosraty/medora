import type { Pool } from "pg";
import { releaseNotifications, type ReleaseEnv } from "./release-notifications";
import { backupObjectKey } from "./backups";
import { removeBackupObjects } from "./account-deletion";
import { administrativeExport } from "./admin-export";
import { adminAccounts } from "./admin-accounts";
import { promotionService, type PromotionEnv } from "./promotions";
import { operationService } from "./operations";
import { reminderService } from "./reminders";
import { householdService } from "./household";
import { careService } from "./care";
import { familyService } from "./family";
import { createApp } from "./app";
import { verifier } from "./password";
import { repository } from "./repository";
import { passwordKeys } from "./settings";
import { identityService } from "./identity";
import { mailConfiguration, type MailEnv } from "./mail";
import type { ObjectStorage } from "./objects";

export interface RuntimeEnv extends MailEnv, PromotionEnv, ReleaseEnv {
  MEDORA_LEGACY_WRITES_FENCED?: string;
  EMAIL_SESSION_KEY?: string;
  MEDORA_ADMIN_TAG_KEY?: string;
  PUBLIC_ORIGIN?: string;
  TRUSTED_PROXY_IP_HEADER?: string;
}

export function createRuntime(
  pool: Pool,
  env: RuntimeEnv,
  storage?: ObjectStorage,
) {
  const store = repository(pool);
  const mail = mailConfiguration(env);
  const identity =
    mail && identityService(pool, store, mail.settings, mail.deliver);
  const operations = operationService(pool, store, env);
  const reminders = reminderService(pool, store, env, operations);
  const release = releaseNotifications(pool, store, operations, env);
  const adminTagKey = env.MEDORA_ADMIN_TAG_KEY || env.EMAIL_SESSION_KEY;
  if (!adminTagKey) {
    console.warn("admin_accounts_disabled_missing_tag_key");
  }
  const app = createApp(store, verifier(passwordKeys(env.MEDORA_PASSWORD_KEYS)), {
    storage,
    publicOrigin: env.PUBLIC_ORIGIN || undefined,
    maintenance: env.MEDORA_MAINTENANCE === "true",
    trustedIpHeader: env.TRUSTED_PROXY_IP_HEADER || undefined,
    identity,
    family: familyService(pool),
    care: careService(pool),
    household: householdService(pool),
    inviteDelivery: mail?.invite,
    legacySessionKey:
      env.MEDORA_LEGACY_WRITES_FENCED === "true"
        ? env.EMAIL_SESSION_KEY
        : undefined,
    reminders,
    operations,
    promotions: promotionService(pool, store, operations, env),
    accounts: adminAccounts(pool, operations, adminTagKey, storage),
    exportOperations: administrativeExport(pool, operations),
    release,
  });
  return {
    app,
    async tick() {
      if (env.MEDORA_MAINTENANCE === "true") return;
      if ((await store.productWriter()) === "frozen") return;
      const jobs = {
        identity_mail: identity?.drain(),
        operations_maintenance: operations.maintenance(),
        stale_backups: store.cleanupStaleBackups(
          storage
            ? (owner, digest) => storage.delete(backupObjectKey(owner, digest))
            : undefined,
        ),
        backup_cleanup: removeBackupObjects(pool, storage),
        reminders: reminders?.tick(),
        release_notifications: release?.tick(),
      };
      await Promise.all(Object.entries(jobs).map(async ([job, running]) => {
        try { await running; }
        catch (error) {
          const code =
            typeof error === "object" && error !== null && "code" in error
              ? String(error.code)
              : error instanceof Error
                ? error.name
                : "unknown";
          console.warn("background_job_deferred", job, code);
        }
      }));
    },
  };
}
