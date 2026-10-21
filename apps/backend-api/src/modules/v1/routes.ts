import { Router } from "express";
import { authRouter } from "./auth/auth.router";
import { mediaRouter } from "./media/media.router";
import { permissionsRouter } from "./permissions/permissions.router";
import { productCategoriesRouter } from "./product-categories/product-categories.router";
import { newsCategoriesRouter } from "./news-categories/news-categories.router";
import { newsRouter } from "./news/news.router";
import { journalsRouter } from "./journals/journals.router";
import { journalCategoriesRouter } from "./journal-categories/journal-categories.router";
import { productsRouter } from "./products/products.router";
import { premiumContentsRouter } from "./premium-contents/premium-contents.router";
import {
  safetyMedicalRouter,
  safetyReportsRouter,
} from "./safety/safety.router";
import { publicProductCategoriesRouter } from "./public/product-categories.router";
import { publicProductsRouter } from "./public/products.router";
import { publicNewsCategoriesRouter } from "./public/news-categories.router";
import { publicNewsRouter } from "./public/news.router";
import { publicSafetyRouter } from "./public/safety.router";
import { publicContactRouter } from "./public/contact.router";
import { openProductsRouter } from "./open/products.router";
import { rolesRouter } from "./roles/roles.router";
import { hardDeleteUsersRouter, usersRouter } from "./users/users.router";
import { hcpJournalsRouter } from "./hcp/journals.router";
import { hcpPremiumContentsRouter } from "./hcp/premium-contents.router";
import { hcpProfileRouter } from "./hcp/profile.router";
import { hcpSpacePostsRouter } from "./hcp/space-posts.router";
import { hcpSpacesRouter } from "./hcp/spaces.router";
import { hcpRequestsRouter } from "./hcp-requests/hcp-requests.router";
import { spacesRouter } from "./spaces/spaces.router";
import { bookmarksRouter } from "./bookmarks/bookmarks.router";

import { postsRouter } from "./posts/posts.router";

export const v1Router = Router();

v1Router.use("/auth", authRouter);
v1Router.use("/permissions", permissionsRouter);
v1Router.use("/roles", rolesRouter);
v1Router.use("/users", usersRouter);
v1Router.use("/bookmarks", bookmarksRouter);
v1Router.use("/admin/staff", hardDeleteUsersRouter, usersRouter);
v1Router.use("/admin/product-categories", productCategoriesRouter);
v1Router.use("/admin/news/categories", newsCategoriesRouter);
v1Router.use("/admin/news", newsRouter);
v1Router.use("/admin/journals/categories", journalCategoriesRouter);
v1Router.use("/admin/journals", journalsRouter);
v1Router.use("/admin/products", productsRouter);
v1Router.use("/admin/premium-contents", premiumContentsRouter);
v1Router.use("/admin/hcp-requests", hcpRequestsRouter);
v1Router.use("/admin/spaces", spacesRouter);
v1Router.use("/admin/posts", postsRouter);
v1Router.use("/admin/safety/reports", safetyReportsRouter);
v1Router.use("/admin/safety/medical-information", safetyMedicalRouter);
v1Router.use("/admin/media", mediaRouter);
v1Router.use("/hcp/journals", hcpJournalsRouter);
v1Router.use("/hcp/premium-contents", hcpPremiumContentsRouter);
v1Router.use("/hcp/profile", hcpProfileRouter);
v1Router.use("/hcp/spaces", hcpSpacesRouter, hcpSpacePostsRouter);
v1Router.use("/public/product-categories", publicProductCategoriesRouter);
v1Router.use("/public/products", publicProductsRouter);
v1Router.use("/public/news-categories", publicNewsCategoriesRouter);
v1Router.use("/public/news", publicNewsRouter);
v1Router.use("/public/safety", publicSafetyRouter);
v1Router.use("/public/contact", publicContactRouter);
v1Router.use("/open/products", openProductsRouter);
