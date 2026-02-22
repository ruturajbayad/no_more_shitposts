// X-Noise-Canceler - Background Service Worker
// Handles extension lifecycle and communication

// Store the API key in memory for fast access
let geminiApiKey = '';

// Load the API key on startup
chrome.storage.local.get(['geminiApiKey'], (result) => {
  if (result.geminiApiKey) {
    geminiApiKey = result.geminiApiKey;
  }
});

// Initialize default state on install
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    console.log('[X-Noise-Canceler] Extension installed');

    // Set default values
    await chrome.storage.local.set({
      isEnabled: true,
      hiddenCount: 0,
      customBlacklist: [],
      geminiApiKey: ''
    });
  } else if (details.reason === 'update') {
    console.log('[X-Noise-Canceler] Extension updated');
  }
});

// Helper to call Gemini AI
async function analyzeTweetWithAI(text, hasVideo) {
  if (!geminiApiKey) return 'PASS'; // No API key, fallback to normal rules

  if (!text || text.trim().length < 5) return 'PASS'; // Too short to analyze properly

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${geminiApiKey}`;

    const prompt = `
You are an AI filtering assistant for a user's X (Twitter) timeline.
Your goal is to classify if the following tweet text is a shitpost, engagement bait, ad/promoted content, or purely technical/useful content.

The tweet text is: "${text}"
Has a video attached: ${hasVideo ? 'YES' : 'NO'}

Please reply with EXACTLY one of the following words and nothing else:
- HIDE: if it is explicitly wage/finance bragging ("0 to 100k", "passive income"), meaningless AI-generated slop, blatant ragebait, or pure low-effort engagement farming (e.g. repetitive "Macbook vs Thinkpad" hardware debates, "what's stopping you from coding like this"). Also hide if it has a video that is purely mindless, non-educational entertainment.
- AD: if it reads like an ad or sponsored product placement.
- KEEP: if it is a genuine technical post, a real programming question, actual code discussion, standard human conversation, or ANY tech-related media with real value. Err on the side of KEEPING a post if you are unsure if it's technical.
    `.trim();

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: prompt }]
        }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 10,
        }
      })
    });

    if (!response.ok) {
      console.error('[X-Noise-Canceler AI] Gemini API Error:', response.status);
      return 'PASS';
    }

    const data = await response.json();
    const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim().toUpperCase();

    if (resultText && (resultText.includes('HIDE') || resultText.includes('AD') || resultText.includes('KEEP'))) {
      if (resultText.includes('HIDE')) return 'HIDE';
      if (resultText.includes('AD')) return 'AD';
      if (resultText.includes('KEEP')) return 'KEEP';
    }

    return 'PASS';
  } catch (error) {
    console.error('[X-Noise-Canceler AI] Error calling Gemini:', error);
    return 'PASS';
  }
}

// Handle messages from content scripts or popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'log') {
    console.log('[X-Noise-Canceler]', message.data);
    sendResponse({ success: true });
  } else if (message.action === 'updateApiKey') {
    geminiApiKey = message.apiKey;
    console.log('[X-Noise-Canceler] API Key updated in background');
    sendResponse({ success: true });
  } else if (message.action === 'analyzeTweet') {
    analyzeTweetWithAI(message.text, message.hasVideo).then((classification) => {
      sendResponse({ classification });
    });
    return true; // Keep message channel open for async response
  } else if (message.action === 'testApiKey') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${message.apiKey}`;
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Reply OK' }] }]
      })
    })
      .then(res => {
        sendResponse({ success: res.ok });
      })
      .catch(() => {
        sendResponse({ success: false });
      });
    return true; // Keep message channel open for async response
  }
  return false;
});

// Handle tab updates (when user navigates to X)
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    const isX = tab.url.includes('twitter.com') || tab.url.includes('x.com');
    if (isX) {
      console.log('[X-Noise-Canceler] X tab loaded, content script should be active');
    }
  }
});

console.log('[X-Noise-Canceler] Background service worker started');
