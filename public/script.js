let undoState = null;
let playerEditState = null;
let playerMarks = {};
let teamColors = {};
let activeMarkInput = null;
let activeTeamColorSide = null;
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

const PLAYER_MARKS_STORAGE_KEY = 'volleyball-referee-player-marks-v1';
const TEAM_COLORS_STORAGE_KEY = 'volleyball-referee-team-colors-v1';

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
        offlineReady: 'Offline ready. Add from the browser menu.',
        iosInstall: 'To install: Share → Add to Home Screen',
        install: 'Install app',
        offlineUnavailable: 'Offline install unavailable. Online play still works.',
        markTitle: 'Mark {side} player #{number}',
        markText: 'Short label (optional)',
        markTextPlaceholder: 'e.g. S, C, L',
        markColor: 'Mark color',
        markClear: 'Clear mark',
        markCancel: 'Cancel',
        markSave: 'Save',
        markHint: 'Right-click or long-press a player number to add or edit a color and label.',
        teamColorTitle: 'Set {side} team uniform color',
        teamColorLabel: 'Uniform color',
        teamColorReset: 'Reset color',
        teamColorHint: 'Right-click or long-press a score to change the team color.',
        markMissingNumber: 'Enter a player number before adding a mark.',
        storageError: 'Changes could not be saved on this device. Check browser storage settings and try again.'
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
        offlineReady: 'オフライン利用できます。ブラウザのメニューから追加してください。',
        iosInstall: 'インストール: 共有 → ホーム画面に追加',
        install: 'アプリを追加',
        offlineUnavailable: 'オフライン機能非対応。オンライン利用はできます。',
        markTitle: '{side}チーム 背番号{number}の目印',
        markText: '短い文字（任意）',
        markTextPlaceholder: '例: S、主、L',
        markColor: '目印の色',
        markClear: '目印を消す',
        markCancel: 'キャンセル',
        markSave: '保存',
        markHint: '背番号を右クリックまたは長押しすると、色と文字を設定・編集できます。',
        teamColorTitle: '{side}チームのユニフォーム色',
        teamColorLabel: 'ユニフォーム色',
        teamColorReset: '色をリセット',
        teamColorHint: '得点欄を右クリックまたは長押しすると、チーム色を変更できます。',
        markMissingNumber: '目印を付ける前に背番号を入力してください。',
        storageError: 'この端末に変更を保存できませんでした。ブラウザの保存設定を確認して、もう一度お試しください。'
    }
};

function getPlayerMarkKey(input) {
    const match = input.id.match(/^(left|right)-player-/);
    const number = input.value.trim();
    return match && /^\d{1,2}$/.test(number) ? `${match[1]}:${number}` : null;
}

function showPlayerDataStorageError(error) {
    console.error('Unable to access saved player data.', error);
    const errorElement = document.getElementById('player-mark-error');
    if (errorElement && document.getElementById('player-mark-dialog').open) {
        errorElement.textContent = translations[language].storageError;
        errorElement.hidden = false;
        return;
    }
    window.alert(translations[language].storageError);
}

function loadPlayerMarks() {
    try {
        const savedMarks = localStorage.getItem(PLAYER_MARKS_STORAGE_KEY);
        if (savedMarks === null) {
            return {};
        }

        const parsedMarks = JSON.parse(savedMarks);
        if (typeof parsedMarks !== 'object' || parsedMarks === null || Array.isArray(parsedMarks)) {
            throw new TypeError('Saved player marks must be an object.');
        }

        Object.entries(parsedMarks).forEach(([key, mark]) => {
            if (!/^(left|right):\d{1,2}$/.test(key)
                || typeof mark !== 'object'
                || mark === null
                || typeof mark.text !== 'string'
                || mark.text.length > 6
                || typeof mark.color !== 'string'
                || !/^#[\da-f]{6}$/i.test(mark.color)) {
                throw new TypeError('Saved player mark has an invalid format.');
            }
        });
        return parsedMarks;
    } catch (error) {
        showPlayerDataStorageError(error);
        return {};
    }
}

