const MAX_LEN = 200;

function messageOf(value: unknown): string {
  if (value instanceof Error) return value.message.slice(0, MAX_LEN);
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "message" in value &&
    typeof value.message === "string"
  ) {
    return value.message.slice(0, MAX_LEN);
  }
  return "unknown";
}

/** Log uncaught window errors and rejected promises with the message only (never the value or stack). */
export function logUncaught(target: Window = window): () => void {
  const onError = (event: ErrorEvent) => {
    console.error("Pluto: unexpected error:", messageOf(event.error));
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    console.error("Pluto: unexpected error:", messageOf(event.reason));
  };
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };
}
