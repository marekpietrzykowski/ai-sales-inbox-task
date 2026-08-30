import request from "supertest";
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { app } from "../server/app.js";
import { prisma } from "../server/db.js";

describe("InboxIQ API", () => {
  beforeEach(async () => {
    await prisma.lead.deleteMany();
  });

  it("returns exactly the four seed messages as raw Message objects", async () => {
    const response = await request(app).get("/api/messages");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(4);

    expect(
      response.body.map((message: { id: string }) => message.id),
    ).toEqual([
      "message-perfect",
      "message-partial",
      "message-failure",
      "message-empty",
    ]);

    expect(response.body[0]).toEqual(
      expect.objectContaining({
        company: "Acme",
        createdAt: expect.any(String),
      }),
    );

    expect(response.body[0]).not.toHaveProperty("tags");
  });

  it("returns a raw message detail and no list alias", async () => {
    const detail = await request(app).get(
      "/api/messages/message-perfect",
    );

    const alias = await request(app).get("/api/messages/list");

    expect(detail.status).toBe(200);
    expect(detail.body.id).toBe("message-perfect");
    expect(detail.body).not.toHaveProperty("message");

    expect(alias.status).toBe(404);
  });

  it("starts with no leads", async () => {
    const leads = await request(app).get("/api/leads");

    expect(leads.status).toBe(200);
    expect(leads.body).toEqual([]);
    expect(await prisma.lead.count()).toBe(0);
  });

  it("returns a stable error for malformed API JSON", async () => {
    const response = await request(app)
      .post("/api/ai/extract")
      .set("content-type", "application/json")
      .send('{"messageId":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: "invalid_json",
    });
  });

  it("accepts only the strict messageId extraction request", async () => {
    const alias = await request(app)
      .post("/api/ai/extract")
      .send({
        id: "message-perfect",
      });

    const perfect = await request(app)
      .post("/api/ai/extract")
      .send({
        messageId: "message-perfect",
      });

    expect(alias.status).toBe(400);

    expect(perfect.status).toBe(200);
    expect(perfect.body).toEqual({
      product: "Desk",
      quantity: 30,
      material: "Oak",
      budget: 50000,
    });
  });

  it("returns deterministic partial, failure, and empty extraction states", async () => {
    const partial = await request(app)
      .post("/api/ai/extract")
      .send({
        messageId: "message-partial",
      });

    const failure = await request(app)
      .post("/api/ai/extract")
      .send({
        messageId: "message-failure",
      });

    const empty = await request(app)
      .post("/api/ai/extract")
      .send({
        messageId: "message-empty",
      });

    expect(partial.status).toBe(200);
    expect(partial.body).toEqual({
      product: "Ergonomic Chair",
      quantity: null,
      material: "Black",
      budget: 12000,
    });

    expect(failure.status).toBe(500);

    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({});
  });

  it("creates a lead with backend-owned NEW status", async () => {
    const response = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 30,
        material: "Oak",
        budget: 50000,
      });

    expect(response.status).toBe(201);

    expect(response.body).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 30,
        material: "Oak",
        budget: 50000,
        status: "NEW",
        createdAt: expect.any(String),
      }),
    );

    const storedLead = await prisma.lead.findUnique({
      where: {
        id: response.body.id,
      },
    });

    expect(storedLead?.status).toBe("NEW");
  });

  it("normalizes optional empty material and accepts a null budget", async () => {
    const response = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 5,
        material: "   ",
        budget: null,
      });

    expect(response.status).toBe(201);
    expect(response.body.material).toBeNull();
    expect(response.body.budget).toBeNull();
  });

  it("rejects an empty product without creating a lead", async () => {
    const response = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "   ",
        quantity: 30,
        material: "Oak",
        budget: 50000,
      });

    expect(response.status).toBe(400);
    expect(await prisma.lead.count()).toBe(0);
  });

  it("rejects invalid quantities without creating a lead", async () => {
    const zero = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 0,
      });

    const negative = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: -2,
      });

    const decimal = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 1.5,
      });

    expect(zero.status).toBe(400);
    expect(negative.status).toBe(400);
    expect(decimal.status).toBe(400);

    expect(await prisma.lead.count()).toBe(0);
  });

  it("rejects invalid budgets without creating a lead", async () => {
    const response = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 1,
        budget: -1,
      });

    expect(response.status).toBe(400);
    expect(await prisma.lead.count()).toBe(0);
  });

  it("requires sourceMessageId to reference an existing message", async () => {
    const response = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "does-not-exist",
        product: "Desk",
        quantity: 1,
      });

    expect(response.status).toBe(404);
    expect(await prisma.lead.count()).toBe(0);
  });

  it("does not allow the client to choose the initial lead status", async () => {
    const response = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 1,
        status: "CONTACTED",
      });

    expect(response.status).toBe(400);
    expect(await prisma.lead.count()).toBe(0);
  });

  it("allows multiple leads to reference the same message", async () => {
    const first = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 10,
      });

    const second = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 20,
      });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    expect(await prisma.lead.count()).toBe(2);
  });

  it("changes a lead from NEW to CONTACTED and persists the result", async () => {
    const created = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 30,
      });

    const updated = await request(app)
      .patch(`/api/leads/${created.body.id}/status`)
      .send({
        status: "CONTACTED",
      });

    expect(updated.status).toBe(200);
    expect(updated.body.status).toBe("CONTACTED");

    const storedLead = await prisma.lead.findUnique({
      where: {
        id: created.body.id,
      },
    });

    expect(storedLead?.status).toBe("CONTACTED");
  });

  it("rejects a second CONTACTED transition without changing the lead", async () => {
    const created = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 30,
      });

    const firstUpdate = await request(app)
      .patch(`/api/leads/${created.body.id}/status`)
      .send({
        status: "CONTACTED",
      });

    const secondUpdate = await request(app)
      .patch(`/api/leads/${created.body.id}/status`)
      .send({
        status: "CONTACTED",
      });

    expect(firstUpdate.status).toBe(200);
    expect(secondUpdate.status).toBe(409);

    const storedLead = await prisma.lead.findUnique({
      where: {
        id: created.body.id,
      },
    });

    expect(storedLead?.status).toBe("CONTACTED");
  });

  it("rejects invalid status update payloads", async () => {
    const created = await request(app)
      .post("/api/leads")
      .send({
        sourceMessageId: "message-perfect",
        product: "Desk",
        quantity: 30,
      });

    const wrongStatus = await request(app)
      .patch(`/api/leads/${created.body.id}/status`)
      .send({
        status: "NEW",
      });

    const extraProperty = await request(app)
      .patch(`/api/leads/${created.body.id}/status`)
      .send({
        status: "CONTACTED",
        extra: true,
      });

    expect(wrongStatus.status).toBe(400);
    expect(extraProperty.status).toBe(400);

    const storedLead = await prisma.lead.findUnique({
      where: {
        id: created.body.id,
      },
    });

    expect(storedLead?.status).toBe("NEW");
  });

  it("returns a 4xx error when updating an unknown lead", async () => {
    const response = await request(app)
      .patch("/api/leads/unknown-lead/status")
      .send({
        status: "CONTACTED",
      });

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});