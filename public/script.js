let undoState = null;
let playerEditState = null;
let language = 'en';
let wakeLockSentinel = null;
let wakeLockRequest = null;
let wakeLockGeneration = 0;
let wakeLockState = 'idle';
let deferredInstallPrompt = null;
let pwaGuidanceKind = 'checking';
let fiveServeMode = false;
let serveCounts = {
    left: 0,
    right: 0
};

const translations = {
    en: {
        switchCourts: 'Switch<br>Courts',
        toggleServe: 'Toggle<br>Serve',
        point: 'Point',
        resetScores: 'Reset Scores',
        resetPlayers: 'Reset Players',
        resetAll: 'Reset All',
        fiveServes: '5 Serves',
        rotate: '5/5 Rotate',
        undo: 'Undo',
        language: '日本語',
        screenAwake: 'Screen awake',
        keepScreenAwake: 'Keep screen awake',
        offlineReady: 'Offline ready. Add from the browser menu.',
        iosInstall: 'To install: Share → Add to Home Screen',
        install: 'Install app',
        offlineUnavailable: 'Offline install unavailable. Online play still works.'
    },
    ja: {
        switchCourts: 'コート<br>交換',
        toggleServe: 'サーブ<br>交代',
        point: '得点',
        resetScores: '得点リセット',
        resetPlayers: '選手リセット',
        resetAll: '全リセット',
        fiveServes: '5本サーブ',
        rotate: '5/5 ローテ',
        undo: '戻る',
        language: 'English',
        screenAwake: '画面点灯中',
        keepScreenAwake: '画面を点けたままにする',
        offlineReady: 'オフライン利用できます。ブラウザのメニューから追加してください。',
        iosInstall: 'インストール: 共有 → ホーム画面に追加',
        install: 'アプリを追加',
        offlineUnavailable: 'オフライン機能非対応。オンライン利用はできます。'
    }
};

function getGameState() {
    return {
        scores: {
            left: document.getElementById('left-score').value,
            right: document.getElementById('right-score').value
        },
        players: Array.from(document.querySelectorAll('.coat .player'), input => input.value),
        serveFlags: {
            left: document.getElementById('left-serve-flag').value,
            right: document.getElementById('right-serve-flag').value
        },
        fiveServeMode,
        serveCounts: { ...serveCounts }
    };
}

function statesAreEqual(first, second) {
    const comparable = state => ({
        scores: {
            left: parseInt(state.scores.left, 10) || 0,
            right: parseInt(state.scores.right, 10) || 0
        },
        players: state.players,
        serveFlags: state.serveFlags,
        fiveServeMode: state.fiveServeMode,
        serveCounts: state.serveCounts
    });

    return JSON.stringify(comparable(first)) === JSON.stringify(comparable(second));
}

function updateUndoButton() {
    document.getElementById('undo-button').disabled = undoState === null;
}

function saveUndoState(before, after = getGameState()) {
    if (!statesAreEqual(before, after)) {
        undoState = before;
        updateUndoButton();
    }
}

function performAction(action) {
    const before = getGameState();
    action();
    saveUndoState(before);
}

function undoLastAction() {
    if (undoState === null) {
        return;
    }

    document.getElementById('left-score').value = undoState.scores.left;
    document.getElementById('right-score').value = undoState.scores.right;

    document.querySelectorAll('.coat .player').forEach((input, index) => {
        input.value = undoState.players[index];
    });

    document.getElementById('left-serve-flag').value = undoState.serveFlags.left;
    document.getElementById('right-serve-flag').value = undoState.serveFlags.right;
    fiveServeMode = undoState.fiveServeMode;
    serveCounts = { ...undoState.serveCounts };
    updateLanguage();
    updateFiveServeDisplay();
    updateServeHighlight();

    undoState = null;
    playerEditState = null;
    updateUndoButton();
}

function increaseScore(side) {
    performAction(() => {
        const scoreBox = document.getElementById(`${side}-score`);
        const score = parseInt(scoreBox.value, 10) || 0;
        scoreBox.value = score + 1;
    });
}

function decreaseScore(side) {
    performAction(() => {
        const scoreBox = document.getElementById(`${side}-score`);
        const score = parseInt(scoreBox.value, 10) || 0;
        if (score > 0) {
            scoreBox.value = score - 1;
        }
    });
}

function resetScores() {
    performAction(resetScoresState);
}

function resetScoresState() {
    document.getElementById('left-score').value = '0';
    document.getElementById('right-score').value = '0';
    resetServeCounts();
}

