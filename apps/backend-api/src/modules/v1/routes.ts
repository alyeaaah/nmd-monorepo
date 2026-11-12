import { Router } from "express";
import { authRouter } from "./auth/auth.router";
import { mediaRouter } from "./media/media.router";
import { permissionsRouter } from "./permissions/permissions.router";
import { productCategoriesRouter } from "./product-categories/product-categories.router";
import { newsCategoriesRouter } from "./news-categories/news-categories.router";
import { newsRouter } from "./news/news.router";
import { productsRouter } from "./products/products.router";
import { dosageFormsRouter } from "./dosage-forms/dosage-forms.router";
import { publicProductCategoriesRouter } from "./public/product-categories.router";
import { publicProductsRouter } from "./public/products.router";
import { publicNewsCategoriesRouter } from "./public/news-categories.router";
import { publicNewsRouter } from "./public/news.router";
import { publicContactRouter } from "./public/contact.router";
import { publicShareLinksRouter } from "./public/share-links.router";
import { openProductsRouter } from "./open/products.router";
import { rolesRouter } from "./roles/roles.router";
import { hardDeleteUsersRouter, usersRouter } from "./users/users.router";
import { hcpProfileRouter } from "./hcp/profile.router";
import { hcpSpacePostsRouter } from "./hcp/space-posts.router";
import { hcpSpacesRouter } from "./hcp/spaces.router";
import { hcpRequestsRouter } from "./hcp-requests/hcp-requests.router";
import { spacesRouter } from "./spaces/spaces.router";

import { postsRouter } from "./posts/posts.router";
import {
  PUBLIC_CACHE_TAGS,
  revalidatePublicOnWrite,
} from "../../lib/public-site-revalidation";

export const v1Router = Router();

v1Router.use("/auth", authRouter);
v1Router.use("/permissions", permissionsRouter);
v1Router.use("/roles", rolesRouter);
v1Router.use("/users", usersRouter);
v1Router.use("/admin/staff", hardDeleteUsersRouter, usersRouter);
v1Router.use(
  "/admin/product-categories",
  revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.products),
  productCategoriesRouter,
);
// Deleting a form only succeeds when no live product uses it, so the public
// catalog never shows a stale one; no revalidation needed.
v1Router.use("/admin/dosage-forms", dosageFormsRouter);
v1Router.use(
  "/admin/news/categories",
  revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.news),
  newsCategoriesRouter,
);
v1Router.use(
  "/admin/news",
  revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.news),
  newsRouter,
);
v1Router.use(
  "/admin/products",
  revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.products),
  productsRouter,
);
v1Router.use("/admin/hcp-requests", hcpRequestsRouter);
v1Router.use(
  "/admin/spaces",
  revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.spaces),
  spacesRouter,
);
v1Router.use(
  "/admin/posts",
  revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.spaces),
  postsRouter,
);
v1Router.use("/admin/media", mediaRouter);
v1Router.use("/hcp/profile", hcpProfileRouter);
v1Router.use("/hcp/spaces", hcpSpacesRouter, hcpSpacePostsRouter);
v1Router.use("/public/product-categories", publicProductCategoriesRouter);
v1Router.use("/public/products", publicProductsRouter);
v1Router.use("/public/news-categories", publicNewsCategoriesRouter);
v1Router.use("/public/news", publicNewsRouter);
v1Router.use("/public/contact", publicContactRouter);
v1Router.use("/public/share-links", publicShareLinksRouter);
v1Router.use("/open/products", openProductsRouter);
