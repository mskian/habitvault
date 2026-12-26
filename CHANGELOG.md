# HabitVault changes

## Latest Updates

### ✨ Improvements
- Redesigned Insights page for a cleaner and easier-to-understand experience.
- Improved day-by-day charts with separate Steps and Distance views.
- Added horizontal progress bars with readable dates and exact values.
- Added weekly navigation for longer reporting periods.
- Improved habit progress with daily completion percentages and remaining targets.
- Added selected-day activity and habit details.
- Improved mobile responsiveness and text readability.
- Improved number formatting and measurement units.

### 🐛 Bug Fixes
- Fixed habit progress displaying 0% for partially completed goals.
- Fixed PWA installation banner warning.
- Improved chart navigation and disabled button handling.

### 📱 PWA Updates
- Added dashboard app installation option.
- Added offline fallback page and custom app icons.
- Excluded API requests, authentication, sessions and tokens from offline caching.

### Past Changes

- Today shows progress, remaining steps and distances with clearer units. Values close to a goal stay distinguishable, so 7,999 steps does not look like a completed 8,000-step goal.
- Custom habits now explain the difference between a yes/no check-in and a daily amount. Choose a unit such as pages or minutes, type your own or leave it blank.
- Active and archived habits each show five items per page. The arrows stop at the first and last pages. Removing the final item on a page returns you to a valid page.
- Long names wrap on smaller screens. Temporary messages disappear after 2.5 seconds. Retry controls remain available when a save fails.
- Insights shows clearer daily values, averages and units. Select a day to see the exact figures.
- Added automatic tests, type checks and builds on GitHub pushes and pull requests.
- Expanded setup, recovery and health-check instructions. Clarified data storage, privacy choices and responsible security reporting.
- Added a shareable [build prompt](prompt/prompt.md) for starting a new installation from scratch.
- Goals gained accessible switches, steps-only tracking and clearer validation. You can discard changes or retry a failed save. Account setup and session checks were tightened.
- Moved to SQLite built into Node.js to reduce startup failures caused by incompatible native database packages.
- Choose which sports count without losing earlier distances. Added calendar and 12-hour time controls, decimal goals, clearer habit fields and locally hosted fonts. Docker storage persists across container replacements.
- Standardized the clock on India time with AM/PM. Improved mobile settings, confirmation before deleting archived habits and privacy in application logs. Removed unused time preferences and older setup code.
- Added Settings, device management, JSON export, editable habits and controls for clearing individual entries. Improved saving during network interruptions and fixed goal updates and streak counts. Removed daily notes.
- Added single-owner account protection, light and dark themes, the steps ring, routine streaks, weekly distance progress, starter habits and charts.
