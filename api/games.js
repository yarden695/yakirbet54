// Vercel Serverless Function - api/games.js
// Upload this file to: /api/games.js in your Vercel project

const ODDS_API_KEY = 'f25c67ba69a80dfdf01a5473a8523871ed994145e618fba46117fa021caaacea';

export default async function handler(req, res) {
    // Enable CORS for your frontend
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        console.log('🔍 Fetching games from Odds API...');

        // Supported sports and their configurations
        const sportsConfig = {
            soccer: [
                { key: 'soccer_epl', name: 'Premier League', region: 'uk' },
                { key: 'soccer_spain_la_liga', name: 'La Liga', region: 'uk' },
                { key: 'soccer_germany_bundesliga', name: 'Bundesliga', region: 'uk' },
                { key: 'soccer_italy_serie_a', name: 'Serie A', region: 'uk' },
                { key: 'soccer_france_ligue_one', name: 'Ligue 1', region: 'uk' },
                { key: 'soccer_uefa_champs_league', name: 'Champions League', region: 'uk' }
            ],
            basketball: [
                { key: 'basketball_nba', name: 'NBA', region: 'us' },
                { key: 'basketball_euroleague', name: 'EuroLeague', region: 'eu' }
            ]
        };

        const { sport = 'all', league = 'all' } = req.query;
        
        let sportsToFetch = [];
        
        if (sport === 'all') {
            sportsToFetch = [...sportsConfig.soccer, ...sportsConfig.basketball];
        } else if (sport === 'soccer') {
            sportsToFetch = sportsConfig.soccer;
        } else if (sport === 'basketball') {
            sportsToFetch = sportsConfig.basketball;
        }

        // If specific league requested
        if (league !== 'all') {
            sportsToFetch = sportsToFetch.filter(s => s.key === league);
        }

        console.log(`📊 Fetching ${sportsToFetch.length} leagues...`);

        const allGames = [];
        const errors = [];

        // Fetch data from each sport/league
        for (const sportConfig of sportsToFetch) {
            try {
                const apiUrl = `https://api.the-odds-api.com/v4/sports/${sportConfig.key}/odds/` +
                              `?apiKey=${ODDS_API_KEY}` +
                              `&regions=${sportConfig.region}` +
                              `&markets=h2h,spreads,totals` +
                              `&bookmakers=bet365` +
                              `&oddsFormat=decimal`;

                console.log(`📡 Fetching ${sportConfig.name}...`);

                const response = await fetch(apiUrl, {
                    headers: {
                        'User-Agent': 'YakirBet/1.0',
                        'Accept': 'application/json'
                    }
                });

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                }

                const data = await response.json();
                console.log(`✅ ${sportConfig.name}: ${data.length} games`);

                // Process and normalize the data
                const processedGames = data.map(game => ({
                    id: game.id,
                    sport: sportConfig.key.includes('soccer') ? 'soccer' : 'basketball',
                    sport_key: sportConfig.key,
                    league: sportConfig.name,
                    home_team: game.home_team,
                    away_team: game.away_team,
                    teams: [game.home_team, game.away_team],
                    commence_time: game.commence_time,
                    bookmakers: game.bookmakers || [],
                    // Add betting markets summary for easy access
                    betting_summary: extractBettingSummary(game.bookmakers)
                }));

                allGames.push(...processedGames);

                // Small delay to respect API rate limits
                if (sportsToFetch.length > 1) {
                    await new Promise(resolve => setTimeout(resolve, 200));
                }

            } catch (error) {
                console.error(`❌ Error fetching ${sportConfig.name}:`, error.message);
                errors.push({
                    league: sportConfig.name,
                    error: error.message
                });
            }
        }

        // Sort games by start time
        allGames.sort((a, b) => new Date(a.commence_time) - new Date(b.commence_time));

        console.log(`🎯 Total games fetched: ${allGames.length}`);

        // Return the response
        const response_data = {
            success: true,
            total_games: allGames.length,
            games: allGames,
            timestamp: new Date().toISOString(),
            errors: errors.length > 0 ? errors : undefined
        };

        res.status(200).json(response_data);

    } catch (error) {
        console.error('❌ Critical error:', error);
        
        res.status(500).json({
            success: false,
            error: 'Failed to fetch games from Odds API',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
}

// Helper function to extract betting summary
function extractBettingSummary(bookmakers) {
    if (!bookmakers || bookmakers.length === 0) return null;

    const bet365 = bookmakers.find(b => b.key === 'bet365') || bookmakers[0];
    if (!bet365 || !bet365.markets) return null;

    const summary = {};

    // Head-to-head market
    const h2h = bet365.markets.find(m => m.key === 'h2h');
    if (h2h && h2h.outcomes) {
        summary.h2h = h2h.outcomes.map(outcome => ({
            name: outcome.name,
            price: outcome.price
        }));
    }

    // Totals market
    const totals = bet365.markets.find(m => m.key === 'totals');
    if (totals && totals.outcomes) {
        summary.totals = totals.outcomes.map(outcome => ({
            name: outcome.name,
            price: outcome.price,
            point: outcome.point
        }));
    }

    // Spreads market
    const spreads = bet365.markets.find(m => m.key === 'spreads');
    if (spreads && spreads.outcomes) {
        summary.spreads = spreads.outcomes.map(outcome => ({
            name: outcome.name,
            price: outcome.price,
            point: outcome.point
        }));
    }

    return Object.keys(summary).length > 0 ? summary : null;
}

// Export for different serverless platforms
export { handler as default };