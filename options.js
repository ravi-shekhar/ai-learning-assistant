// Options page functionality for API key management
class OptionsManager {
    constructor() {
        this.apiKeyInput = document.getElementById('apiKey');
        this.toggleBtn = document.getElementById('toggleApiKey');
        this.saveBtn = document.getElementById('saveBtn');
        this.testBtn = document.getElementById('testBtn');
        this.clearBtn = document.getElementById('clearBtn');
        this.statusMessage = document.getElementById('statusMessage');
        this.statusIcon = document.getElementById('statusIcon');
        this.statusText = document.getElementById('statusText');
        
        this.init();
    }

    init() {
        // Load existing API key
        this.loadApiKey();
        
        // Set up event listeners
        this.toggleBtn.addEventListener('click', this.toggleApiKeyVisibility.bind(this));
        this.saveBtn.addEventListener('click', this.saveApiKey.bind(this));
        this.testBtn.addEventListener('click', this.testApiKey.bind(this));
        this.clearBtn.addEventListener('click', this.clearApiKey.bind(this));
        
        // Auto-save when user types (debounced)
        let saveTimeout;
        this.apiKeyInput.addEventListener('input', () => {
            clearTimeout(saveTimeout);
            saveTimeout = setTimeout(() => {
                if (this.apiKeyInput.value.trim()) {
                    this.saveApiKey(false); // Save silently
                }
            }, 1000);
        });
        
        // Handle Enter key
        this.apiKeyInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.saveApiKey();
            }
        });
    }

    async loadApiKey() {
        try {
            const result = await chrome.storage.local.get(['geminiApiKey']);
            if (result.geminiApiKey) {
                this.apiKeyInput.value = result.geminiApiKey;
                this.showStatus('success', '✅', 'API key loaded successfully');
            }
        } catch (error) {
            console.error('Error loading API key:', error);
            this.showStatus('error', '❌', 'Failed to load API key');
        }
    }

    toggleApiKeyVisibility() {
        const isPassword = this.apiKeyInput.type === 'password';
        this.apiKeyInput.type = isPassword ? 'text' : 'password';
        this.toggleBtn.textContent = isPassword ? '🙈' : '👁️';
        this.toggleBtn.title = isPassword ? 'Hide API Key' : 'Show API Key';
    }

    async saveApiKey(showMessage = true) {
        const apiKey = this.apiKeyInput.value.trim();
        
        if (!apiKey) {
            if (showMessage) {
                this.showStatus('error', '❌', 'Please enter an API key');
            }
            return;
        }

        // Basic validation
        if (apiKey.length < 20) {
            this.showStatus('error', '❌', 'API key appears to be too short');
            return;
        }

        try {
            this.setLoading(this.saveBtn, true);
            
            await chrome.storage.local.set({ geminiApiKey: apiKey });
            
            if (showMessage) {
                this.showStatus('success', '✅', 'API key saved successfully');
            }
            
        } catch (error) {
            console.error('Error saving API key:', error);
            this.showStatus('error', '❌', 'Failed to save API key');
        } finally {
            this.setLoading(this.saveBtn, false);
        }
    }

    async testApiKey() {
        const apiKey = this.apiKeyInput.value.trim();
        
        if (!apiKey) {
            this.showStatus('error', '❌', 'Please enter an API key to test');
            return;
        }

        try {
            this.setLoading(this.testBtn, true);
            this.showStatus('info', '🧪', 'Testing API key...');
            
            // Test the API key by making a simple request
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{
                            text: "Hello! This is a test message. Please respond with 'API key is working correctly.'"
                        }]
                    }],
                    generationConfig: {
                        temperature: 0.1,
                        maxOutputTokens: 50,
                    }
                })
            });

            if (response.ok) {
                const data = await response.json();
                if (data.candidates && data.candidates[0]) {
                    // Save the working API key
                    await chrome.storage.local.set({ geminiApiKey: apiKey });
                    this.showStatus('success', '✅', 'API key is working correctly!');
                } else {
                    this.showStatus('error', '❌', 'API returned unexpected response format');
                }
            } else {
                const errorData = await response.json().catch(() => ({}));
                let errorMessage = 'API key test failed';
                
                if (response.status === 400) {
                    errorMessage = 'Invalid API key format';
                } else if (response.status === 403) {
                    errorMessage = 'API key is invalid or has insufficient permissions';
                } else if (response.status === 429) {
                    errorMessage = 'API quota exceeded. Please try again later.';
                } else if (errorData.error?.message) {
                    errorMessage = errorData.error.message;
                }
                
                this.showStatus('error', '❌', errorMessage);
            }
            
        } catch (error) {
            console.error('Error testing API key:', error);
            let errorMessage = 'Network error while testing API key';
            
            if (error.name === 'TypeError' && error.message.includes('fetch')) {
                errorMessage = 'Network connection failed. Please check your internet connection.';
            }
            
            this.showStatus('error', '❌', errorMessage);
        } finally {
            this.setLoading(this.testBtn, false);
        }
    }

    async clearApiKey() {
        // Show confirmation dialog
        const confirmed = confirm('Are you sure you want to clear your API key? You will need to enter it again to use the extension.');
        
        if (!confirmed) {
            return;
        }

        try {
            this.setLoading(this.clearBtn, true);
            
            await chrome.storage.local.remove(['geminiApiKey']);
            this.apiKeyInput.value = '';
            
            this.showStatus('info', 'ℹ️', 'API key cleared successfully');
            
        } catch (error) {
            console.error('Error clearing API key:', error);
            this.showStatus('error', '❌', 'Failed to clear API key');
        } finally {
            this.setLoading(this.clearBtn, false);
        }
    }

    showStatus(type, icon, message) {
        this.statusMessage.className = `status-message ${type}`;
        this.statusIcon.textContent = icon;
        this.statusText.textContent = message;
        this.statusMessage.classList.remove('hidden');
        
        // Auto-hide after 5 seconds for success messages
        if (type === 'success') {
            setTimeout(() => {
                this.hideStatus();
            }, 5000);
        }
    }

    hideStatus() {
        this.statusMessage.classList.add('hidden');
    }

    setLoading(button, loading) {
        if (loading) {
            button.classList.add('loading');
            button.disabled = true;
        } else {
            button.classList.remove('loading');
            button.disabled = false;
        }
    }
}

