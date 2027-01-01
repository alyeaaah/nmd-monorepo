import { Router } from "express";
import { contactDeliveryWorkerRouter, contactDeliveryAdminRouter } from "./contact-delivery/contact-delivery.router";
import { adminCatalogSettingsRouter, publicCatalogSettingsRouter } from "./catalog-settings/catalog-settings.router";
import { adminPublicAccountsRouter, publicAccountRouter } from "./public-accounts/public-accounts.router";
import { authRouter } from "./auth/auth.router";
import { mediaRouter } from "./media/media.router";
import { permissionsRouter } from "./permissions/permissions.router";
import { productCategoriesRouter } from "./product-categories/product-categories.router";
import { newsCategoriesRouter } from "./news-categories/news-categories.router";
import { newsRouter } from "./news/news.router";
import { newsTopicsRouter } from "./news-topics/news-topics.router";
import { newsAuthorsRouter } from "./news-authors/news-authors.router";
import { productsRouter } from "./products/products.router";
import { dosageFormsRouter } from "./dosage-forms/dosage-forms.router";
import { publicProductCategoriesRouter } from "./public/product-categories.router";
import { publicProductsRouter } from "./public/products.router";
import { publicNewsCategoriesRouter } from "./public/news-categories.router";
import { publicNewsRouter } from "./public/news.router";
import { publicContactRouter } from "./public/contact.router";
import { openProductsRouter } from "./open/products.router";
import { rolesRouter } from "./roles/roles.router";
import { hardDeleteUsersRouter, usersRouter } from "./users/users.router";

import {
  PUBLIC_CACHE_TAGS,
  revalidatePublicOnWrite,
} from "../../lib/public-site-revalidation";

export const v1Router = Router();

v1Router.use("/auth", authRouter);
v1Router.use("/auth/public-account", publicAccountRouter);
v1Router.use("/admin/public-accounts", adminPublicAccountsRouter);
v1Router.use("/internal/contact-delivery", contactDeliveryWorkerRouter);
v1Router.use("/admin/contact-delivery", contactDeliveryAdminRouter);
v1Router.use("/public/catalog-settings", publicCatalogSettingsRouter);
v1Router.use("/admin/catalog-settings", adminCatalogSettingsRouter);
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
v1Router.use("/admin/news/authors", newsAuthorsRouter);
v1Router.use("/admin/news/topics", newsTopicsRouter);
v1Router.use(
  "/admin/news",
  newsRouter,
);
v1Router.use(
  "/admin/products",
  revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.products),
  productsRouter,
);
v1Router.use("/admin/media", mediaRouter);
v1Router.use("/public/product-categories", publicProductCategoriesRouter);
v1Router.use("/public/products", publicProductsRouter);
v1Router.use("/public/news-categories", publicNewsCategoriesRouter);
v1Router.use("/public/news", publicNewsRouter);
v1Router.use("/public/contact", publicContactRouter);
v1Router.use("/open/products", openProductsRouter);
