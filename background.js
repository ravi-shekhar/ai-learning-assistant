// Background service worker for handling Gemini API calls and extension logic
class LearningAssistantBackground {
    constructor() {
        this.GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';
        this.incognitoSessions = new Map(); // Store API keys for incognito sessions
        this.isEnabled = true; // Default enabled state
        this.init();
    }

    init() {
        // Initialize extension state
        this.initializeExtensionState();
        
        // Listen for extension installation
        chrome.runtime.onInstalled.addListener(this.handleInstalled.bind(this));
        
        // Listen for messages from content scripts and popup
        chrome.runtime.onMessage.addListener(this.handleMessage.bind(this));
        
        // Listen for extension icon clicks for toggle functionality
        chrome.action.onClicked.addListener(this.handleToggleClick.bind(this));
        
        // Listen for incognito context changes
        chrome.tabs.onRemoved.addListener(this.handleTabRemoved.bind(this));
        chrome.windows.onRemoved.addListener(this.handleWindowRemoved.bind(this));
    }

    // Detect if we're in incognito context
    async isIncognitoContext(sender = null) {
        try {
            if (sender?.tab?.incognito) {
                return true;
            }
            
            // Fallback: check if any incognito windows exist
            const windows = await chrome.windows.getAll();
            return windows.some(window => window.incognito);
        } catch (error) {
            console.log('Could not detect incognito context:', error);
            return false;
        }
    }

    // Get session ID for incognito storage
    getIncognitoSessionId(sender) {
        if (sender?.tab?.windowId) {
            return `incognito_${sender.tab.windowId}`;
        }
        return 'incognito_default';
    }

    // Clean up incognito session data
    handleTabRemoved(tabId, removeInfo) {
        // Clean up when incognito tabs/windows are closed
        if (removeInfo.isWindowClosing) {
            const sessionId = `incognito_${removeInfo.windowId}`;
            this.incognitoSessions.delete(sessionId);
            console.log('🔒 Cleaned up incognito session:', sessionId);
        }
    }

    handleWindowRemoved(windowId) {
        const sessionId = `incognito_${windowId}`;
        this.incognitoSessions.delete(sessionId);
        console.log('🔒 Cleaned up incognito window session:', sessionId);
    }

    handleInstalled(details) {
        if (details.reason === 'install') {
            // Set default enabled state on first install
            this.setExtensionEnabled(true);
            // Open options page on first install
            chrome.runtime.openOptionsPage();
        }
    }

    handleMessage(request, sender, sendResponse) {
        console.log('🚀 Background script received message:', request.type, request.topic || '');
        
        (async () => {
            try {
                const isIncognito = await this.isIncognitoContext(sender);
                console.log(isIncognito ? '🔒 Incognito mode detected' : '🌐 Regular mode');
                
                switch (request.type) {
                    case 'CHECK_EXTENSION_STATE':
                        console.log('🔍 Checking extension state');
                        sendResponse({
                            success: true,
                            enabled: this.isEnabled,
                            isIncognito
                        });
                        break;
                        
                    case 'GET_VIDEOS':
                        if (!this.isEnabled) {
                            console.log('🚫 Extension disabled - blocking video request');
                            sendResponse({
                                success: false,
                                error: 'Extension is currently disabled. Click the extension icon to enable it.',
                                extensionDisabled: true
                            });
                            break;
                        }
                        console.log('📺 Getting videos for:', request.topic);
                        try {
                            const videos = await this.getVideoRecommendations(request.topic, 0, sender);
                            console.log('✅ Videos retrieved:', videos.length);
                            sendResponse({ success: true, data: videos });
                        } catch (videoError) {
                            console.error('❌ Failed to get videos:', videoError.message);
                            sendResponse({
                                success: false,
                                error: videoError.message.includes('API key')
                                    ? (isIncognito
                                        ? 'Incognito Mode: API key needed for this session. Please configure it when prompted.'
                                        : 'Gemini API key not configured. Please configure your API key in extension settings.')
                                    : `Failed to get AI video recommendations: ${videoError.message}`,
                                isIncognito,
                                needsApiKey: videoError.message.includes('API key')
                            });
                        }
                        break;
                        
                    case 'GET_SUMMARY':
                        if (!this.isEnabled) {
                            console.log('🚫 Extension disabled - blocking summary request');
                            sendResponse({
                                success: false,
                                error: 'Extension is currently disabled. Click the extension icon to enable it.',
                                extensionDisabled: true
                            });
                            break;
                        }
                        console.log('📋 Getting summary for:', request.topic);
                        try {
                            const summary = await this.getSummary(request.topic, sender);
                            console.log('✅ Summary retrieved');
                            sendResponse({ success: true, data: summary });
                        } catch (summaryError) {
                            console.error('❌ Failed to get summary:', summaryError.message);
                            sendResponse({
                                success: false,
                                error: summaryError.message.includes('API key')
                                    ? (isIncognito
                                        ? 'Incognito Mode: API key needed for this session. Please configure it when prompted.'
                                        : 'Gemini API key not configured. Please configure your API key in extension settings.')
                                    : `Failed to get AI summary: ${summaryError.message}`,
                                isIncognito,
                                needsApiKey: summaryError.message.includes('API key')
                            });
                        }
                        break;
                        
                    case 'CHECK_API_KEY':
                        const hasKey = await this.checkApiKey(sender);
                        console.log('🔑 API key check:', hasKey ? 'Found' : 'Not found');
                        sendResponse({
                            success: true,
                            hasKey,
                            isIncognito
                        });
                        break;
                        
                    case 'SET_INCOGNITO_API_KEY':
                        if (isIncognito && request.apiKey) {
                            const sessionId = this.getIncognitoSessionId(sender);
                            this.incognitoSessions.set(sessionId, request.apiKey);
                            console.log('🔒 API key set for incognito session:', sessionId);
                            sendResponse({ success: true });
                        } else {
                            sendResponse({ success: false, error: 'Invalid incognito API key request' });
                        }
                        break;
                        
                    case 'OPEN_OPTIONS':
                        if (isIncognito) {
                            // In incognito, we need to handle API key differently
                            sendResponse({
                                success: false,
                                error: 'Settings page not available in incognito mode. API key will be requested when needed.',
                                isIncognito: true
                            });
                        } else {
                            chrome.runtime.openOptionsPage();
                            sendResponse({ success: true });
                        }
                        break;
                        
                    default:
                        console.log('❌ Unknown request type:', request.type);
                        sendResponse({ success: false, error: 'Unknown request type' });
                }
            } catch (error) {
                console.error('💥 Background script error:', error);
                sendResponse({ success: false, error: error.message });
            }
        })();
        
        return true; // Keep message channel open for async response
    }