// Initialize options manager when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new OptionsManager();
});

// Handle smooth scrolling for anchor links
document.addEventListener('click', (e) => {
    if (e.target.tagName === 'A' && e.target.href.startsWith('#')) {
        e.preventDefault();
        const targetId = e.target.href.split('#')[1];
        const targetElement = document.getElementById(targetId);
        
        if (targetElement) {
            targetElement.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    }
});

// Add some nice interactions
document.addEventListener('DOMContentLoaded', () => {
    // Add hover effects to usage items
    const usageItems = document.querySelectorAll('.usage-item');
    usageItems.forEach(item => {
        item.addEventListener('mouseenter', () => {
            item.style.transform = 'translateY(-4px) scale(1.02)';
        });
        
        item.addEventListener('mouseleave', () => {
            item.style.transform = 'translateY(0) scale(1)';
        });
    });
    
    // Add click animation to buttons
    const buttons = document.querySelectorAll('.btn');
    buttons.forEach(button => {
        button.addEventListener('click', (e) => {
            // Create ripple effect
            const ripple = document.createElement('span');
            const rect = button.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            const x = e.clientX - rect.left - size / 2;
            const y = e.clientY - rect.top - size / 2;
            
            ripple.style.cssText = `
                position: absolute;
                width: ${size}px;
                height: ${size}px;
                left: ${x}px;
                top: ${y}px;
                background: rgba(255, 255, 255, 0.3);
                border-radius: 50%;
                transform: scale(0);
                animation: ripple 0.6s ease-out;
                pointer-events: none;
            `;
            
            button.style.position = 'relative';
            button.style.overflow = 'hidden';
            button.appendChild(ripple);
            
            setTimeout(() => {
                ripple.remove();
            }, 600);
        });
    });
});

// Add CSS for ripple animation
const style = document.createElement('style');
style.textContent = `
    @keyframes ripple {
        to {
            transform: scale(4);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);