# نَمَا — Baby tracker (Arabic, RTL)

A mobile-first baby tracker for parents in Bahrain, for children aged 0–36 months.
Plain HTML/CSS/JS, no build step and no backend. Open `index.html` or serve the folder.

## Stages
- [x] **Stage 1 – Foundation:** design system, app shell and navigation, onboarding,
  baby profiles (several children, photo, preterm/corrected age), home screen, settings
  (numerals, Hijri date, theme, demo data, reset), storage layer.
- [ ] Stage 2 – Growth tracking (WHO charts)
- [ ] Stage 3 – Daily log (feeding, sleep, diapers…)
- [ ] Stage 4 – Insights and patterns
- [ ] Stage 5 – What to expect and milestones
- [ ] Stage 6 – Health (Bahrain MOH vaccination schedule)
- [ ] Stage 7 – Reminders, journal, backup, PWA, final polish

## Files
- `index.html` – page shell and bottom navigation
- `css/app.css` – design tokens and components (light + dark)
- `js/util.js` – numerals, Arabic plurals, dates, age and corrected-age logic, icons
- `js/store.js` – storage layer (`BT.store`): artifact database when hosted on Claude,
  otherwise IndexedDB → localStorage → memory
- `js/demo.js` – sample babies (flagged `demo: true`)
- `js/app.js` – screens, forms, settings, router

The app is a guide for parents and does not replace a pediatrician. Emergency in Bahrain: 999.
