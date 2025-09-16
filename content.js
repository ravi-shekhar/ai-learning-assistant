// Content script for detecting text selection and managing the learning assistant
class LearningAssistantContent {
    constructor() {
        this.selectedText = '';
        this.assistantPopup = null;
        this.isPopupVisible = false;
        this.selectionTimeout = null;
        this.isExtensionEnabled = true; // Default to enabled, will be checked
        
        this.init();
    }

    init() {
        // Check initial extension state
        this.checkExtensionState();
        
        // Listen for text selection
        document.addEventListener('mouseup', this.handleTextSelection.bind(this));
        document.addEventListener('keyup', this.handleTextSelection.bind(this));
        
        // Listen for messages from background script
        chrome.runtime.onMessage.addListener(this.handleMessage.bind(this));
        
        // Listen for clicks to hide popup when clicking outside
        document.addEventListener('click', this.handleDocumentClick.bind(this));
        
        // Listen for escape key to close popup
        document.addEventListener('keydown', this.handleKeyDown.bind(this));
    }

    handleTextSelection(event) {
        // Don't handle text selection if extension is disabled
        if (!this.isExtensionEnabled) {
            return;
        }

        // Clear any existing timeout
        if (this.selectionTimeout) {
            clearTimeout(this.selectionTimeout);
        }

        // Debounce text selection to avoid too many triggers
        this.selectionTimeout = setTimeout(() => {
            const selection = window.getSelection();
            const selectedText = selection.toString().trim();
            
            if (selectedText && selectedText.length > 2 && selectedText.length < 500) {
                this.selectedText = selectedText;
                this.showSelectionIndicator(selection);
            } else {
                this.hideSelectionIndicator();
                if (selectedText.length === 0) {
                    this.hideAssistantPopup();
                }
            }
        }, 300);
    }