function storePlayerMarks(nextMarks) {
    try {
        localStorage.setItem(PLAYER_MARKS_STORAGE_KEY, JSON.stringify(nextMarks));
    } catch (error) {
        showPlayerDataStorageError(error);
        return false;
    }
    playerMarks = nextMarks;
    renderPlayerMarks();
    return true;
}

function loadTeamColors() {
    try {
        const savedColors = localStorage.getItem(TEAM_COLORS_STORAGE_KEY);
        if (savedColors === null) {
            return {};
        }

        const parsedColors = JSON.parse(savedColors);
        if (typeof parsedColors !== 'object' || parsedColors === null || Array.isArray(parsedColors)) {
            throw new TypeError('Saved team colors must be an object.');
        }
        Object.entries(parsedColors).forEach(([side, color]) => {
            if (!['left', 'right'].includes(side)
                || typeof color !== 'string'
                || !/^#[\da-f]{6}$/i.test(color)) {
                throw new TypeError('Saved team color has an invalid format.');
            }
        });
        return parsedColors;
    } catch (error) {
        showPlayerDataStorageError(error);
        return {};
    }
}

function storeTeamColors(nextColors) {
    try {
        localStorage.setItem(TEAM_COLORS_STORAGE_KEY, JSON.stringify(nextColors));
    } catch (error) {
        showPlayerDataStorageError(error);
        return false;
    }
    teamColors = nextColors;
    renderTeamColors();
    return true;
}

function getReadableTextColor(hexColor) {
    const color = hexColor.slice(1);
    const channels = [0, 2, 4].map(index => parseInt(color.slice(index, index + 2), 16) / 255)
        .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    const luminance = (0.2126 * channels[0]) + (0.7152 * channels[1]) + (0.0722 * channels[2]);
    return luminance > 0.179 ? '#000000' : '#ffffff';
}

function renderTeamColors() {
    const root = document.documentElement;
    ['left', 'right'].forEach(side => {
        const color = teamColors[side] || '';
        const buttonColor = color || '#064566';
        root.style.setProperty(`--${side}-team-button-color`, buttonColor);
        root.style.setProperty(
            `--${side}-team-button-text-color`,
            color ? getReadableTextColor(color) : '#ffffff'
        );
        const scorePanel = document.querySelector(`.${side}-score`);
        const coat = document.querySelector(`.${side}-coat`);
        scorePanel.style.setProperty('--team-color', color);
        scorePanel.style.setProperty('--team-text-color', color ? getReadableTextColor(color) : '');
        coat.style.setProperty('--team-color', color);
        coat.querySelectorAll('.player-cell').forEach(cell => {
            cell.classList.toggle('team-colored', Boolean(color));
        });
        document.getElementById(`${side}-score`).title = translations[language].teamColorHint;
    });
}

function renderPlayerMarks() {
    document.querySelectorAll('.coat .player').forEach(input => {
        const cell = input.closest('.player-cell');
        const badge = cell.querySelector('.player-mark-badge');
        const key = getPlayerMarkKey(input);
        const mark = key ? playerMarks[key] : null;

        cell.classList.toggle('has-mark', Boolean(mark));
        cell.style.backgroundColor = mark ? mark.color : '';
        badge.textContent = mark ? mark.text : '';
        badge.hidden = !mark || !mark.text;
        input.title = translations[language].markHint;
    });
}

function updatePlayerMarkLanguage() {
    const text = translations[language];
    const isTeamColor = activeTeamColorSide !== null;
    document.getElementById('player-mark-text-label').textContent = text.markText;
    document.getElementById('player-mark-text-label').hidden = isTeamColor;
    document.getElementById('player-mark-text').placeholder = text.markTextPlaceholder;
    document.getElementById('player-mark-text').hidden = isTeamColor;
    document.getElementById('player-mark-color-label').textContent = isTeamColor
        ? text.teamColorLabel
        : text.markColor;
    document.getElementById('player-mark-clear').textContent = isTeamColor
        ? text.teamColorReset
        : text.markClear;
    document.getElementById('player-mark-cancel').textContent = text.markCancel;
    document.getElementById('player-mark-save').textContent = text.markSave;
    renderPlayerMarks();
    renderTeamColors();
}