function validateInput(input) {
    input.value = input.value.replace(/[^0-9]/g, '').slice(0, 2);
}

function rotatePlayersClockwise(side) {
    performAction(() => rotatePlayersClockwiseState(side));
}

function rotatePlayersClockwiseState(side) {
    const playerIds = [];
    for (let i = 1; i <= 6; i++) {
        playerIds.push(`${side}-player-${i}`);
    }

    const playerValues = playerIds.map(id => document.getElementById(id).value);
    playerValues.push(playerValues.shift());
    playerIds.forEach((id, index) => {
        document.getElementById(id).value = playerValues[index];
    });
    resetServeCountForServer(side);
}

function rotatePlayersCounterClockwise(side) {
    performAction(() => rotatePlayersCounterClockwiseState(side));
}

function rotatePlayersCounterClockwiseState(side) {
    const playerIds = [];
    for (let i = 1; i <= 6; i++) {
        playerIds.push(`${side}-player-${i}`);
    }

    const playerValues = playerIds.map(id => document.getElementById(id).value);
    playerValues.unshift(playerValues.pop());
    playerIds.forEach((id, index) => {
        document.getElementById(id).value = playerValues[index];
    });
    resetServeCountForServer(side);
}

function resetPlayers(side) {
    const playerInputs = document.querySelectorAll(`.${side}-coat .player`);
    playerInputs.forEach(input => {
        input.value = '';
    });
}

function resetAllPlayers() {
    performAction(resetAllPlayersState);
}

function resetAllPlayersState() {
    resetPlayers('left');
    resetPlayers('right');
}

function resetAll() {
    performAction(() => {
        resetAllPlayersState();
        resetScoresState();
    });
}

function toggleServe() {
    performAction(toggleServeState);
}

function toggleServeState() {
    const leftServeFlag = document.getElementById('left-serve-flag');
    const rightServeFlag = document.getElementById('right-serve-flag');

    if (leftServeFlag.value === '1') {
        leftServeFlag.value = '0';
        rightServeFlag.value = '1';
    } else {
        leftServeFlag.value = '1';
        rightServeFlag.value = '0';
    }
    resetServeCounts();
    updateServeHighlight();
    updateFiveServeDisplay();
}

function updateServeHighlight() {
    const leftServeFlag = document.getElementById('left-serve-flag').value;
    const rightServeFlag = document.getElementById('right-serve-flag').value;
    const leftPlayer1Input = document.getElementById('left-player-1');
    const rightPlayer1Input = document.getElementById('right-player-1');

    leftPlayer1Input.classList.toggle('serve-highlight', leftServeFlag === '1');
    rightPlayer1Input.classList.toggle('serve-highlight', rightServeFlag === '1');
}

function swapCourt() {
    performAction(swapCourtState);
}

function swapCourtState() {
    const leftScore = document.getElementById('left-score').value;
    const rightScore = document.getElementById('right-score').value;
    document.getElementById('left-score').value = rightScore;
    document.getElementById('right-score').value = leftScore;

    for (let i = 1; i <= 6; i++) {
        const leftPlayer = document.getElementById(`left-player-${i}`);
        const rightPlayer = document.getElementById(`right-player-${i}`);
        const temp = leftPlayer.value;
        leftPlayer.value = rightPlayer.value;
        rightPlayer.value = temp;
    }

    const leftServeFlag = document.getElementById('left-serve-flag');
    const rightServeFlag = document.getElementById('right-serve-flag');
    const previousLeftServeFlag = leftServeFlag.value;
    leftServeFlag.value = rightServeFlag.value;
    rightServeFlag.value = previousLeftServeFlag;

    const previousLeftCount = serveCounts.left;
    serveCounts.left = serveCounts.right;
    serveCounts.right = previousLeftCount;
    updateServeHighlight();
    updateFiveServeDisplay();
}

function scoreAndRotateRightTeam() {
    performAction(scoreAndRotateRightTeamState);
}

function scoreAndRotateRightTeamState() {
    const alreadyServing = document.getElementById('right-serve-flag').value === '1';
    increaseScoreState('right');
    if (alreadyServing) {
        incrementServeCount('right');
    }

    const rightServeFlag = document.getElementById('right-serve-flag');
    if (rightServeFlag.value === '0') {
        rotatePlayersClockwiseState('right');
        toggleServeState();
    }
}

function scoreAndRotateLeftTeam() {
    performAction(scoreAndRotateLeftTeamState);
}

