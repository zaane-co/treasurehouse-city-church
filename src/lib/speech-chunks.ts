/**
 * Splits text into pieces short enough for the browser's speech reader. Some browsers stop
 * reading a long piece part-way, so each piece is a sentence or a few, never over `max` characters.
 */
export function speechChunks(text: string, max = 220): string[] {
  const chunks: string[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const clean = para.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const sentences = clean.match(/[^.!?;:]+[.!?;:]+["'”’)]*\s*|[^.!?;:]+$/g) ?? [clean];
    let current = "";
    for (const raw of sentences) {
      const sentence = raw.trim();
      if (!sentence) continue;
      if (sentence.length > max) {
        if (current) chunks.push(current);
        current = "";
        chunks.push(...splitLong(sentence, max));
      } else if (current && current.length + 1 + sentence.length > max) {
        chunks.push(current);
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

/** Cuts one long sentence at spaces. */
function splitLong(sentence: string, max: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const word of sentence.split(" ")) {
    if (current && current.length + 1 + word.length > max) {
      out.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) out.push(current);
  return out;
}
