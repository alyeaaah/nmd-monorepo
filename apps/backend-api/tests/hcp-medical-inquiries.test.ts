import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hcpMedicalInquiryListQuerySchema,
  replyHcpMedicalInquiryRequestSchema,
} from "@repo/shared-schema";
import type { AuthContext } from "../src/middlewares/require-auth";
import {
  HcpMedicalInquiryError,
  hcpMedicalInquiryService,
  toHcpMedicalInquiryDto,
} from "../src/modules/v1/hcp/medical-inquiries.service";
import type { SafetyMedicalDetailModel } from "../src/modules/v1/safety/safety.service";
import { medicalReplyAttachmentService } from "../src/modules/v1/hcp/medical-reply-attachments";
import { safetyAttachmentService } from "../src/modules/v1/public/safety-attachments.service";

const unverified = {
  id: "u1",
  name: "Dr. Test",
  email: "dr@example.test",
  emailVerifiedAt: null,
} as unknown as AuthContext["user"];
const verified = { ...unverified, emailVerifiedAt: new Date() } as AuthContext["user"];

function report(status: SafetyMedicalDetailModel["status"]): SafetyMedicalDetailModel {
  const at = new Date("2025-11-15T08:00:00Z");
  return {
    id: 2n,
    status,
    reporterType: "Healthcare professional",
    fullName: "Dr. Test",
    email: "dr@example.test",
    phone: null,
    productName: "Dexamethasone",
    question: "Dosing?",
    consent: true,
    createdAt: at,
    updatedAt: at,
    closeNote: "internal: duplicate ticket",
    closedAt: status === "closed" ? at : null,
    closedById: null,
    closedByName: "Admin",
    conversations: [
      {
        id: 1n,
        medicalReportId: 2n,
        senderType: "admin",
        senderName: "Esther Howard",
        senderEmail: "esther@staff.test",
        message: "Answer",
        attachmentUrls: [],
        actorId: null,
        createdAt: at,
        attachments: [],
      },
    ],
  } as SafetyMedicalDetailModel;
}

async function expectStatus(run: () => Promise<unknown>, status: number) {
  await assert.rejects(run, (error: unknown) => error instanceof HcpMedicalInquiryError && error.status === status);
}

test("an unverified email sees no requests", async () => {
  const query = hcpMedicalInquiryListQuerySchema.parse({});
  assert.deepEqual(await hcpMedicalInquiryService.findPage(unverified, query), { data: [], total: 0 });
  assert.equal(await hcpMedicalInquiryService.findOwned(unverified, "2"), null);
});

test("replies are only accepted right after a representative answered", async () => {
  const message = { message: "Thanks" };
  await expectStatus(() => hcpMedicalInquiryService.reply(verified, report("closed"), message), 409);
  await expectStatus(() => hcpMedicalInquiryService.reply(verified, report("new"), message), 409);
  await expectStatus(() => hcpMedicalInquiryService.reply(verified, report("awaiting_response"), message), 409);
});

test("the HCP view hides staff emails and the internal close note", () => {
  const dto = toHcpMedicalInquiryDto(report("closed"));
  assert.equal(dto.closure, null);
  assert.equal(dto.conversations[0]?.senderEmail, null);
  assert.equal(dto.status, "closed");
});

test("list query and reply limits", () => {
  assert.equal(hcpMedicalInquiryListQuerySchema.safeParse({ pageSize: "101" }).success, false);
  assert.equal(hcpMedicalInquiryListQuerySchema.safeParse({ q: "a".repeat(129) }).success, false);
  assert.equal(replyHcpMedicalInquiryRequestSchema.safeParse({ message: "   " }).success, false);
  assert.equal(replyHcpMedicalInquiryRequestSchema.safeParse({ message: "a".repeat(5001) }).success, false);
});

test("upload tokens only work in the scope that issued them", () => {
  const reply = medicalReplyAttachmentService.createUpload({ fileName: "lab.pdf" });
  const report = safetyAttachmentService.createUpload({ fileName: "lab.pdf" });
  assert.ok(reply.fields.public_id?.includes("/medical-replies/"));
  assert.equal(reply.fields.type, "authenticated");
  assert.ok(medicalReplyAttachmentService.verifyUploadToken(reply.uploadToken));
  assert.equal(medicalReplyAttachmentService.verifyUploadToken(report.uploadToken), null);
  assert.equal(safetyAttachmentService.verifyUploadToken(reply.uploadToken), null);
});

test("reply schema allows at most 3 attachments", () => {
  assert.equal(
    replyHcpMedicalInquiryRequestSchema.safeParse({ message: "x", attachmentTokens: ["a", "b", "c", "d"] }).success,
    false,
  );
  assert.deepEqual(replyHcpMedicalInquiryRequestSchema.parse({ message: "x" }).attachmentTokens, []);
});
