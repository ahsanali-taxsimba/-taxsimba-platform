import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const WIDGET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../widget",
);

function read(name: string): string {
  return readFileSync(path.join(WIDGET, name), "utf-8");
}

const MARKERS: [string, string][] = [
  // Unified experience — index redirects to chat.html
  ["index.html", "/widget/chat.html"],
  ["index.html", "Ask SIMBA"],
  ["chat.html", 'aria-label="Ask SIMBA'],
  ["chat.html", "aria-live"],
  ["chat.html", "Delete conversation"],
  ["chat.html", "taxsimba-logo.svg"],
  ["chat.html", "WhatsApp"],
  ["chat.html", "Enquiry"],
  ["chat.html", "Book Advice"],
  ["chat.html", "Self Assessment"],
  ["chat.html", "Making Tax Digital"],
  ["chat.html", "Your Digital Tax Assistant"],
  ["css/concierge.css", "focus-visible"],
  ["css/concierge.css", "#006b3c"],
  ["css/concierge.css", "#078a4b"],
  ["css/concierge.css", "#004d2c"],
  ["embed.js", "focus-visible"],
  ["embed.js", "Ask SIMBA"],
  ["embed.js", "Digital Tax Assistant"],
  ["embed.js", "Need help with your tax?"],
  ["embed.js", "simba_welcome_dismissed_v1"],
  ["embed.js", "Escape"],
  ["embed.js", "/widget/chat.html"],
  ["embed.js", "WhatsApp"],
  ["embed.js", "Enquiry"],
  ["embed.js", "Book Advice"],
  ["css/chat-panel.css", "#006b3c"],
  ["css/chat-panel.css", "focus-visible"],
  ["css/chat-panel.css", "safe-area-inset-bottom"],
  ["js/chat-panel.js", "/api/v1/chat"],
  ["js/chat-panel.js", "positionQuestionNearTop"],
  ["chat.html", "sp-service-cards"],
  ["preview.html", "£119"],
  ["preview.html", "Ask SIMBA"],
  ["assets/taxsimba-logo.svg", "<svg"],
];

describe("widget accessibility + Emerald Signature", () => {
  it.each(MARKERS)("%s contains %s", (file, needle) => {
    expect(read(file).toLowerCase()).toContain(needle.toLowerCase());
  });

  it("emerald_signature_tokens", () => {
    const css = read("css/concierge.css").toLowerCase();
    expect(css).toContain("--ts-primary: #006b3c");
    expect(css).toContain("--ts-primary-action: #078a4b");
    expect(css).toContain("--ts-emerald-deep: #004d2c");
    expect(css).not.toContain("#c6a75e");
    expect(css).not.toContain("--simba-emerald");
    expect(css).not.toContain("@keyframes");
  });

  it("no_mascot_in_primary_ui", () => {
    const html = read("chat.html").toLowerCase();
    const embed = read("embed.js").toLowerCase();
    expect(html).not.toContain("simba-emblem.svg");
    expect(embed).not.toContain("simba-emblem.svg");
    expect(read("css/concierge.css").toLowerCase()).not.toContain("lion");
  });

  it("unified_chat_has_no_full_workspace_link", () => {
    const chat = read("chat.html").toLowerCase();
    const panel = read("js/chat-panel.js").toLowerCase();
    expect(chat).not.toContain("open full workspace");
    expect(panel).not.toContain("openworkspace");
  });
});
