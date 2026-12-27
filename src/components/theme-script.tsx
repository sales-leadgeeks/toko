import { headers } from 'next/headers';

/** Runs before the first paint, so a dark-theme visitor never sees a light flash. Keep it in step with ThemeProvider. */
const SCRIPT = `try{var c=document.documentElement.classList,t=localStorage.getItem('theme');
c.add(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light');
if(localStorage.getItem('contrastMode')==='high')c.add('high-contrast')}catch(e){}`;

export async function ThemeScript() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  // The browser hides the nonce from scripts, so React would report a difference.
  return (
    <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SCRIPT }} />
  );
}
