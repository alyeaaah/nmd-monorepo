async function main() {
  const [from, to, ...extra] = process.argv.slice(2);
  const isoUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
  if (extra.length || !from || !to || !isoUtc.test(from) || !isoUtc.test(to)) {
    console.error(
      "Usage: pnpm --filter backend-api metrics:launch <UTC-from> <UTC-to>",
    );
    process.exitCode = 1;
    return;
  }
  // Import configuration under the catch boundary so validation errors cannot
  // dump connection details to an operator's console.
  const { prisma } = await import("../src/config/prisma");
  try {
    const { readPublicationFeedbackMetrics } =
      await import("../src/modules/v1/metrics/launch-metrics");
    console.log(
      JSON.stringify(
        await readPublicationFeedbackMetrics(new Date(from), new Date(to)),
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}
void main().catch(() => {
  console.error(
    "Unable to read launch aggregates; verify the authorized database and UTC window.",
  );
  process.exitCode = 1;
});
