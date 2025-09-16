// Popup functionality for the Learning Assistant
class LearningAssistantPopup {
    constructor() {
        this.selectedText = '';
        this.currentVideos = [];
        this.currentSummary = null;
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
        this.isIncognitoMode = false;
        this.incognitoApiKey = null;
        
        this.initElements();
        this.init();
    }

    initElements() {
        // Main container
        this.container = document.getElementById('learning-assistant');
        
        // Header elements
        this.dragHandle = document.getElementById('dragHandle');
        this.minimizeBtn = document.getElementById('minimizeBtn');
        this.closeBtn = document.getElementById('closeBtn');
        
        // Content states
        this.loadingState = document.getElementById('loadingState');
        this.defaultState = document.getElementById('defaultState');
        this.resultsState = document.getElementById('resultsState');
        this.errorState = document.getElementById('errorState');
        
        // Results elements
        this.selectedTopic = document.getElementById('selectedTopic');
        this.videosList = document.getElementById('videosList');
        this.summarizeBtn = document.getElementById('summarizeBtn');
        this.newSearchBtn = document.getElementById('newSearchBtn');
        this.summarySection = document.getElementById('summarySection');
        this.summaryContent = document.getElementById('summaryContent');
        this.resourcesList = document.getElementById('resourcesList');
        
        // Action buttons
        this.settingsBtn = document.getElementById('settingsBtn');
        this.retryBtn = document.getElementById('retryBtn');
        this.configureBtn = document.getElementById('configureBtn');
        this.errorMessage = document.getElementById('errorMessage');
    }

    init() {
        this.setupEventListeners();
        this.setupDragFunctionality();
        this.setupMessageHandling();
        this.checkInitialState();
    }

    setupEventListeners() {
        // Control buttons
        this.minimizeBtn?.addEventListener('click', this.minimize.bind(this));
        this.closeBtn?.addEventListener('click', this.close.bind(this));
        
        // Action buttons
        this.settingsBtn?.addEventListener('click', this.openSettings.bind(this));
        this.summarizeBtn?.addEventListener('click', this.getSummary.bind(this));
        this.newSearchBtn?.addEventListener('click', this.newSearch.bind(this));
        this.retryBtn?.addEventListener('click', this.retry.bind(this));
        this.configureBtn?.addEventListener('click', this.openSettings.bind(this));
    }

    setupDragFunctionality() {
        if (!this.dragHandle) return;
        
        this.dragHandle.addEventListener('mousedown', this.startDrag.bind(this));
        document.addEventListener('mousemove', this.drag.bind(this));
        document.addEventListener('mouseup', this.stopDrag.bind(this));
        
        // Handle messages from parent window for dragging
        window.addEventListener('message', (e) => {
            if (e.data.type === 'CHECK_DRAG_START') {
                const headerRect = this.dragHandle.getBoundingClientRect();
                const isOverHeader = e.data.y >= headerRect.top && 
                                   e.data.y <= headerRect.bottom &&
                                   e.data.x >= headerRect.left && 
                                   e.data.x <= headerRect.right;
                
                if (isOverHeader) {
                    window.parent.postMessage({
                        type: 'START_DRAG',
                        offsetX: e.data.x - headerRect.left,
                        offsetY: e.data.y - headerRect.top
                    }, '*');
                }
            }
        });
    }

    setupMessageHandling() {
        // Listen for messages from content script and parent window
        window.addEventListener('message', (e) => {
            console.log('🟢 Popup received message:', e.data.type, e.data);
            
            switch (e.data.type) {
                case 'SELECTED_TEXT':
                    console.log('📥 Processing selected text:', e.data.text);
                    this.handleSelectedText(e.data.text);
                    break;
                case 'GET_SUMMARY_RESPONSE':
                    console.log('📥 Comprehensive content response:', e.data);
                    this.handleApiResponse(e.data);
                    break;
                case 'CHECK_API_KEY_RESPONSE':
                    console.log('📥 API key check response:', e.data);
                    this.isIncognitoMode = e.data.isIncognito || false;
                    if (this.isIncognitoMode) {
                        console.log('🔒 Incognito mode detected');
                        this.updateUIForIncognito();
                    }
                    break;
                default:
                    console.log('❓ Unknown message type:', e.data.type);
            }
        });
    }

