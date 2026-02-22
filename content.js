// X-Noise-Canceler - Content Script
// Handles DOM observation and tweet filtering on X (Twitter)

(function () {
  'use strict';

  // State
  let isEnabled = true;
  let hiddenCount = 0;
  let customBlacklist = [];

  // Predefined engagement-bait phrases (case-insensitive)
  const ENGAGEMENT_BAIT_PATTERNS = [
    'installing Linux was the second best decision of my life',
    'is there any laptop which can replace MacBook',
    'How I went from 0 to',
    'What’s stopping you from coding like this',
    'should I learn',
    'which programming language',
    'best laptop for programming',
    'how to start coding',
    '0 to 100k',
    'side hustle',
    'passive income',
    'make money online',
    'DM for',
    'link in bio',
    'i still have 4 more yrs in university claiming to study computer science',
    'richest man in the world',
    'shitpost'
  ];

  // Technical documentation links (whitelist patterns)
  const TECH_LINKS = [
    'github.com',
    'dev.to',
    'stackoverflow.com',
    'medium.com',
    'docs.',
    '.io/',
    'gitlab.com',
    'bitbucket.org',
    'npmjs.com',
    'pypi.org',
    'crates.io',
    'golang.org',
    'python.org',
    'reactjs.org',
    'vuejs.org',
    'svelte.dev',
    'nextjs.org',
    'typescriptlang.org'
  ];

  // Code block indicators
  const CODE_INDICATORS = [
    '```',
    '`',
    'function ',
    'const ',
    'let ',
    'var ',
    'class ',
    'import ',
    'export ',
    'def ',
    'async ',
    'await ',
    'public ',
    'private '
  ];

  /**
   * Initialize extension state from storage
   */
  async function loadState() {
    try {
      const result = await chrome.storage.local.get(['isEnabled', 'hiddenCount', 'customBlacklist']);
      isEnabled = result.isEnabled !== undefined ? result.isEnabled : true;
      hiddenCount = result.hiddenCount || 0;
      customBlacklist = result.customBlacklist || [];
      console.log('[X-Noise-Canceler] Loaded state:', { isEnabled, hiddenCount, customBlacklist });
    } catch (error) {
      console.error('[X-Noise-Canceler] Error loading state:', error);
    }
  }

  /**
   * Save state to storage
   */
  async function saveState() {
    try {
      await chrome.storage.local.set({ isEnabled, hiddenCount, customBlacklist });
    } catch (error) {
      console.error('[X-Noise-Canceler] Error saving state:', error);
    }
  }

  /**
   * Listen for messages from popup/background
   */
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'getStats') {
      sendResponse({ hiddenCount });
    } else if (message.action === 'toggleEnabled') {
      isEnabled = message.enabled;
      saveState();
      if (isEnabled) {
        processAllTweets();
      }
      sendResponse({ success: true, isEnabled });
    } else if (message.action === 'updateBlacklist') {
      customBlacklist = message.blacklist;
      saveState();
      if (isEnabled) {
        processAllTweets();
      }
      sendResponse({ success: true });
    } else if (message.action === 'resetCount') {
      hiddenCount = 0;
      saveState();
      sendResponse({ success: true, hiddenCount: 0 });
    }
    return true;
  });

  /**
   * Check if text contains code blocks
   */
  function containsCodeBlock(text) {
    return CODE_INDICATORS.some(indicator => text.includes(indicator));
  }

  /**
   * Check if tweet contains technical documentation links
   */
  function containsTechLink(article) {
    const links = article.querySelectorAll('a[href]');
    for (const link of links) {
      const href = link.href.toLowerCase();
      if (TECH_LINKS.some(tech => href.includes(tech))) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check if account is verified organization
   */
  function isVerifiedOrganization(article) {
    // Check for verified badge with organization indicator
    const verifiedBadge = article.querySelector('[data-testid="icon-verified"]');
    if (verifiedBadge) {
      // Organization accounts typically have specific patterns
      const accountName = article.querySelector('[data-testid="User-Name"]');
      if (accountName) {
        const text = accountName.textContent.toLowerCase();
        // Common organization indicators
        const orgIndicators = ['inc', 'llc', 'ltd', 'corp', 'co.', 'company', 'official', 'inc.', 'technologies', 'labs'];
        return orgIndicators.some(org => text.includes(org));
      }
    }
    return false;
  }

  /**
   * Analyze tweet image (placeholder for vision-based filtering)
   * In a production extension, this would use the Chrome Vision API or 
   * send the image to a cloud vision service
   */
  async function analyzeTweetImage(imageUrl) {
    // Placeholder function - returns true to indicate the tweet should be 
    // flagged for image-based analysis (which would be done server-side or via Vision API)
    console.log('[X-Noise-Canceler] Image analysis placeholder called for:', imageUrl);

    // For now, we return false to not filter based on images
    // This would be expanded to actually analyze images in production
    return false;
  }

  /**
   * Check if tweet contains stock image or desk setup
   */
  async function hasStockImage(article) {
    const images = article.querySelectorAll('img[src]');
    for (const img of images) {
      // Skip profile images (smaller, circular)
      const style = window.getComputedStyle(img);
      if (style.width && parseInt(style.width) < 50) continue;

      // Check for common stock image patterns in URL
      const src = img.src.toLowerCase();
      const stockPatterns = ['unsplash', 'pexels', 'getty', 'shutterstock', 'istock'];
      if (stockPatterns.some(p => src.includes(p))) {
        return true;
      }

      // For custom images, call the analysis function (placeholder)
      if (src.includes('profile') === false && src.includes('emoji') === false) {
        const shouldFilter = await analyzeTweetImage(src);
        if (shouldFilter) return true;
      }
    }
    return false;
  }

  /**
   * Check if tweet is low-effort (short question + image)
   */
  async function isLowEffortTweet(article, text) {
    // Check word count
    const wordCount = text.split(/\s+/).filter(w => w.length > 0).length;

    // Check if it has a significant image
    let hasImage = false;
    const images = article.querySelectorAll('img[src]');
    for (const img of images) {
      if (img.src.includes('profile') || img.src.includes('emoji')) continue;
      const style = window.getComputedStyle(img);
      if (style.width && parseInt(style.width) < 50) continue;
      hasImage = true;
      break;
    }

    // Technical posts with descriptions are protected by whitelist checks above.
    // If text is short (< 25 words) and there is an image, likely engagement bait/shitpost.
    if (wordCount < 25 && hasImage) {
      return true;
    }

    return false;
  }

  /**
   * Check if text contains any engagement bait patterns
   */
  function containsEngagementBait(text) {
    const lowerText = text.toLowerCase();

    // Check predefined patterns
    for (const pattern of ENGAGEMENT_BAIT_PATTERNS) {
      if (lowerText.includes(pattern.toLowerCase())) {
        return true;
      }
    }

    // Check custom blacklist
    for (const keyword of customBlacklist) {
      if (keyword.trim() && lowerText.includes(keyword.toLowerCase().trim())) {
        return true;
      }
    }

    return false;
  }

  /**
   * Main filtering logic for a single tweet
   */
  async function shouldHideTweet(article) {
    if (!isEnabled) return false;

    // Find the tweet text element
    const tweetTextElement = article.querySelector('[data-testid="tweetText"]');
    if (!tweetTextElement) return false;

    const text = tweetTextElement.textContent || '';

    // Check if there is a video in the tweet
    const hasVideo = article.querySelector('video') !== null;

    // Whitelist checks (never hide these)
    if (containsTechLink(article)) {
      console.log('[X-Noise-Canceler] Keeping tweet - contains tech link');
      return false;
    }

    if (containsCodeBlock(text)) {
      console.log('[X-Noise-Canceler] Keeping tweet - contains code');
      return false;
    }

    if (isVerifiedOrganization(article)) {
      console.log('[X-Noise-Canceler] Keeping tweet - verified organization');
      return false;
    }

    // Filter checks
    // Ad/Promoted check
    const spans = article.querySelectorAll('span');
    for (const span of spans) {
      const spanText = span.textContent.trim();
      if (spanText === 'Ad' || spanText === 'Promoted') {
        console.log('[X-Noise-Canceler] Hiding tweet - Ad/Promoted');
        return true;
      }
    }

    // AI Check
    try {
      const aiResponse = await new Promise(resolve => {
        chrome.runtime.sendMessage({
          action: 'analyzeTweet',
          text: text,
          hasVideo: hasVideo
        }, response => {
          resolve(response);
        });
      });

      if (aiResponse && aiResponse.classification) {
        if (aiResponse.classification === 'HIDE') {
          console.log('[X-Noise-Canceler] AI Hiding tweet - engagement bait/shitpost');
          return true;
        } else if (aiResponse.classification === 'AD') {
          console.log('[X-Noise-Canceler] AI Hiding tweet - Ad/Promoted');
          return true;
        } else if (aiResponse.classification === 'KEEP') {
          console.log('[X-Noise-Canceler] AI Keeping tweet - useful content');
          return false;
        }
      }
    } catch (error) {
      console.log('[X-Noise-Canceler] AI Error or context invalidated');
    }

    if (containsEngagementBait(text)) {
      console.log('[X-Noise-Canceler] Hiding tweet - engagement bait');
      return true;
    }

    if (await isLowEffortTweet(article, text)) {
      console.log('[X-Noise-Canceler] Hiding tweet - low effort');
      return true;
    }

    return false;
  }

  async function hideTweet(article) {
    if (article.dataset.hiddenByNoiseCanceler) return; // Already hidden

    // Let's create a glitch effect wrapper
    const glitchDiv = document.createElement('div');
    glitchDiv.className = 'noise-canceler-glitch noise-canceler-glitch-container';
    glitchDiv.innerHTML = `
      <div style="padding: 16px; border-bottom: 1px solid var(--border-color, #38444d); background: repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(29, 155, 240, 0.05) 10px, rgba(29, 155, 240, 0.05) 20px); display: flex; align-items: center; justify-content: center; opacity: 0.8;">
        <span class="noise-canceler-text-glitch" style="font-size: 14px; font-weight: bold; color: #1d9bf0; font-family: monospace; letter-spacing: 3px;">[ Faaaaaaaaaaaa ]</span>
      </div>
    `;

    // Hide the actual content
    article.style.display = 'none';

    // Insert the glitch effect where the article was
    if (article.parentElement) {
      article.parentElement.insertBefore(glitchDiv, article);
    }

    article.dataset.hiddenByNoiseCanceler = 'true';
    hiddenCount++;
    saveState();
  }

  /**
   * Process a single tweet
   */
  async function processTweet(article) {
    if (article.dataset.hiddenByNoiseCanceler) return;

    const shouldHide = await shouldHideTweet(article);
    if (shouldHide) {
      await hideTweet(article);
    }
  }

  /**
   * Process all existing tweets on the page
   */
  function processAllTweets() {
    const tweets = document.querySelectorAll('[data-testid="tweet"]');
    tweets.forEach(tweet => processTweet(tweet));
  }

  /**
   * Setup MutationObserver to detect new tweets
   */
  function setupObserver() {
    const observer = new MutationObserver((mutations) => {
      // Debounce processing to avoid excessive DOM manipulation
      let shouldProcess = false;

      for (const mutation of mutations) {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
          shouldProcess = true;
          break;
        }
      }

      if (shouldProcess) {
        // Use requestAnimationFrame for better performance
        requestAnimationFrame(() => {
          processAllTweets();
        });
      }
    });

    // Start observing the document body
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    console.log('[X-Noise-Canceler] MutationObserver initialized');
  }

  /**
   * Handle SPA navigation (X uses History API)
   */
  function setupNavigationHandler() {
    let lastUrl = location.href;

    // Check for URL changes (SPA navigation)
    const checkUrlChange = () => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        console.log('[X-Noise-Canceler] URL changed, reprocessing tweets');
        // Wait for DOM to settle
        setTimeout(processAllTweets, 1000);
      }
    };

    // Use setInterval as a fallback for SPA navigation
    setInterval(checkUrlChange, 2000);

    // Also listen for popstate events
    window.addEventListener('popstate', () => {
      setTimeout(processAllTweets, 1000);
    });
  }

  /**
   * Initialize the content script
   */
  async function init() {
    console.log('[X-Noise-Canceler] Initializing...');

    await loadState();

    // Initial processing after a short delay (let X load)
    setTimeout(() => {
      processAllTweets();
      setupObserver();
      setupNavigationHandler();
    }, 1500);

    // Also process after full page load
    window.addEventListener('load', () => {
      setTimeout(processAllTweets, 500);
    });
  }

  // Inject CSS for the glitch effect
  const style = document.createElement('style');
  style.textContent = `
    @keyframes textGlitch {
      0% { transform: translate(0); opacity: 0.6; }
      20% { transform: translate(-2px, 1px); opacity: 0.8; }
      40% { transform: translate(-1px, -1px); opacity: 0.5; }
      60% { transform: translate(2px, 1px); opacity: 0.9; }
      80% { transform: translate(1px, -1px); opacity: 0.4; }
      100% { transform: translate(0); opacity: 0.6; }
    }
    .noise-canceler-text-glitch {
      animation: textGlitch 0.3s cubic-bezier(.25, .46, .45, .94) both infinite;
      text-shadow: 2px 0 red, -2px 0 cyan;
    }
    .noise-canceler-glitch-container {
      transition: all 0.3s ease;
      position: relative;
      overflow: hidden;
      margin: 4px 0;
    }
  `;
  document.head.appendChild(style);

  // Start the extension
  init();
})();
