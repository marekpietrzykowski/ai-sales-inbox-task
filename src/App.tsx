import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { api } from "./api";
import type { ExtractionResult, Lead, Message } from "./types";

const path = window.location.pathname.replace(/\/+$/, "") || "/inbox";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

function Layout({ children }: { children: ReactNode }) {
  const isPipeline = path === "/pipeline";

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/inbox" aria-label="InboxIQ home">
          <span className="brand-mark">IQ</span>
          <span>InboxIQ</span>
        </a>

        <nav aria-label="Primary navigation">
          <a
            className={!isPipeline ? "nav-link active" : "nav-link"}
            href="/inbox"
            aria-current={!isPipeline ? "page" : undefined}
          >
            Inbox
          </a>

          <a
            className={isPipeline ? "nav-link active" : "nav-link"}
            href="/pipeline"
            aria-current={isPipeline ? "page" : undefined}
          >
            Pipeline
          </a>
        </nav>

        <span className="status-pill">
          <span className="status-dot" />
          Local workspace
        </span>
      </header>

      {children}
    </div>
  );
}

function StateMessage({
  children,
  isError = false,
}: {
  children: ReactNode;
  isError?: boolean;
}) {
  return (
    <p
      className={isError ? "state-message state-error" : "state-message"}
      role={isError ? "alert" : "status"}
    >
      {children}
    </p>
  );
}

function InboxPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    let active = true;

    api
      .listMessages()
      .then((result) => {
        if (active) {
          setMessages(result);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setState("error");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="page-container">
      <section className="page-heading">
        <div>
          <p className="eyebrow">Sales workspace</p>
          <h1>Inbox</h1>
          <p className="muted">
            Review inbound conversations and decide what deserves a
            follow-up.
          </p>
        </div>

        <div className="metric-card">
          <strong>{messages.length}</strong>
          <span>messages</span>
        </div>
      </section>

      <section className="panel" aria-labelledby="messages-heading">
        <div className="panel-heading">
          <h2 id="messages-heading">Latest messages</h2>
          <span className="muted">Deterministic demo data</span>
        </div>

        {state === "loading" && (
          <StateMessage>Loading inbox…</StateMessage>
        )}

        {state === "error" && (
          <StateMessage isError>
            Could not load the inbox. Check that the API is running.
          </StateMessage>
        )}

        {state === "ready" &&
          (messages.length === 0 ? (
            <StateMessage>No messages yet.</StateMessage>
          ) : (
            <ul className="message-list">
              {messages.map((message) => (
                <MessageRow key={message.id} message={message} />
              ))}
            </ul>
          ))}
      </section>
    </main>
  );
}

function MessageRow({ message }: { message: Message }) {
  return (
    <li>
      <a className="message-row" href={`/inbox/${message.id}`}>
        <span className="avatar">
          {message.senderName.slice(0, 1)}
        </span>

        <span className="message-copy">
          <span className="message-meta">
            <strong>{message.senderName}</strong>
            <span>{formatDate(message.createdAt)}</span>
          </span>

          <span className="message-subject">{message.subject}</span>

          <span className="message-preview">
            {message.company} · {message.body}
          </span>
        </span>

        <span className="row-arrow" aria-hidden="true">
          →
        </span>
      </a>
    </li>
  );
}

type LeadFormState = {
  product: string;
  quantity: string;
  material: string;
  budget: string;
};

const emptyLeadForm: LeadFormState = {
  product: "",
  quantity: "",
  material: "",
  budget: "",
};

function mergeExtractionIntoEmptyFields(
  current: LeadFormState,
  extraction: ExtractionResult,
): LeadFormState {
  return {
    product:
      current.product.trim() !== ""
        ? current.product
        : extraction.product ?? "",

    quantity:
      current.quantity.trim() !== ""
        ? current.quantity
        : extraction.quantity == null
          ? ""
          : String(extraction.quantity),

    material:
      current.material.trim() !== ""
        ? current.material
        : extraction.material ?? "",

    budget:
      current.budget.trim() !== ""
        ? current.budget
        : extraction.budget == null
          ? ""
          : String(extraction.budget),
  };
}

function hasExtractionData(extraction: ExtractionResult) {
  return (
    extraction.product !== undefined ||
    extraction.quantity !== undefined ||
    extraction.material !== undefined ||
    extraction.budget !== undefined
  );
}

function DetailPage({ messageId }: { messageId: string }) {
  const [message, setMessage] = useState<Message | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  const [form, setForm] = useState<LeadFormState>(emptyLeadForm);

  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [extractionError, setExtractionError] = useState("");
  const [extractionNotice, setExtractionNotice] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let active = true;

    api
      .getMessage(messageId)
      .then((result) => {
        if (active) {
          setMessage(result);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setState("error");
        }
      });

    return () => {
      active = false;
    };
  }, [messageId]);

  const handleExtract = async () => {
    setExtractionError("");
    setExtractionNotice("");
    setExtracting(true);

    try {
      const extraction = await api.extractLead(messageId);

      if (!hasExtractionData(extraction)) {
        setExtractionNotice(
          "No data was extracted. You can fill the form manually.",
        );
        return;
      }

      setForm((current) =>
        mergeExtractionIntoEmptyFields(current, extraction),
      );

      setExtractionNotice(
        "Extraction completed. Existing values were preserved.",
      );
    } catch (error) {
      setExtractionError(
        `${getErrorMessage(
          error,
          "Extraction failed.",
        )} You can still fill the form manually.`,
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!message) {
      return;
    }

    setFormError("");

    const product = form.product.trim();

    if (!product) {
      setFormError("Product is required.");
      return;
    }

    const quantity = Number(form.quantity);

    if (
      form.quantity.trim() === "" ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      setFormError("Quantity must be a positive whole number.");
      return;
    }

    let budget: number | null = null;

    if (form.budget.trim() !== "") {
      budget = Number(form.budget);

      if (!Number.isFinite(budget) || budget < 0) {
        setFormError(
          "Budget must be a non-negative number or left empty.",
        );
        return;
      }
    }

    setSaving(true);

    try {
      await api.createLead({
        sourceMessageId: message.id,
        product,
        quantity,
        material:
          form.material.trim() === "" ? null : form.material.trim(),
        budget,
      });

      window.location.assign("/pipeline");
    } catch (error) {
      setFormError(
        getErrorMessage(error, "Could not save the lead."),
      );
    } finally {
      setSaving(false);
    }
  };

  if (state === "loading") {
    return (
      <main className="page-container">
        <StateMessage>Loading message…</StateMessage>
      </main>
    );
  }

  if (state === "error" || !message) {
    return (
      <main className="page-container">
        <StateMessage isError>Message not found.</StateMessage>
      </main>
    );
  }

  return (
    <main className="page-container detail-layout">
      <a className="back-link" href="/inbox">
        ← Back to inbox
      </a>

      <section className="detail-grid">
        <article className="panel message-detail">
          <p className="eyebrow">Inbound message</p>

          <h1>{message.subject}</h1>

          <dl className="message-facts">
            <div>
              <dt>Sender</dt>
              <dd>
                {message.senderName} · {message.senderEmail}
              </dd>
            </div>

            <div>
              <dt>Company</dt>
              <dd>{message.company}</dd>
            </div>
          </dl>

          <div className="message-body">{message.body}</div>
        </article>

        <aside
          className="panel lead-extraction-panel"
          aria-labelledby="lead-extraction-heading"
        >
          <div className="extraction-heading">
            <div>
              <p className="eyebrow">Next step</p>
              <h2 id="lead-extraction-heading">Create lead</h2>
            </div>

            <button
              type="button"
              className="secondary-button"
              onClick={handleExtract}
              disabled={extracting || saving}
              aria-busy={extracting}
            >
              Extract with AI
            </button>
          </div>

          {extractionError && (
            <p className="alert-message" role="alert">
              {extractionError}
            </p>
          )}

          {extractionNotice && (
            <p className="info-message" role="status">
              {extractionNotice}
            </p>
          )}

          <form className="lead-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="lead-product">Product</label>
              <input
                id="lead-product"
                name="product"
                type="text"
                value={form.product}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    product: event.target.value,
                  }))
                }
                disabled={saving}
                autoComplete="off"
              />
            </div>

            <div className="form-field">
              <label htmlFor="lead-quantity">Quantity</label>
              <input
                id="lead-quantity"
                name="quantity"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={form.quantity}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    quantity: event.target.value,
                  }))
                }
                disabled={saving}
              />
            </div>

            <div className="form-field">
              <label htmlFor="lead-material">Material</label>
              <input
                id="lead-material"
                name="material"
                type="text"
                value={form.material}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    material: event.target.value,
                  }))
                }
                disabled={saving}
                autoComplete="off"
              />
            </div>

            <div className="form-field">
              <label htmlFor="lead-budget">Budget</label>
              <input
                id="lead-budget"
                name="budget"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.budget}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    budget: event.target.value,
                  }))
                }
                disabled={saving}
              />
            </div>

            {formError && (
              <p className="alert-message" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="primary-button"
              disabled={saving || extracting}
              aria-busy={saving}
            >
              Save lead
            </button>
          </form>
        </aside>
      </section>
    </main>
  );
}

