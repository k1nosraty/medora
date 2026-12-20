import type { Pool } from "pg";
import { withTransaction } from "./db";
import { householdService } from "./household";
export function familyService(pool: Pool) {
  const household = householdService(pool);
  const audit =
    "INSERT INTO medora.access_audit(family,actor,action) VALUES($1,$2,$3)";
  return {
    async home(person: string) {
      const groups = await pool.query(
        `SELECT f.id,f.label,(f.creator=$1) AS manager,
    (SELECT jsonb_agg(jsonb_build_object('id',m.public_id,'name',a.username,'self',m.person=$1,
    'shared',EXISTS(SELECT 1 FROM medora.water_grants g WHERE g.family=f.id AND g.owner=$1 AND g.viewer=m.person AND 'water'=ANY(g.sections) AND (g.expires_ms IS NULL OR g.expires_ms>extract(epoch FROM now())*1000)),
    'canRead',EXISTS(SELECT 1 FROM medora.water_grants g WHERE g.family=f.id AND g.viewer=$1 AND g.owner=m.person AND 'water'=ANY(g.sections) AND (g.expires_ms IS NULL OR g.expires_ms>extract(epoch FROM now())*1000))) ORDER BY a.username)
    FROM medora.family_members m JOIN medora.accounts a ON a.id=m.person WHERE m.family=f.id) AS members
    FROM medora.family_members mine JOIN medora.families f ON f.id=mine.family WHERE mine.person=$1 ORDER BY f.id`,
        [person],
      );
      const invitations = await pool.query(
        `SELECT i.id,f.label FROM medora.family_invites i JOIN medora.families f ON f.id=i.family
     JOIN medora.accounts a ON a.email=i.email WHERE a.id=$1 AND i.expires_at>now() AND i.status='pending' ORDER BY i.id`,
        [person],
      );
      return { groups: groups.rows, invitations: invitations.rows };
    },
    async create(person: string, name: string) {
      const result = await household.command(person, {
        action: "create",
        name,
      });
      return "group" in result && result.group;
    },
    async invite(person: string, family: string, email: string) {
      const result = await household.command(person, {
        action: "invite",
        group: family,
        email,
      });
      return "invite" in result;
    },
    async accept(person: string, id: string) {
      const result = await household.command(person, {
        action: "accept",
        invite: id,
      });
      return "group" in result;
    },
    async grant(
      person: string,
      family: string,
      viewer: string,
      allow: boolean,
    ) {
      return withTransaction(pool, async (c) => {
        const resolved = await c.query<{ person: string }>(
          `SELECT m.person FROM medora.family_members m
          WHERE m.family=$1 AND (m.public_id::text=$2 OR m.person=$2) FOR SHARE`,
          [family, viewer],
        );
        const viewerId = resolved.rows[0]?.person;
        if (!viewerId || viewerId === person) return false;
        const members = await c.query(
          "SELECT person FROM medora.family_members WHERE family=$1 AND person IN ($2,$3) FOR SHARE",
          [family, person, viewerId],
        );
        if (members.rowCount !== 2) return false;
        if (allow) {
          const granted = await c.query(
            `INSERT INTO medora.water_grants(family,owner,viewer) VALUES($1,$2,$3)
            ON CONFLICT(family,owner,viewer) DO UPDATE SET sections=CASE WHEN 'water'=ANY(medora.water_grants.sections)
            THEN medora.water_grants.sections ELSE array_append(medora.water_grants.sections,'water') END
            WHERE ('water'=ANY(medora.water_grants.sections) OR NOT (medora.water_grants.can_record OR medora.water_grants.can_add))
            AND (medora.water_grants.expires_ms IS NULL OR medora.water_grants.expires_ms>extract(epoch FROM now())*1000)
            RETURNING owner`,
            [family, person, viewerId],
          );
          if (!granted.rowCount) return false;
        } else {
          await c.query(
            "DELETE FROM medora.water_grants WHERE family=$1 AND owner=$2 AND viewer=$3 AND sections=ARRAY['water']",
            [family, person, viewerId],
          );
          await c.query(
            "UPDATE medora.water_grants SET sections=array_remove(sections,'water') WHERE family=$1 AND owner=$2 AND viewer=$3 AND 'water'=ANY(sections)",
            [family, person, viewerId],
          );
        }
        await c.query(audit, [
          family,
          person,
          allow ? "share_water" : "revoke_water",
        ]);
        return true;
      });
    },
    async water(person: string, family: string, owner: string, day: number) {
      return withTransaction(pool, async (c) => {
        const result = await c.query<{ owner: string; total: string }>(
          `SELECT g.owner, COALESCE((SELECT sum((r.body->>'amount')::int) FROM medora.records r
          WHERE r.owner=g.owner AND r.kind='water' AND (r.body->>'day')::int=$4),0)::bigint AS total
          FROM medora.water_grants g
          JOIN medora.family_members m ON m.family=g.family AND m.person=g.owner
          JOIN medora.accounts a ON a.id=g.owner AND a.sync_generation=2
          WHERE g.family=$1 AND g.viewer=$2 AND (m.public_id::text=$3 OR g.owner=$3)
          AND 'water'=ANY(g.sections) AND (g.expires_ms IS NULL OR g.expires_ms>extract(epoch FROM now())*1000)`,
          [family, person, owner, day],
        );
        const row = result.rows[0];
        if (!row) return null;
        await c.query(
          "INSERT INTO medora.access_audit(family,actor,action,subject) VALUES($1,$2,$3,$4)",
          [family, person, "view_water", row.owner],
        );
        return { day, amount: Number(row.total) };
      });
    },
  };
}
export type FamilyService = ReturnType<typeof familyService>;