function openPlayerMarkDialog(input) {
    const key = getPlayerMarkKey(input);
    if (!key) {
        window.alert(translations[language].markMissingNumber);
        return;
    }

    activeMarkInput = input;
    activeTeamColorSide = null;
    const mark = playerMarks[key];
    const side = key.startsWith('left:') ? (language === 'ja' ? '左' : 'Left') : (language === 'ja' ? '右' : 'Right');
    document.getElementById('player-mark-title').textContent = translations[language].markTitle
        .replace('{side}', side)
        .replace('{number}', input.value);
    document.getElementById('player-mark-text').value = mark ? mark.text : '';
    document.getElementById('player-mark-color').value = mark ? mark.color : '#ffffff';
    document.getElementById('player-mark-clear').disabled = !mark;
    document.getElementById('player-mark-error').hidden = true;
    updatePlayerMarkLanguage();
    document.getElementById('player-mark-dialog').showModal();
}

function openTeamColorDialog(side) {
    activeMarkInput = null;
    activeTeamColorSide = side;
    const sideName = side === 'left'
        ? (language === 'ja' ? '左' : 'Left')
        : (language === 'ja' ? '右' : 'Right');
    document.getElementById('player-mark-title').textContent = translations[language].teamColorTitle
        .replace('{side}', sideName);
    document.getElementById('player-mark-color').value = teamColors[side] || '#dceaf0';
    document.getElementById('player-mark-clear').disabled = !teamColors[side];
    document.getElementById('player-mark-error').hidden = true;
    updatePlayerMarkLanguage();
    document.getElementById('player-mark-dialog').showModal();
}

