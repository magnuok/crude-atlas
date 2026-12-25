import { useEffect, useState } from 'react';
import { shareTitle, shareUrl, type ShareTarget } from '../lib/shareCore.ts';

/** On a phone or tablet the system's share sheet (Messages, Mail, Teams …); elsewhere the link is copied. */
const wantsSheet = () =>
  typeof navigator.share === 'function' && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // no clipboard API (an http page, an old browser): the old way
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* ignore */
    }
    ta.remove();
    return ok;
  }
}

/** 🔗 Share: a link that opens this field, platform, tanker, company, country or report for anyone. */
export default function ShareButton({ target, name, sub, what }: { target: ShareTarget; name: string; sub?: string; what: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const t = window.setTimeout(() => setState('idle'), 2200);
    return () => window.clearTimeout(t);
  }, [state]);
  // a new thing in the same box starts afresh
  const key = JSON.stringify(target);
  useEffect(() => setState('idle'), [key]);

  const onClick = async () => {
    const url = shareUrl(`${location.origin}${location.pathname}`, target);
    if (wantsSheet()) {
      try {
        await navigator.share({ title: shareTitle(name, sub), url });
        return;
      } catch (e) {
        // closed by the user: nothing to do; anything else: copy instead
        if ((e as DOMException)?.name === 'AbortError') return;
      }
    }
    setState((await copyText(url)) ? 'copied' : 'failed');
  };

  return (
    <button
      className={`btn star-btn share-btn${state === 'copied' ? ' on' : ''}`}
      onClick={onClick}
      title={state === 'copied' ? 'Link copied' : `Share a link to this ${what}`}
      aria-label={`Share a link to this ${what}`}
    >
      <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {state === 'copied' ? (
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        ) : (
          <>
            <path d="M12 3v12" />
            <path d="M7.5 7.5L12 3l4.5 4.5" />
            <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
          </>
        )}
      </svg>
      <span role="status">{state === 'copied' ? 'Link copied' : state === 'failed' ? 'Copy failed' : 'Share'}</span>
    </button>
  );
}