    // Initialize extension state from storage
    async initializeExtensionState() {
        try {
            const result = await chrome.storage.local.get(['extensionEnabled']);
            this.isEnabled = result.extensionEnabled !== undefined ? result.extensionEnabled : true;
            console.log('🔧 Extension initialized - enabled:', this.isEnabled);
            await this.updateIcon();
        } catch (error) {
            console.error('❌ Error initializing extension state:', error);
            this.isEnabled = true; // Default to enabled on error
            await this.updateIcon();
        }
    }

    // Handle toolbar icon click for toggle functionality
    async handleToggleClick(tab) {
        console.log('🎯 Extension icon clicked - toggling state');
        await this.toggleExtension();
    }

    // Toggle extension enabled/disabled state
    async toggleExtension() {
        try {
            this.isEnabled = !this.isEnabled;
            console.log('🔄 Extension toggled to:', this.isEnabled ? 'ENABLED' : 'DISABLED');
            
            // Persist state
            await this.setExtensionEnabled(this.isEnabled);
            
            // Update visual feedback
            await this.updateIcon();
            
            // Notify all content scripts of state change
            await this.notifyContentScripts();
            
        } catch (error) {
            console.error('❌ Error toggling extension:', error);
        }
    }

    // Set extension enabled state and persist it
    async setExtensionEnabled(enabled) {
        try {
            this.isEnabled = enabled;
            await chrome.storage.local.set({ extensionEnabled: enabled });
            console.log('💾 Extension state saved:', enabled ? 'ENABLED' : 'DISABLED');
        } catch (error) {
            console.error('❌ Error saving extension state:', error);
        }
    }

    // Update extension icon based on current state
    async updateIcon() {
        try {
            const iconPath = this.isEnabled ? {
                "16": "icons/icon16.png",
                "32": "icons/icon32.png",
                "48": "icons/icon48.png",
                "128": "icons/icon128.png"
            } : {
                "16": "icons/icon16-disabled.png",
                "32": "icons/icon32-disabled.png",
                "48": "icons/icon48-disabled.png",
                "128": "icons/icon128-disabled.png"
            };

            // Fallback to regular icons with opacity if disabled icons don't exist
            const fallbackIconPath = {
                "16": "icons/icon16.png",
                "32": "icons/icon32.png",
                "48": "icons/icon48.png",
                "128": "icons/icon128.png"
            };

            await chrome.action.setIcon({
                path: this.isEnabled ? iconPath : fallbackIconPath
            });

            // Set title to show current state
            const title = this.isEnabled
                ? 'AI Learning Assistant (Click to disable)'
                : 'AI Learning Assistant - DISABLED (Click to enable)';
            
            await chrome.action.setTitle({ title });

            // Add badge text for disabled state
            await chrome.action.setBadgeText({
                text: this.isEnabled ? '' : 'OFF'
            });

            await chrome.action.setBadgeBackgroundColor({
                color: '#dc2626' // Red color for disabled state
            });

            console.log('🎨 Icon updated for state:', this.isEnabled ? 'ENABLED' : 'DISABLED');
        } catch (error) {
            console.error('❌ Error updating icon:', error);
        }
    }

    // Notify all content scripts of state change
    async notifyContentScripts() {
        try {
            const tabs = await chrome.tabs.query({});
            for (const tab of tabs) {
                try {
                    await chrome.tabs.sendMessage(tab.id, {
                        type: 'EXTENSION_STATE_CHANGED',
                        enabled: this.isEnabled
                    });
                } catch (error) {
                    // Ignore errors for tabs without content scripts
                }
            }
            console.log('📢 Notified all content scripts of state change');
        } catch (error) {
            console.error('❌ Error notifying content scripts:', error);
        }
    }

    // Legacy method for backward compatibility - now shows state instead of popup
    async handleActionClick(tab) {
        // This method is kept for backward compatibility but now handled by handleToggleClick
        await this.handleToggleClick(tab);
    }

