// App State
let appState = {
    updates: [],
    filteredUpdates: [],
    selectedUpdateId: null,
    activeFilter: 'all',
    searchQuery: '',
    isLoading: false
};

// DOM Elements
const elements = {
    refreshBtn: document.getElementById('refresh-btn'),
    refreshIcon: document.getElementById('refresh-icon'),
    searchInput: document.getElementById('search-input'),
    filterButtons: document.querySelectorAll('.filter-btn'),
    feedContainer: document.getElementById('feed-container'),
    floatingBar: document.getElementById('floating-bar'),
    floatingShareBtn: document.getElementById('floating-share-btn'),
    floatingCloseBtn: document.getElementById('floating-close-btn'),
    
    // Stats
    statTotal: document.getElementById('stat-total'),
    statFeatures: document.getElementById('stat-features'),
    statChanges: document.getElementById('stat-changes'),
    statDeprecations: document.getElementById('stat-deprecations'),
    
    // Modal
    modalOverlay: document.getElementById('modal-overlay'),
    modalClose: document.getElementById('modal-close'),
    composerArea: document.getElementById('composer-area'),
    charCounter: document.getElementById('char-counter'),
    btnTweetNow: document.getElementById('btn-tweet-now'),
    composerPreview: document.getElementById('composer-preview')
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh Button
    elements.refreshBtn.addEventListener('click', fetchReleaseNotes);
    
    // Live Search
    elements.searchInput.addEventListener('input', (e) => {
        appState.searchQuery = e.target.value.toLowerCase();
        applyFiltersAndRender();
    });
    
    // Category Filters
    elements.filterButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            elements.filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            appState.activeFilter = btn.dataset.filter;
            applyFiltersAndRender();
        });
    });
    
    // Floating Bar Close
    elements.floatingCloseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deselectAllCards();
    });
    
    // Floating Bar Share Button
    elements.floatingShareBtn.addEventListener('click', () => {
        if (appState.selectedUpdateId) {
            const selectedUpdate = appState.updates.find(up => up.id === appState.selectedUpdateId);
            if (selectedUpdate) {
                openTweetComposer(selectedUpdate);
            }
        }
    });
    
    // Modal Close
    elements.modalClose.addEventListener('click', closeTweetComposer);
    elements.modalOverlay.addEventListener('click', (e) => {
        if (e.target === elements.modalOverlay) {
            closeTweetComposer();
        }
    });
    
    // Composer Text Input (Character counting)
    elements.composerArea.addEventListener('input', () => {
        updateCharCount();
    });
    
    // Post Tweet
    elements.btnTweetNow.addEventListener('click', submitTweet);
}

