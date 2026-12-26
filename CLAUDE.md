# help.gpen.com

Before writing or changing any HTML, CSS or front-end JavaScript, search Modern Web Guidance and follow the matching guide. This project's Baseline target is Baseline Widely available.

- Search: `npx -y modern-web-guidance@latest search "<what you are building>" --telemetry=false`
- Read a guide: `npx -y modern-web-guidance@latest retrieve "<guide-id>" --telemetry=false`
- Don't use experimental or origin trial features, or WebMCP, without asking first.
- This repo is public and everything in it is published at help.gpen.com. Keep secrets and internal notes out.
- Never edit generated pages. Change `content/`, `i18n/` or `src/`, then run `python3 build.py`. See README.md.
