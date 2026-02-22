// X-Noise-Canceler - Popup Script
// Handles popup UI interactions and state management

document.addEventListener('DOMContentLoaded', async () => {
  // DOM Elements
  const enableToggle = document.getElementById('enableToggle');
  const hiddenCountEl = document.getElementById('hiddenCount');
  const resetBtn = document.getElementById('resetBtn');
  const blacklistInput = document.getElementById('blacklistInput');
  const saveBlacklistBtn = document.getElementById('saveBlacklist');
  const feedbackLink = document.getElementById('feedbackLink');

  // State
  let isEnabled = true;
  let hiddenCount = 0;
  let customBlacklist = [];
  let geminiApiKey = '';

  // AI Elements
  const geminiApiKeyInput = document.getElementById('geminiApiKeyInput');
  const saveApiKeyBtn = document.getElementById('saveApiKey');
  const testApiKeyBtn = document.getElementById('testApiKey');
  const apiTestResult = document.getElementById('apiTestResult');

  /**
   * Load state from storage
   */
  async function loadState() {
    try {
      const result = await chrome.storage.local.get(['isEnabled', 'hiddenCount', 'customBlacklist', 'geminiApiKey']);
      isEnabled = result.isEnabled !== undefined ? result.isEnabled : true;
      hiddenCount = result.hiddenCount || 0;
      customBlacklist = result.customBlacklist || [];
      geminiApiKey = result.geminiApiKey || '';

      updateUI();
    } catch (error) {
      console.error('[X-Noise-Canceler Popup] Error loading state:', error);
    }
  }

  /**
   * Update UI based on current state
   */
  function updateUI() {
    enableToggle.checked = isEnabled;
    hiddenCountEl.textContent = hiddenCount;
    blacklistInput.value = customBlacklist.join('\n');
    geminiApiKeyInput.value = geminiApiKey;
  }

  /**
   * Save state to storage
   */
  async function saveState() {
    try {
      await chrome.storage.local.set({ isEnabled, hiddenCount, customBlacklist, geminiApiKey });
    } catch (error) {
      console.error('[X-Noise-Canceler Popup] Error saving state:', error);
    }
  }

  /**
   * Toggle filter enabled/disabled
   */
  enableToggle.addEventListener('change', async () => {
    isEnabled = enableToggle.checked;
    await saveState();

    // Notify content script
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'toggleEnabled',
          enabled: isEnabled
        });
      }
    } catch (error) {
      console.log('[X-Noise-Canceler Popup] Could not send message to content script');
    }
  });

  /**
   * Reset hidden count
   */
  resetBtn.addEventListener('click', async () => {
    hiddenCount = 0;
    await saveState();
    hiddenCountEl.textContent = '0';

    // Animate the reset
    hiddenCountEl.classList.add('pulse');
    setTimeout(() => hiddenCountEl.classList.remove('pulse'), 300);

    // Notify content script
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, { action: 'resetCount' });
      }
    } catch (error) {
      console.log('[X-Noise-Canceler Popup] Could not send message to content script');
    }
  });

  /**
   * Save custom blacklist
   */
  saveBlacklistBtn.addEventListener('click', async () => {
    const input = blacklistInput.value;
    // Split by newlines and filter empty strings
    customBlacklist = input.split('\n').map(k => k.trim()).filter(k => k.length > 0);
    await saveState();

    // Show save confirmation
    saveBlacklistBtn.textContent = 'Saved!';
    saveBlacklistBtn.classList.add('success');

    setTimeout(() => {
      saveBlacklistBtn.textContent = 'Save Keywords';
      saveBlacklistBtn.classList.remove('success');
    }, 1500);

    // Notify content script
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'updateBlacklist',
          blacklist: customBlacklist
        });
      }
    } catch (error) {
      console.log('[X-Noise-Canceler Popup] Could not send message to content script');
    }
  });

  /**
   * Feedback link handler
   */
  feedbackLink.addEventListener('click', (e) => {
    e.preventDefault();
    // Open feedback in new tab
    chrome.tabs.create({ url: 'https://twitter.com/messages/compose' });
  });

  /**
   * Save Gemini API Key
   */
  saveApiKeyBtn.addEventListener('click', async () => {
    geminiApiKey = geminiApiKeyInput.value.trim();
    await saveState();

    saveApiKeyBtn.textContent = 'Saved!';
    saveApiKeyBtn.classList.add('success');

    setTimeout(() => {
      saveApiKeyBtn.textContent = 'Save API Key';
      saveApiKeyBtn.classList.remove('success');
    }, 1500);

    // Notify background script about new API key
    try {
      chrome.runtime.sendMessage({
        action: 'updateApiKey',
        apiKey: geminiApiKey
      });
    } catch (error) {
      console.log('[X-Noise-Canceler Popup] Could not send API key to background');
    }
  });

  /**
   * Test Gemini API Key
   */
  testApiKeyBtn.addEventListener('click', async () => {
    const keyToTest = geminiApiKeyInput.value.trim();
    if (!keyToTest) {
      apiTestResult.textContent = 'Please enter an API key first.';
      apiTestResult.style.color = '#f4212e';
      return;
    }

    testApiKeyBtn.textContent = 'Testing...';
    testApiKeyBtn.disabled = true;
    apiTestResult.textContent = 'Testing API Key...';
    apiTestResult.style.color = '#8b98a5';

    try {
      const response = await chrome.runtime.sendMessage({
        action: 'testApiKey',
        apiKey: keyToTest
      });

      testApiKeyBtn.textContent = 'Test API Key';
      testApiKeyBtn.disabled = false;

      if (response && response.success) {
        apiTestResult.textContent = '✅ API Key is working!';
        apiTestResult.style.color = '#00ba7c';
      } else {
        apiTestResult.textContent = '❌ Invalid API Key or network error.';
        apiTestResult.style.color = '#f4212e';
      }
    } catch (error) {
      testApiKeyBtn.textContent = 'Test API Key';
      testApiKeyBtn.disabled = false;
      apiTestResult.textContent = '❌ Invalid API Key or network error.';
      apiTestResult.style.color = '#f4212e';
      console.error('[X-Noise-Canceler] Error testing API key:', error);
    }
  });

  /**
   * Poll for hidden count updates from content script
   */
  async function startCountPolling() {
    setInterval(async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          const response = await chrome.tabs.sendMessage(tab.id, { action: 'getStats' });
          if (response && response.hiddenCount !== undefined) {
            hiddenCount = response.hiddenCount;
            hiddenCountEl.textContent = hiddenCount;
          }
        }
      } catch (error) {
        // Silently ignore - content script may not be loaded
      }
    }, 2000);
  }

  // Initialize
  await loadState();
  startCountPolling();
});
