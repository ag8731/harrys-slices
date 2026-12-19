import { useState, type SubmitEvent } from 'react';
import { site } from '../data/site';
import { PACKAGES } from '../data/parties';

/**
 * Phase 1: collects the party details and opens a pre-filled email to Harry.
 * Phase 2 swaps the submit handler for a real endpoint (Supabase + email).
 */

const today = new Date().toISOString().slice(0, 10);

const field =
  'mt-1.5 block w-full rounded-xl border border-char/15 bg-white/80 px-3.5 py-2.5 text-base text-char shadow-sm outline-none transition focus:border-ember focus:ring-2 focus:ring-ember/30';
const label = 'block text-sm font-medium text-char/80';

export default function PartyRequestForm() {
  const [sent, setSent] = useState<string | null>(null);

  function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) ?? '').trim();
    const lines = [
      `Name: ${get('name')}`,
      `Email: ${get('email')}`,
      `Phone: ${get('phone') || '-'}`,
      '',
      `Date: ${get('date')}`,
      `Start time: ${get('time') || '-'}`,
      `Location: ${get('location')}`,
      `Guests: ${get('guests')} (vegan: ${get('vegan') || '0'})`,
      `Package: ${get('package')}`,
      '',
      'Notes:',
      get('notes') || '-',
    ];
    const subject = `Pizza party request: ${get('date')} (${get('guests')} guests)`;
    const href = `mailto:${site.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
    window.location.href = href;
    setSent(get('name').split(' ')[0] || 'friend');
  }

  if (sent) {
    return (
      <div className="rounded-3xl bg-basil p-8 text-flour" role="status">
        <h3 className="font-display text-3xl font-semibold">Thanks, {sent}!</h3>
        <p className="mt-3 text-flour/90">
          Your email app should have opened with the details filled in. Hit send and Harry will get back to you with a quote,
          usually within a day or two.
        </p>
        <p className="mt-3 text-sm text-flour/75">
          Nothing opened? Email <a className="underline" href={`mailto:${site.email}`}>{site.email}</a> directly.
        </p>
        <button type="button" className="btn btn-ghost mt-6" onClick={() => setSent(null)}>
          Edit the request
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5 sm:grid-cols-2">
      <label className={label}>
        Your name
        <input name="name" required autoComplete="name" className={field} />
      </label>
      <label className={label}>
        Email
        <input name="email" type="email" required autoComplete="email" className={field} />
      </label>
      <label className={label}>
        Phone <span className="text-char/50">(optional)</span>
        <input name="phone" type="tel" autoComplete="tel" className={field} />
      </label>
      <label className={label}>
        Party location <span className="text-char/50">(city or address)</span>
        <input name="location" required autoComplete="street-address" className={field} />
      </label>
      <label className={label}>
        Date
        <input name="date" type="date" min={today} required className={field} />
      </label>
      <label className={label}>
        Start time
        <input name="time" type="time" step={900} className={field} />
      </label>
      <label className={label}>
        Number of guests
        <input name="guests" type="number" min={1} max={500} required inputMode="numeric" className={field} />
      </label>
      <label className={label}>
        How many are vegan?
        <input name="vegan" type="number" min={0} max={500} inputMode="numeric" className={field} />
      </label>
      <label className={`${label} sm:col-span-2`}>
        Package
        <select name="package" className={field} defaultValue={PACKAGES[1].name}>
          {PACKAGES.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}: {p.guests}, {p.price}
            </option>
          ))}
          <option value="Not sure yet">Not sure yet, help me pick</option>
        </select>
      </label>
      <label className={`${label} sm:col-span-2`}>
        Anything else? <span className="text-char/50">(allergies, occasion, parking, dream toppings)</span>
        <textarea name="notes" rows={4} className={field} />
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" className="btn btn-primary !px-7 !py-3.5 text-base">
          Send request
        </button>
        <p className="text-sm text-char/60">No payment yet. Harry replies with a quote, and a deposit locks in the date.</p>
      </div>
    </form>
  );
}
