// The static edition (`npm run build:pages`): the same games as plain files on any static host, with no server. Models, sounds
// and voice clips come from a bundle that `game export` makes, unpacked beside the page. Only curated levels are offered.

export const STATIC = import.meta.env.MODE === 'pages'

/** The address of a file of the bundle, under wherever the site is served. */
export const bundled = (path: string) => `${import.meta.env.BASE_URL}${path}`