function PipelinePage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  const [updatingLeadId, setUpdatingLeadId] = useState<string | null>(
    null,
  );

  const [statusError, setStatusError] = useState("");

  useEffect(() => {
    let active = true;

    api
      .listLeads()
      .then((result) => {
        if (active) {
          setLeads(result);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setState("error");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleMarkAsContacted = async (leadId: string) => {
    setStatusError("");
    setUpdatingLeadId(leadId);

    try {
      const updatedLead = await api.markLeadAsContacted(leadId);

      setLeads((current) =>
        current.map((lead) =>
          lead.id === updatedLead.id ? updatedLead : lead,
        ),
      );
    } catch (error) {
      setStatusError(
        getErrorMessage(
          error,
          "Could not update the lead status.",
        ),
      );
    } finally {
      setUpdatingLeadId(null);
    }
  };

  return (
    <main className="page-container">
      <section className="page-heading">
        <div>
          <p className="eyebrow">Revenue view</p>
          <h1>Pipeline</h1>
          <p className="muted">Saved leads will appear here.</p>
        </div>

        <div className="metric-card">
          <strong>{leads.length}</strong>
          <span>leads</span>
        </div>
      </section>

      <section className="panel" aria-labelledby="pipeline-heading">
        <div className="panel-heading">
          <h2 id="pipeline-heading">Leads</h2>
        </div>

        {statusError && (
          <p className="alert-message pipeline-alert" role="alert">
            {statusError}
          </p>
        )}

        {state === "loading" && (
          <StateMessage>Loading pipeline…</StateMessage>
        )}

        {state === "error" && (
          <StateMessage isError>
            Could not load the pipeline.
          </StateMessage>
        )}

        {state === "ready" &&
          (leads.length === 0 ? (
            <p className="state-message">No leads yet.</p>
          ) : (
            <ul className="lead-list">
              {leads.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  updating={updatingLeadId === lead.id}
                  onMarkAsContacted={handleMarkAsContacted}
                />
              ))}
            </ul>
          ))}
      </section>
    </main>
  );
}

function LeadCard({
  lead,
  updating,
  onMarkAsContacted,
}: {
  lead: Lead;
  updating: boolean;
  onMarkAsContacted: (leadId: string) => Promise<void>;
}) {
  return (
    <li className="lead-card">
      <div className="lead-card-copy">
        <h3>{lead.product}</h3>

        <p>
          {lead.quantity} unit{lead.quantity === 1 ? "" : "s"}
          {lead.material ? ` · ${lead.material}` : ""}
        </p>

        <span className="muted">
          {lead.status} ·{" "}
          {lead.budget === null
            ? "Budget unknown"
            : `Budget: ${lead.budget}`}
        </span>
      </div>

      {lead.status === "NEW" && (
        <button
          type="button"
          className="secondary-button"
          onClick={() => void onMarkAsContacted(lead.id)}
          disabled={updating}
          aria-busy={updating}
        >
          Mark as contacted
        </button>
      )}

      {lead.status === "CONTACTED" && (
        <span className="contacted-badge">Contacted</span>
      )}
    </li>
  );
}

export function App() {
  const content =
    path === "/pipeline" ? (
      <PipelinePage />
    ) : path.startsWith("/inbox/") ? (
      <DetailPage
        messageId={decodeURIComponent(
          path.slice("/inbox/".length),
        )}
      />
    ) : (
      <InboxPage />
    );

  return <Layout>{content}</Layout>;
}