    showSelectionIndicator(selection) {
        // Don't show indicator if extension is disabled
        if (!this.isExtensionEnabled) {
            return;
        }

        // Remove existing indicator
        this.hideSelectionIndicator();
        
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        
        // Create selection indicator
        const indicator = document.createElement('div');
        indicator.id = 'learning-assistant-indicator';
        indicator.className = 'learning-assistant-indicator';
        indicator.innerHTML = `
            <div class="indicator-content">
                <span class="indicator-icon">🧠</span>
                <span class="indicator-text">Learn about this</span>
            </div>
        `;
        
        // Position the indicator
        indicator.style.position = 'fixed';
        indicator.style.left = `${rect.left + (rect.width / 2)}px`;
        indicator.style.top = `${rect.bottom + 10}px`;
        indicator.style.transform = 'translateX(-50%)';
        indicator.style.zIndex = '10000';
        
        // Add click handler
        indicator.addEventListener('click', (e) => {
            e.stopPropagation();
            this.showAssistantPopup();
        });
        
        document.body.appendChild(indicator);
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            this.hideSelectionIndicator();
        }, 5000);
    }

    hideSelectionIndicator() {
        const indicator = document.getElementById('learning-assistant-indicator');
        if (indicator) {
            indicator.remove();
        }
    }

    showAssistantPopup() {
        if (this.isPopupVisible || !this.selectedText || !this.isExtensionEnabled) return;
        
        this.hideSelectionIndicator();
        
        // Create popup container
        const popupContainer = document.createElement('div');
        popupContainer.id = 'learning-assistant-popup';
        popupContainer.className = 'learning-assistant-popup';
        
        // Create iframe for the popup content with error handling
        const iframe = document.createElement('iframe');
        
        // Check if extension context is still valid before using chrome.runtime
        try {
            if (chrome.runtime && chrome.runtime.getURL) {
                iframe.src = chrome.runtime.getURL('popup.html');
            } else {
                console.error('❌ Extension context invalidated - cannot create popup');
                return;
            }
        } catch (error) {
            console.error('❌ Extension context error:', error.message);
            return;
        }
        
        iframe.style.width = '400px';
        iframe.style.height = '500px';
        iframe.style.border = 'none';
        iframe.style.borderRadius = '24px';
        iframe.style.boxShadow = '0 20px 40px rgba(0, 0, 0, 0.15)';
        
        popupContainer.appendChild(iframe);
        
        // Position the popup
        this.positionPopup(popupContainer);
        
        // Add to DOM
        document.body.appendChild(popupContainer);
        this.assistantPopup = popupContainer;
        this.isPopupVisible = true;
        
        // Send selected text to popup when iframe loads
        iframe.onload = () => {
            console.log('📤 Iframe loaded, sending selected text:', this.selectedText);
            setTimeout(() => {
                iframe.contentWindow.postMessage({
                    type: 'SELECTED_TEXT',
                    text: this.selectedText
                }, '*');
            }, 100); // Small delay to ensure popup is ready
        };
        
        // Make popup draggable
        this.makeDraggable(popupContainer);
    }

    positionPopup(popup) {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            
            let left = rect.left + (rect.width / 2) - 200; // Center popup on selection
            let top = rect.bottom + 20;
            
            // Keep popup within viewport
            const viewportWidth = window.innerWidth;
            const viewportHeight = window.innerHeight;
            
            if (left < 10) left = 10;
            if (left + 400 > viewportWidth - 10) left = viewportWidth - 410;
            if (top + 500 > viewportHeight - 10) top = rect.top - 520;
            if (top < 10) top = 10;
            
            popup.style.position = 'fixed';
            popup.style.left = `${left}px`;
            popup.style.top = `${top}px`;
            popup.style.zIndex = '10001';
        }
    }

    makeDraggable(popup) {
        let isDragging = false;
        let dragOffset = { x: 0, y: 0 };
        
        popup.addEventListener('mousedown', (e) => {
            // Only start dragging if clicking on the header area
            const iframe = popup.querySelector('iframe');
            if (iframe) {
                iframe.contentWindow.postMessage({
                    type: 'CHECK_DRAG_START',
                    x: e.clientX,
                    y: e.clientY
                }, '*');
            }
        });
        
        // Listen for drag messages from iframe
        window.addEventListener('message', (e) => {
            if (e.data.type === 'START_DRAG') {
                isDragging = true;
                dragOffset.x = e.data.offsetX;
                dragOffset.y = e.data.offsetY;
                popup.style.cursor = 'grabbing';
            } else if (e.data.type === 'STOP_DRAG') {
                isDragging = false;
                popup.style.cursor = 'default';
            } else if (e.data.type === 'CLOSE_POPUP') {
                this.hideAssistantPopup();
            } else if (e.data.type === 'CHECK_API_KEY') {
                this.handlePopupMessage(e.data);
            } else if (e.data.type === 'GET_VIDEOS') {
                this.handlePopupMessage(e.data);
            } else if (e.data.type === 'GET_SUMMARY') {
                this.handlePopupMessage(e.data);
            } else if (e.data.type === 'SET_INCOGNITO_API_KEY') {
                this.handlePopupMessage(e.data);
            } else if (e.data.type === 'OPEN_OPTIONS') {
                this.handlePopupMessage(e.data);
            }
        });
        
        document.addEventListener('mousemove', (e) => {
            if (isDragging) {
                const newX = e.clientX - dragOffset.x;
                const newY = e.clientY - dragOffset.y;
                
                // Keep within viewport
                const maxX = window.innerWidth - popup.offsetWidth;
                const maxY = window.innerHeight - popup.offsetHeight;
                
                popup.style.left = `${Math.max(0, Math.min(newX, maxX))}px`;
                popup.style.top = `${Math.max(0, Math.min(newY, maxY))}px`;
            }
        });
        
        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                popup.style.cursor = 'default';
            }
        });
    }

    hideAssistantPopup() {
        if (this.assistantPopup) {
            this.assistantPopup.remove();
            this.assistantPopup = null;
            this.isPopupVisible = false;
        }
    }

    handleDocumentClick(event) {
        // Hide popup if clicking outside of it
        if (this.isPopupVisible && !event.target.closest('#learning-assistant-popup') && 
            !event.target.closest('#learning-assistant-indicator')) {
            // Don't hide immediately, let the user interact with the popup
            setTimeout(() => {
                if (this.isPopupVisible) {
                    // Check if mouse is over popup
                    const popup = document.getElementById('learning-assistant-popup');
                    if (popup) {
                        const rect = popup.getBoundingClientRect();
                        const isOverPopup = event.clientX >= rect.left && 
                                          event.clientX <= rect.right && 
                                          event.clientY >= rect.top && 
                                          event.clientY <= rect.bottom;
                        if (!isOverPopup) {
                            this.hideAssistantPopup();
                        }
                    }
                }
            }, 100);
        }
    }

    handleKeyDown(event) {
        if (event.key === 'Escape') {
            this.hideSelectionIndicator();
            this.hideAssistantPopup();
        }
    }

    handleMessage(request, sender, sendResponse) {
        switch (request.type) {
            case 'GET_SELECTED_TEXT':
                sendResponse({ text: this.selectedText });
                break;
            case 'SHOW_POPUP':
                if (this.isExtensionEnabled) {
                    this.showAssistantPopup();
                }
                break;
            case 'HIDE_POPUP':
                this.hideAssistantPopup();
                break;
            case 'EXTENSION_STATE_CHANGED':
                console.log('🔄 Extension state changed:', request.enabled);
                this.isExtensionEnabled = request.enabled;
                if (!this.isExtensionEnabled) {
                    // Hide any visible indicators or popups when disabled
                    this.hideSelectionIndicator();
                    this.hideAssistantPopup();
                }
                break;
        }
    }

    async handlePopupMessage(message) {
        console.log('🎯 Content script handling popup message:', message.type, message);
        
        const popup = document.getElementById('learning-assistant-popup');
        const iframe = popup?.querySelector('iframe');
        
        if (!iframe || !iframe.contentWindow) {
            console.error('❌ Popup iframe not found or not ready');
            return;
        }
        
        const responseType = message.type + '_RESPONSE';
        
        try {
            // Check if extension context is still valid
            if (!chrome.runtime || !chrome.runtime.sendMessage) {
                throw new Error('Extension context invalidated - please reload the page');
            }
            
            console.log('📤 Sending message to background script:', message.type);
            
            // Increase timeout to give background script more time for AI processing
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Content script timeout after 40 seconds')), 40000)
            );
            
            const messagePromise = chrome.runtime.sendMessage(message);
            const response = await Promise.race([messagePromise, timeoutPromise]);
            
            console.log('✅ Background script response received:', response);
            
            // Always send a response back to popup
            iframe.contentWindow.postMessage({
                type: responseType,
                success: response?.success || false,
                data: response?.data,
                error: response?.error,
                hasKey: response?.hasKey
            }, '*');
            
        } catch (error) {
            console.error('💥 Error handling popup message:', error.message, error);
            
            // Handle extension context invalidation
            if (error.message.includes('Extension context invalidated') || 
                error.message.includes('context invalidated') ||
                error.message.includes('receiving end does not exist')) {
                console.log('🔄 Extension context invalidated - instructing user to reload');
                iframe.contentWindow.postMessage({
                    type: responseType,
                    success: false,
                    error: 'Extension was reloaded. Please refresh this page and try again.'
                }, '*');
                return;
            }
            
            // Always send error response back to popup so it doesn't hang
            if (message.type === 'CHECK_API_KEY') {
                console.log('🔄 API key check failed, assuming key is set');
                iframe.contentWindow.postMessage({
                    type: responseType,
                    success: true,
                    hasKey: true
                }, '*');
            } else {
                // Send error response for video/summary requests
                console.log('⚠️ Sending error response to popup');
                iframe.contentWindow.postMessage({
                    type: responseType,
                    success: false,
                    error: error.message.includes('timeout')
                        ? 'Request timed out. Please check your API key and try again.'
                        : `Unable to process request: ${error.message}`
                }, '*');
            }
        }
    }

    // Check extension state on initialization
    async checkExtensionState() {
        try {
            if (chrome.runtime && chrome.runtime.sendMessage) {
                const response = await chrome.runtime.sendMessage({
                    type: 'CHECK_EXTENSION_STATE'
                });
                
                if (response && response.success) {
                    this.isExtensionEnabled = response.enabled;
                    console.log('🔍 Extension state checked:', this.isExtensionEnabled ? 'ENABLED' : 'DISABLED');
                } else {
                    console.log('⚠️ Could not check extension state, defaulting to enabled');
                    this.isExtensionEnabled = true;
                }
            }
        } catch (error) {
            console.log('⚠️ Error checking extension state:', error.message);
            this.isExtensionEnabled = true; // Default to enabled on error
        }
    }

}

