import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "staff-invitation-email-test-secret";
process.env.CLOUDINARY_URL ??= "cloudinary://test:test@test";

const input = {
  to: "ratnasinta@gmail.com",
  name: "Peter Parker",
  roleLabel: "Admin",
  setupUrl: "https://nmdc.example/auth/accept-invitation?token=abc123",
  expiresAt: new Date("2026-11-10T12:00:00Z"),
};

test("staff invitation email follows the design copy", async () => {
  const { staffInvitationEmailContent } = await import(
    "../src/modules/v1/notifications/email.service"
  );
  const email = staffInvitationEmailContent(input);

  assert.equal(email.subject, "You have been added as an Admin at NMDC Feed CMS");
  for (const copy of [
    "NMDC Feed",
    "You Have Been Added As An Admin At NMDC Feed CMS",
    "Hi Peter Parker,",
    "Congratulations, you have registered as an Admin",
    "Following are the details of your account information:",
    "Email: ratnasinta@gmail.com",
    "Set Up Password",
    "If the button does not work, you can copy link below to your browser.",
    "Thank You,<br>NMDC Feed",
  ]) {
    assert.ok(email.html.includes(copy), `html missing: ${copy}`);
  }
  // Button and fallback link both carry the set-password URL.
  const href = 'href="https://nmdc.example/auth/accept-invitation?token=abc123"';
  assert.equal(email.html.split(href).length - 1, 2);
  assert.match(email.text, /Set up your password: https:\/\/nmdc\.example/);
  assert.match(email.text, /expires on/);
});

test("role article, title case and escaping", async () => {
  const { staffInvitationEmailContent } = await import(
    "../src/modules/v1/notifications/email.service"
  );
  const editor = staffInvitationEmailContent({
    ...input,
    name: "<b>Eve</b>",
    roleLabel: "content editor & reviewer",
  });
  assert.ok(editor.html.includes("You Have Been Added As A Content Editor &amp; Reviewer At NMDC Feed CMS"));
  assert.ok(editor.html.includes("registered as a content editor &amp; reviewer"));
  assert.ok(editor.html.includes("Hi &lt;b&gt;Eve&lt;/b&gt;,"));
  assert.ok(!editor.html.includes("<b>Eve</b>"));

  const noRole = staffInvitationEmailContent({ ...input, roleLabel: " " });
  assert.ok(noRole.html.includes("You Have Been Added As A Staff Member At NMDC Feed CMS"));
});