function initializePlayerMarking() {
    playerMarks = loadPlayerMarks();
    teamColors = loadTeamColors();
    const dialog = document.getElementById('player-mark-dialog');
    document.getElementById('player-mark-cancel').addEventListener('click', () => dialog.close());
    document.getElementById('player-mark-save').addEventListener('click', () => {
        if (activeTeamColorSide !== null) {
            const nextColors = {
                ...teamColors,
                [activeTeamColorSide]: document.getElementById('player-mark-color').value
            };
            let stored = false;
            performAction(() => {
                stored = storeTeamColors(nextColors);
            });
            if (stored) {
                dialog.close();
            }
            return;
        }
        if (!activeMarkInput) {
            return;
        }
        const key = getPlayerMarkKey(activeMarkInput);
        if (!key) {
            return;
        }
        const nextMarks = { ...playerMarks };
        nextMarks[key] = {
            text: document.getElementById('player-mark-text').value.trim(),
            color: document.getElementById('player-mark-color').value
        };
        let stored = false;
        performAction(() => {
            stored = storePlayerMarks(nextMarks);
        });
        if (stored) {
            dialog.close();
        }
    });
    document.getElementById('player-mark-clear').addEventListener('click', () => {
        if (activeTeamColorSide !== null) {
            const nextColors = { ...teamColors };
            delete nextColors[activeTeamColorSide];
            let stored = false;
            performAction(() => {
                stored = storeTeamColors(nextColors);
            });
            if (stored) {
                dialog.close();
            }
            return;
        }
        if (!activeMarkInput) {
            return;
        }
        const key = getPlayerMarkKey(activeMarkInput);
        if (!key || !playerMarks[key]) {
            return;
        }
        const nextMarks = { ...playerMarks };
        delete nextMarks[key];
        let stored = false;
        performAction(() => {
            stored = storePlayerMarks(nextMarks);
        });
        if (stored) {
            dialog.close();
        }
    });
    dialog.addEventListener('close', () => {
        activeMarkInput = null;
        activeTeamColorSide = null;
        updatePlayerMarkLanguage();
    });

    document.querySelectorAll('.player-cell').forEach(cell => {
        const input = cell.querySelector('.player');
        let longPressTimer = null;
        const cancelLongPress = () => {
            if (longPressTimer !== null) {
                window.clearTimeout(longPressTimer);
                longPressTimer = null;
            }
        };

        input.addEventListener('input', renderPlayerMarks);
        cell.addEventListener('pointerdown', event => {
            if (event.button !== 0 || !getPlayerMarkKey(input)) {
                return;
            }
            cancelLongPress();
            longPressTimer = window.setTimeout(() => {
                longPressTimer = null;
                input.blur();
                openPlayerMarkDialog(input);
            }, 550);
        });
        cell.addEventListener('pointerup', cancelLongPress);
        cell.addEventListener('pointerleave', cancelLongPress);
        cell.addEventListener('pointercancel', cancelLongPress);
        cell.addEventListener('contextmenu', event => {
            event.preventDefault();
            cancelLongPress();
            openPlayerMarkDialog(input);
        });
    });

    document.querySelectorAll('.score').forEach(input => {
        const side = input.id.startsWith('left-') ? 'left' : 'right';
        let longPressTimer = null;
        const cancelLongPress = () => {
            if (longPressTimer !== null) {
                window.clearTimeout(longPressTimer);
                longPressTimer = null;
            }
        };
        input.addEventListener('pointerdown', event => {
            if (event.button !== 0) {
                return;
            }
            cancelLongPress();
            longPressTimer = window.setTimeout(() => {
                longPressTimer = null;
                input.blur();
                openTeamColorDialog(side);
            }, 550);
        });
        input.addEventListener('pointerup', cancelLongPress);
        input.addEventListener('pointerleave', cancelLongPress);
        input.addEventListener('pointercancel', cancelLongPress);
        input.addEventListener('contextmenu', event => {
            event.preventDefault();
            cancelLongPress();
            openTeamColorDialog(side);
        });
    });
    renderPlayerMarks();
    renderTeamColors();
}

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
        serveCounts: { ...serveCounts },
        playerMarks: { ...playerMarks },
        teamColors: { ...teamColors }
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
        serveCounts: state.serveCounts,
        playerMarks: state.playerMarks,
        teamColors: state.teamColors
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
    storePlayerMarks({ ...undoState.playerMarks });
    storeTeamColors({ ...undoState.teamColors });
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
    renderPlayerMarks();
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
    renderPlayerMarks();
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
    if (Object.keys(playerMarks).length > 0 && !storePlayerMarks({})) {
        return false;
    }
    resetPlayers('left');
    resetPlayers('right');
    renderPlayerMarks();
    return true;
}

function resetAll() {
    performAction(() => {
        if (Object.keys(teamColors).length > 0 && !storeTeamColors({})) {
            return;
        }
        if (!resetAllPlayersState()) {
            return;
        }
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
    const swappedColors = {};
    if (teamColors.left) {
        swappedColors.right = teamColors.left;
    }
    if (teamColors.right) {
        swappedColors.left = teamColors.right;
    }
    if (Object.keys(teamColors).length > 0 && !storeTeamColors(swappedColors)) {
        return;
    }

    const swappedMarks = {};
    Object.entries(playerMarks).forEach(([key, mark]) => {
        const side = key.startsWith('left:') ? 'right' : 'left';
        swappedMarks[`${side}:${key.split(':')[1]}`] = mark;
    });
    if (Object.keys(playerMarks).length > 0 && !storePlayerMarks(swappedMarks)) {
        return;
    }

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
    renderPlayerMarks();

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
    updatePlayerMarkLanguage();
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
        }, { once: true });
    } catch (error) {
        if (requestGeneration === wakeLockGeneration) {
            wakeLockState = 'failed';
        }
    } finally {
        if (request && wakeLockRequest === request) {
            wakeLockRequest = null;
            if (
                requestGeneration !== wakeLockGeneration
                && wakeLockState === 'requesting'
            ) {
                wakeLockState = 'idle';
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
    }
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
    initializePlayerMarking();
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
