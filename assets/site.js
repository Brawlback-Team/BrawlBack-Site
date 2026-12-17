// Site-wide extras: theme toggle (Shift + B), "gg" confetti, footer tips,
// navbar logo burst and "On this page" links. The boot-in stagger and phone menu run inline
// from _includes/footer.html, so they're set before the first paint.
(() => {
  const THEME_KEY = "brawlback-theme";
  const THEME_COLORS = { default: "#030908", blurple: "#050611" };
  const root = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const storage = {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        if (value == null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {}
    },
  };

  // Also set by _includes/theme.html, for pages without it.
  const savedTheme = storage.get(THEME_KEY);
  if (savedTheme === "blurple") root.dataset.theme = "blurple";

  const syncThemeColor = () => {
    const blurple = root.dataset.theme === "blurple";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = THEME_COLORS[blurple ? "blurple" : "default"];
    const icon = document.querySelector('link[rel="icon"]');
    if (icon) {
      icon.href = icon.href.replace(/favicon(-blurple)?\.svg/, blurple ? "favicon-blurple.svg" : "favicon.svg");
    }
  };
  syncThemeColor();

  let switchTimer = 0;
  function toggleTheme() {
    const blurple = root.dataset.theme !== "blurple";
    if (!reduceMotion.matches) {
      root.classList.add("theme-switching");
      clearTimeout(switchTimer);
      switchTimer = setTimeout(() => root.classList.remove("theme-switching"), 500);
    }
    if (blurple) root.dataset.theme = "blurple";
    else delete root.dataset.theme;
    storage.set(THEME_KEY, blurple ? "blurple" : null);
    syncThemeColor();
  }

  // "gg" confetti. Escalates with each repeat on the same page.
  const GG_STAGES = [
    { text: "ggs", pieces: 90, scale: 1 },
    { text: "GGS", pieces: 130, scale: 1.15 },
    { text: "ggs!!", pieces: 170, scale: 1.25 },
    { text: "GGS!!!", pieces: 220, scale: 1.35 },
    { text: "GGS!!!!!!", pieces: 280, scale: 1.2, shake: true },
    { text: "ok ggs", pieces: 40, scale: 0.8 },
    { text: "you can stop now", pieces: 8, scale: 0.5, tired: true },
    { text: "ok we get it", pieces: 0, scale: 0.35, tired: true, sad: true },
  ];
  let ggCount = 0;
  let ggBanner = null;

  function confetti() {
    const stage = GG_STAGES[Math.min(ggCount++, GG_STAGES.length - 1)];

    ggBanner?.remove();
    const banner = (ggBanner = document.createElement("div"));
    banner.className = "gg-banner";
    if (stage.tired) banner.classList.add("is-tired");
    if (stage.shake) banner.classList.add("is-shaking");
    banner.style.setProperty("--gg-scale", stage.scale);
    banner.textContent = stage.text;
    document.body.append(banner);
    banner.addEventListener("animationend", (event) => {
      if (event.animationName !== "gg-shake") banner.remove();
    });

    if (reduceMotion.matches) return;
    if (stage.sad) return sadConfetti();

    const layer = document.createElement("div");
    layer.className = "confetti";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);

    const colors = ["var(--color-accent)", "var(--color-ink)", "var(--color-focus)", "var(--color-rule-2)"];
    const pieces = stage.pieces;
    let done = 0;

    for (let i = 0; i < pieces; i++) {
      const piece = document.createElement("span");
      const fromLeft = i % 2 === 0;
      const size = 6 + Math.random() * 6;
      piece.style.width = `${size}px`;
      piece.style.height = `${size * (0.4 + Math.random() * 0.6)}px`;
      piece.style.background = colors[Math.floor(Math.random() * colors.length)];
      piece.style.left = fromLeft ? "0" : "auto";
      piece.style.right = fromLeft ? "auto" : "0";
      layer.append(piece);

      const dir = fromLeft ? 1 : -1;
      const vx = dir * (0.15 + Math.random() * 0.45) * innerWidth;
      const peak = (0.45 + Math.random() * 0.45) * innerHeight;
      const drift = dir * (0.05 + Math.random() * 0.15) * innerWidth;
      const spin = (Math.random() - 0.5) * 1440;
      const duration = 1600 + Math.random() * 1200;

      piece
        .animate(
          [
            { transform: "translate(0, 0) rotate(0deg)", opacity: 1, easing: "cubic-bezier(.2,.7,.4,1)" },
            { transform: `translate(${vx}px, ${-peak}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.35, easing: "cubic-bezier(.5,0,.8,.6)" },
            { transform: `translate(${vx + drift}px, ${-peak * 0.1}px) rotate(${spin}deg)`, opacity: 0 },
          ],
          { duration, delay: Math.random() * 150, fill: "both" }
        )
        .finished.then(() => {
          if (++done === pieces) layer.remove();
        });
    }
  }

  function sadConfetti() {
    const layer = document.createElement("div");
    layer.className = "confetti";
    layer.setAttribute("aria-hidden", "true");
    const piece = document.createElement("span");
    piece.style.cssText = "top: 42%; left: 50%; bottom: auto; width: 10px; height: 6px; background: var(--color-muted);";
    layer.append(piece);
    document.body.append(layer);
    piece
      .animate(
        [
          { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
          { transform: "translate(14px, 18vh) rotate(40deg)", opacity: 1, offset: 0.35 },
          { transform: "translate(-10px, 36vh) rotate(-20deg)", opacity: 1, offset: 0.7 },
          { transform: "translate(6px, 50vh) rotate(10deg)", opacity: 0 },
        ],
        { duration: 3200, easing: "ease-in-out", fill: "both" }
      )
      .finished.then(() => layer.remove());
  }

  function isTyping(target) {
    return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
  }

  let lastG = -Infinity;
  addEventListener("keydown", (event) => {
    if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;

    if (event.shiftKey && event.key.toUpperCase() === "B") {
      toggleTheme();
      return;
    }

    if (!event.shiftKey && event.key === "g") {
      const now = performance.now();
      if (now - lastG < 600) {
        lastG = -Infinity;
        confetti();
      } else {
        lastG = now;
      }
    } else if (event.key !== "Shift") {
      lastG = -Infinity;
    }
  });

  // Footer tips
  const TIPS = [
    "Playing Mewtwo revokes your fundies.",
    "Blaming your controller does not improve your controller.",
    "At 20,000 users, we'll remove Snake.",
    "“Last game” is never the last game.",
    "Saying “gg” is free.",
    "Brawlback cannot cure Marthritis.",
    "Hydrate between sets.",
    "Stretch your hands. Especially if you play Lucas. Or you can just not play Lucas.",
    "Hold Esc to quit. Maybe just wait til the set is over first.",
    "Press Shift + B right now. Go ahead.",
    "Ctrl + W unlocks master hand.",
  ];

  // Shown instead between 1 and 5 AM local time.
  const NIGHT_TIPS = [
    "It's late. \u201cOne more game\u201d is a lie and you know it.",
    "Leading physicians recommend 8 hours of sleep a night.",
    "At this hour, it's your reaction time, not the input lag.",
    "Do you really want to play against Snake at this hour?",
    "The Discord will still be there tomorrow. Go to bed.",
    "Unranked at 4 AM hits different, but you should probably to go bed soon.",
  ];

  const tipPool = () => {
    const hour = new Date().getHours();
    return hour >= 1 && hour < 5 ? NIGHT_TIPS : TIPS;
  };

  // Random tip, never the same as last time.
  const TIP_KEY = "brawlback-last-tip";
  const pickTip = () => {
    const last = storage.get(TIP_KEY);
    const pool = tipPool().filter((tip) => tip !== last);
    const tip = pool[Math.floor(Math.random() * pool.length)];
    storage.set(TIP_KEY, tip);
    return tip;
  };

  function startTips() {
    const text = document.querySelector(".footer-tip-text");
    if (text) text.textContent = pickTip();
  }


  // Navbar logo hover: flash and shockwave when the hexagon lands (160ms, see styles.css).
  function navBursts() {
    const LAND = 160;
    for (const link of document.querySelectorAll(".brand-link")) {
      let timer = 0;
      const start = () => {
        if (reduceMotion.matches || timer) return;
        timer = setTimeout(() => {
          timer = 0;
          navBurst(link.querySelector("svg"));
        }, LAND);
      };
      const stop = () => {
        clearTimeout(timer);
        timer = 0;
      };
      link.addEventListener("pointerenter", start);
      link.addEventListener("focus", start);
      link.addEventListener("pointerleave", stop);
      link.addEventListener("blur", stop);
    }
  }

  function navBurst(svg) {
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const size = 90;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const canvas = document.createElement("canvas");
    canvas.className = "nav-burst";
    canvas.setAttribute("aria-hidden", "true");
    canvas.width = canvas.height = size * dpr;
    canvas.style.width = canvas.style.height = `${size}px`;
    canvas.style.left = `${box.left + box.width / 2 - size / 2}px`;
    canvas.style.top = `${box.top + box.height / 2 - size / 2}px`;
    document.body.append(canvas);
    const ctx = canvas.getContext("2d");
    const accent = getComputedStyle(root).getPropertyValue("--color-accent").trim() || "#4fe3b8";
    const c = size / 2;
    const hexR = (box.width / 662) * 237 * 1.35; // landed hexagon radius
    const HEX = new Path2D("M0 -1L0.866 -0.5L0.866 0.5L0 1L-0.866 0.5L-0.866 -0.5Z");
    const END = 0.2;
    let t = 0;
    let last = performance.now();
    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.globalCompositeOperation = "lighter";
      if (t < 0.08) {
        const g = ctx.createRadialGradient(c, c, 0, c, c, hexR * 1.4);
        g.addColorStop(0, "#fff");
        g.addColorStop(0.4, accent);
        g.addColorStop(1, "transparent");
        ctx.globalAlpha = 0.25 * (1 - t / 0.08);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }
      for (const [life, grow, color, width] of [[0.2, 1.3, accent, 1], [0.1, 1.12, "#fff", 0.8]]) {
        const p = t / life;
        if (p >= 1) continue;
        const R = hexR * (1 + (grow - 1) * (1 - (1 - p) ** 3));
        ctx.globalAlpha = 0.45 * (1 - p) ** 1.5;
        ctx.strokeStyle = color;
        ctx.lineWidth = width / R;
        ctx.save();
        ctx.translate(c, c);
        ctx.scale(R, R);
        ctx.stroke(HEX);
        ctx.restore();
      }
      if (t < END) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  // "On this page" links: smooth scroll to the section and mark the current one.
  function docNavGlide() {
    const links = [...document.querySelectorAll('.doc-layout-sidebar .doc-nav a[href^="#"]')];
    if (!links.length) return;
    const sections = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));
    let marked = null;
    const markCurrent = () => {
      const line = innerHeight * 0.35;
      // At the bottom of the page, count the last sections as reached.
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      // The last section past the line is the current one, so search from the end.
      let current = links[0];
      for (let i = sections.length - 1; i >= 0; i--) {
        if (sections[i] && (atEnd || sections[i].getBoundingClientRect().top <= line)) {
          current = links[i];
          break;
        }
      }
      if (current === marked) return;
      marked = current;
      for (const link of links) {
        if (link === current) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      }
    };
    // At most once per frame.
    let markDue = 0;
    const markSoon = () => {
      markDue ||= requestAnimationFrame(() => {
        markDue = 0;
        markCurrent();
      });
    };
    addEventListener("scroll", markSoon, { passive: true });
    addEventListener("resize", markSoon);
    markCurrent();
    let glide = 0;
    ["wheel", "touchstart", "keydown"].forEach((type) => addEventListener(type, () => glide++, { passive: true }));
    for (const link of links) {
      link.addEventListener("click", (event) => {
        const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
        if (!target || reduceMotion.matches) return;
        event.preventDefault();
        history.pushState(null, "", link.hash);
        const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
        const start = scrollY;
        const end = Math.min(target.getBoundingClientRect().top + scrollY - offset, document.documentElement.scrollHeight - innerHeight);
        const distance = end - start;
        const duration = Math.min(650, 250 + Math.abs(distance) * 0.08);
        const began = performance.now();
        const id = ++glide;
        const step = (now) => {
          if (id !== glide) return;
          const t = Math.min(1, (now - began) / duration);
          scrollTo(0, start + distance * (1 - (1 - t) ** 4));
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }
  }

  // Homepage: pause the hero's breathing glow while the logo is out of view (styles.css).
  // The hero-intro page (data-fx="full") keeps it running.
  function heroGlowPause() {
    const landing = document.querySelector(".landing");
    const logo = landing?.querySelector(".brand-full-logo");
    if (!logo || root.dataset.fx === "full" || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(([entry]) => landing.classList.toggle("is-offscreen", !entry.isIntersecting), {
      rootMargin: "100px",
    }).observe(logo);
  }

  function ready() {
    heroGlowPause();
    docNavGlide();
    syncThemeColor();
    startTips();
    navBursts();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
