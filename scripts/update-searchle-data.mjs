import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markUpdateFailure, markUpdateSuccess } from './lib/update-status.mjs';

// Searchle dataset refresh (loop-3). The bundled prompt pool is a stale
// snapshot and the solver kept lagging the live game by a day
// (2027-01-01 hair/vinegar, 2027-01-02 can owls/swim were added by
// hand after replay failures). The daily-games repo records the
// verified answer the real game served each day; this script checks
// the last 14 days against the solver dataset on every data update.
//
// The record carries the answer, not always the prompt text. When the
// evidence names the prompt (quoted "..." form) the verified pair is
// appended to allsearches.json automatically. When only the answer is
// known and it is not in the dataset, the script logs it loudly
// instead of inventing a prompt — that day needs a human-verified
// prompt added, and the solver page meanwhile shows the honest
// promptMissing state rather than yesterday's prompt.
//
// Fail-soft by contract: network/record problems never fail a build.

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const dataPath = path.resolve(__dirname, '../src/lib/searchle/allsearches.json');
const DAYS_TO_CHECK = 14;

function dateKey(date) {
	return date.toISOString().slice(0, 10);
}

function promptFromEvidence(evidence) {
	if (typeof evidence !== 'string') return null;
	// Quoted prompt forms: "can owls..." / prompt: can owls / 'can owls'
	const quoted = evidence.match(/"([^"]{3,80}?)(?:\.\.\.|…)?"/);
	if (quoted) return quoted[1].trim().replace(/\.\.\.$/, '').trim();
	const labelled = evidence.match(/prompt[:=]\s*([a-z][a-z' ]{2,80}?)(?:\.\.\.|;|,|$)/i);
	if (labelled) return labelled[1].trim();
	return null;
}

async function main() {
	const entries = JSON.parse(await readFile(dataPath, 'utf8'));
	const known = new Set(
		entries.map((e) => `${String(e.text).toLowerCase()}|${String(e.answer).toLowerCase()}`)
	);
	const knownAnswers = new Set(entries.map((e) => String(e.answer).toLowerCase()));
	let added = 0;
	const missingPrompt = [];

	for (let offset = 0; offset < DAYS_TO_CHECK; offset++) {
		const date = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
		const key = dateKey(date);
		let record = null;
		try {
			const response = await fetch(
				`https://raw.githubusercontent.com/satwiksamanta77/daily-games/main/database/${key}/searchle/result.json`,
				{ headers: { 'User-Agent': 'wordauditor-site-build' } }
			);
			if (response.ok) record = await response.json();
		} catch {
			// fail-soft: no record for this date
		}
		if (!record || record.solved !== true || typeof record.answer !== 'string' || !record.answer) {
			continue;
		}
		const answer = record.answer.trim().toLowerCase();
		const prompt = promptFromEvidence(record.evidence);
		if (prompt) {
			const pairKey = `${prompt.toLowerCase()}|${answer}`;
			if (!known.has(pairKey)) {
				entries.push({ text: prompt.toLowerCase(), answer, luckyGuess: '', guesses: [] });
				known.add(pairKey);
				knownAnswers.add(answer);
				added++;
				console.log(`[searchle] added verified prompt ${key}: "${prompt}..." -> ${answer}`);
			}
		} else if (!knownAnswers.has(answer)) {
			missingPrompt.push(`${key}: answer "${answer}" not in solver dataset, prompt unknown`);
		}
	}

	if (added > 0) {
		await writeFile(dataPath, `${JSON.stringify(entries, null, 2)}\n`);
	}
	for (const line of missingPrompt) {
		console.warn(`[searchle] NEEDS PROMPT: ${line} — add the verified prompt to allsearches.json`);
	}
	await markUpdateSuccess(projectRoot, 'searchle', {
		added,
		missingPrompt: missingPrompt.length,
		checkedDays: DAYS_TO_CHECK
	});
	console.log(
		`[searchle] checked ${DAYS_TO_CHECK} days, added ${added} prompt(s), ${missingPrompt.length} answer(s) awaiting a verified prompt`
	);
}

main().catch(async (error) => {
	// Fail-soft: a refresh problem must not fail the deploy pipeline.
	console.warn(`[searchle] refresh skipped: ${error instanceof Error ? error.message : error}`);
	try {
		await markUpdateFailure(projectRoot, 'searchle', String(error));
	} catch {
		// status file is best-effort too
	}
});
