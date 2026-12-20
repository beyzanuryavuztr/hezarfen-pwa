// What the page does around Flutter. Loaded before it, from this origin only.

// Flutter replaces the viewport tag at start-up and drops viewport-fit=cover.
// Without it an iPhone reports no safe area, and the tab bar slides under the
// home indicator, where iOS takes the taps. Put it back before anything is laid out.
const keepCover = () => {
  for (const tag of document.querySelectorAll('meta[name="viewport"]')) {
    if (!tag.content.includes('viewport-fit')) tag.content += ', viewport-fit=cover';
  }
};
new MutationObserver(keepCover).observe(document.head, { childList: true });
keepCover();

// Called by the app with its own version. The site may serve cached files for ten
// minutes, so a newer version is fetched past the cache and loaded, once per version.
window.simurgUpdate = async (running) => {
  try {
    const { version } = await (await fetch('version.json', { cache: 'no-store' })).json();
    if (!version || version === running || sessionStorage.getItem('simurg-update') === version) return;
    sessionStorage.setItem('simurg-update', version);
    const files = ['./', 'index.html', 'shell.js', 'flutter_bootstrap.js', 'main.dart.js', 'ofis/office.js', 'ofis/model.js',
      'ofis/people.js', 'ofis/bird.js', 'ofis/plan.js'];
    await Promise.all(files.map((f) => fetch(f, { cache: 'reload' })));
    location.reload();
  } catch {
    // Offline: the running version is fine.
  }
};
