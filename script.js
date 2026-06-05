// Global Error Logger for Diagnostic Panel
const diagnosticErrors = [];
window.onerror = function(message, source, lineno, colno, error) {
    const time = new Date().toLocaleTimeString();
    const file = source ? source.split('/').pop().split('?')[0] : 'desconocido';
    const errMsg = `[${time}] Error: ${message} (en ${file}:${lineno || 0}:${colno || 0})`;
    diagnosticErrors.push(errMsg);
    updateDiagnosticUI();
    return false;
};

window.onunhandledrejection = function(event) {
    const message = event.reason ? (event.reason.message || event.reason) : 'Promesa rechazada sin razón';
    const time = new Date().toLocaleTimeString();
    const errMsg = `[${time}] Promesa Fallida: ${message}`;
    diagnosticErrors.push(errMsg);
    updateDiagnosticUI();
};

function updateDiagnosticUI() {
    const diagnosticLog = document.getElementById('diagnostic-log');
    const diagnosticBadge = document.getElementById('diagnostic-error-count');
    const btnDiagnosticToggle = document.getElementById('btn-diagnostic-toggle');
    
    if (diagnosticBadge) {
        diagnosticBadge.textContent = diagnosticErrors.length;
        if (diagnosticErrors.length > 0) {
            diagnosticBadge.classList.add('active');
            if (btnDiagnosticToggle) {
                btnDiagnosticToggle.style.borderColor = 'var(--danger)';
                btnDiagnosticToggle.style.boxShadow = '0 0 10px var(--danger-glow)';
            }
        }
    }
    if (diagnosticLog) {
        diagnosticLog.textContent = diagnosticErrors.join('\n');
        diagnosticLog.scrollTop = diagnosticLog.scrollHeight;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const addPlayerForm = document.getElementById('add-player-form');
    const playerNameInput = document.getElementById('player-name');
    const playersContainer = document.getElementById('players-container');
    const emptyState = document.getElementById('empty-state');
    const playerCountText = document.getElementById('player-count');
    
    const colorPresets = document.querySelectorAll('.color-preset');
    const btnResetScores = document.getElementById('btn-reset-scores');
    const btnClearAll = document.getElementById('btn-clear-all');
    const logContainer = document.getElementById('log-container');
    
    const apiStatus = document.getElementById('api-status');
    const statusText = apiStatus.querySelector('.status-text');
    const statusDot = apiStatus.querySelector('.status-dot');
    
    const roomBanner = document.getElementById('room-banner');
    const roomCodeText = document.getElementById('room-code');
    const btnCopyLink = document.getElementById('btn-copy-link');
    
    // Modal Elements
    const confirmModal = document.getElementById('confirm-modal');
    const modalTitle = document.getElementById('modal-title');
    const modalMessage = document.getElementById('modal-message');
    const btnModalCancel = document.getElementById('btn-modal-cancel');
    const btnModalConfirm = document.getElementById('btn-modal-confirm');

    // Diagnostic DOM Elements
    const btnDiagnosticToggle = document.getElementById('btn-diagnostic-toggle');
    const diagnosticContent = document.getElementById('diagnostic-content');
    const btnCopyReport = document.getElementById('btn-copy-report');

    // Tournament DOM Elements
    const tournamentToggle = document.getElementById('tournament-toggle');
    const targetScoreGroup = document.getElementById('target-score-group');
    const targetScoreInput = document.getElementById('target-score');
    const celebrationOverlay = document.getElementById('celebration-overlay');
    const winnerNameText = document.getElementById('winner-name-text');
    const winnerScoreText = document.getElementById('winner-score-text');
    const btnCelebrationClose = document.getElementById('btn-celebration-close');
    
    // API Configuration: Verified KVdb Bucket
    const BUCKET_ID = 'FYYezdJVUvTtLkaCi1qmY6';
    const BASE_API_URL = `https://kvdb.io/${BUCKET_ID}`;
    
    // Application State
    let players = [];
    let history = [];
    let tournamentMode = false;
    let targetScore = 21;

    let roomId = null;
    let selectedHue = 210; // Default blue preset
    let isSaving = false; // Prevent polling while saving
    let pollInterval = null;
    let modalResolver = null;
    let localMode = false;

    // Initialize application
    async function init() {
        // Color preset listeners
        colorPresets.forEach(preset => {
            preset.addEventListener('click', () => {
                colorPresets.forEach(p => p.classList.remove('active'));
                preset.classList.add('active');
                selectedHue = parseInt(preset.dataset.hue, 10);
            });
        });

        // Set action listeners
        addPlayerForm.addEventListener('submit', handleAddPlayer);
        btnResetScores.addEventListener('click', handleResetAll);
        btnClearAll.addEventListener('click', handleClearAll);
        btnCopyLink.addEventListener('click', handleCopyLink);

        // Modal Listeners
        btnModalCancel.addEventListener('click', () => closeModal(false));
        btnModalConfirm.addEventListener('click', () => closeModal(true));

        // Diagnostic Listeners
        if (btnDiagnosticToggle) {
            btnDiagnosticToggle.addEventListener('click', () => {
                diagnosticContent.classList.toggle('active');
            });
        }
        if (btnCopyReport) {
            btnCopyReport.addEventListener('click', handleCopyReport);
        }

        // Tournament Listeners
        if (tournamentToggle) {
            tournamentToggle.addEventListener('change', handleTournamentToggle);
        }
        if (targetScoreInput) {
            targetScoreInput.addEventListener('change', handleTargetScoreChange);
            targetScoreInput.addEventListener('input', handleTargetScoreChange);
        }
        if (btnCelebrationClose) {
            btnCelebrationClose.addEventListener('click', () => {
                celebrationOverlay.classList.remove('active');
            });
        }

        // Load Room from Hash or Create a new one
        await initializeRoom();

        // Start background polling to sync with friends
        if (!localMode) {
            pollInterval = setInterval(syncRoomState, 4000);
        }
    }

    // Validate that the database payload has a correct structure
    function isValidRoomState(data) {
        if (!data || typeof data !== 'object') return false;
        if (!('players' in data) || !Array.isArray(data.players)) return false;
        
        return data.players.every(p => {
            return p && 
                   typeof p.id === 'string' && 
                   typeof p.name === 'string' && 
                   typeof p.score === 'number' &&
                   typeof p.color === 'string';
        });
    }

    // Normalize old arrays or incomplete objects to the new standard object
    function normalizeRoomState(data) {
        if (Array.isArray(data)) {
            return {
                players: data.map(p => ({
                    id: p.id,
                    name: p.name,
                    score: p.score,
                    color: p.color,
                    eliminated: !!p.eliminated
                })),
                history: [],
                tournamentMode: false,
                targetScore: 21
            };
        }
        
        return {
            players: (data.players || []).map(p => ({
                id: p.id,
                name: p.name,
                score: p.score,
                color: p.color,
                eliminated: !!p.eliminated
            })),
            history: data.history || [],
            tournamentMode: !!data.tournamentMode,
            targetScore: typeof data.targetScore === 'number' ? data.targetScore : 21
        };
    }

    // Initialize Room or fetch current Hash
    async function initializeRoom() {
        const hash = window.location.hash;
        const hashMatch = hash.match(/#room=([a-zA-Z0-9_-]+)/);
        
        if (hashMatch && hashMatch[1]) {
            roomId = hashMatch[1];
            
            // If the room ID is 'local' or 'local_session', force local mode immediately
            if (roomId === 'local' || roomId === 'local_session') {
                enableLocalMode([
                    { id: "p1", name: "Sofía", score: 5, color: "hsl(145, 85%, 55%)", eliminated: false },
                    { id: "p2", name: "Mateo", score: 8, color: "hsl(210, 85%, 55%)", eliminated: false }
                ]);
                return;
            }
            
            statusText.textContent = "Sincronizando...";
            roomCodeText.textContent = roomId.substring(0, 10).toUpperCase();
            
            try {
                const success = await loadRoomState(roomId);
                if (!success) {
                    addActivityLog("Sistema", "Creando nueva sala en la nube...", "var(--warning)");
                    await createNewRoom(roomId);
                } else {
                    addActivityLog("Sistema", "Conectado a la sala compartida", "var(--success)");
                }
            } catch (err) {
                console.error("Fallo al inicializar sala compartida, usando modo local:", err);
                enableLocalMode([
                    { id: "p1", name: "Sofía", score: 5, color: "hsl(145, 85%, 55%)", eliminated: false },
                    { id: "p2", name: "Mateo", score: 8, color: "hsl(210, 85%, 55%)", eliminated: false }
                ]);
            }
        } else {
            // Generate a fresh unique room ID locally
            const newRoomId = 'room_' + Math.random().toString(36).substr(2, 9);
            await createNewRoom(newRoomId);
        }
    }

    // Create a new Shared Room
    async function createNewRoom(newRoomId) {
        statusText.textContent = "Preparando sala...";
        roomId = newRoomId;
        window.location.hash = `#room=${roomId}`;
        roomCodeText.textContent = roomId.substring(0, 10).toUpperCase();

        // Seed initial mock players
        players = [
            { id: "p1", name: "Sofía", score: 5, color: "hsl(145, 85%, 55%)", eliminated: false },
            { id: "p2", name: "Mateo", score: 8, color: "hsl(210, 85%, 55%)", eliminated: false }
        ];
        history = [];
        tournamentMode = false;
        targetScore = 21;

        try {
            await saveRoomState();
            setOnlineStatus(true);
            addActivityLog("Sistema", "Nueva sala en vivo inicializada", "var(--primary)");
            updateUI();
        } catch (error) {
            console.error("Error al crear sala en la nube, usando modo local:", error);
            enableLocalMode(players);
        }
    }

    // Load players from KVdb key
    async function loadRoomState(id) {
        try {
            const response = await fetch(`${BASE_API_URL}/${id}`);
            if (response.ok) {
                const data = await response.json();
                if (Array.isArray(data) || isValidRoomState(data)) {
                    const normalized = normalizeRoomState(data);
                    players = normalized.players;
                    history = normalized.history;
                    tournamentMode = normalized.tournamentMode;
                    targetScore = normalized.targetScore;
                    
                    // Update tournament settings UI
                    if (tournamentToggle) tournamentToggle.checked = tournamentMode;
                    if (targetScoreGroup) targetScoreGroup.style.display = tournamentMode ? 'flex' : 'none';
                    if (targetScoreInput) targetScoreInput.value = targetScore;
                    
                    setOnlineStatus(true);
                    updateUI();
                    return true;
                } else {
                    console.warn("Estructura de datos inválida en el servidor para la sala:", id);
                    return false;
                }
            }
            if (response.status === 404) {
                return false;
            }
            throw new Error(`Load failed: status ${response.status}`);
        } catch (error) {
            console.warn("Error de conexión al cargar sala:", error.message);
            setOnlineStatus(false);
            return false;
        }
    }

    // Save current players array to KVdb key
    async function saveRoomState() {
        const payload = {
            players,
            history,
            tournamentMode,
            targetScore
        };

        if (localMode) {
            try {
                localStorage.setItem('aether_room_local', JSON.stringify(payload));
            } catch (e) {
                console.warn("No se pudo escribir en localStorage:", e);
            }
            return;
        }

        isSaving = true;
        try {
            const response = await fetch(`${BASE_API_URL}/${roomId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            
            if (response.ok) {
                setOnlineStatus(true);
            } else {
                throw new Error(`PUT failed: status ${response.status}`);
            }
        } catch (error) {
            console.warn("Fallo al sincronizar con la nube:", error);
            setOnlineStatus(false);
            throw error; // Propagate to caller
        } finally {
            isSaving = false;
        }
    }

    // Polling sync function (runs in background)
    async function syncRoomState() {
        if (isSaving || localMode || !roomId) return;

        try {
            const response = await fetch(`${BASE_API_URL}/${roomId}`);
            if (response.ok) {
                const data = await response.json();
                setOnlineStatus(true);
                
                if (Array.isArray(data) || isValidRoomState(data)) {
                    const freshState = normalizeRoomState(data);
                    
                    // Compare states to see if anything changed
                    if (hasStateChanged(players, freshState.players) || 
                        tournamentMode !== freshState.tournamentMode || 
                        targetScore !== freshState.targetScore ||
                        history.length !== freshState.history.length) {
                        
                        diffAndLogChanges(players, freshState.players);
                        
                        players = freshState.players;
                        history = freshState.history;
                        tournamentMode = freshState.tournamentMode;
                        targetScore = freshState.targetScore;
                        
                        // Update tournament settings UI to match incoming state
                        if (tournamentToggle) tournamentToggle.checked = tournamentMode;
                        if (targetScoreGroup) targetScoreGroup.style.display = tournamentMode ? 'flex' : 'none';
                        if (targetScoreInput) targetScoreInput.value = targetScore;
                        
                        updateUI();
                    }
                } else {
                    console.warn("Datos de sincronización inválidos recibidos de la nube.");
                }
            } else if (response.status === 404) {
                // Room deleted on server, recreate it
                await saveRoomState();
            }
        } catch (error) {
            console.warn("Error de conexión durante la sincronización automática:", error);
            setOnlineStatus(false);
        }
    }

    // Check if player states differ
    function hasStateChanged(current, incoming) {
        if (current.length !== incoming.length) return true;
        
        for (let i = 0; i < current.length; i++) {
            const c = current[i];
            const inc = incoming.find(p => p.id === c.id);
            if (!inc) return true;
            if (inc.score !== c.score || inc.name !== c.name || !!inc.eliminated !== !!c.eliminated) return true;
        }
        return false;
    }

    // Diffs score changes between remote and local state to show log notifications
    function diffAndLogChanges(oldList, newList) {
        newList.forEach(newP => {
            const oldP = oldList.find(o => o.id === newP.id);
            if (oldP && oldP.score !== newP.score) {
                const diff = newP.score - oldP.score;
                const verb = diff > 0 ? "sumó" : "restó";
                addActivityLog(newP.name, `(amigo) ${verb} ${Math.abs(diff)} pt(s) (total: ${newP.score})`, newP.color);
            }
            if (oldP && !!oldP.eliminated !== !!newP.eliminated) {
                const state = newP.eliminated ? "fue eliminado del torneo" : "fue reintegrado al torneo";
                addActivityLog(newP.name, `(amigo) ${state}`, newP.color);
            }
        });
        
        // Log new players added by others
        newList.forEach(newP => {
            if (!oldList.some(o => o.id === newP.id)) {
                addActivityLog(newP.name, "se unió a la sala en otro dispositivo", newP.color);
            }
        });
        
        // Log deleted players by others
        oldList.forEach(oldP => {
            if (!newList.some(n => n.id === oldP.id)) {
                addActivityLog(oldP.name, "fue eliminado por otro usuario", oldP.color);
            }
        });
    }

    // Fallback to local mode
    function enableLocalMode(initialData) {
        localMode = true;
        roomId = 'local';
        window.location.hash = `#room=local`;
        roomCodeText.textContent = 'LOCAL';
        
        let localData = null;
        try {
            localData = localStorage.getItem('aether_room_local');
        } catch (e) {
            console.warn("localStorage no disponible:", e);
        }

        if (localData) {
            try {
                const data = JSON.parse(localData);
                if (Array.isArray(data) || isValidRoomState(data)) {
                    const normalized = normalizeRoomState(data);
                    players = normalized.players;
                    history = normalized.history;
                    tournamentMode = normalized.tournamentMode;
                    targetScore = normalized.targetScore;
                } else {
                    players = initialData;
                    history = [];
                    tournamentMode = false;
                    targetScore = 21;
                }
            } catch (e) {
                players = initialData;
                history = [];
                tournamentMode = false;
                targetScore = 21;
            }
        } else {
            players = initialData;
            history = [];
            tournamentMode = false;
            targetScore = 21;
        }
        
        // Update tournament settings UI to match loaded state
        if (tournamentToggle) tournamentToggle.checked = tournamentMode;
        if (targetScoreGroup) targetScoreGroup.style.display = tournamentMode ? 'flex' : 'none';
        if (targetScoreInput) targetScoreInput.value = targetScore;
        
        setOnlineStatus(false);
        addActivityLog("Sistema", "Ejecutando en Modo Local (sin internet)", "var(--warning)");
        updateUI();
    }

    // Set network styling
    function setOnlineStatus(online) {
        if (online && !localMode) {
            statusText.textContent = "Sincronizado";
            statusDot.className = "status-dot online";
            apiStatus.style.background = "hsla(145, 85%, 42%, 0.10)";
            apiStatus.style.borderColor = "hsla(145, 85%, 42%, 0.25)";
        } else {
            statusText.textContent = localMode ? "Desconectado (Local)" : "Reconectando...";
            statusDot.className = "status-dot offline";
            apiStatus.style.background = "hsla(38, 95%, 50%, 0.10)";
            apiStatus.style.borderColor = "hsla(38, 95%, 50%, 0.25)";
        }
    }

    // Render list with FLIP transition
    function updateUI() {
        // 1. Measure
        const firstPositions = {};
        const cards = document.querySelectorAll('.player-card');
        cards.forEach(card => {
            const id = card.dataset.id;
            firstPositions[id] = card.getBoundingClientRect().top;
        });

        // 2. Sort: Players ordered by score DESC. Eliminated players are always pushed to the bottom!
        const sortedPlayers = [...players].sort((a, b) => {
            if (a.eliminated && !b.eliminated) return 1;
            if (!a.eliminated && b.eliminated) return -1;
            return b.score - a.score;
        });
        
        // 3. Clear deleted cards
        const existingCardIds = new Set(players.map(p => p.id));
        const renderedCards = document.querySelectorAll('.player-card');
        renderedCards.forEach(card => {
            if (!existingCardIds.has(card.dataset.id)) {
                card.remove();
            }
        });

        if (sortedPlayers.length === 0) {
            emptyState.style.display = 'block';
            emptyState.querySelector('h3').textContent = 'No hay jugadores activos';
            emptyState.querySelector('p').textContent = 'Agrega jugadores en la barra lateral para empezar a contar puntos.';
            playerCountText.textContent = '0 Jugadores';
            return;
        } else {
            emptyState.style.display = 'none';
        }

        playerCountText.textContent = `${sortedPlayers.length} ${sortedPlayers.length === 1 ? 'Jugador' : 'Jugadores'}`;

        // 4. Render/Re-arrange
        sortedPlayers.forEach((player, index) => {
            let card = document.querySelector(`.player-card[data-id="${player.id}"]`);
            const isNew = !card;
            
            if (isNew) {
                card = createPlayerCard(player);
                playersContainer.appendChild(card);
            }
            
            // Update inline inputs if values mismatch (but NOT if focused by this user!)
            const nameInput = card.querySelector('.player-name-input');
            if (nameInput && document.activeElement !== nameInput && nameInput.value !== player.name) {
                nameInput.value = player.name;
            }

            const scoreInput = card.querySelector('.score-input');
            if (scoreInput && document.activeElement !== scoreInput) {
                const val = parseInt(scoreInput.value, 10);
                if (val !== player.score) {
                    animateNumber(scoreInput, val || 0, player.score);
                }
            }

            // Status checks: Winner and Eliminated classes
            const isWinner = tournamentMode && player.score >= targetScore && !player.eliminated;
            
            let cardClasses = `player-card rank-${index + 1}`;
            if (player.eliminated) cardClasses += ' eliminated';
            if (isWinner) cardClasses += ' winner';
            card.className = cardClasses;
            
            card.querySelector('.player-rank').textContent = index + 1;

            // Update badge
            const badge = card.querySelector('.player-badge');
            if (player.eliminated) {
                badge.textContent = '⚡ Eliminado';
                badge.style.display = 'inline-block';
                badge.style.borderColor = 'var(--text-muted)';
                badge.style.color = 'var(--text-muted)';
            } else if (isWinner) {
                badge.textContent = '👑 Ganador';
                badge.style.display = 'inline-block';
                badge.style.borderColor = 'var(--warning)';
                badge.style.color = 'var(--warning)';
            } else if (index === 0 && player.score > 0) {
                badge.textContent = '👑 Líder';
                badge.style.display = 'inline-block';
                badge.style.borderColor = 'var(--player-accent-shadow)';
                badge.style.color = 'var(--player-accent)';
            } else if (index === sortedPlayers.filter(p => !p.eliminated).length - 1 && sortedPlayers.length > 2 && player.score > 0) {
                badge.textContent = '⚡ Colero';
                badge.style.display = 'inline-block';
                badge.style.borderColor = 'rgba(255,255,255,0.05)';
                badge.style.color = 'var(--text-muted)';
            } else {
                badge.style.display = 'none';
            }

            // Disable buttons if eliminated or if tournament is over and someone else won
            const isTournamentOver = tournamentMode && players.some(p => p.score >= targetScore && !p.eliminated);
            const shouldDisableControls = player.eliminated || (isTournamentOver && !isWinner);
            
            card.querySelectorAll('.btn-score').forEach(btn => {
                btn.disabled = shouldDisableControls;
            });
            if (scoreInput) {
                scoreInput.disabled = shouldDisableControls;
            }
            if (nameInput) {
                nameInput.disabled = player.eliminated;
            }
            
            // Toggle eliminate button
            const btnEliminate = card.querySelector('.btn-eliminate-player');
            if (btnEliminate) {
                btnEliminate.style.display = tournamentMode ? 'flex' : 'none';
                btnEliminate.textContent = player.eliminated ? 'Restaurar' : 'Eliminar';
                btnEliminate.className = `btn-eliminate-player ${player.eliminated ? 'btn-restore' : 'btn-eliminate'}`;
            }
        });

        // 5. Invert & Play FLIP transition
        const newCards = document.querySelectorAll('.player-card');
        newCards.forEach(card => {
            const id = card.dataset.id;
            const oldTop = firstPositions[id];
            const newRect = card.getBoundingClientRect();
            
            if (oldTop !== undefined) {
                const deltaY = oldTop - newRect.top;
                if (deltaY !== 0) {
                    card.style.transition = 'none';
                    card.style.transform = `translateY(${deltaY}px)`;
                    
                    card.offsetHeight; // force layout engine reflow
                    card.style.transition = 'transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)';
                    card.style.transform = '';
                }
            } else {
                card.style.opacity = '0';
                card.style.transform = 'scale(0.88) translateY(10px)';
                card.offsetHeight;
                card.style.transition = 'opacity 0.4s ease, transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                card.style.opacity = '1';
                card.style.transform = '';
            }
        });
        
        // 6. Check for winner to show Celebration Overlay (if not already celebrating)
        if (tournamentMode) {
            const winner = players.find(p => p.score >= targetScore && !p.eliminated);
            if (winner) {
                const alreadyCelebrating = celebrationOverlay.classList.contains('active');
                const lastWinnerName = celebrationOverlay.dataset.lastWinner;
                
                if (!alreadyCelebrating && lastWinnerName !== winner.name) {
                    showCelebration(winner);
                }
            } else {
                celebrationOverlay.classList.remove('active');
                celebrationOverlay.dataset.lastWinner = '';
            }
        }
    }

    // Helper to create card node
    function createPlayerCard(player) {
        const card = document.createElement('div');
        card.className = 'player-card';
        card.dataset.id = player.id;
        
        // Setup HSL colors
        const accentColor = player.color;
        const colorLight = accentColor.replace('55%)', '75%)');
        const colorShadow = accentColor.replace('55%)', '55%, 0.25');
        
        card.style.setProperty('--player-accent', accentColor);
        card.style.setProperty('--player-accent-light', colorLight);
        card.style.setProperty('--player-accent-shadow', colorShadow);

        const initials = player.name.split(' ').map(n => n[0]).join('').slice(0, 2);

        card.innerHTML = `
            <div class="player-info-wrapper">
                <span class="player-rank">0</span>
                <div class="player-avatar">${escapeHTML(initials)}</div>
                <div class="player-details">
                    <input type="text" class="player-name-input" value="${escapeHTML(player.name)}" placeholder="Nombre" maxlength="20" title="Haz clic para cambiar el nombre">
                    <span class="player-badge"></span>
                </div>
            </div>
            <div class="player-score-area">
                <div class="score-display-wrapper">
                    <input type="number" class="score-input" value="${player.score}" min="0" max="9999" title="Escribe el puntaje directamente">
                </div>
                <div class="score-controls">
                    <button type="button" class="btn-score btn-minus" data-change="-1">-1</button>
                    <button type="button" class="btn-score btn-plus" data-change="1">+1</button>
                    <button type="button" class="btn-score btn-plus-big" data-change="5">+5</button>
                </div>
                <button type="button" class="btn-eliminate-player" title="Eliminar del torneo" style="display: none;">Eliminar</button>
                <button type="button" class="btn-delete-player" title="Eliminar jugador completamente">✕</button>
            </div>
        `;

        // Event listeners for adjustments
        card.querySelectorAll('.btn-score').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const change = parseInt(btn.dataset.change, 10);
                adjustPlayerScore(player.id, change, e);
            });
        });

        // Event listeners for inline name input edits
        const nameInput = card.querySelector('.player-name-input');
        nameInput.addEventListener('blur', () => {
            handleNameChange(player.id, nameInput);
        });
        nameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                nameInput.blur();
            }
        });

        // Event listeners for inline manual score typing edits
        const scoreInput = card.querySelector('.score-input');
        scoreInput.addEventListener('blur', () => {
            handleManualScoreEdit(player.id, scoreInput);
        });
        scoreInput.addEventListener('change', () => {
            handleManualScoreEdit(player.id, scoreInput);
        });
        scoreInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                scoreInput.blur();
            }
        });

        // Eliminate / Restore button listener
        card.querySelector('.btn-eliminate-player').addEventListener('click', () => {
            togglePlayerElimination(player.id);
        });

        // Delete player completely button listener
        card.querySelector('.btn-delete-player').addEventListener('click', () => {
            handleDeletePlayer(player.id);
        });

        return card;
    }

    // Number roll counters (adapted for input values)
    function animateNumber(element, start, end) {
        const duration = 350; // ms
        const startTime = performance.now();
        
        function update(currentTime) {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const ease = progress * (2 - progress); // Ease out
            const currentVal = Math.floor(start + (end - start) * ease);
            
            // Check if element is an input or a span
            if (element.tagName === 'INPUT') {
                element.value = currentVal;
            } else {
                element.textContent = currentVal;
            }
            
            if (progress < 1) {
                requestAnimationFrame(update);
            } else {
                if (element.tagName === 'INPUT') {
                    element.value = end;
                } else {
                    element.textContent = end;
                }
            }
        }
        requestAnimationFrame(update);
    }

    // Show celebration modal
    function showCelebration(winner) {
        winnerNameText.textContent = `¡${winner.name} Gana!`;
        winnerScoreText.textContent = `${winner.score} pts`;
        celebrationOverlay.classList.add('active');
        celebrationOverlay.dataset.lastWinner = winner.name;
        
        addActivityLog("Torneo", `🏆 ¡${winner.name} ha ganado el torneo con ${winner.score} puntos!`, "var(--warning)");
    }

    // Action Handlers

    // Add Player
    async function handleAddPlayer(e) {
        e.preventDefault();
        const name = playerNameInput.value.trim();
        if (!name) return;

        const color = `hsl(${selectedHue}, 85%, 55%)`;

        const newPlayer = {
            id: 'player_' + Math.random().toString(36).substr(2, 9),
            name,
            score: 0,
            color,
            eliminated: false
        };

        players.push(newPlayer);
        addActivityLog(name, "ingresó a la sala", color);
        
        history.push({
            id: 'hist_' + Math.random().toString(36).substr(2, 9),
            playerName: name,
            change: 0,
            newScore: 0,
            timestamp: new Date().toISOString(),
            type: 'join'
        });

        playerNameInput.value = '';
        updateUI();
        await saveRoomState();
    }

    // Adjust score from buttons
    async function adjustPlayerScore(id, change, event) {
        const player = players.find(p => p.id === id);
        if (!player) return;

        const originalScore = player.score;
        player.score = Math.max(0, player.score + change);
        const actualChange = player.score - originalScore;

        const card = document.querySelector(`.player-card[data-id="${id}"]`);
        const scoreDisplay = card.querySelector('.score-display-wrapper');
        triggerFloatingPoint(scoreDisplay, actualChange);

        if (actualChange !== 0) {
            const verb = actualChange > 0 ? "sumó" : "restó";
            addActivityLog(player.name, `${verb} ${actualChange > 0 ? "+" : ""}${actualChange} pt(s) (total: ${player.score})`, player.color);
            
            history.push({
                id: 'hist_' + Math.random().toString(36).substr(2, 9),
                playerName: player.name,
                change: actualChange,
                newScore: player.score,
                timestamp: new Date().toISOString(),
                type: 'score'
            });

            updateUI();
            await saveRoomState();
        }
    }

    // Handle inline player name change
    async function handleNameChange(id, inputElement) {
        const player = players.find(p => p.id === id);
        if (!player) return;
        
        const newName = inputElement.value.trim();
        if (!newName || newName === player.name) {
            inputElement.value = player.name; // reset if invalid
            return;
        }

        const oldName = player.name;
        player.name = newName;
        
        // Update initials in avatar
        const card = document.querySelector(`.player-card[data-id="${id}"]`);
        if (card) {
            const initials = player.name.split(' ').map(n => n[0]).join('').slice(0, 2);
            card.querySelector('.player-avatar').textContent = initials;
        }

        addActivityLog(oldName, `cambió su nombre a "${player.name}"`, player.color);
        
        history.push({
            id: 'hist_' + Math.random().toString(36).substr(2, 9),
            playerName: player.name,
            change: 0,
            newScore: player.score,
            timestamp: new Date().toISOString(),
            type: 'nameChange'
        });

        await saveRoomState();
    }

    // Handle direct keyboard score edits
    async function handleManualScoreEdit(id, scoreInputElement) {
        const player = players.find(p => p.id === id);
        if (!player) return;
        
        let newScore = parseInt(scoreInputElement.value, 10);
        if (isNaN(newScore) || newScore < 0) {
            scoreInputElement.value = player.score; // reset
            return;
        }

        if (newScore === player.score) return;

        const originalScore = player.score;
        player.score = newScore;
        const actualChange = player.score - originalScore;

        const card = document.querySelector(`.player-card[data-id="${id}"]`);
        if (card) {
            const scoreDisplay = card.querySelector('.score-display-wrapper');
            triggerFloatingPoint(scoreDisplay, actualChange);
        }

        const verb = actualChange > 0 ? "escribió" : "restó manual";
        const sign = actualChange > 0 ? "+" : "";
        addActivityLog(player.name, `${verb} ${sign}${actualChange} pt(s) (total: ${player.score})`, player.color);
        
        history.push({
            id: 'hist_' + Math.random().toString(36).substr(2, 9),
            playerName: player.name,
            change: actualChange,
            newScore: player.score,
            timestamp: new Date().toISOString(),
            type: 'score'
        });

        updateUI();
        await saveRoomState();
    }

    // Toggle player elimination status in Tournament Mode
    async function togglePlayerElimination(id) {
        const player = players.find(p => p.id === id);
        if (!player) return;
        
        player.eliminated = !player.eliminated;
        
        const stateWord = player.eliminated ? "eliminado del torneo" : "reintegrado al torneo";
        const actionType = player.eliminated ? "eliminate" : "restore";
        
        addActivityLog(player.name, `fue ${stateWord}`, player.color);
        
        history.push({
            id: 'hist_' + Math.random().toString(36).substr(2, 9),
            playerName: player.name,
            change: 0,
            newScore: player.score,
            timestamp: new Date().toISOString(),
            type: actionType
        });
        
        updateUI();
        await saveRoomState();
    }

    // Toggle tournament mode
    async function handleTournamentToggle() {
        tournamentMode = tournamentToggle.checked;
        targetScoreGroup.style.display = tournamentMode ? 'flex' : 'none';
        
        const stateWord = tournamentMode ? "activado" : "desactivado";
        addActivityLog("Sistema", `Modo Torneo ${stateWord} (Meta: ${targetScore} pts)`, "var(--warning)");
        
        updateUI();
        await saveRoomState();
    }

    // Change target score
    async function handleTargetScoreChange() {
        const val = parseInt(targetScoreInput.value, 10);
        if (!isNaN(val) && val > 0) {
            if (targetScore !== val) {
                targetScore = val;
                addActivityLog("Sistema", `Meta del torneo cambiada a ${targetScore} pts`, "var(--warning)");
                
                updateUI();
                await saveRoomState();
            }
        }
    }

    // Delete Player completely
    async function handleDeletePlayer(id) {
        const player = players.find(p => p.id === id);
        if (!player) return;

        const confirmDelete = await showConfirm(
            "Eliminar Jugador", 
            `¿Estás seguro de eliminar a ${player.name}?`
        );
        if (!confirmDelete) return;

        players = players.filter(p => p.id !== id);
        addActivityLog(player.name, "fue eliminado de la sala", player.color);
        
        history.push({
            id: 'hist_' + Math.random().toString(36).substr(2, 9),
            playerName: player.name,
            change: 0,
            newScore: 0,
            timestamp: new Date().toISOString(),
            type: 'leave'
        });

        updateUI();
        await saveRoomState();
    }

    // Reset scores
    async function handleResetAll() {
        if (players.length === 0) return;
        
        const confirmReset = await showConfirm(
            "Reiniciar Puntajes",
            "¿Reiniciar todos los puntajes a 0?"
        );
        if (!confirmReset) return;

        players.forEach(p => {
            p.score = 0;
            p.eliminated = false;
        });
        
        addActivityLog("Sistema", "reinició todos los puntajes a 0", "var(--warning)");
        
        history.push({
            id: 'hist_' + Math.random().toString(36).substr(2, 9),
            playerName: "Sistema",
            change: 0,
            newScore: 0,
            timestamp: new Date().toISOString(),
            type: 'resetAll'
        });

        celebrationOverlay.classList.remove('active');
        celebrationOverlay.dataset.lastWinner = '';

        updateUI();
        await saveRoomState();
    }

    // Clear all
    async function handleClearAll() {
        if (players.length === 0) return;

        const confirmClear = await showConfirm(
            "Eliminar Todos",
            "¿Eliminar a todos los jugadores de la sala?"
        );
        if (!confirmClear) return;

        players = [];
        history = [];
        
        addActivityLog("Sistema", "eliminó a todos los jugadores", "var(--danger)");
        
        history.push({
            id: 'hist_' + Math.random().toString(36).substr(2, 9),
            playerName: "Sistema",
            change: 0,
            newScore: 0,
            timestamp: new Date().toISOString(),
            type: 'clearAll'
        });

        celebrationOverlay.classList.remove('active');
        celebrationOverlay.dataset.lastWinner = '';

        updateUI();
        await saveRoomState();
    }

    // Copy room link
    function handleCopyLink() {
        const link = window.location.href;
        
        navigator.clipboard.writeText(link).then(() => {
            const originalText = btnCopyLink.innerHTML;
            btnCopyLink.innerHTML = `<span class="share-icon">✓</span> ¡Enlace Copiado!`;
            btnCopyLink.style.background = 'linear-gradient(135deg, var(--success) 0%, hsl(145, 85%, 55%) 100%)';
            btnCopyLink.style.boxShadow = '0 6px 20px rgba(16, 185, 129, 0.4)';
            
            setTimeout(() => {
                btnCopyLink.innerHTML = originalText;
                btnCopyLink.style.background = '';
                btnCopyLink.style.boxShadow = '';
            }, 2500);
        }).catch(err => {
            console.error("Fallo al copiar enlace:", err);
            alert("No se pudo copiar el enlace automáticamente. Cópialo de la barra de direcciones.");
        });
    }

    // Point float indicators animation
    function triggerFloatingPoint(anchorElement, change) {
        if (change === 0) return;
        
        const floatSpan = document.createElement('span');
        floatSpan.className = `floating-point ${change > 0 ? 'positive' : 'negative'}`;
        floatSpan.textContent = change > 0 ? `+${change}` : change;

        const rect = anchorElement.getBoundingClientRect();
        
        // Position offset
        floatSpan.style.left = `${rect.left + rect.width / 2}px`;
        floatSpan.style.top = `${rect.top + window.scrollY}px`;

        document.body.appendChild(floatSpan);

        setTimeout(() => {
            floatSpan.remove();
        }, 1200);
    }

    // Log Activity Feed
    function addActivityLog(name, action, color) {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        
        const placeholder = logContainer.querySelector('.log-placeholder');
        if (placeholder) {
            placeholder.remove();
        }

        const logItem = document.createElement('div');
        logItem.className = 'log-item';
        logItem.style.setProperty('--log-accent', color);
        
        logItem.innerHTML = `
            <span><strong>${escapeHTML(name)}</strong> ${escapeHTML(action)}</span>
            <span class="log-time">${time}</span>
        `;

        logContainer.insertBefore(logItem, logContainer.firstChild);

        const logItems = logContainer.querySelectorAll('.log-item');
        if (logItems.length > 20) {
            logItems[logItems.length - 1].remove();
        }
    }

    // Promise-Based Confirmation Modal
    function showConfirm(title, message) {
        modalTitle.textContent = title;
        modalMessage.textContent = message;
        confirmModal.classList.add('active');
        
        return new Promise(resolve => {
            modalResolver = resolve;
        });
    }

    // Close Modal
    function closeModal(result) {
        confirmModal.classList.remove('active');
        if (modalResolver) {
            modalResolver(result);
            modalResolver = null;
        }
    }

    // Helper to escape HTML characters
    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g, 
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag] || tag)
        );
    }

    // Copy Diagnostic Report to Clipboard
    function handleCopyReport() {
        const report = `=== REPORTE DE DIAGNÓSTICO AETHER SCORE ===
Fecha: ${new Date().toString()}
URL: ${window.location.href}
Modo: ${localMode ? 'LOCAL' : 'NUBE'}
RoomID: ${roomId}
Player Count: ${players ? players.length : 0}
Errores en consola:
${diagnosticErrors.length > 0 ? diagnosticErrors.join('\n') : 'Ninguno registrado.'}`;
        
        navigator.clipboard.writeText(report).then(() => {
            const originalText = btnCopyReport.textContent;
            btnCopyReport.textContent = '¡Copiado!';
            setTimeout(() => btnCopyReport.textContent = originalText, 2000);
        }).catch(err => {
            console.error("Fallo al copiar reporte:", err);
            alert("No se pudo copiar el reporte automáticamente.");
        });
    }

    // Visibility listener to pause polling when tab is hidden
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            if (pollInterval) {
                clearInterval(pollInterval);
                pollInterval = null;
            }
        } else {
            if (!localMode && roomId && !pollInterval) {
                syncRoomState();
                pollInterval = setInterval(syncRoomState, 4000);
            }
        }
    });

    init();
});