// Fetch Release Notes from API
async function fetchReleaseNotes() {
    if (appState.isLoading) return;
    
    setLoadingState(true);
    
    try {
        const response = await fetch('/api/release-notes');
        const result = await response.json();
        
        if (result.success) {
            appState.updates = result.data;
            updateStats();
            applyFiltersAndRender();
        } else {
            renderErrorState(result.error || 'Failed to fetch release notes.');
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        renderErrorState('Network error occurred while fetching updates.');
    } finally {
        setLoadingState(false);
    }
}

// Set Loading State in UI
function setLoadingState(loading) {
    appState.isLoading = loading;
    if (loading) {
        elements.refreshIcon.classList.add('spin');
        elements.refreshBtn.disabled = true;
        deselectAllCards();
        renderSkeletons();
    } else {
        elements.refreshIcon.classList.remove('spin');
        elements.refreshBtn.disabled = false;
    }
}

// Render Loading Skeleton Cards
function renderSkeletons() {
    elements.feedContainer.innerHTML = '';
    for (let i = 0; i < 4; i++) {
        const skeleton = document.createElement('div');
        skeleton.className = 'skeleton-card';
        elements.feedContainer.appendChild(skeleton);
    }
}

// Render Error Message
function renderErrorState(message) {
    elements.feedContainer.innerHTML = `
        <div class="empty-state">
            <i data-lucide="alert-circle" style="color: var(--color-deprecation)"></i>
            <h3>Oops! Something went wrong</h3>
            <p>${escapeHtml(message)}</p>
            <button class="btn btn-secondary" style="margin-top: 1rem" onclick="fetchReleaseNotes()">Try Again</button>
        </div>
    `;
    lucide.createIcons();
}

// Update Dashboard Counters
function updateStats() {
    const total = appState.updates.length;
    const features = appState.updates.filter(u => u.type.toLowerCase().includes('feature')).length;
    const changes = appState.updates.filter(u => u.type.toLowerCase().includes('change')).length;
    const deprecations = appState.updates.filter(u => 
        u.type.toLowerCase().includes('deprecated') || 
        u.type.toLowerCase().includes('deprecation') ||
        u.type.toLowerCase().includes('removal')
    ).length;
    
    elements.statTotal.textContent = total;
    elements.statFeatures.textContent = features;
    elements.statChanges.textContent = changes;
    elements.statDeprecations.textContent = deprecations;
}

// Apply Search Query and Category Filters, then render cards
function applyFiltersAndRender() {
    let filtered = appState.updates;
    
    // 1. Category Filter
    if (appState.activeFilter !== 'all') {
        const filterLower = appState.activeFilter.toLowerCase();
        filtered = filtered.filter(item => {
            const itemType = item.type.toLowerCase();
            if (filterLower === 'deprecation') {
                return itemType.includes('deprecat') || itemType.includes('removal');
            }
            return itemType.includes(filterLower);
        });
    }
    
    // 2. Search Keyword Filter
    if (appState.searchQuery) {
        filtered = filtered.filter(item => {
            return item.text.toLowerCase().includes(appState.searchQuery) ||
                   item.date.toLowerCase().includes(appState.searchQuery) ||
                   item.type.toLowerCase().includes(appState.searchQuery);
        });
    }
    
    appState.filteredUpdates = filtered;
    renderCards();
}

// Render Filtered Cards
function renderCards() {
    elements.feedContainer.innerHTML = '';
    
    if (appState.filteredUpdates.length === 0) {
        elements.feedContainer.innerHTML = `
            <div class="empty-state">
                <i data-lucide="search-x"></i>
                <h3>No updates match your filters</h3>
                <p>Try refining your search keyword or selecting a different category.</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }
    
    appState.filteredUpdates.forEach(update => {
        const card = document.createElement('article');
        card.className = `update-card ${appState.selectedUpdateId === update.id ? 'selected' : ''}`;
        card.dataset.id = update.id;
        
        // Define badge style
        let badgeClass = 'general';
        const typeLower = update.type.toLowerCase();
        if (typeLower.includes('feature')) badgeClass = 'feature';
        else if (typeLower.includes('change')) badgeClass = 'change';
        else if (typeLower.includes('deprecat') || typeLower.includes('removal')) badgeClass = 'deprecation';
        
        card.innerHTML = `
            <div class="update-header">
                <div class="update-meta">
                    <span class="update-date"><i data-lucide="calendar"></i> ${escapeHtml(update.date)}</span>
                    <span class="badge ${badgeClass}">${escapeHtml(update.type)}</span>
                </div>
                <button class="btn-card-tweet" title="Compose Tweet for this update">
                    <i data-lucide="twitter"></i> Tweet
                </button>
            </div>
            <div class="update-body">
                ${update.html}
            </div>
        `;
        
        // Event listeners
        // Clicking anywhere on the card selects it
        card.addEventListener('click', (e) => {
            // If the user clicked the tweet button inside card, don't trigger normal card select
            if (e.target.closest('.btn-card-tweet')) {
                e.stopPropagation();
                openTweetComposer(update);
                return;
            }
            
            selectCard(update.id);
        });
        
        elements.feedContainer.appendChild(card);
    });
    
    lucide.createIcons();
}

// Select a Card
function selectCard(id) {
    if (appState.selectedUpdateId === id) {
        // Toggle selection
        deselectAllCards();
        return;
    }
    
    appState.selectedUpdateId = id;
    
    // Highlight Card
    document.querySelectorAll('.update-card').forEach(card => {
        if (card.dataset.id === id) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
    
    // Show Floating Bar
    const selectedUpdate = appState.updates.find(up => up.id === id);
    if (selectedUpdate) {
        elements.floatingBar.classList.add('active');
    }
}

// Deselect All Cards
function deselectAllCards() {
    appState.selectedUpdateId = null;
    document.querySelectorAll('.update-card').forEach(card => {
        card.classList.remove('selected');
    });
    elements.floatingBar.classList.remove('active');
}

// Open Tweet Composer Modal
function openTweetComposer(update) {
    // Generate pre-filled tweet text
    // Format: BigQuery update ({date}): {Clean plain text summary}
    let plainText = update.text;
    
    // Clean up excessive whitespace/newlines
    plainText = plainText.replace(/\s+/g, ' ').trim();
    
    // Prepare headers and hashtags
    const typeEmoji = update.type.toLowerCase().includes('feature') ? '🚀' : '⚙️';
    const tweetHeader = `${typeEmoji} New BigQuery ${update.type} (${update.date}): `;
    const hashtags = `\n\n#BigQuery #GoogleCloud`;
    
    // Calculate space left for the summary
    // Twitter handles links as exactly 23 characters
    const urlLength = 23;
    const reservedChars = tweetHeader.length + hashtags.length + urlLength + 3; // 3 extra for padding/ellipses
    const maxSummaryLength = 280 - reservedChars;
    
    let summaryText = plainText;
    if (summaryText.length > maxSummaryLength) {
        summaryText = summaryText.substring(0, maxSummaryLength - 3) + '...';
    }
    
    const prefilledText = `${tweetHeader}${summaryText}${hashtags}\n${update.url}`;
    
    // Fill Modal
    elements.composerArea.value = prefilledText;
    elements.composerPreview.textContent = update.url;
    
    // Open Modal
    elements.modalOverlay.classList.add('active');
    elements.composerArea.focus();
    updateCharCount();
}

// Close Tweet Composer Modal
function closeTweetComposer() {
    elements.modalOverlay.classList.remove('active');
}

// Update Realtime Character Count in Composer
function updateCharCount() {
    const text = elements.composerArea.value;
    
    // Twitter counts any URL as exactly 23 characters
    // Let's do a simple count adjusting for URLs
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const urls = text.match(urlRegex) || [];
    
    let textLengthWithoutUrls = text.replace(urlRegex, '');
    let calculatedLength = textLengthWithoutUrls.length + (urls.length * 23);
    
    const limit = 280;
    elements.charCounter.textContent = `${calculatedLength} / ${limit}`;
    
    if (calculatedLength > limit) {
        elements.charCounter.classList.add('error');
        elements.btnTweetNow.disabled = true;
    } else if (calculatedLength === 0) {
        elements.charCounter.classList.remove('error');
        elements.btnTweetNow.disabled = true;
    } else {
        elements.charCounter.classList.remove('error');
        elements.btnTweetNow.disabled = false;
    }
}

// Submit Tweet to Twitter Web Intent
function submitTweet() {
    const text = elements.composerArea.value;
    if (!text || text.length > 280) return; // Basic validation
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer,width=600,height=400');
    closeTweetComposer();
}

// Helper: Escape HTML
function escapeHtml(unsafe) {
    return unsafe
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}
