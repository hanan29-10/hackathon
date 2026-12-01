const KEY = 'taskflow.onboarded';
let seenInMemory = false;

export function hasOnboarded(): boolean {
  if (seenInMemory) return true;
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboarded(): void {
  seenInMemory = true;
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // The current visit can still finish when browser storage is unavailable.
  }
}
