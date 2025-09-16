# 📦 Installation Guide - YouTube Learning Assistant

Follow this step-by-step guide to install and set up your AI-powered learning companion.

## 🔧 Prerequisites

- **Google Chrome** (version 88 or higher)
- **Google Account** (for Gemini API access)
- **Internet Connection** (for AI features)

## 📥 Installation Steps

### Step 1: Download the Extension

**Option A: Clone from Repository**
```bash
git clone https://github.com/your-username/youtube-learning-assistant.git
cd youtube-learning-assistant
```

**Option B: Download ZIP**
1. Download the extension files as a ZIP
2. Extract to a folder on your computer
3. Remember the folder location

### Step 2: Load Extension in Chrome

1. **Open Chrome Extensions Page**
   - Navigate to `chrome://extensions/`
   - Or click the three dots menu → More Tools → Extensions

2. **Enable Developer Mode**
   - Toggle "Developer mode" switch in the top-right corner
   - You should see additional buttons appear

3. **Load the Extension**
   - Click "Load unpacked" button
   - Navigate to your `youtube-learning-assistant` folder
   - Select the folder and click "Open"

4. **Verify Installation**
   - You should see the extension appear in your extensions list
   - The brain icon 🧠 should appear in your Chrome toolbar
   - Extension status should show "Enabled"

### Step 3: Get Your Google Gemini API Key

1. **Visit Google AI Studio**
   - Go to [https://makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey)
   - Sign in with your Google account

2. **Create API Key**
   - Click "Create API Key" button
   - Select an existing Google Cloud project or create a new one
   - Wait for the key to be generated

3. **Copy Your Key**
   - Copy the entire API key (it starts with "AIza...")
   - Keep it secure - don't share it publicly
   - You can regenerate it later if needed

### Step 4: Configure the Extension

1. **Open Extension Options**
   - Click the extension icon in your toolbar
   - Click "⚙️ Configure API Key" button
   - Or right-click the extension icon → Options

2. **Enter Your API Key**
   - Paste your API key in the text field
   - Click "🧪 Test API Key" to verify it works
   - You should see "✅ API key is working correctly!"

3. **Save Configuration**
   - Click "💾 Save Configuration"
   - Your key is now stored locally and securely

## ✅ Verification & Testing

### Test Basic Functionality

1. **Visit Any Website**
   - Go to Wikipedia, a news site, or any page with text
   - Example: [https://en.wikipedia.org/wiki/Artificial_intelligence](https://en.wikipedia.org/wiki/Artificial_intelligence)

2. **Select Text**
   - Highlight any interesting term or phrase
   - Example: select "machine learning" or "neural networks"
   - A learning indicator should appear

3. **Get Recommendations**
   - Click the learning indicator
   - A popup should appear with loading animation
   - After a few seconds, you should see 5 YouTube video recommendations

4. **Try AI Summary**
   - Click "✨ Get AI Summary" button
   - The popup should expand with detailed information
   - You should see key points and additional resources

### Test Advanced Features

- **Drag the Popup**: Click and drag the header to move the popup around
- **Multiple Selections**: Try selecting different text on the same page
- **Different Websites**: Test on various sites to ensure compatibility
- **Mobile View**: Resize your browser window to test responsiveness

## 🚨 Troubleshooting

### Extension Not Loading
```
❌ Problem: Extension doesn't appear after loading
✅ Solution: 
   - Ensure you selected the correct folder
   - Check that manifest.json is in the root folder
   - Try refreshing the extensions page
   - Disable and re-enable the extension
```

### API Key Issues
```
❌ Problem: "API key test failed" or "Invalid API key"
✅ Solution:
   - Double-check you copied the entire key
   - Remove any extra spaces or characters
   - Ensure your Google Cloud project has Gemini API enabled
   - Try generating a new API key

❌ Problem: "models/gemini-pro is not found" error
✅ Solution:
   - This extension uses Gemini 1.5 Flash model
   - Ensure your API key has access to the latest models
   - Try regenerating your API key from Google AI Studio
```

### No Video Recommendations
```
❌ Problem: Popup shows loading forever or error message
✅ Solution:
   - Check your internet connection
   - Verify your API key is working in options
   - Try selecting shorter text (under 100 characters)
   - Look for error messages in browser console (F12)
```

### Popup Not Appearing
```
❌ Problem: No indicator appears when selecting text
✅ Solution:
   - Refresh the webpage and try again
   - Check if extension is enabled in chrome://extensions/
   - Try selecting more substantial text (at least 3 characters)
   - Ensure you're not in an iframe or special page
```

## 🔄 Updating the Extension

When new versions are released:

1. **Download New Version**
   - Get the latest files from the repository
   - Or pull latest changes if using git

2. **Reload Extension**
   - Go to `chrome://extensions/`
   - Find YouTube Learning Assistant
   - Click the reload icon 🔄

3. **Verify Update**
   - Check the version number in extension details
   - Test functionality to ensure everything works

## 🛡️ Security Notes

### API Key Security
- ✅ Your API key is stored locally in Chrome
- ✅ Never transmitted to third-party servers
- ✅ Only used for direct Gemini API calls
- ⚠️ Don't share your API key publicly
- ⚠️ Regenerate if you suspect compromise

### Privacy Protection
- ✅ No usage tracking or analytics
- ✅ Selected text not stored permanently
- ✅ All processing happens locally or via Google API
- ✅ No account creation required

## 📞 Getting Help

If you encounter issues:

1. **Check Console Logs**
   - Press F12 to open Developer Tools
   - Go to Console tab
   - Look for error messages in red

2. **Verify Permissions**
   - Ensure the extension has necessary permissions
   - Check chrome://extensions/ for permission warnings

3. **Report Issues**
   - Include your Chrome version
   - Describe the exact steps that failed
   - Attach console logs if possible
   - Mention the website where it failed

## 🎉 You're Ready!

Congratulations! Your AI-powered YouTube Learning Assistant is now ready to enhance your browsing and learning experience. 

**Start learning by:**
- Selecting any text that interests you
- Discovering curated YouTube videos
- Getting AI-powered summaries
- Exploring new topics effortlessly

Happy learning! 🚀📚🧠