import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  dataResponseSchema,
  decideSpaceMemberSchema,
  inviteSpaceMembersResultSchema,
  inviteSpaceMembersSchema,
  removeSpaceMemberSchema,
  spaceCandidateDtoSchema,
  spaceCandidateListResponseSchema,
  spaceCandidateQuerySchema,
  spaceDtoSchema,
  spaceIdSchema,
  spaceInputSchema,
  spaceListQuerySchema,
  spaceListResponseSchema,
  spaceMemberDtoSchema,
  spaceMemberListQuerySchema,
  spaceMemberListResponseSchema,
} from "@repo/shared-schema";

const list = spaceListQuerySchema.shape;
const members = spaceMemberListQuerySchema.shape;
const candidates = spaceCandidateQuerySchema.shape;

const ListSpaces = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/spaces",
  alias: "listSpaces",
  parameters: parametersBuilder()
    .addQuery("q", list.q)
    .addQuery("accessType", list.accessType)
    .addQuery("status", list.status)
    .addQuery("requestedFrom", list.requestedFrom)
    .addQuery("page", list.page)
    .addQuery("pageSize", list.pageSize)
    .build(),
  response: spaceListResponseSchema,
});
const CreateSpace = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/spaces",
  alias: "createSpace",
  parameters: parametersBuilder().addBody(spaceInputSchema).build(),
  response: dataResponseSchema(spaceDtoSchema),
});
const GetSpace = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/spaces/:id",
  alias: "getSpace",
  parameters: parametersBuilder().addPath("id", spaceIdSchema).build(),
  response: dataResponseSchema(spaceDtoSchema),
});
const UpdateSpace = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/spaces/:id",
  alias: "updateSpace",
  parameters: parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addBody(spaceInputSchema)
    .build(),
  response: dataResponseSchema(spaceDtoSchema),
});
const DeleteSpace = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/spaces/:id",
  alias: "deleteSpace",
  parameters: parametersBuilder().addPath("id", spaceIdSchema).build(),
  response: dataResponseSchema(
    z.object({ id: spaceIdSchema, deleted: z.literal(true) }),
  ),
});
const ListSpaceMembers = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/spaces/:id/members",
  alias: "listSpaceMembers",
  parameters: parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addQuery("q", members.q)
    .addQuery("status", members.status)
    .addQuery("page", members.page)
    .addQuery("pageSize", members.pageSize)
    .build(),
  response: spaceMemberListResponseSchema,
});
const GetSpaceMember = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/spaces/:id/members/:membershipId",
  alias: "getSpaceMember",
  parameters: parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addPath("membershipId", spaceIdSchema)
    .build(),
  response: dataResponseSchema(spaceMemberDtoSchema),
});
const ListSpaceCandidates = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/spaces/:id/candidates",
  alias: "listSpaceCandidates",
  parameters: parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addQuery("q", candidates.q)
    .addQuery("page", candidates.page)
    .addQuery("pageSize", candidates.pageSize)
    .build(),
  response: spaceCandidateListResponseSchema,
});
const InviteSpaceMembers = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/spaces/:id/invitations",
  alias: "inviteSpaceMembers",
  parameters: parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addBody(inviteSpaceMembersSchema)
    .build(),
  response: dataResponseSchema(inviteSpaceMembersResultSchema),
});
const DecideSpaceMember = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/spaces/:id/members/:membershipId/decision",
  alias: "decideSpaceMember",
  parameters: parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addPath("membershipId", spaceIdSchema)
    .addBody(decideSpaceMemberSchema)
    .build(),
  response: dataResponseSchema(spaceMemberDtoSchema),
});
const RemoveSpaceMember = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/spaces/:id/members/:membershipId",
  alias: "removeSpaceMember",
  parameters: parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addPath("membershipId", spaceIdSchema)
    .addBody(removeSpaceMemberSchema)
    .build(),
  response: dataResponseSchema(
    z.object({ id: spaceIdSchema, removed: z.literal(true) }),
  ),
});

export const SpacesApiEndpoints = [
  ListSpaces,
  CreateSpace,
  GetSpace,
  UpdateSpace,
  DeleteSpace,
  ListSpaceMembers,
  GetSpaceMember,
  ListSpaceCandidates,
  InviteSpaceMembers,
  DecideSpaceMember,
  RemoveSpaceMember,
] satisfies [
  typeof ListSpaces,
  typeof CreateSpace,
  typeof GetSpace,
  typeof UpdateSpace,
  typeof DeleteSpace,
  typeof ListSpaceMembers,
  typeof GetSpaceMember,
  typeof ListSpaceCandidates,
  typeof InviteSpaceMembers,
  typeof DecideSpaceMember,
  typeof RemoveSpaceMember,
];