    handleApiResponse(response) {
        if (response.success) {
            this.currentSummary = response.data;
            this.displayComprehensiveContent();
            this.showResultsState();
        } else if (response.needsApiKey && response.isIncognito) {
            // Show incognito API key prompt
            this.showIncognitoApiKeyPrompt(response.error);
        } else {
            this.showError(response.error || 'Failed to get comprehensive learning content');
        }
    }

    updateUIForIncognito() {
        // Update UI to reflect incognito mode
        const title = document.querySelector('.title');
        if (title) {
            title.innerHTML = '🔒 Learning Assistant (Incognito)';
        }

        const settingsBtn = document.getElementById('settingsBtn');
        if (settingsBtn) {
            settingsBtn.innerHTML = '🔒 Enter API Key (Session Only)';
            settingsBtn.title = 'API key will only be stored for this incognito session';
        }
    }

    async showIncognitoApiKeyPrompt(errorMessage) {
        const apiKey = prompt(
            `🔒 Incognito Mode Detected\n\n` +
            `${errorMessage}\n\n` +
            `Please enter your Gemini API key for this session:\n` +
            `(Key will be stored only for this incognito session and deleted when window closes)`
        );

        if (apiKey && apiKey.trim()) {
            this.incognitoApiKey = apiKey.trim();
            
            // Send API key to background script
            window.parent.postMessage({
                type: 'SET_INCOGNITO_API_KEY',
                apiKey: this.incognitoApiKey
            }, '*');

            // Retry the original request
            await this.getComprehensiveContent();
        } else {
            this.showError('API key is required to use the Learning Assistant in incognito mode.');
        }
    }

    async checkInitialState() {
        try {
            console.log('🟢 Popup initialized, checking incognito status');
            
            // Check if we're in incognito mode
            window.parent.postMessage({
                type: 'CHECK_API_KEY'
            }, '*');
            
            this.showDefaultState();
            
        } catch (error) {
            console.error('❌ Error checking initial state:', error);
            this.showDefaultState();
        }
    }

    async handleSelectedText(text) {
        if (!text || text.length < 2) {
            console.log('⚠️ Invalid text received:', text);
            this.showDefaultState();
            return;
        }
        
        console.log('🟢 Handling selected text:', text);
        this.selectedText = text;
        
        if (this.selectedTopic) {
            this.selectedTopic.textContent = text;
        }
        
        // Show loading and get comprehensive content (which includes videos + summary)
        console.log('🔄 Showing loading state and requesting content');
        this.showLoadingState();
        await this.getComprehensiveContent();
    }

    async getComprehensiveContent() {
        if (!this.selectedText) return;
        
        try {
            console.log('📋 Requesting comprehensive learning content for:', this.selectedText);
            
            // Send message to parent window (content script) - use GET_SUMMARY since that's what background expects
            window.parent.postMessage({
                type: 'GET_SUMMARY',
                topic: this.selectedText
            }, '*');
            
            // Set timeout for comprehensive content request
            setTimeout(() => {
                if (this.loadingState && !this.loadingState.classList.contains('hidden')) {
                    console.error('⏰ Comprehensive content request timed out after 45 seconds');
                    this.showError('Request timed out. Please:\n\n1. Configure your Gemini API key in extension settings\n2. Check your internet connection\n3. Try again');
                }
            }, 45000);
            
        } catch (error) {
            console.error('Error getting comprehensive content:', error);
            this.showError(error.message);
        }
    }



