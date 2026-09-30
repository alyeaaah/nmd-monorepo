import "dotenv/config";
import { defineConfig } from "prisma/config";

const command = process.argv.slice(2).join(" ");
const requiresDirectUrl =
  command.includes("db pull") || command.includes("migrate");

if (requiresDirectUrl && !process.env.DIRECT_URL) {
  throw new Error(
    "DIRECT_URL is required for Prisma introspection and migration commands.",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url:
      process.env.DIRECT_URL ??
      "postgresql://localhost:5432/postgres",
  },
});
