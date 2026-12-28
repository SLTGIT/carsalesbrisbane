/**
 * Next runs this once when the server starts, before the first request.
 * Only on the Node server: the import below needs Node's http module.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { keepUnsafeAnswersOutOfCaches } = await import(
      "@/lib/shared-cache-guard"
    );
    keepUnsafeAnswersOutOfCaches();
  }
}