    displayVideos() {
        if (!this.videosList) return;
        
        this.videosList.innerHTML = '';
        
        this.currentVideos.forEach((video, index) => {
            const videoElement = document.createElement('a');
            videoElement.className = 'video-item';
            videoElement.href = video.url;
            videoElement.target = '_blank';
            videoElement.rel = 'noopener noreferrer';
            
            videoElement.innerHTML = `
                <div class="video-thumbnail">
                    📺
                </div>
                <div class="video-info">
                    <div class="video-title">${this.escapeHtml(video.title)}</div>
                    <div class="video-channel">${this.escapeHtml(video.channel)}</div>
                </div>
            `;
            
            // Add click tracking
            videoElement.addEventListener('click', () => {
                this.trackVideoClick(video, index);
            });
            
            this.videosList.appendChild(videoElement);
        });
    }

    async getSummary() {
        // For backward compatibility - call the comprehensive content method
        await this.getComprehensiveContent();
    }

    displayComprehensiveContent() {
        if (!this.currentSummary) return;
        
        console.log('📋 Displaying comprehensive learning content');
        
        // Display comprehensive learning content with proper ordering and theming
        let content = `
            <div class="learning-content">
                <div class="summary-text">
                    <p>${this.escapeHtml(this.currentSummary.summary || 'Comprehensive learning summary')}</p>
                </div>
        `;
        
        // Add recommended videos as modern YouTube-style cards (FIRST - before historical context)
        if (this.currentSummary.videos && this.currentSummary.videos.length > 0) {
            content += `
                <div class="videos-section">
                    <h4 class="themed-heading">📺 Top Recommended Videos (${this.currentSummary.videos.length} with direct links)</h4>
                    <div class="video-links">
                        ${this.currentSummary.videos.map((video, index) => {
                            const metadata = video.metadata;
                            const thumbnailUrl = metadata?.thumbnailUrl || null;
                            const duration = metadata?.duration || this.generateDuration();
                            const viewCount = metadata?.viewCount || this.generateViewCount();
                            const channelName = metadata?.channelName || video.channel;
                            const videoTitle = metadata?.title || video.title;
                            const isValidVideo = metadata?.isValid !== false;
                            const hasMetadata = !!metadata;
                            const isDirectUrl = video.isDirectUrl === true;
                            
                            return `
                                <a href="${video.url}"
                                   target="_blank"
                                   rel="noopener noreferrer"
                                   class="video-link ${!isValidVideo ? 'video-error' : ''} ${isDirectUrl ? 'direct-url' : ''}"
                                   tabindex="0"
                                   title="${!isValidVideo ? 'Video may not be available' : `Watch: ${this.escapeHtml(videoTitle)}`}">
                                    <div class="video-thumbnail" ${thumbnailUrl ? `style="background-image: url('${thumbnailUrl}')"` : ''}>
                                        ${thumbnailUrl ? '' : '<div class="video-play-icon">▶</div>'}
                                        <div class="video-play-overlay">
                                            <div class="video-play-button">▶</div>
                                        </div>
                                        ${hasMetadata ? '<div class="video-metadata-badge">✓</div>' : ''}
                                        ${isDirectUrl ? '<div class="video-direct-badge">🔗</div>' : ''}
                                    </div>
                                    <div class="video-info">
                                        <h3 class="video-title">${this.escapeHtml(videoTitle)}</h3>
                                        <p class="video-channel">${this.escapeHtml(channelName)}</p>
                                        <div class="video-metadata">
                                            <span class="video-badge video-duration">
                                                ⏱ ${duration}
                                            </span>
                                            <span class="video-badge video-views">
                                                👁 ${viewCount}
                                            </span>
                                            ${isDirectUrl ? '<span class="video-badge video-direct">🔗 Direct Link</span>' : ''}
                                            ${!isValidVideo ? '<span class="video-badge video-warning">⚠ May be unavailable</span>' : ''}
                                        </div>
                                        ${video.reason ? `<p class="video-reason">${this.escapeHtml(video.reason)}</p>` : ''}
                                    </div>
                                </a>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else {
            // Show message when no videos with direct links are available
            content += `
                <div class="videos-section">
                    <h4 class="themed-heading">📺 Top Recommended Videos</h4>
                    <div class="no-videos-message">
                        <div class="no-videos-icon">🎥</div>
                        <h3>No Direct Video Links Available</h3>
                        <p>The AI couldn't find videos with direct YouTube links for "${this.escapeHtml(this.selectedText)}". This helps ensure you get working video recommendations.</p>
                        <div class="no-videos-suggestions">
                            <p><strong>Try searching manually on:</strong></p>
                            <div class="manual-search-links">
                                <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(this.selectedText)}"
                                   target="_blank"
                                   rel="noopener noreferrer"
                                   class="manual-search-link">
                                    <span class="search-icon">📺</span>
                                    Search YouTube
                                </a>
                                <a href="https://www.khanacademy.org/search?search_again=1&page_search_query=${encodeURIComponent(this.selectedText)}"
                                   target="_blank"
                                   rel="noopener noreferrer"
                                   class="manual-search-link">
                                    <span class="search-icon">🎓</span>
                                    Khan Academy
                                </a>
                                <a href="https://www.coursera.org/search?query=${encodeURIComponent(this.selectedText)}"
                                   target="_blank"
                                   rel="noopener noreferrer"
                                   class="manual-search-link">
                                    <span class="search-icon">📚</span>
                                    Coursera
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }
        
        // Add articles (SECOND - after videos)
        if (this.currentSummary.topArticles) {
            content += `
                <div class="articles-section">
                    <h4 class="themed-heading">📰 Recommended Articles</h4>
                    <div class="article-links">
                        ${this.currentSummary.topArticles.map(article => `
                            <a href="${article.url}" target="_blank" rel="noopener noreferrer" class="article-link">
                                <span class="article-icon">📄</span>
                                <span class="article-details">
                                    <strong>${this.escapeHtml(article.title)}</strong>
                                    <small>${this.escapeHtml(article.description || '')}</small>
                                </span>
                            </a>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        // Add additional resources (THIRD - after articles)
        if (this.currentSummary.resources) {
            content += `
                <div class="resources-section">
                    <h4 class="themed-heading">🔗 Additional Resources</h4>
                    <div class="resource-links">
                        ${this.currentSummary.resources.map(resource => `
                            <a href="${resource.url}" target="_blank" rel="noopener noreferrer" class="resource-link">
                                <span class="resource-icon">${this.getResourceIcon(resource.type)}</span>
                                <span class="resource-details">
                                    <strong>${this.escapeHtml(resource.title)}</strong>
                                    <small>${this.escapeHtml(resource.type || 'Resource')}</small>
                                </span>
                            </a>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        // Add historical context (FOURTH - moved to end)
        if (this.currentSummary.history) {
            content += `
                <div class="history-section">
                    <h4 class="themed-heading">📜 Historical Context</h4>
                    <p>${this.escapeHtml(this.currentSummary.history)}</p>
                </div>
            `;
        }
        
        // Add key concepts (LAST - moved to end)
        if (this.currentSummary.keyPoints) {
            content += `
                <div class="key-points">
                    <h4 class="themed-heading">🔑 Key Concepts</h4>
                    <ul>
                        ${this.currentSummary.keyPoints.map(point =>
                            `<li>${this.escapeHtml(point)}</li>`
                        ).join('')}
                    </ul>
                </div>
            `;
        }
        
        content += `</div>`;
        
        // Set the content in the videosList area (now repurposed for comprehensive content)
        if (this.videosList) {
            this.videosList.innerHTML = content;
            console.log('✅ Content set in comprehensive content area');
        }
    }

    getResourceIcon(type) {
        const icons = {
            'article': '📄',
            'documentation': '📖',
            'course': '🎓',
            'video': '📺',
            'academic': '🔬',
            'tutorial': '👨‍🏫'
        };
        return icons[type] || '🔗';
    }

    // State management
    showDefaultState() {
        this.hideAllStates();
        this.defaultState?.classList.remove('hidden');
    }

    showLoadingState() {
        this.hideAllStates();
        this.loadingState?.classList.remove('hidden');
    }

    showResultsState() {
        this.hideAllStates();
        this.resultsState?.classList.remove('hidden');
        this.resultsState?.classList.add('fade-in');
    }

    showError(message) {
        this.hideAllStates();
        if (this.errorMessage) {
            this.errorMessage.textContent = message;
        }
        this.errorState?.classList.remove('hidden');
    }

    hideAllStates() {
        [this.defaultState, this.loadingState, this.resultsState, this.errorState].forEach(state => {
            state?.classList.add('hidden');
            state?.classList.remove('fade-in', 'slide-up');
        });
        
        // Hide summary section
        this.summarySection?.classList.add('hidden');
    }

    // Button actions
    minimize() {
        this.container.style.transform = 'scale(0.1)';
        this.container.style.opacity = '0';
        setTimeout(() => {
            this.container.style.display = 'none';
        }, 200);
    }

    close() {
        window.parent.postMessage({ type: 'CLOSE_POPUP' }, '*');
    }

    async openSettings() {
        if (this.isIncognitoMode) {
            // In incognito mode, prompt for API key directly
            await this.showIncognitoApiKeyPrompt('Configure your Gemini API key for this incognito session:');
        } else {
            window.parent.postMessage({ type: 'OPEN_OPTIONS' }, '*');
        }
    }

    newSearch() {
        this.selectedText = '';
        this.currentVideos = [];
        this.currentSummary = null;
        this.showDefaultState();
    }

    async retry() {
        if (this.selectedText) {
            await this.handleSelectedText(this.selectedText);
        } else {
            this.showDefaultState();
        }
    }

    // Drag functionality
    startDrag(e) {
        this.isDragging = true;
        this.dragOffset.x = e.clientX;
        this.dragOffset.y = e.clientY;
        this.dragHandle.style.cursor = 'grabbing';
        e.preventDefault();
    }

    drag(e) {
        if (!this.isDragging) return;
        
        const deltaX = e.clientX - this.dragOffset.x;
        const deltaY = e.clientY - this.dragOffset.y;
        
        // Update position via parent window if in iframe
        if (window.parent !== window) {
            window.parent.postMessage({
                type: 'DRAG_MOVE',
                deltaX,
                deltaY
            }, '*');
        }
        
        this.dragOffset.x = e.clientX;
        this.dragOffset.y = e.clientY;
    }

    stopDrag() {
        if (this.isDragging) {
            this.isDragging = false;
            this.dragHandle.style.cursor = 'grab';
            
            if (window.parent !== window) {
                window.parent.postMessage({ type: 'STOP_DRAG' }, '*');
            }
        }
    }

    // Utility functions
    setButtonLoading(button, loading) {
        if (!button) return;
        
        if (loading) {
            button.disabled = true;
            button.style.opacity = '0.7';
            button.style.cursor = 'not-allowed';
        } else {
            button.disabled = false;
            button.style.opacity = '1';
            button.style.cursor = 'pointer';
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    trackVideoClick(video, index) {
        // Could add analytics here if needed
        console.log('Video clicked:', video.title, `Position: ${index + 1}`);
    }

    // Generate realistic video duration for demo purposes
    generateDuration() {
        const durations = ['5:42', '12:30', '8:15', '18:45', '6:23', '14:12', '9:38', '11:55', '7:29', '16:03'];
        return durations[Math.floor(Math.random() * durations.length)];
    }

    // Generate realistic view count for demo purposes
    generateViewCount() {
        const views = ['1.2M views', '856K views', '2.4M views', '743K views', '1.8M views', '967K views', '1.5M views', '623K views', '3.1M views', '445K views'];
        return views[Math.floor(Math.random() * views.length)];
    }
}

// Initialize popup when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new LearningAssistantPopup();
});

// Handle window resize
window.addEventListener('resize', () => {
    // Adjust popup size if needed
    const container = document.getElementById('learning-assistant');
    if (container) {
        const maxHeight = window.innerHeight - 40;
        if (container.offsetHeight > maxHeight) {
            container.style.maxHeight = `${maxHeight}px`;
            container.style.overflowY = 'auto';
        }
    }
});

// Add smooth scrolling for internal links
document.addEventListener('click', (e) => {
    if (e.target.matches('.scroll-to')) {
        e.preventDefault();
        const targetId = e.target.getAttribute('href').substring(1);
        const target = document.getElementById(targetId);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth' });
        }
    }
});