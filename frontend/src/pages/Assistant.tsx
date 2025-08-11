import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface Intent {
  sport: string | null;
  date: string | null;
  time: string | null;
  location: string | null;
  durationHours: number | null;
  participants: number | null;
  budget: number | null;
}

interface Venue {
  id: string;
  name: string;
  sport: string;
  area: string;
  city: string;
  pricePerHour: number;
}

type ChatMessage = { role: 'user' | 'assistant'; content: string };

const API_BASE = import.meta.env.VITE_API_BASE || '';

export default function Assistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        "Hi! I'm your QuickCourt assistant. Tell me what you'd like to book, e.g., 'Book a badminton court for 6 PM this Saturday near MG Road.'",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const [intent, setIntent] = useState<Intent | null>(null);
  const [suggestions, setSuggestions] = useState<Venue[]>([]);

  async function send() {
    if (!input.trim()) return;
    const next = [...messages, { role: 'user' as const, content: input }];
    setMessages(next);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input }),
      });
      const data = await res.json();
      setIntent(data.intent);
      setSuggestions(data.suggestions || []);
      setMessages((m) => [...m, { role: 'assistant', content: data.message || '…' }]);
    } catch (_e: unknown) {
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: 'Sorry—something went wrong contacting the assistant.' },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function confirm(venueId: string) {
    if (!intent || !intent.date || !intent.time) {
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: 'I need a date and time to confirm. Please specify them.' },
      ]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          venueId,
          date: intent.date,
          time: intent.time,
          durationHours: intent.durationHours || 1,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMessages((m) => [
          ...m,
          {
            role: 'assistant',
            content: `Booked ${data.venue.name} on ${data.date} at ${data.time}. Reference: ${data.reference}.`,
          },
        ]);
      } else {
        setMessages((m) => [...m, { role: 'assistant', content: 'Could not confirm booking.' }]);
      }
    } catch (_e: unknown) {
      setMessages((m) => [...m, { role: 'assistant', content: 'Confirm failed.' }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl">
      <h1 className="text-2xl font-bold mb-4">AI Booking Assistant</h1>

      <Card className="card-gradient mb-4">
        <CardContent className="p-4 space-y-2">
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'text-right' : 'text-left'}>
              <div
                className={
                  'inline-block px-3 py-2 rounded-lg ' +
                  (m.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-foreground')
                }
              >
                {m.content}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex gap-2 mb-6">
        <Input
          value={input}
          placeholder="Describe your booking request…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <Button onClick={send} disabled={loading} className="btn-bounce">
          {loading ? 'Thinking…' : 'Send'}
        </Button>
      </div>

      {intent && (
        <Card className="card-gradient mb-6">
          <CardContent className="p-4">
            <h2 className="font-semibold mb-3">Parsed Intent</h2>
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="outline">Sport: {intent.sport ?? '—'}</Badge>
              <Badge variant="outline">Date: {intent.date ?? '—'}</Badge>
              <Badge variant="outline">Time: {intent.time ?? '—'}</Badge>
              <Badge variant="outline">Location: {intent.location ?? '—'}</Badge>
              <Badge variant="outline">Hours: {intent.durationHours ?? '—'}</Badge>
              <Badge variant="outline">Players: {intent.participants ?? '—'}</Badge>
              <Badge variant="outline">Budget: {intent.budget ?? '—'}</Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {suggestions.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold">Suggested Venues</h2>
          {suggestions.map((v) => (
            <Card key={v.id} className="card-gradient">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-medium">{v.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {v.sport} • {v.area}, {v.city}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-secondary font-semibold">₹{v.pricePerHour}/hr</div>
                  <Button size="sm" onClick={() => confirm(v.id)} className="btn-bounce">
                    Confirm
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
