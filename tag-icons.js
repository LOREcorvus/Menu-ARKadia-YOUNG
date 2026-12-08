const styles = [
  [/^vegan[oaie]\b/i, '🌱', 'green'],
  [/^vegetarian[oaie]\b/i, '🥬', 'green'],
  [/^senza\s+glutine\b/i, '🌾', 'amber'],
  [/^senza\s+lattosio\b/i, '🥛', 'blue'],
  [/^pesce\b/i, '🐟', 'blue'],
  [/^carne\b/i, '🥩', 'rose'],
  [/^piccante\b/i, '🌶️', 'warm'],
  [/^classico\b/i, '🍅', 'warm'],
  [/^legger[oaie]\b/i, '🍃', 'green'],
];

export function tagAppearance(label) {
  const text = label.trim();
  const leadingEmoji = /^\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*\s*/u;
  const meaning = text.replace(leadingEmoji, '');
  const match = styles.find(([pattern]) => pattern.test(meaning));
  return { icon: leadingEmoji.test(text) ? '' : (match?.[1] ?? '🏷️'), tone: match?.[2] ?? 'violet' };
}

export function iconForTag(label) {
  return tagAppearance(label).icon;
}
