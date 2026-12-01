/**
 * Command 11 — ChatGPT-style scroll / viewport stability contracts.
 * Measures code invariants; browser smoke measures live scrollTop separately.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const WIDGET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../widget",
);

function read(rel: string): string {
  return readFileSync(path.join(WIDGET, rel), "utf-8");
}

describe("Command 11 scroll viewport stability", () => {
  it("chat-panel positions question near top and never force-scrolls to bottom on reply", () => {
    const js = read("js/chat-panel.js");
    expect(js).toContain("function positionQuestionNearTop");
    expect(js).toContain("userPinnedScroll");
    expect(js).toMatch(/positionQuestionNearTop\(anchor\)/);
    // After answer, re-assert question position — not scrollHeight jump.
    expect(js).toContain(
      "Keep the question near the top; do not jump to end of long answers.",
    );
    expect(js).not.toMatch(/scrollIntoView\(\s*\{\s*block:\s*["']end["']/);
    expect(js).not.toMatch(/scrollTop\s*=\s*.*scrollHeight/);
  });

  it("concierge workspace uses question-near-top and forbids generation-time bottom scroll", () => {
    const js = read("js/concierge.js");
    expect(js).toContain("function positionQuestionNearTop");
    expect(js).toContain("userPinnedScroll");
    expect(js).toContain(
      "Never jump to the end of a long answer during/after generation.",
    );
    // appendUser / typing / renderAssistant must not force bottom during generation.
    expect(js).toMatch(/function appendUser[\s\S]*positionQuestionNearTop\(row\)/);
    expect(js).toMatch(
      /Preparing a reply[\s\S]*do not scroll to typing indicator[\s\S]*positionQuestionNearTop/,
    );
    expect(js).toMatch(
      /never force-scroll to the end of long answers[\s\S]*positionQuestionNearTop/,
    );
    // scrollIntoView({block:'end'}) must not remain as the default generation path.
    expect(js).not.toMatch(/scrollIntoView\(\s*\{\s*block:\s*["']end["']/);
    // Jump-to-latest remains explicit opt-in only.
    expect(js).toContain("Jump to latest");
    expect(js).toContain("Explicit \"Jump to latest\" only");
  });

  it("viewport keyboard resize must not force scroll to bottom", () => {
    const js = read("js/concierge.js");
    expect(js).toContain("Never force to bottom");
    expect(js).toMatch(
      /visualViewport[\s\S]*userPinnedScroll[\s\S]*positionQuestionNearTop/,
    );
  });

  it("conversation body is the independent scroll container in CSS", () => {
    const chatCss = read("css/chat-panel.css");
    const conciergeCss = read("css/concierge.css");
    expect(chatCss).toMatch(/\.sp-body[\s\S]*overflow-y:\s*auto/);
    expect(conciergeCss).toMatch(/\.ts-body[\s\S]*overflow:\s*auto/);
    expect(chatCss).toContain("overscroll-behavior: contain");
    expect(conciergeCss).toContain("overscroll-behavior: contain");
  });

  it("keeps the full question below header chrome with scroll margin + inset", () => {
    const chatJs = read("js/chat-panel.js");
    const conciergeJs = read("js/concierge.js");
    const chatCss = read("css/chat-panel.css");
    expect(chatJs).toContain("topInset = 20");
    expect(conciergeJs).toContain("topInset = 20");
    expect(chatCss).toContain("scroll-margin-top: 20px");
    expect(chatCss).toContain("scroll-padding-top: 24px");
    expect(chatCss).toMatch(/\.sp-header[\s\S]*position:\s*relative/);
  });
});

