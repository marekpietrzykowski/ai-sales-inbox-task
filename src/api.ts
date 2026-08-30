import type {
  CreateLeadInput,
  ExtractionResult,
  Lead,
  Message,
} from "./types";

async function requestJson<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, options);

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : `Request failed (${response.status})`;

    throw new Error(message);
  }

  return body as T;
}

export const api = {
  listMessages: () => requestJson<Message[]>("/api/messages"),

  getMessage: (messageId: string) =>
    requestJson<Message>(
      `/api/messages/${encodeURIComponent(messageId)}`,
    ),

  listLeads: () => requestJson<Lead[]>("/api/leads"),

  extractLead: (messageId: string) =>
    requestJson<ExtractionResult>("/api/ai/extract", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messageId }),
    }),

  createLead: (input: CreateLeadInput) =>
    requestJson<Lead>("/api/leads", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    }),

  markLeadAsContacted: (leadId: string) =>
    requestJson<Lead>(
      `/api/leads/${encodeURIComponent(leadId)}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: "CONTACTED",
        }),
      },
    ),
};