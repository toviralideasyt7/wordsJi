// Regenerate static/common-words.txt: frequency-ranked common words used to
// rank Boggle results (B-JUNK) and word-ladder intermediates (WL-JUNK).
// Source: a "word count" frequency list (top-50k English, e.g. hermitdave
// FrequencyWords en_50k) intersected with static/dictionary.txt so every
// listed word is in the solver dictionary. File order = frequency rank.
// Usage: node scripts/generate-common-words.mjs <freq-list.txt>
import { readFileSync, writeFileSync } from 'node:fs';

const freqPath = process.argv[2];
if (!freqPath) {
	console.error('usage: node scripts/generate-common-words.mjs <freq-list.txt>');
	process.exit(1);
}
const dictionary = new Set(
	readFileSync('static/dictionary.txt', 'utf8')
		.split('\n')
		.map((w) => w.trim().toUpperCase())
		.filter(Boolean)
);
const seen = new Set();
const common = [];
for (const line of readFileSync(freqPath, 'utf8').split('\n')) {
	const word = line.trim().split(/\s+/)[0]?.toUpperCase();
	if (!word || seen.has(word)) continue;
	seen.add(word);
	if (word.length >= 3 && word.length <= 15 && dictionary.has(word)) common.push(word);
}
writeFileSync('static/common-words.txt', common.join('\n') + '\n');
console.log(`wrote ${common.length} common words`);
