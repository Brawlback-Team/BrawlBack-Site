Backup of the News/forward.html entrance animation, taken 2026-12-17 before the title
animation was reworked for performance (letter-spacing and the large blur were animated).

- forward.html, styles.css: the whole files as they were (styles.css also holds every
  other change up to that day, so prefer the section file for a surgical revert).
- forward-entrance-section.css: just the "Forward entrance" rules from styles.css, exactly
  as they were. To revert: replace the "Forward entrance" section of styles.css with this
  file, and restore the <h1 class="statement-title"> markup and remove the title script in
  News/forward.html from the copy here.

Folders starting with "_" aren't published by Jekyll, so this doesn't go live.
