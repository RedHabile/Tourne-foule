export interface Palette {
  paper: string;
  ink: string;
  inkRGB: string;
  paperRGB: string;
}

export function palette(theme: 'light' | 'dark', brightness: number): Palette {
  const b = Math.max(0.55, Math.min(1, brightness));
  if (theme === 'light') {
    const pr = Math.round(247 * b);
    const pg = Math.round(244 * b);
    const pb = Math.round(237 * b);
    return { paper: `rgb(${pr},${pg},${pb})`, ink: 'rgb(28,28,30)', inkRGB: '28,28,30', paperRGB: `${pr},${pg},${pb}` };
  }
  const ir = Math.round(240 * b);
  const ig = Math.round(236 * b);
  const ib = Math.round(226 * b);
  return { paper: 'rgb(24,24,26)', ink: `rgb(${ir},${ig},${ib})`, inkRGB: `${ir},${ig},${ib}`, paperRGB: '24,24,26' };
}

export function applyTheme(theme: 'light' | 'dark', brightness: number) {
  const p = palette(theme, brightness);
  const root = document.documentElement;
  root.style.setProperty('--paper', p.paper);
  root.style.setProperty('--ink', p.ink);
  root.style.setProperty('--ink-rgb', p.inkRGB);
  root.style.setProperty('--paper-rgb', p.paperRGB);
  root.dataset.theme = theme;
}