function scoreAndRotateLeftTeamState() {
    const alreadyServing = document.getElementById('left-serve-flag').value === '1';
    increaseScoreState('left');
    if (alreadyServing) {
        incrementServeCount('left');
    }

    const leftServeFlag = document.getElementById('left-serve-flag');
    if (leftServeFlag.value === '0') {
        rotatePlayersClockwiseState('left');
        toggleServeState();
    }
}

function increaseScoreState(side) {
    const scoreBox = document.getElementById(`${side}-score`);
    const score = parseInt(scoreBox.value, 10) || 0;
    scoreBox.value = score + 1;
}

function resetServeCounts() {
    serveCounts.left = 0;
    serveCounts.right = 0;
    updateFiveServeDisplay();
}

function resetServeCountForServer(side) {
    if (document.getElementById(`${side}-serve-flag`).value === '1') {
        serveCounts[side] = 0;
        updateFiveServeDisplay();
    }
}

function incrementServeCount(side) {
    if (fiveServeMode) {
        serveCounts[side] = Math.min(serveCounts[side] + 1, 5);
        updateFiveServeDisplay();
    }
}

function toggleFiveServeMode() {
    performAction(() => {
        fiveServeMode = !fiveServeMode;
        if (!fiveServeMode) {
            serveCounts.left = 0;
            serveCounts.right = 0;
        }
        updateFiveServeDisplay();
    });
}

function toggleLanguage() {
    language = language === 'en' ? 'ja' : 'en';
    updateLanguage();
    updateFiveServeDisplay();
}

function updateLanguage() {
    const text = translations[language];
    document.documentElement.lang = language;
    document.getElementById('switch-courts-button').innerHTML = text.switchCourts;
    document.getElementById('toggle-serve-button').innerHTML = text.toggleServe;
    document.querySelectorAll('.point-button').forEach(button => {
        button.textContent = text.point;
    });
    document.getElementById('reset-scores-button').textContent = text.resetScores;
    document.getElementById('reset-players-button').textContent = text.resetPlayers;
    document.getElementById('reset-all-button').textContent = text.resetAll;
    document.getElementById('undo-button').textContent = text.undo;
    document.getElementById('language-button').textContent = text.language;
    updateWakeLockDisplay();
    updatePwaGuidance();
}

function updateFiveServeDisplay() {
    const modeButton = document.getElementById('five-serve-button');
    const text = translations[language];
    modeButton.textContent = `${text.fiveServes}: ${fiveServeMode ? 'ON' : 'OFF'}`;
    modeButton.setAttribute('aria-pressed', String(fiveServeMode));
    modeButton.classList.toggle('five-serve-enabled', fiveServeMode);

    ['left', 'right'].forEach(side => {
        const count = serveCounts[side];
        const hasServe = document.getElementById(`${side}-serve-flag`).value === '1';
        const visibleCount = fiveServeMode && hasServe && count > 0;
        const panel = document.querySelector(`.${side}-score`);
        const badge = document.getElementById(`${side}-serve-count`);

        panel.classList.toggle('five-serve-counting', visibleCount && count < 5);
        panel.classList.toggle('five-serve-rotate', visibleCount && count === 5);
        badge.textContent = visibleCount
            ? (count === 5 ? text.rotate : `${count}/5`)
            : '';
        badge.hidden = !visibleCount;
    });
}

async function requestScreenWakeLock() {
    if (
        !navigator.wakeLock
        || typeof navigator.wakeLock.request !== 'function'
        || document.visibilityState !== 'visible'
    ) {
        return;
    }
    if (wakeLockSentinel || wakeLockRequest) {
        return;
    }

    const requestGeneration = ++wakeLockGeneration;
    let request = null;
    wakeLockState = 'requesting';
    updateWakeLockDisplay();

    try {
        request = navigator.wakeLock.request('screen');
        wakeLockRequest = request;
        const sentinel = await request;
        if (requestGeneration !== wakeLockGeneration || document.visibilityState !== 'visible') {
            await sentinel.release();
            return;
        }

        wakeLockSentinel = sentinel;
        wakeLockState = 'active';
        sentinel.addEventListener('release', () => {
            if (wakeLockSentinel !== sentinel) {
                return;
            }
            wakeLockSentinel = null;
            wakeLockState = 'idle';
            updateWakeLockDisplay();
        }, { once: true });
        updateWakeLockDisplay();
    } catch (error) {
        if (requestGeneration === wakeLockGeneration) {
            wakeLockState = 'failed';
            updateWakeLockDisplay();
        }
    } finally {
        if (request && wakeLockRequest === request) {
            wakeLockRequest = null;
            if (
                requestGeneration !== wakeLockGeneration
                && wakeLockState === 'requesting'
            ) {
                wakeLockState = 'idle';
                updateWakeLockDisplay();
            }
            if (
                document.visibilityState === 'visible'
                && !wakeLockSentinel
                && wakeLockState === 'idle'
            ) {
                requestScreenWakeLock();
            }
        }
    }
}

