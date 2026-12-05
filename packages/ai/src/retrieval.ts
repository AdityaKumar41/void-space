/** Unicode-aware lexical retrieval. IDs and passage text are never rewritten. */
export const lexicalTerms = (value: string): string[] =>
  value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];
export function rankPassages<T extends { text: string }>(
  query: string,
  passages: readonly T[],
  limit = 8,
): T[] {
  const terms = [...new Set(lexicalTerms(query))],
    docs = passages.map((p) => lexicalTerms(p.text));
  const average = docs.reduce((n, d) => n + d.length, 0) / Math.max(1, docs.length) || 1;
  const frequencies = new Map(
    terms.map((term) => [term, docs.filter((d) => d.includes(term)).length]),
  );
  return passages
    .map((passage, index) => {
      const doc = docs[index]!,
        counts = new Map<string, number>();
      for (const word of doc) counts.set(word, (counts.get(word) ?? 0) + 1);
      const score = terms.reduce((sum, term) => {
        const tf = counts.get(term) ?? 0,
          df = frequencies.get(term) ?? 0;
        return (
          sum +
          (Math.log(1 + (docs.length - df + 0.5) / (df + 0.5)) * tf * 2.2) /
            (tf + 1.2 * (0.25 + (0.75 * doc.length) / average))
        );
      }, 0);
      return { passage, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((p) => p.passage);
}
