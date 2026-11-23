# Cue

Cue is a free bilingual website that turns Cue Clips YouTube Shorts into a searchable prompt library. The site is built as static HTML with Astro. Phase A establishes the feed parsing and ingest foundation.

## Requirements

- Node.js 22 LTS
- npm
- PowerShell on Windows

## Setup

```powershell
npm install
```

## Commands

Run the test suite:

```powershell
npm test
```

Build the static site:

```powershell
npm run build
```

Fetch and merge the Cue Clips feed once the ingest script is implemented:

```powershell
npm run ingest
```

Start the local Astro development server:

```powershell
npm run dev
```

## Licence

The code is available under the [MIT Licence](LICENSE).
