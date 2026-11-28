export async function handleSSEStream(
  res: Response,
  onToken: (token: string) => void,
  onDone?: (usage?: { prompt_tokens: number; completion_tokens: number }) => void
): Promise<void> {
  const body = res.body;
  if (!body) throw new Error("No response body");

  const decoder = new TextDecoder();
  let buffer = "";
  let usage: { prompt_tokens: number; completion_tokens: number } | undefined;

  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(":")) continue;

      if (trimmed.startsWith("data:")) {
        // SSE permits data fields with or without one space after the colon.
        const data = trimmed.slice(5).replace(/^ /, "");
        if (data === "[DONE]") {
          onDone?.(usage);
          return;
        }

        try {
          const json = JSON.parse(data);
          const delta = json.choices?.[0]?.delta;
          if (delta?.content) {
            onToken(delta.content);
          }
          if (json.usage) {
            usage = json.usage;
          }
        } catch {
          // skip malformed JSON chunks
        }
      }
    }
  }

  onDone?.(usage);
}
