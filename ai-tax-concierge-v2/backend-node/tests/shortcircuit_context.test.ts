/**
 * Verify deterministic calculation short-circuits do not wipe conversation
 * context or prevent natural follow-up answers.
 */
import { describe, expect, it } from "vitest";
import { buildTestApp, api } from "./helpers.js";

describe("shortcircuit_context", () => {
  it("keeps facts after tool_compose and answers natural follow-up", async () => {
    const app = buildTestApp();
    const sid = "sc-context-1";

    const t1 = await api(app).post("/api/v1/chat").send({
      session_id: sid,
      message:
        "I am self-employed in England. Profit was £34,000 in 2025-26. Do not recommend packages.",
    });
    expect(t1.status).toBe(200);

    const t2 = await api(app).post("/api/v1/chat").send({
      session_id: sid,
      message:
        "Using standard Personal Allowance and no other adjustments, what is my Income Tax?",
      history: [
        {
          role: "user",
          content:
            "I am self-employed in England. Profit was £34,000 in 2025-26. Do not recommend packages.",
        },
        { role: "assistant", content: t1.body.reply },
      ],
    });
    expect(t2.status).toBe(200);
    expect(t2.body.reply).toMatch(/4,?286/);
    expect(t2.body.trace?.path).toBe("tool_compose");
    expect(t2.body.packages || []).toHaveLength(0);

    const t3 = await api(app).post("/api/v1/chat").send({
      session_id: sid,
      message: "Class 4 NI on that same profit please.",
      history: [
        {
          role: "user",
          content:
            "I am self-employed in England. Profit was £34,000 in 2025-26. Do not recommend packages.",
        },
        { role: "assistant", content: t1.body.reply },
        {
          role: "user",
          content:
            "Using standard Personal Allowance and no other adjustments, what is my Income Tax?",
        },
        { role: "assistant", content: t2.body.reply },
      ],
    });
    expect(t3.status).toBe(200);
    expect(t3.body.reply).toMatch(/1,?285\.80/);
    expect(t3.body.trace?.path).toBe("tool_compose");

    const t4 = await api(app).post("/api/v1/chat").send({
      session_id: sid,
      message: "Do I need Self Assessment for this self-employment?",
      history: [
        {
          role: "user",
          content:
            "I am self-employed in England. Profit was £34,000 in 2025-26. Do not recommend packages.",
        },
        { role: "assistant", content: t1.body.reply },
        {
          role: "user",
          content:
            "Using standard Personal Allowance and no other adjustments, what is my Income Tax?",
        },
        { role: "assistant", content: t2.body.reply },
        { role: "user", content: "Class 4 NI on that same profit please." },
        { role: "assistant", content: t3.body.reply },
      ],
    });
    expect(t4.status).toBe(200);
    // Natural / eligibility path — must not invent a new profit ask if context held.
    expect(t4.body.reply.toLowerCase()).toMatch(
      /self assessment|tax return|register|sole trader|self-employ/,
    );
    expect(t4.body.packages || []).toHaveLength(0);
  });

  it("arithmetic short-circuit does not attach packages", async () => {
    const app = buildTestApp();
    const res = await api(app).post("/api/v1/chat").send({
      session_id: "sc-arith-1",
      message: "£32000 plus £9000 equals?",
    });
    expect(res.status).toBe(200);
    expect(res.body.reply).toMatch(/41,?000/);
    expect(res.body.trace?.path).toBe("tool_compose");
    expect(res.body.packages || []).toHaveLength(0);
  });
});