async function releaseScreenWakeLock(invalidatePending = true) {
    if (invalidatePending) {
        wakeLockGeneration++;
    }

    const sentinel = wakeLockSentinel;
    wakeLockSentinel = null;
    if (sentinel) {
        try {
            await sentinel.release();
        } catch (error) {
            // The browser may have released the lock before this call.
        }
    }
    if (!wakeLockRequest) {
        wakeLockState = 'idle';
        updateWakeLockDisplay();
    }
}

function updateWakeLockDisplay() {
    const container = document.getElementById('wake-lock-status');
    const message = document.getElementById('wake-lock-message');
    const retry = document.getElementById('wake-lock-retry');
    if (!container || !message || !retry) {
        return;
    }

    const text = translations[language];
    message.textContent = text.screenAwake;
    retry.textContent = text.keepScreenAwake;

    const isActive = wakeLockState === 'active' && wakeLockSentinel !== null;
    const canRetry = wakeLockState === 'failed';
    container.hidden = !isActive && !canRetry;
    message.hidden = !isActive;
    retry.hidden = !canRetry;
}

function handleWakeLockVisibilityChange() {
    if (document.visibilityState === 'visible') {
        requestScreenWakeLock();
        return;
    }
    releaseScreenWakeLock();
}

function isPwaInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches
        || window.navigator.standalone === true;
}

function updatePwaGuidance(kind = pwaGuidanceKind) {
    const container = document.getElementById('pwa-guidance');
    const text = document.getElementById('pwa-guidance-message');
    const installButton = document.getElementById('pwa-install-button');
    if (kind !== pwaGuidanceKind) {
        pwaGuidanceKind = kind;
    }
    if (
        !container
        || !text
        || !installButton
        || isPwaInstalled()
        || pwaGuidanceKind === 'checking'
    ) {
        if (container) {
            container.hidden = true;
        }
        return;
    }

    const copy = translations[language];
    text.textContent = copy[pwaGuidanceKind];
    installButton.textContent = copy.install;
    installButton.hidden = deferredInstallPrompt === null;
    container.hidden = false;
}

async function installPwa() {
    if (!deferredInstallPrompt) {
        return;
    }
    const prompt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    await prompt.prompt();
    await prompt.userChoice;
    updatePwaGuidance();
}

async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
        updatePwaGuidance('offlineUnavailable');
        return;
    }

    try {
        const registration = await navigator.serviceWorker.register('./sw.js');
        await navigator.serviceWorker.ready;
        if (registration.installing) {
            registration.installing.addEventListener('statechange', () => {
                if (registration.installing === null) {
                    updatePwaGuidance();
                }
            });
        }
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
        updatePwaGuidance(ios ? 'iosInstall' : 'offlineReady');
    } catch (error) {
        updatePwaGuidance('offlineUnavailable');
    }
}

function initializeUndoControls() {
    document.querySelectorAll('.coat .player').forEach(input => {
        input.addEventListener('focus', () => {
            playerEditState = getGameState();
        });
        input.addEventListener('change', () => {
            if (playerEditState !== null) {
                saveUndoState(playerEditState);
                playerEditState = null;
            }
        });
        input.addEventListener('blur', () => {
            playerEditState = null;
        });
    });
    updateLanguage();
    updateServeHighlight();
    updateFiveServeDisplay();
    updateUndoButton();
    updateWakeLockDisplay();
    document.addEventListener('visibilitychange', handleWakeLockVisibilityChange);
    window.addEventListener('pagehide', () => releaseScreenWakeLock());
    document.getElementById('pwa-install-button').addEventListener('click', installPwa);
    document.getElementById('pwa-guidance-close').addEventListener('click', () => {
        document.getElementById('pwa-guidance').hidden = true;
    });
    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        deferredInstallPrompt = event;
        updatePwaGuidance('offlineReady');
    });
    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        document.getElementById('pwa-guidance').hidden = true;
    });
    requestScreenWakeLock();
    registerServiceWorker();
}

document.addEventListener('DOMContentLoaded', initializeUndoControls);
