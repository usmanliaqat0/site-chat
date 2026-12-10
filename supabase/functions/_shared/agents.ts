// Maps agent rows to the public shape. Never exposes token hashes, inbox_channel, tone or IP hashes.
import type { AgentStatus, PublicAgent, PublicPage } from "./api.ts";
import { admin } from "./db.ts";

export type AgentRow = {
  id: string;
  source_url: string;
  site_origin: string;
  status: AgentStatus;
  status_detail: string | null;
  pages_found: number;
  pages_read: number;
  total_chars: number;
  business_name: string | null;
  tone: string | null;
  summary: string | null;
  suggested_questions: unknown;
  owner_token_hash: string;
  inbox_channel: string;
  creator_ip_hash: string | null;
  created_at: string;
  trained_at: string | null;
};

export type PageRow = { position: number; url: string; title: string };

export const AGENT_COLUMNS =
  "id, source_url, site_origin, status, status_detail, pages_found, pages_read, total_chars, business_name, tone, summary, suggested_questions, owner_token_hash, inbox_channel, creator_ip_hash, created_at, trained_at";

export function toPublicAgent(agent: AgentRow, pages: PageRow[]): PublicAgent {
  const questions = Array.isArray(agent.suggested_questions)
    ? agent.suggested_questions.filter((q): q is string => typeof q === "string")
    : [];
  const publicPages: PublicPage[] = [...pages]
    .sort((a, b) => a.position - b.position)
    .map((p) => ({ title: p.title, url: p.url }));
  return {
    id: agent.id,
    business_name: agent.business_name,
    site_url: agent.source_url,
    status: agent.status,
    status_detail: agent.status_detail,
    summary: agent.summary,
    suggested_questions: questions,
    pages: publicPages,
  };
}

/** Loads an agent and its pages (titles and urls only). Returns null when the id is unknown. */
export async function loadPublicAgent(agentId: string): Promise<PublicAgent | null> {
  if (!/^[A-Za-z0-9]{12}$/.test(agentId)) return null;
  const [agentRes, pagesRes] = await Promise.all([
    admin.from("agents").select(AGENT_COLUMNS).eq("id", agentId).maybeSingle(),
    admin.from("pages").select("position, url, title").eq("agent_id", agentId).order("position"),
  ]);
  if (agentRes.error) throw agentRes.error;
  if (pagesRes.error) throw pagesRes.error;
  if (!agentRes.data) return null;
  return toPublicAgent(agentRes.data as AgentRow, (pagesRes.data ?? []) as PageRow[]);
}
