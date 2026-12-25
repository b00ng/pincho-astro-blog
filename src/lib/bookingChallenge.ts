interface Turnstile {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
}

export function bookingChallenge(
  container: HTMLElement,
  messages: Record<string, string>,
  onReady: (ready: boolean) => void,
) {
  const status = document.getElementById('booking-challenge-status')!;
  const retry = document.getElementById('booking-challenge-retry')!;
  const api = () => (window as Window & { turnstile?: Turnstile }).turnstile;
  let widget: string | undefined;
  let timer: number;
  let script: HTMLScriptElement | undefined;

  function state(message?: string, canRetry = false) {
    clearTimeout(timer);
    status.textContent = message ? messages[message] : '';
    status.hidden = !message;
    retry.hidden = !canRetry;
    onReady(!message);
  }

  function unavailable() {
    state('challengeUnavailable', true);
  }

  function render() {
    if (widget !== undefined) return;
    const turnstile = api();
    if (!turnstile) return unavailable();
    try {
      widget = turnstile.render(container, {
        sitekey: container.dataset.sitekey,
        action: 'booking',
        language: container.lang,
        size: container.clientWidth < 300 ? 'compact' : 'flexible',
        'response-field-name': 'cfTurnstileResponse',
        'refresh-expired': 'manual',
        retry: 'never',
        callback: () => state(),
        'before-interactive-callback': () => clearTimeout(timer),
        'expired-callback': () => reset('challengeExpired'),
        'timeout-callback': unavailable,
        'error-callback': () => { unavailable(); return true; },
      });
    } catch {
      unavailable();
    }
  }

  function reset(message = 'challengeLoading') {
    state(message);
    timer = window.setTimeout(unavailable, 15000);
    if (widget !== undefined) {
      try {
        api()!.reset(widget);
      } catch {
        unavailable();
      }
    } else if (api()) {
      render();
    } else if (container.dataset.sitekey) {
      // Ignore late callbacks from a script that timed out before a manual retry.
      if (script) {
        script.onload = script.onerror = null;
        script.remove();
      }
      script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = render;
      script.onerror = unavailable;
      document.head.append(script);
    } else {
      unavailable();
    }
  }

  retry.addEventListener('click', () => reset());
  reset();
  return reset;
}
