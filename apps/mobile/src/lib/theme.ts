export const colors = {
  bg: '#F5EFE6',
  ink: '#1E2A25',
  muted: '#66706B',
  green: '#2E5B4F',
  green2: '#DCE8E2',
  coral: '#E4664A',
  coral2: '#FBE3DC',
  card: '#FFFDF9',
  line: '#E7DFD3',
  gold: '#B9861C',
  white: '#FFFFFF',
};

export const serif = 'Georgia';

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };

/** Stable warm gradient-ish colour from an id, for photo placeholders. */
export function placeholderColor(id: string): string {
  const palette = ['#2E5B4F', '#7A5C3E', '#4F6D7A', '#8C4F5B', '#5B6B3A', '#3E4E7A'];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

export function formatDate(d?: string | null): string {
  if (!d) return '—';
  const date = new Date(`${d}T00:00:00`);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function money(n?: number | null): string {
  return n == null ? '—' : `$${n.toLocaleString()}`;
}
