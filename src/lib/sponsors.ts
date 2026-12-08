// Sponsor slots (jellykit pattern): one card on the homepage, cells are
// whole links — logo tile + name + tagline. Add a sponsor = add a row here.
// The last cell of the grid is always the "Want one of these slots?" invite
// linking to /contact (rendered by SponsorCard, not listed here).
export interface Sponsor {
	name: string;
	tagline: string;
	url: string;
	letter: string;
	color: string; // solid bg-* class, rendered as a gradient tile
}

export const SPONSORS: Sponsor[] = [];
