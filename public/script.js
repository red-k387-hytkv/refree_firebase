let undoState = null;
let playerEditState = null;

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
        }
    };
}

function statesAreEqual(first, second) {
    const comparable = state => ({
        scores: {
            left: parseInt(state.scores.left, 10) || 0,
            right: parseInt(state.scores.right, 10) || 0
        },
        players: state.players,
        serveFlags: state.serveFlags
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
    updateServeHighlight();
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
    toggleServeState();
}

function scoreAndRotateRightTeam() {
    performAction(scoreAndRotateRightTeamState);
}

function scoreAndRotateRightTeamState() {
    increaseScoreState('right');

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
    increaseScoreState('left');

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
    updateServeHighlight();
    updateUndoButton();
}

document.addEventListener('DOMContentLoaded', initializeUndoControls);