// Initialize the learning assistant with error handling
let learningAssistant;

try {
    // Check if chrome.runtime is available before initializing
    if (chrome && chrome.runtime && chrome.runtime.id) {
        learningAssistant = new LearningAssistantContent();
        console.log('✅ Learning Assistant initialized successfully');
        
        // Handle page navigation
        let currentUrl = window.location.href;
        const observer = new MutationObserver(() => {
            if (window.location.href !== currentUrl) {
                currentUrl = window.location.href;
                if (learningAssistant) {
                    learningAssistant.hideAssistantPopup();
                    learningAssistant.hideSelectionIndicator();
                }
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
        
    } else {
        console.warn('⚠️ Extension context not available - Learning Assistant disabled');
    }
} catch (error) {
    console.error('❌ Failed to initialize Learning Assistant:', error.message);
}

// Add global error handler for extension context invalidation
window.addEventListener('beforeunload', () => {
    if (learningAssistant) {
        learningAssistant.hideAssistantPopup();
        learningAssistant.hideSelectionIndicator();
    }
});

// Handle extension context invalidation gracefully
chrome.runtime.onConnect.addListener((port) => {
    port.onDisconnect.addListener(() => {
        if (chrome.runtime.lastError) {
            console.log('🔄 Extension context invalidated, cleaning up');
            if (learningAssistant) {
                learningAssistant.hideAssistantPopup();
                learningAssistant.hideSelectionIndicator();
            }
        }
    });
});