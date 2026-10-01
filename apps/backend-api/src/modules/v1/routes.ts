import { Router } from "express";
import { authRouter } from "./auth/auth.router";
import { mediaRouter } from "./media/media.router";
import { permissionsRouter } from "./permissions/permissions.router";
import { productCategoriesRouter } from "./product-categories/product-categories.router";
import { productsRouter } from "./products/products.router";
import { publicProductCategoriesRouter } from "./public/product-categories.router";
import { publicProductsRouter } from "./public/products.router";
import { rolesRouter } from "./roles/roles.router";
import { usersRouter } from "./users/users.router";

export const v1Router = Router();

v1Router.use("/auth", authRouter);
v1Router.use("/permissions", permissionsRouter);
v1Router.use("/roles", rolesRouter);
v1Router.use("/users", usersRouter);
v1Router.use("/admin/staff", usersRouter);
v1Router.use("/admin/product-categories", productCategoriesRouter);
v1Router.use("/admin/products", productsRouter);
v1Router.use("/admin/media", mediaRouter);
v1Router.use("/public/product-categories", publicProductCategoriesRouter);
v1Router.use("/public/products", publicProductsRouter);
