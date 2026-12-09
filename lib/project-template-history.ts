type Host = Pick<Window, 'history' | 'location' | 'addEventListener' | 'removeEventListener'>;

// The template editor adds a boundary at the current project URL.
export function connectProjectTemplateHistory(host: Host, onBack: () => void) {
  const key = 'rrProjectTemplates', session = crypto.randomUUID();
  host.history.pushState({...host.history.state, [key]: session}, '', host.location.href);
  const pop = () => {if (host.history.state?.[key] !== session) onBack()};
  host.addEventListener('popstate', pop);
  function dispose() {
    host.removeEventListener('popstate', pop);
    if (host.history.state?.[key] === session) {
      const state = {...host.history.state};delete state[key];
      host.history.replaceState(state, '', host.location.href);
    }
  }
  return {
    close() {
      const current = host.history.state?.[key] === session;
      dispose();
      if (current) host.history.back();
    },
    dispose,
  };
}
