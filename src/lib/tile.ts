// backbencher-style icon tiles: every game's solid colour becomes a soft
// two-stop diagonal gradient (their tiles are gradients, not flat fills).
const GRADIENTS: Record<string, string> = {
	teal: 'bg-gradient-to-br from-teal-400 to-teal-600',
	rose: 'bg-gradient-to-br from-rose-400 to-rose-600',
	indigo: 'bg-gradient-to-br from-indigo-400 to-indigo-600',
	fuchsia: 'bg-gradient-to-br from-fuchsia-400 to-fuchsia-600',
	orange: 'bg-gradient-to-br from-orange-400 to-orange-600',
	amber: 'bg-gradient-to-br from-amber-400 to-amber-600',
	emerald: 'bg-gradient-to-br from-emerald-400 to-emerald-600',
	green: 'bg-gradient-to-br from-green-400 to-green-600',
	sky: 'bg-gradient-to-br from-sky-400 to-sky-600',
	blue: 'bg-gradient-to-br from-blue-400 to-blue-600',
	violet: 'bg-gradient-to-br from-violet-400 to-violet-600',
	purple: 'bg-gradient-to-br from-purple-400 to-purple-600',
	red: 'bg-gradient-to-br from-red-400 to-red-600',
	cyan: 'bg-gradient-to-br from-cyan-400 to-cyan-600',
	lime: 'bg-gradient-to-br from-lime-400 to-lime-600',
	pink: 'bg-gradient-to-br from-pink-400 to-pink-600',
	yellow: 'bg-gradient-to-br from-yellow-400 to-yellow-600',
	slate: 'bg-gradient-to-br from-slate-400 to-slate-600',
	zinc: 'bg-gradient-to-br from-zinc-400 to-zinc-600',
	stone: 'bg-gradient-to-br from-stone-400 to-stone-600'
};

export function tileGradient(color: string): string {
	if (!color) return GRADIENTS.slate;
	if (color.includes('from-')) return `bg-gradient-to-br ${color}`;
	const m = color.match(/bg-([a-z]+)-\d+/);
	if (m && GRADIENTS[m[1]]) return GRADIENTS[m[1]];
	if (color.includes('bg-black')) return 'bg-gradient-to-br from-neutral-600 to-black';
	return color;
}
