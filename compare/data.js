        // CONFIGURATION
        // The page no longer downloads the full data files (rsStats.json etc., ~15 MB).
        // scripts/build_player_files.py splits them into one small file per player
        // (players/<slug>.json) plus a name index (players/index.json); a comparison
        // fetches only the players it shows. The full files stay in the repo for other tools.
        const DATA_BASE_URL = CMP_DATA_BASE_URL; // set in the first script
        const PLAYER_FILES_URL = DATA_BASE_URL + 'players/';
        const DATA_FILES = {
            comparisons: 'comparisons.json',
            allStarsData: 'allstars-data.json',
            playerIndex: 'players/index.json',
            meta: 'players/meta.json'
        };
        let META = { p: {}, league: {} };   // years, position, draft, games, points, All-Stars of everybody; league totals
        let CURRENT_SEASON = 0;             // end year of the newest season in the data
        // Datasets held in each per-player file (same keys as playerData).
        const PLAYER_DATASETS = ['awards', 'allStar', 'awardVotes', 'combine', 'nba2k', 'poSeries',
                                 'poStats', 'rsStats', 'salaries', 'sneakers', 'bio'];

        let playerData = {};
        let players = [];
        let dataLoaded = false;
        PLAYER_DATASETS.forEach(k => { playerData[k] = []; });

        // ===== Per-player data store =====
        // playerData.<dataset> holds the rows of every player loaded so far, in the same
        // order as the full file (each row carries its index in the full file), so every
        // existing filter()/find() over playerData returns what it returned when the
        // whole file was loaded.
        const loadedRowMaps = {};
        PLAYER_DATASETS.forEach(k => { loadedRowMaps[k] = new Map(); });
        const playerFileRequests = {};   // slug -> Promise
        // name -> { hub: Head to Head hub slug, hs: headshot stem }, from the player files ("links")
        const playerLinks = {};
        const loadedPlayerSlugs = new Set();

        // playerSlug() is defined in the first script.

        function mergePlayerFile(file) {
            if (file.links) Object.assign(playerLinks, file.links);
            PLAYER_DATASETS.forEach(k => {
                const entries = file[k];
                if (!entries || !entries.length) return;
                const m = loadedRowMaps[k];
                let added = false;
                entries.forEach(e => {
                    if (!m.has(e[0])) { m.set(e[0], e[1]); added = true; }
                });
                if (added) playerData[k] = [...m.keys()].sort((a, b) => a - b).map(i => m.get(i));
            });
        }

        function loadPlayerFile(slug) {
            if (!playerFileRequests[slug]) {
                playerFileRequests[slug] = cmpTakeJSON(PLAYER_FILES_URL + encodeURIComponent(slug) + '.json')
                    .then(r => {
                        if (r.status === 404) return null; // no rows for this name
                        if (!r.json) throw new Error('HTTP ' + r.status + ' for player file ' + slug);
                        return r.json;
                    })
                    .then(file => {
                        if (file) mergePlayerFile(file);
                        loadedPlayerSlugs.add(slug);
                    })
                    .catch(err => {
                        delete playerFileRequests[slug]; // allow a retry later
                        throw err;
                    });
            }
            return playerFileRequests[slug];
        }

        function isPlayerLoaded(name) {
            return loadedPlayerSlugs.has(playerSlug(name));
        }

        // Resolves once every named player's rows are in playerData.
        function ensurePlayers(names) {
            const slugs = [...new Set(names.filter(Boolean).map(playerSlug))];
            return Promise.all(slugs.map(loadPlayerFile));
        }

        // Load the comparison definitions, the player name index and the All-Star list.
        async function loadData() {
            const getJSON = (file) => cmpTakeJSON(DATA_BASE_URL + file).then(r => {
                if (!r.json) throw new Error('HTTP ' + r.status + ' for ' + file);
                return r.json;
            });

            try {
                const results = await Promise.all([
                    getJSON(DATA_FILES.comparisons),
                    getJSON(DATA_FILES.playerIndex),
                    // Optional - for the random comparison and same-era suggestions
                    getJSON(DATA_FILES.allStarsData).catch(() => null),
                    getJSON(DATA_FILES.meta).catch(() => null)
                ]);
                playerData.comparisons = results[0];
                playerData.allStarsData = results[2];
                if (results[3]) META = results[3];
                CURRENT_SEASON = Math.max(0, ...Object.keys(META.league).map(Number));

                // Same list the page used to build from rsStats + awards (trimmed, sorted).
                players = results[1].slice().sort();
                dataLoaded = true;

                return Promise.resolve();
            } catch (error) {
                console.error('Error loading data:', error);
                throw error;
            }
        }
