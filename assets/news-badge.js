// "New" badges for news posts, tracked in localStorage.
// To publish a post: set LATEST to its id, and add data-news-id="<id>" to its card and <body>.
(() => {
  // Disabled for now, and not loaded by any page (it cost a request on every page for nothing).
  // To re-enable: set this to true and add <script src=".../assets/news-badge.js" defer></script>
  // after site.js in each page's <head>.
  const ENABLED = false;
  if (!ENABLED) return;

  const LATEST = "forward";
  const KEY = "brawlback-news";

  let state = { read: [] };
  try {
    state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {}

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {}
  };

  const markRead = (id) => {
    if (!state.read.includes(id)) state.read.push(id);
    save();
  };

  const badge = () => {
    const el = document.createElement("span");
    el.className = "new-badge";
    el.textContent = "New";
    return el;
  };

  // Opening a post marks it read, except on the reload after a reset.
  let justReset = false;
  try {
    justReset = sessionStorage.getItem(KEY + "-reset") === "1";
    sessionStorage.removeItem(KEY + "-reset");
  } catch {}

  const postId = document.body.dataset.newsId;
  if (postId && !justReset) markRead(postId);

  // Match by resolved path, since the News page links to plain "index.html".
  const navLink = [...document.querySelectorAll(".site-nav a")].find((link) =>
    /\/News\/(index\.html)?$/.test(new URL(link.href, location.href).pathname)
  );
  if (navLink && !state.read.includes(LATEST)) navLink.append(badge());

  document.querySelectorAll(".news-entry[data-news-id]").forEach((card) => {
    const id = card.dataset.newsId;
    if (state.read.includes(id)) return;
    card.append(badge());
    card.classList.add("is-unread");
    card.addEventListener("click", () => markRead(id));
  });

  // Shift + N, E, W resets read state.
  const SECRET = "NEW";
  let typed = "";
  let lastKey = 0;
  addEventListener("keydown", (event) => {
    const target = event.target;
    if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (event.key === "Shift") return;

    const now = performance.now();
    if (!event.shiftKey || now - lastKey > 1500) typed = "";
    lastKey = now;
    if (!event.shiftKey) return;

    typed += event.key.toUpperCase();
    if (!SECRET.startsWith(typed)) typed = event.key.toUpperCase() === SECRET[0] ? SECRET[0] : "";
    if (typed !== SECRET) return;

    try {
      localStorage.removeItem(KEY);
    } catch {}
    try {
      sessionStorage.setItem(KEY + "-reset", "1");
    } catch {}
    location.reload();
  });
})();
