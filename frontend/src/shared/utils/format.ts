export const label = (value: string) =>
  value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase());
export const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
export const minutes = (n: number) =>
  `${Math.floor(n / 60) ? `${Math.floor(n / 60)}h ` : ''}${n % 60 ? `${n % 60}m` : n === 0 ? '0m' : ''}`.trim();
