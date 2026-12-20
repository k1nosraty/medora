import type { Pool } from "pg";
import { CampaignStore } from "@medora/server-shared/promotions/campaigns";
import { routePromotions } from "@medora/server-shared/promotions/http";
import type { operationService, OperationsEnv } from "./operations";
import type { Repository } from "./repository";
import { PromotionStorage } from "./promotion-storage";

export interface PromotionEnv extends OperationsEnv {
  PROMOTION_MEDIA_HOSTS?: string;
}
const noCache = { match: () => null, put: () => {}, delete: () => {} };

export function promotionService(
  pool: Pool,
  repo: Repository,
  ops: ReturnType<typeof operationService>,
  env: PromotionEnv,
) {
  const campaigns = new CampaignStore(new PromotionStorage(pool));
  // Lock-free atomic counter upsert avoids blocking unauthenticated events on the global media advisory lock.
  campaigns.count = async (id: string, event: string) => {
    if (!["impression", "click"].includes(event)) return;
    await pool.query(
      `INSERT INTO medora.promotion_values(key,value,bytes)
      VALUES($1,jsonb_build_object($2::text,1),NULL)
      ON CONFLICT(key) DO UPDATE SET value=jsonb_set(
        COALESCE(medora.promotion_values.value,'{}'::jsonb),
        ARRAY[$2::text],
        to_jsonb(COALESCE((medora.promotion_values.value->>$2)::int,0)+1)
      )`,
      ["count:" + id, event],
    );
  };
  return {
    campaigns,
    async route(
      request: Request,
      email: () => Promise<string | undefined>,
      origin?: string,
    ) {
      const url = new URL(request.url);
      url.pathname = url.pathname.replace(/^\/api\/v2\//, "/api/");
      const tasks: Promise<unknown>[] = [];
      const result = await routePromotions(
        request,
        env,
        url,
        {
          promotions: campaigns,
          cache: noCache,
          signedIn: email,
          audit: (actor: string, action: string) => ops.log(actor, action),
          eventBudget: () => repo.loginBudget("campaign-event", 900),
          waitUntil: (task: Promise<unknown> | undefined) => {
            if (task) tasks.push(task);
          },
          mediaPath: (path: string) => "/api/v2" + path.slice(4),
        },
        origin,
      );
      await Promise.all(tasks);
      return result;
    },
  };
}
