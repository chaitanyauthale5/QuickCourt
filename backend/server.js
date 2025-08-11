require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { OpenAI } = require('openai');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: '*'}));
app.use(express.json());

// Simple in-memory mock venues
const MOCK_VENUES = [
  { id: 'v1', name: 'Ace Sports Complex', sport: 'badminton', area: 'MG Road', city: 'Bengaluru', pricePerHour: 1200 },
  { id: 'v2', name: 'Court Champions', sport: 'tennis', area: 'Indiranagar', city: 'Bengaluru', pricePerHour: 1800 },
  { id: 'v3', name: 'Slam Dunk Arena', sport: 'basketball', area: 'Whitefield', city: 'Bengaluru', pricePerHour: 2000 },
  { id: 'v4', name: 'Smash & Serve', sport: 'badminton', area: 'Brigade Road', city: 'Bengaluru', pricePerHour: 1000 },
  { id: 'v5', name: 'Baseline Courts', sport: 'badminton', area: 'MG Road', city: 'Bengaluru', pricePerHour: 1300 },
];

// Helper: naive match by sport and fuzzy area
function findVenues({ sport, location }) {
  const s = (sport || '').toLowerCase();
  const loc = (location || '').toLowerCase();
  return MOCK_VENUES.filter(v => (
    (!s || v.sport.toLowerCase() === s) &&
    (!loc || v.area.toLowerCase().includes(loc) || v.city.toLowerCase().includes(loc))
  ));
}

const openaiApiKey = process.env.OPENAI_API_KEY;
let openai = null;
if (openaiApiKey) {
  openai = new OpenAI({ apiKey: openaiApiKey });
}

const SYSTEM_PROMPT = `You are a booking assistant for sports courts. Parse the user's message about booking into a concise JSON with keys:
{
  "sport": string | null,          // e.g., "badminton"
  "date": string | null,           // ISO date if possible (YYYY-MM-DD), else null
  "time": string | null,           // 24h time like "18:00" if possible
  "location": string | null,       // area or neighborhood
  "durationHours": number | null,  // hours as number
  "participants": number | null,   // number of players
  "budget": number | null          // estimated budget in local currency
}
If something is missing, set it to null. Respond with ONLY valid JSON.`;

app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'message is required' });
    }

    // If OpenAI not configured, do a very naive parse
    let parsed = null;
    if (!openai) {
      const m = message.toLowerCase();
      const sport = ['badminton','tennis','basketball','football'].find(s => m.includes(s)) || null;
      const location = (m.match(/near ([^.,!\n]+)/) || [])[1] || (m.match(/in ([^.,!\n]+)/) || [])[1] || null;
      const time = (m.match(/(?:at|for) (\d{1,2})(?:\s?pm|\s?am|:\d{2})?/ )||[])[1];
      const hasPm = m.includes('pm');
      let timeStr = null;
      if (time) {
        const h = parseInt(time, 10);
        const hh = (hasPm && h < 12) ? h + 12 : h;
        timeStr = `${String(hh).padStart(2,'0')}:00`;
      }
      parsed = {
        sport,
        date: null,
        time: timeStr,
        location,
        durationHours: null,
        participants: null,
        budget: null,
      };
    } else {
      const completion = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: message }
        ],
        temperature: 0.2
      });
      const raw = completion.choices?.[0]?.message?.content || '{}';
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        parsed = { sport: null, date: null, time: null, location: null, durationHours: null, participants: null, budget: null };
      }
    }

    const suggestions = findVenues({ sport: parsed.sport, location: parsed.location }).slice(0, 5);

    return res.json({
      intent: parsed,
      suggestions,
      message: suggestions.length
        ? 'Here are some venues based on your request. Would you like to confirm a booking?'
        : 'I could not find matching venues. Try specifying a different area or sport.'
    });
  } catch (err) {
    console.error('chat error', err);
    res.status(500).json({ error: 'Internal error' });
  }
});

// Simulated confirmation endpoint
app.post('/api/confirm', (req, res) => {
  const { venueId, date, time, durationHours } = req.body || {};
  if (!venueId || !date || !time) {
    return res.status(400).json({ error: 'venueId, date and time are required' });
  }
  const venue = MOCK_VENUES.find(v => v.id === String(venueId));
  if (!venue) return res.status(404).json({ error: 'Venue not found' });
  const ref = 'BK' + Date.now();
  return res.json({
    success: true,
    reference: ref,
    venue,
    date,
    time,
    durationHours: durationHours || 1
  });
});

app.get('/health', (_, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT}`);
});