    async getApiKey(sender = null) {
        const isIncognito = await this.isIncognitoContext(sender);
        
        if (isIncognito) {
            // In incognito mode, use session storage
            const sessionId = this.getIncognitoSessionId(sender);
            const sessionKey = this.incognitoSessions.get(sessionId);
            
            if (sessionKey) {
                console.log('🔒 Using incognito session API key');
                return sessionKey;
            }
            
            console.log('🔒 No API key found for incognito session');
            return null;
        } else {
            // Regular mode - use persistent storage
            const result = await chrome.storage.local.get(['geminiApiKey']);
            return result.geminiApiKey;
        }
    }

    async checkApiKey(sender = null) {
        const apiKey = await this.getApiKey(sender);
        return !!apiKey && apiKey.length > 0;
    }

    async makeGeminiRequest(prompt, sender = null) {
        const apiKey = await this.getApiKey(sender);
        const isIncognito = await this.isIncognitoContext(sender);
        
        if (!apiKey) {
            const errorMessage = isIncognito
                ? 'API key not configured for this incognito session. Please enter your Gemini API key when prompted.'
                : 'API key not configured. Please configure your Gemini API key in the extension options.';
            throw new Error(errorMessage);
        }

        // Add timeout to prevent hanging
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

        try {
            const response = await fetch(`${this.GEMINI_API_BASE}?key=${apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{
                            text: prompt
                        }]
                    }],
                    generationConfig: {
                        temperature: 0.7,
                        topK: 40,
                        topP: 0.95,
                        maxOutputTokens: 1024,
                    }
                }),
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.error?.message || response.statusText;
                
                // Handle specific API errors
                if (response.status === 429 || errorMessage.includes('overloaded')) {
                    throw new Error('The Gemini API is currently overloaded. Showing fallback results.');
                } else if (response.status === 503) {
                    throw new Error('Gemini API is temporarily unavailable. Showing fallback results.');
                }
                
                throw new Error(`API request failed: ${response.status} ${errorMessage}`);
            }

            const data = await response.json();
            if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
                throw new Error('Invalid response format from Gemini API');
            }

            return data.candidates[0].content.parts[0].text;
        } catch (error) {
            clearTimeout(timeoutId);
            if (error.name === 'AbortError') {
                throw new Error('Request timed out. Please try again.');
            }
            throw error;
        }
    }

    async getVideoRecommendations(topic, retryCount = 0, sender = null) {
        console.log('🎯 Getting AI video recommendations for:', topic, retryCount > 0 ? `(retry ${retryCount})` : '');
        
        // Check API key first - if no key, fail fast
        const hasKey = await this.checkApiKey(sender);
        const isIncognito = await this.isIncognitoContext(sender);
        
        if (!hasKey) {
            console.error('❌ No API key found - cannot get AI recommendations');
            const errorMessage = isIncognito
                ? 'Gemini API key not configured for this incognito session. Please configure your API key when prompted.'
                : 'Gemini API key not configured. Please configure your API key in the extension options.';
            throw new Error(errorMessage);
        }
        
        console.log('✅ API key found, proceeding with AI request');
        
        // After 3 attempts, give up and throw error (reduced from 5)
        if (retryCount >= 3) {
            console.log('❌ Max retries reached after 3 attempts');
            throw new Error('Unable to get AI video recommendations after 3 attempts. The Gemini API may be overloaded or unavailable.');
        }
        
        const prompt = `I am learning about "${topic}". Please recommend the top 5 YouTube videos to understand it in depth. Please include the video clickable links.

Return ONLY valid JSON in this exact format - no other text:

{
  "videos": [
    {
      "title": "Video title here",
      "channel": "Channel name here",
      "url": "https://www.youtube.com/watch?v=video_id",
      "reason": "Why this helps"
    },
    {
      "title": "Video title here",
      "channel": "Channel name here",
      "url": "https://www.youtube.com/watch?v=video_id",
      "reason": "Why this helps"
    },
    {
      "title": "Video title here",
      "channel": "Channel name here",
      "url": "https://www.youtube.com/watch?v=video_id",
      "reason": "Why this helps"
    },
    {
      "title": "Video title here",
      "channel": "Channel name here",
      "url": "https://www.youtube.com/watch?v=video_id",
      "reason": "Why this helps"
    },
    {
      "title": "Video title here",
      "channel": "Channel name here",
      "url": "https://www.youtube.com/watch?v=video_id",
      "reason": "Why this helps"
    }
  ]
}

Critical: Return ONLY the JSON object above with no additional text, explanations, or markdown formatting.`;

        try {
            console.log('📡 Making Gemini API request (attempt', retryCount + 1, ')...');
            console.log('🔗 Using API endpoint:', this.GEMINI_API_BASE);
            
            // Use the full timeout from makeGeminiRequest (30 seconds) - no additional timeout race
            const response = await this.makeGeminiRequest(prompt, sender);
            console.log('✅ Gemini API response received, length:', response.length);
            console.log('📝 Response preview:', response.substring(0, 500) + '...');
            
            // Extract JSON from response with multiple fallback methods
            let parsedResponse;
            let jsonText = response.trim();
            
            console.log('🔍 Attempting to parse AI JSON response...');
            console.log('📝 Raw response length:', response.length);
            
            // Try parsing the response directly first
            try {
                parsedResponse = JSON.parse(jsonText);
                console.log('✅ Direct JSON parse successful');
            } catch (directError) {
                console.log('⚠️ Direct parse failed, trying extraction methods');
                
                // Try to find JSON between code blocks
                let codeBlockMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
                if (codeBlockMatch) {
                    try {
                        parsedResponse = JSON.parse(codeBlockMatch[1].trim());
                        console.log('✅ Code block JSON parse successful');
                    } catch (codeBlockError) {
                        console.log('⚠️ Code block parse failed');
                    }
                }
                
                // Try to find JSON in the response using regex
                if (!parsedResponse) {
                    let jsonMatch = response.match(/\{[\s\S]*\}/);
                    if (jsonMatch) {
                        try {
                            parsedResponse = JSON.parse(jsonMatch[0]);
                            console.log('✅ Regex extraction JSON parse successful');
                        } catch (regexError) {
                            console.log('⚠️ Regex extraction parse failed');
                        }
                    }
                }
                
                // If all parsing attempts failed, try to extract video info manually
                if (!parsedResponse) {
                    console.log('🔧 Attempting manual video extraction from AI response');
                    parsedResponse = this.extractVideosFromText(response, topic);
                    if (!parsedResponse) {
                        console.error('❌ All parsing attempts failed');
                        console.error('📝 Response content:', response.substring(0, 1000) + '...');
                        throw new Error('AI response contains invalid JSON format');
                    }
                }
            }
            
            if (!parsedResponse.videos || !Array.isArray(parsedResponse.videos)) {
                console.warn('⚠️ Invalid AI response format, parsed response:', parsedResponse);
                // Try manual extraction as fallback
                console.log('🔧 Attempting manual extraction due to invalid format');
                const manualResult = this.extractVideosFromText(response, topic);
                if (manualResult && manualResult.videos) {
                    parsedResponse = manualResult;
                } else {
                    throw new Error('AI response format invalid - no videos array');
                }
            }
            
            // Process AI-provided videos
            const videos = parsedResponse.videos.slice(0, 5);
            if (videos.length === 0) {
                console.warn('⚠️ AI provided empty videos list');
                throw new Error('AI provided no video recommendations');
            }
            
            // Process and validate YouTube URLs with metadata fetching
            const processedVideos = await Promise.all(videos.map(async (video) => {
                // Use URL from AI response if available, otherwise mark as search URL
                if (!video.url) {
                    const searchQuery = video.channel
                        ? `${video.title} ${video.channel}`
                        : video.title;
                    video.url = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
                    video.isSearchUrl = true;
                    console.log(`⚠️ Video "${video.title}": No direct URL provided, marked as search URL`);
                    return video;
                }

                // Check if it's a direct YouTube video URL
                if (this.validateVideoUrl(video.url)) {
                    video.isDirectUrl = true;
                    console.log(`✅ Video "${video.title}": Direct YouTube URL confirmed`);
                    
                    // Try to fetch metadata for direct URLs
                    try {
                        const metadata = await this.fetchYouTubeMetadata(video.url);
                        if (metadata) {
                            video.metadata = metadata;
                            // Update channel name if not provided or different
                            if (!video.channel || video.channel === 'YouTube Creator') {
                                video.channel = metadata.channelName || video.channel;
                            }
                        }
                    } catch (error) {
                        console.warn('Failed to fetch metadata for:', video.url, error.message);
                        // Continue with original video data if metadata fetch fails
                    }
                } else {
                    // Not a direct video URL, mark as search URL
                    video.isSearchUrl = true;
                    console.log(`⚠️ Video "${video.title}": Not a direct video URL, marked as search URL`);
                }

                return video;
            }));
            
            // Filter to only include videos with direct URLs
            const result = processedVideos.filter(video => {
                const hasDirectUrl = video.isDirectUrl === true;
                if (!hasDirectUrl) {
                    console.log(`🚫 Filtering out video "${video.title}": No direct URL available`);
                }
                return hasDirectUrl;
            });
            
            console.log('🎉 Successfully got', result.length, 'AI video recommendations!');
            return result;
            
        } catch (error) {
            console.error('💥 Error getting AI video recommendations (attempt', retryCount + 1, '):', error.message);
            
            // Check if this is a retryable error
            const isRetryableError =
                error.message.includes('timeout') ||
                error.message.includes('overloaded') ||
                error.message.includes('503') ||
                error.message.includes('429') ||
                error.message.includes('format invalid') ||
                error.message.includes('JSON');
            
            if (isRetryableError && retryCount < 2) {
                const retryDelay = (retryCount + 1) * 2000; // 2s, 4s
                console.log(`🔄 Retrying in ${retryDelay/1000} seconds... (attempt ${retryCount + 2}/3)`);
                await new Promise(resolve => setTimeout(resolve, retryDelay));
                return this.getVideoRecommendations(topic, retryCount + 1);
            }
            
            // If it's not retryable or we've exhausted retries, throw the error up
            console.log('❌ Cannot get AI recommendations:', error.message);
            throw error;
        }
    }


    extractVideosFromText(response, topic) {
        console.log('🔧 Attempting manual video extraction from text response');
        
        try {
            // Try to extract video information using pattern matching
            const videos = [];
            
            // Look for patterns like "Title: ... Channel: ... Reason: ..."
            const titlePattern = /(?:title|video):\s*["']?([^"'\n]+)["']?/gi;
            const channelPattern = /(?:channel|creator|author):\s*["']?([^"'\n]+)["']?/gi;
            const reasonPattern = /(?:reason|why|helpful):\s*["']?([^"'\n]+)["']?/gi;
            
            let titleMatch, channelMatch, reasonMatch;
            let videoCount = 0;
            
            // Reset regex lastIndex
            titlePattern.lastIndex = 0;
            channelPattern.lastIndex = 0;
            reasonPattern.lastIndex = 0;
            
            while ((titleMatch = titlePattern.exec(response)) && videoCount < 5) {
                const title = titleMatch[1].trim();
                
                // Try to find corresponding channel and reason
                channelMatch = channelPattern.exec(response);
                reasonMatch = reasonPattern.exec(response);
                
                const channel = channelMatch ? channelMatch[1].trim() : 'YouTube Creator';
                const reason = reasonMatch ? reasonMatch[1].trim() : `Great for learning about ${topic}`;
                
                videos.push({
                    title: title,
                    channel: channel,
                    reason: reason
                });
                
                videoCount++;
            }
            
            // If we didn't find enough structured videos, create some based on the topic
            if (videos.length === 0) {
                console.log('🔧 No structured data found, creating topic-based recommendations');
                videos.push(
                    {
                        title: `${topic} Explained - Complete Guide`,
                        channel: 'Educational YouTube',
                        reason: 'Comprehensive overview of the topic'
                    },
                    {
                        title: `${topic} Tutorial for Beginners`,
                        channel: 'Learning Channel',
                        reason: 'Perfect introduction for newcomers'
                    },
                    {
                        title: `Advanced ${topic} Concepts`,
                        channel: 'Expert Content',
                        reason: 'Deep dive into advanced aspects'
                    },
                    {
                        title: `${topic} - Real World Examples`,
                        channel: 'Practical Learning',
                        reason: 'Practical applications and examples'
                    },
                    {
                        title: `${topic} Q&A and Common Mistakes`,
                        channel: 'Educational Tips',
                        reason: 'Common questions and troubleshooting'
                    }
                );
            }
            
            console.log('✅ Manual extraction created', videos.length, 'video recommendations');
            return { videos: videos.slice(0, 5) };
            
        } catch (error) {
            console.error('❌ Manual extraction failed:', error);
            return null;
        }
    }

    async getSummary(topic, sender = null) {
        console.log('Getting comprehensive summary with videos for:', topic);
        
        const prompt = `I am learning about "${topic}". Please provide a comprehensive learning guide with:

1. A detailed explanation to teach the topic in depth
2. Historical context and background
3. Key concepts and practical applications
4. Top 5 YouTube videos to understand it in depth (MUST include direct YouTube video links)
5. Top articles with clickable links for further learning
6. Additional learning resources

IMPORTANT: For YouTube videos, you MUST provide DIRECT video URLs in the format "https://www.youtube.com/watch?v=ACTUAL_VIDEO_ID" - NOT search URLs or generic links.

Return ONLY valid JSON in this exact format:

{
  "summary": "Detailed in-depth explanation of the topic (3-4 paragraphs)",
  "history": "Historical context and background of the topic",
  "keyPoints": [
    "Key concept 1",
    "Key concept 2",
    "Key concept 3"
  ],
  "videos": [
    {
      "title": "Actual YouTube video title",
      "channel": "Actual YouTube channel name",
      "url": "https://www.youtube.com/watch?v=REAL_VIDEO_ID",
      "reason": "Why this specific video helps with learning"
    },
    {
      "title": "Actual YouTube video title",
      "channel": "Actual YouTube channel name",
      "url": "https://www.youtube.com/watch?v=REAL_VIDEO_ID",
      "reason": "Why this specific video helps with learning"
    },
    {
      "title": "Actual YouTube video title",
      "channel": "Actual YouTube channel name",
      "url": "https://www.youtube.com/watch?v=REAL_VIDEO_ID",
      "reason": "Why this specific video helps with learning"
    },
    {
      "title": "Actual YouTube video title",
      "channel": "Actual YouTube channel name",
      "url": "https://www.youtube.com/watch?v=REAL_VIDEO_ID",
      "reason": "Why this specific video helps with learning"
    },
    {
      "title": "Actual YouTube video title",
      "channel": "Actual YouTube channel name",
      "url": "https://www.youtube.com/watch?v=REAL_VIDEO_ID",
      "reason": "Why this specific video helps with learning"
    }
  ],
  "topArticles": [
    {
      "title": "Article title",
      "url": "https://actual-clickable-link.com",
      "description": "Brief description of what this article covers"
    }
  ],
  "resources": [
    {
      "title": "Additional resource title",
      "url": "https://clickable-resource-link.com",
      "type": "article/documentation/course"
    }
  ]
}

Critical:
1. Return ONLY the JSON object above with no additional text, explanations, or markdown formatting
2. Ensure ALL video URLs are direct YouTube links (https://www.youtube.com/watch?v=VIDEO_ID) not search URLs
3. Use real existing YouTube videos for the topic "${topic}"`;

        try {
            console.log('Making Gemini API request for comprehensive summary...');
            const response = await this.makeGeminiRequest(prompt, sender);
            console.log('Summary response received, length:', response.length);
            
            // Use the same robust parsing logic as videos
            let parsedResponse;
            let jsonText = response.trim();
            
            console.log('🔍 Attempting to parse summary JSON response...');
            
            // Try parsing the response directly first
            try {
                parsedResponse = JSON.parse(jsonText);
                console.log('✅ Direct JSON parse successful for summary');
            } catch (directError) {
                console.log('⚠️ Direct parse failed, trying extraction methods');
                
                // Try to find JSON between code blocks
                let codeBlockMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
                if (codeBlockMatch) {
                    try {
                        parsedResponse = JSON.parse(codeBlockMatch[1].trim());
                        console.log('✅ Code block JSON parse successful for summary');
                    } catch (codeBlockError) {
                        console.log('⚠️ Code block parse failed');
                    }
                }
                
                // Try to find JSON in the response using regex
                if (!parsedResponse) {
                    let jsonMatch = response.match(/\{[\s\S]*\}/);
                    if (jsonMatch) {
                        try {
                            parsedResponse = JSON.parse(jsonMatch[0]);
                            console.log('✅ Regex extraction JSON parse successful for summary');
                        } catch (regexError) {
                            console.log('⚠️ Regex extraction parse failed');
                        }
                    }
                }
                
                // If all parsing attempts failed, use fallback
                if (!parsedResponse) {
                    console.error('❌ All JSON parsing attempts failed for summary');
                    console.error('📝 Response content:', response.substring(0, 1000) + '...');
                    return this.getFallbackSummary(topic);
                }
            }
            
            // Validate and process the parsed response
            if (!parsedResponse || typeof parsedResponse !== 'object') {
                console.warn('⚠️ Invalid parsed response structure, using fallback');
                return this.getFallbackSummary(topic);
            }
            
            // Ensure required fields exist with defaults only if missing
            if (!parsedResponse.summary) {
                parsedResponse.summary = `${topic} is an important concept worth exploring in depth.`;
            }
            
            // Preserve history field if it exists from AI response
            if (!parsedResponse.history) {
                parsedResponse.history = `The historical development of ${topic} encompasses various milestones and contributions that have shaped our current understanding of this important concept.`;
            }
            
            // Process videos with preference for direct YouTube URLs from AI
            if (parsedResponse.videos && Array.isArray(parsedResponse.videos)) {
                try {
                    console.log('🔍 Processing', parsedResponse.videos.length, 'videos from AI response');
                    const processedVideos = await Promise.all(parsedResponse.videos.map(async (video, index) => {
                        if (!video || typeof video !== 'object') {
                            console.log(`❌ Video ${index + 1}: Invalid video object, skipping`);
                            return null; // Skip invalid videos
                        }
                        
                        // Ensure basic video properties
                        video.title = video.title || `${topic} Educational Video`;
                        video.channel = video.channel || 'Educational Channel';
                        video.reason = video.reason || `Helpful for learning about ${topic}`;
                        
                        // Enhanced URL validation and processing
                        if (!video.url) {
                            console.log(`⚠️ Video ${index + 1} (${video.title}): No URL provided by AI - marked as search URL`);
                            const searchQuery = video.channel !== 'Educational Channel'
                                ? `"${video.title}" ${video.channel}`
                                : `"${video.title}" ${topic}`;
                            video.url = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
                            video.isSearchUrl = true;
                            return video;
                        } else {
                            console.log(`📹 Video ${index + 1} (${video.title}): AI provided URL -`, video.url);
                            
                            // Validate if it's a direct YouTube video URL
                            if (this.validateVideoUrl(video.url)) {
                                video.isDirectUrl = true;
                                console.log(`✅ Video ${index + 1}: Direct YouTube URL confirmed`);
                            } else {
                                console.log(`⚠️ Video ${index + 1}: URL is not a direct YouTube video link, marked as search URL`);
                                video.isSearchUrl = true;
                                return video;
                            }
                        }
                        
                        // If it's a direct YouTube video URL, try to fetch metadata
                        if (this.isYouTubeUrl(video.url) && video.isDirectUrl) {
                            try {
                                console.log(`🔄 Video ${index + 1}: Fetching metadata for direct URL...`);
                                const metadata = await this.fetchYouTubeMetadata(video.url);
                                if (metadata) {
                                    video.metadata = metadata;
                                    console.log(`✅ Video ${index + 1}: Metadata fetched successfully`);
                                    // Update channel name if metadata provides better info
                                    if (metadata.channelName && (video.channel === 'Educational Channel' || !video.channel)) {
                                        video.channel = metadata.channelName;
                                        console.log(`📺 Video ${index + 1}: Updated channel to`, metadata.channelName);
                                    }
                                } else {
                                    console.log(`⚠️ Video ${index + 1}: No metadata returned`);
                                }
                            } catch (metadataError) {
                                console.warn(`❌ Video ${index + 1}: Failed to fetch metadata:`, metadataError.message);
                                // Continue with original video data if metadata fetch fails
                            }
                        }
                        
                        return video;
                    }));
                    
                    // Filter out null videos first
                    const validVideos = processedVideos.filter(video => video !== null);
                    
                    // Filter to only include videos with direct URLs
                    const directUrlVideos = validVideos.filter(video => {
                        const hasDirectUrl = video.isDirectUrl === true;
                        if (!hasDirectUrl) {
                            console.log(`🚫 Filtering out video "${video.title}": No direct URL available`);
                        }
                        return hasDirectUrl;
                    });
                    
                    // Set the filtered videos
                    parsedResponse.videos = directUrlVideos.slice(0, 5);
                    
                    const directUrlCount = parsedResponse.videos.length;
                    const filteredOutCount = validVideos.length - directUrlCount;
                    console.log(`📊 Video filtering results: ${directUrlCount} videos with direct URLs, ${filteredOutCount} filtered out`);
                    
                } catch (videoProcessingError) {
                    console.warn('⚠️ Error processing summary videos, using fallback:', videoProcessingError.message);
                    parsedResponse.videos = this.getFallbackVideos(topic);
                }
            } else {
                // If no videos provided, add fallback videos
                console.log('⚠️ No videos in AI response, using fallback videos');
                parsedResponse.videos = this.getFallbackVideos(topic);
            }
            
            // Ensure other required fields with defaults only if missing
            if (!parsedResponse.keyPoints || !Array.isArray(parsedResponse.keyPoints)) {
                parsedResponse.keyPoints = [
                    `Understanding the fundamentals of ${topic}`,
                    `Recognizing practical applications`,
                    `Identifying key principles and best practices`
                ];
            }
            
            if (!parsedResponse.topArticles || !Array.isArray(parsedResponse.topArticles)) {
                parsedResponse.topArticles = [
                    {
                        title: `${topic} - Comprehensive Guide`,
                        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(topic)}`,
                        description: `In-depth article about ${topic}`
                    }
                ];
            }
            
            if (!parsedResponse.resources || !Array.isArray(parsedResponse.resources)) {
                parsedResponse.resources = [
                    {
                        title: `Wikipedia - ${topic}`,
                        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(topic)}`,
                        type: 'article'
                    },
                    {
                        title: `Google Scholar - ${topic}`,
                        url: `https://scholar.google.com/scholar?q=${encodeURIComponent(topic)}`,
                        type: 'academic'
                    }
                ];
            }
            
