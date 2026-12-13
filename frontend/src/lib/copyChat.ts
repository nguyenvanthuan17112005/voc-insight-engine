import { humanizeBackendText } from "./labels";

export interface CopyableCitation {
  record_id?: string | null;
  excerpt?: string | null;
}

export interface CopyableReply {
  answer: string;
  citations?: CopyableCitation[] | null;
  answer_source?: "local_llm" | "template" | string;
  retrieval?: "semantic" | "keyword" | string;
  model_version?: string;
}

export interface CopyableTurn {
  id: string;
  question: string;
  reply?: CopyableReply;
}

export function formatAnswerSourceLabel(reply?: CopyableReply | null): string {
  if (!reply) return "";
  const semanticSuffix = reply.retrieval === "semantic" ? " · tìm theo nghĩa" : "";
  if (reply.answer_source === "local_llm") {
    const model = reply.model_version ? ` · ${reply.model_version.replace(/^ollama:/, "")}` : "";
    return `Mô hình cục bộ${model} · đã kiểm tra số liệu${semanticSuffix}`;
  }
  if (reply.answer_source === "template") {
    return `Câu trả lời theo mẫu${semanticSuffix}`;
  }
  return "";
}

export function buildAnswerText(turn: CopyableTurn): string {
  const answer = humanizeBackendText(turn.reply?.answer ?? "").trim();
  const lines = [`Hỏi: ${turn.question}`, `Trả lời: ${answer}`];

  const seen = new Set<string>();
  const citationIds: string[] = [];
  for (const c of turn.reply?.citations ?? []) {
    const id = String(c?.record_id ?? "").trim();
    if (id && !seen.has(id)) {
      seen.add(id);
      citationIds.push(id);
    }
  }
  if (citationIds.length > 0) {
    lines.push(`Nguồn: ${citationIds.join(", ")}`);
  }

  const sourceLabel = formatAnswerSourceLabel(turn.reply);
  if (sourceLabel) {
    lines.push(`Loại trả lời: ${sourceLabel}`);
  }

  return lines.join("\n");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function buildConversationText(turns: CopyableTurn[], now: Date = new Date()): string {
  const stamp = `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const header = `Trợ lý phân tích phản hồi khách hàng Song Nhật - ${stamp}`;
  const blocks = turns.filter((t) => t.reply).map((t) => buildAnswerText(t));
  if (blocks.length === 0) {
    return header;
  }
  return `${header}\n\n${blocks.join("\n\n---\n\n")}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for non-HTTPS/non-localhost or denied permissions
  }

  try {
    if (typeof document === "undefined" || !document.body) {
      return false;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.left = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}
