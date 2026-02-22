# X-Noise-Canceler

A Chrome Extension (Manifest V3) that automatically hides low-effort and engagement-bait posts on X (Twitter).

## Features

- **Dynamic Content Detection**: Uses MutationObserver to detect new tweets as you scroll
- **Text-Based Filtering**: Identifies common engagement-bait phrases
- **Heuristic Analysis**: Flags short, one-sentence questions with stock images
- **High-Value Protection**: Preserves tweets with tech links, code blocks, and verified orgs
- **Custom Keywords**: Add your own blacklist
- **Session Counter**: Tracks how many posts have been hidden

## File Structure

```
no_more_shitposts/
├── manifest.json      # Extension manifest (MV3)
├── content.js        # Content script with filtering logic
├── popup.html        # Popup UI
├── popup.js          # Popup logic
├── styles.css       # Popup styles
├── background.js    # Service worker
├── icons/           # Extension icons (you need to add these)
└── README.md        # This file
```

## Installation

1. **Create Icons** (required for Chrome):
   - Create 3 PNG icons: `icon16.png`, `icon48.png`, `icon128.png`
   - Place them in the `icons/` folder
   - Or use an online tool to generate icons from the SVG below

2. **Load in Chrome**:
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable **Developer mode** (toggle in top-right)
   - Click **Load unpacked**
   - Select the `no_more_shitposts` folder

3. **Usage**:
   - Visit X (twitter.com or x.com)
   - Click the extension icon to open the popup
   - Toggle filtering on/off
   - Add custom keywords to blacklist

## Filtering Logic

### Hides:
- Tweets with engagement-bait phrases (e.g., "How I went from 0 to $10k/month")
- Short questions (≤15 words) paired with images
- Stock setup/desk photos
- Custom user-defined keywords

### Preserves:
- Tweets with GitHub, Dev.to, Stack Overflow links
- Tweets containing code blocks
- Verified organization accounts

## Custom Icons SVG

```svg
<svg width="128" height="128" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="128" height="128" rx="24" fill="#1D9BF0"/>
  <path d="M32 64L64 32L96 64L64 96L32 64Z" fill="white"/>
  <path d="M32 80L64 96L96 80" stroke="white" stroke-width="6" stroke-linecap="round"/>
  <path d="M32 48L64 64L96 48" stroke="white" stroke-width="6" stroke-linecap="round"/>
</svg>
```

## Notes

- The extension requires permissions for `twitter.com` and `x.com`
- Custom keyword changes take effect on next page refresh
- The hidden counter resets when you close Chrome (session-based)