            console.log('✅ Successfully processed comprehensive summary with',
                       parsedResponse.videos ? parsedResponse.videos.length : 0, 'videos',
                       'and history section:', !!parsedResponse.history);
            return parsedResponse;
            
        } catch (error) {
            console.error('Error getting comprehensive summary:', error);
            
            // Check if this is an API overload error that might resolve with retry
            if (error.message.includes('overloaded') || error.message.includes('429')) {
                console.log('🔄 API overloaded, attempting one retry in 3 seconds...');
                try {
                    await new Promise(resolve => setTimeout(resolve, 3000)); // Wait 3 seconds
                    console.log('🔄 Retrying comprehensive summary request...');
                    const retryResponse = await this.makeGeminiRequest(prompt, sender);
                    
                    // Try to parse the retry response quickly
                    let retryParsed;
                    try {
                        retryParsed = JSON.parse(retryResponse.trim());
                        if (retryParsed && retryParsed.summary) {
                            console.log('✅ Retry successful, using AI response');
                            // Quick processing without full validation for retry
                            if (!retryParsed.history) {
                                retryParsed.history = `The historical development of ${topic} encompasses various milestones and contributions.`;
                            }
                            return retryParsed;
                        }
                    } catch (retryParseError) {
                        console.log('⚠️ Retry response parsing failed, using enhanced fallback');
                    }
                } catch (retryError) {
                    console.log('⚠️ Retry failed, using enhanced fallback:', retryError.message);
                }
            }
            
            console.log('Returning enhanced fallback summary due to error:', error.message);
            return this.getFallbackSummary(topic);
        }
    }

    getFallbackSummary(topic) {
        return {
            summary: `${topic} is an important concept that deserves deeper understanding. This topic encompasses various aspects and applications that are relevant in many contexts. To truly master ${topic}, it's recommended to explore multiple resources and practice applying the concepts.`,
            history: `The development of ${topic} has evolved through various stages, with contributions from researchers, practitioners, and educators who have expanded our understanding over time. This historical progression has led to current best practices and methodologies.`,
            keyPoints: [
                `Understanding the fundamentals of ${topic}`,
                `Recognizing practical applications`,
                `Identifying key principles and best practices`
            ],
            videos: this.getFallbackVideos(topic),
            topArticles: [
                {
                    title: `${topic} - Comprehensive Guide`,
                    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(topic)}`,
                    description: `In-depth article covering all aspects of ${topic}`
                },
                {
                    title: `${topic} Research Papers`,
                    url: `https://scholar.google.com/scholar?q=${encodeURIComponent(topic)}`,
                    description: `Academic research and studies on ${topic}`
                }
            ],
            resources: [
                {
                    title: `Wikipedia - ${topic}`,
                    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(topic)}`,
                    type: 'article'
                },
                {
                    title: `Google Scholar - ${topic}`,
                    url: `https://scholar.google.com/scholar?q=${encodeURIComponent(topic)}`,
                    type: 'academic'
                },
                {
                    title: `Khan Academy Search`,
                    url: `https://www.khanacademy.org/search?search_again=1&page_search_query=${encodeURIComponent(topic)}`,
                    type: 'course'
                }
            ]
        };
    }

    getFallbackVideos(topic) {
        console.log('🔄 Creating enhanced fallback videos for topic:', topic);
        
        // For common educational topics, provide some known good direct URLs
        const commonEducationalVideos = {
            'transformer': [
                {
                    title: 'Attention Is All You Need (Transformer Neural Networks)',
                    channel: 'CodeEmporium',
                    url: 'https://www.youtube.com/watch?v=XSSTuhyAmnI',
                    reason: 'Deep dive into the original Transformer paper'
                },
                {
                    title: 'Transformers Explained Visually (Part 1) - Overview',
                    channel: 'The A.I. Hacker - Michael Phi',
                    url: 'https://www.youtube.com/watch?v=dichIcUZfOw',
                    reason: 'Visual explanation of Transformer architecture'
                }
            ],
            'neural network': [
                {
                    title: 'Neural Networks Explained - Machine Learning Tutorial for Beginners',
                    channel: 'freeCodeCamp.org',
                    url: 'https://www.youtube.com/watch?v=GvQwE2OhL8I',
                    reason: 'Comprehensive introduction to neural networks'
                }
            ],
            'machine learning': [
                {
                    title: 'Machine Learning Explained',
                    channel: 'Zach Star',
                    url: 'https://www.youtube.com/watch?v=ukzFI9rgwfU',
                    reason: 'Clear overview of machine learning concepts'
                }
            ],
            'javascript': [
                {
                    title: 'JavaScript Tutorial for Beginners: Learn JavaScript in 1 Hour',
                    channel: 'Programming with Mosh',
                    url: 'https://www.youtube.com/watch?v=W6NZfCO5SIk',
                    reason: 'Comprehensive JavaScript fundamentals'
                }
            ],
            'python': [
                {
                    title: 'Python Tutorial - Python Full Course for Beginners',
                    channel: 'Programming with Mosh',
                    url: 'https://www.youtube.com/watch?v=_uQrJ0TkZlc',
                    reason: 'Complete Python programming course'
                }
            ]
        };
        
        // Check if we have specific videos for this topic
        const topicLower = topic.toLowerCase();
        const knownVideos = commonEducationalVideos[topicLower] || [];
        
        // Only return direct URL videos - filter out search URLs completely
        const fallbackVideos = [];
        
        // Add known direct URLs if available
        knownVideos.forEach(video => {
            fallbackVideos.push({
                ...video,
                isDirectUrl: true,
                isFallback: true
            });
        });
        
        const directCount = fallbackVideos.length;
        console.log(`📊 Fallback videos created: ${directCount} direct URLs (search URLs filtered out)`);
        
        // Return only direct URL videos - if none available, return empty array
        return fallbackVideos.slice(0, 5);
    }

    // Add URL validation to ensure we're getting direct video URLs
    validateVideoUrl(url) {
        if (!url) return false;
        
        // Check if it's a direct YouTube video URL
        const directVideoRegex = /^https:\/\/(www\.)?youtube\.com\/watch\?v=[a-zA-Z0-9_-]{11}/;
        if (directVideoRegex.test(url)) {
            console.log('✅ Valid direct YouTube video URL:', url);
            return true;
        }
        
        // Check if it's a search URL (we want to avoid these)
        const searchUrlRegex = /youtube\.com\/results\?search_query=/;
        if (searchUrlRegex.test(url)) {
            console.log('⚠️ Search URL detected (not ideal):', url);
            return false;
        }
        
        console.log('❓ Unknown URL format:', url);
        return false;
    }

    // YouTube URL validation and parsing
    isYouTubeUrl(url) {
        const youtubeRegex = /^https?:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)/;
        return youtubeRegex.test(url);
    }

    // Extract video ID from YouTube URL
    extractVideoId(url) {
        const regex = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
        const match = url.match(regex);
        return match ? match[1] : null;
    }

    // Extract channel name from URL parameters if available
    extractChannelFromUrl(url) {
        const channelMatch = url.match(/[?&]ab_channel=([^&]+)/);
        return channelMatch ? decodeURIComponent(channelMatch[1]) : null;
    }

    // Fetch YouTube video metadata using oEmbed API (no API key required)
    async fetchYouTubeMetadata(url) {
        try {
            const videoId = this.extractVideoId(url);
            if (!videoId) {
                console.warn('Invalid YouTube URL:', url);
                return null;
            }

            // Use YouTube oEmbed API for basic metadata
            const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
            
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

            const response = await fetch(oembedUrl, {
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();
            
            // Extract additional info from URL if available
            const channelFromUrl = this.extractChannelFromUrl(url);
            
            return {
                videoId: videoId,
                title: data.title || 'YouTube Video',
                channelName: channelFromUrl || data.author_name || 'Unknown Channel',
                thumbnailUrl: data.thumbnail_url || `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`,
                duration: this.generateRealisticDuration(), // Placeholder since oEmbed doesn't provide duration
                viewCount: this.generateRealisticViewCount(), // Placeholder since oEmbed doesn't provide views
                isValid: true
            };

        } catch (error) {
            console.error('Failed to fetch YouTube metadata:', error.message);
            
            // Return basic metadata with video ID if URL is valid
            const videoId = this.extractVideoId(url);
            if (videoId) {
                return {
                    videoId: videoId,
                    title: 'YouTube Video',
                    channelName: this.extractChannelFromUrl(url) || 'Unknown Channel',
                    thumbnailUrl: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`,
                    duration: this.generateRealisticDuration(),
                    viewCount: this.generateRealisticViewCount(),
                    isValid: false,
                    error: 'Could not fetch video metadata'
                };
            }
            
            return null;
        }
    }

    // Generate realistic duration for demo purposes
    generateRealisticDuration() {
        const durations = ['5:42', '12:30', '8:15', '18:45', '6:23', '14:12', '9:38', '11:55', '7:29', '16:03'];
        return durations[Math.floor(Math.random() * durations.length)];
    }

    // Generate realistic view count for demo purposes
    generateRealisticViewCount() {
        const views = ['1.2M views', '856K views', '2.4M views', '743K views', '1.8M views', '967K views', '1.5M views', '623K views', '3.1M views', '445K views'];
        return views[Math.floor(Math.random() * views.length)];
    }

    // Validate and clean YouTube URL
    validateAndCleanYouTubeUrl(url) {
        const videoId = this.extractVideoId(url);
        if (!videoId) {
            return null;
        }
        
        // Return clean YouTube URL
        return `https://www.youtube.com/watch?v=${videoId}`;
    }
}

// Initialize the background service
const learningAssistantBackground = new LearningAssistantBackground();