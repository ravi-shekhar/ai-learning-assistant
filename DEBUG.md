# Debug Guide for YouTube Learning Assistant

## Common Issues and Solutions

### Issue: "Learn about this" button appears but nothing happens when clicked

**Debugging Steps:**

1. **Check Browser Console:**
   - Open Chrome DevTools (F12)
   - Go to Console tab
   - Look for error messages when clicking "Learn about this"

2. **Expected Console Output:**
   ```
   📤 Iframe loaded, sending selected text: [your selected text]
   🟢 Popup received message: SELECTED_TEXT
   📥 Processing selected text: [your selected text]
   🔄 Showing loading state and requesting content
   📋 Requesting comprehensive learning content for: [your selected text]
   ```

3. **Check Extension Loading:**
   - Go to `chrome://extensions/`
   - Ensure "YouTube Learning Assistant" is enabled
   - Click "Reload" if you made any changes
   - Check for any error messages

4. **Test API Key Configuration:**
   - Click the extension icon in toolbar
   - Click "Configure API Key"
   - Enter a valid Gemini API key
   - Save and try again

5. **Check Permissions:**
   - Extension needs "activeTab" and "scripting" permissions
   - Make sure you're on a regular webpage (not chrome:// pages)

### Issue: Extension icon not visible

**Solution:**
- Click the puzzle piece icon in Chrome toolbar
- Pin the "YouTube Learning Assistant" extension

### Issue: API errors or no content

**Check:**
1. Valid Gemini API key is configured
2. Internet connection is working
3. Gemini API quota hasn't been exceeded

### Issue: Popup appears but shows default state

**Common Causes:**
1. Text selection was too short (< 2 characters)
2. Message passing between content script and popup failed
3. API request failed

**Debug:**
- Check console for error messages
- Try selecting different text
- Ensure API key is properly configured

## Manual Testing Steps

1. **Test Text Selection:**
   - Go to any webpage (e.g., Wikipedia article)
   - Select some text (at least 3+ characters)
   - Look for blue "Learn about this" indicator
   - Click the indicator

2. **Expected Behavior:**
   - Popup should appear with loading spinner
   - After 5-15 seconds, should show comprehensive learning content
   - Should include videos, summary, and additional resources

3. **Test Different Text Types:**
   - Try technical terms
   - Try common phrases  
   - Try longer paragraphs

## Console Debug Commands

Open browser console and run these to check extension state:

```javascript
// Check if content script is loaded
console.log('Learning Assistant:', window.learningAssistant);

// Check extension permissions
chrome.permissions.getAll(console.log);

// Check stored API key (run in extension context)
chrome.storage.local.get(['geminiApiKey'], console.log);
```

## File Structure Check

Ensure all files are present:
```
youtube-learning-assistant/
├── manifest.json
├── background.js
├── content.js
├── content.css
├── popup.html
├── popup.js
├── popup.css
├── options.html
├── options.js
├── options.css
└── icons/
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    └── icon128.png
```

## Version Information

- Extension Version: 1.0.0
- Manifest Version: 3
- Chrome API: Scripting, Storage, ActiveTab
- AI Provider: Google Gemini API

## Support

If issues persist:
1. Check all console error messages
2. Verify API key is valid and has quota
3. Test on different websites
4. Try reloading the extension
5. Clear browser cache and cookies