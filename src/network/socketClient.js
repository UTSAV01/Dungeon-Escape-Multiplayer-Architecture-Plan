import { io } from 'socket.io-client';

// Thin Socket.IO wrapper so networking stays isolated from rendering & puzzle code.
export function createSocketClient({
  onRoomState,
  onPing,
  onSignal,
  onVoicePeers,
  onVoicePeerJoined,
  onVoicePeerLeft,
  onWebRtcOffer,
  onWebRtcAnswer,
  onWebRtcIce,
  onConnectError
} = {}) {
  let socket = null;
  let lastSentKey = '';
  let lastSentAt = 0;

  function ensureConnected() {
    if (socket) return socket;

    // Connects to the same origin; Vite proxies /socket.io to http://localhost:3001 in dev.
    socket = io({
      autoConnect: true,
      reconnectionAttempts: 5,
      timeout: 5000
    });

    socket.on('room:state', (state) => {
      if (typeof onRoomState === 'function') onRoomState(state);
    });

    socket.on('room:ping', (ping) => {
      if (typeof onPing === 'function') onPing(ping);
    });

    socket.on('room:signal', (sig) => {
      if (typeof onSignal === 'function') onSignal(sig);
    });

    socket.on('voice:peers', ({ peers } = {}) => {
      if (typeof onVoicePeers === 'function') onVoicePeers(peers || []);
    });
    socket.on('voice:peerJoined', ({ socketId } = {}) => {
      if (typeof onVoicePeerJoined === 'function' && socketId) onVoicePeerJoined(socketId);
    });
    socket.on('voice:peerLeft', ({ socketId } = {}) => {
      if (typeof onVoicePeerLeft === 'function' && socketId) onVoicePeerLeft(socketId);
    });
    socket.on('webrtc:offer', ({ from, sdp } = {}) => {
      if (typeof onWebRtcOffer === 'function' && from && sdp) onWebRtcOffer(from, sdp);
    });
    socket.on('webrtc:answer', ({ from, sdp } = {}) => {
      if (typeof onWebRtcAnswer === 'function' && from && sdp) onWebRtcAnswer(from, sdp);
    });
    socket.on('webrtc:ice', ({ from, candidate } = {}) => {
      if (typeof onWebRtcIce === 'function' && from && candidate) onWebRtcIce(from, candidate);
    });

    socket.on('connect_error', (err) => {
      if (typeof onConnectError === 'function') {
        onConnectError(err?.message || 'Could not reach multiplayer server.');
      }
    });

    return socket;
  }

  function createLobby(partySize, profile) {
    return new Promise((resolve) => {
      const s = ensureConnected();
      s.emit('lobby:create', { partySize, profile }, (res) => {
        resolve(res || { ok: false, error: 'No response from server.' });
      });
    });
  }

  function joinLobby(code, profile) {
    return new Promise((resolve) => {
      const s = ensureConnected();
      s.emit('lobby:join', { code, profile }, (res) => {
        resolve(res || { ok: false, error: 'No response from server.' });
      });
    });
  }

  function customize(profile) {
    if (socket?.connected) socket.emit('lobby:customize', profile);
  }

  function startGame() {
    return new Promise((resolve) => {
      if (!socket) {
        resolve({ ok: false, error: 'Not connected.' });
        return;
      }
      socket.emit('lobby:start', {}, (res) => {
        resolve(res || { ok: false, error: 'No response from server.' });
      });
    });
  }

  function leaveLobby() {
    if (!socket) return;
    socket.emit('lobby:leave');
    lastSentKey = '';
  }

  function sendInput(moveX, moveZ) {
    if (!socket || !socket.connected) return;
    const rx = Number(moveX.toFixed(2));
    const rz = Number(moveZ.toFixed(2));
    const key = `${rx},${rz}`;
    const now = performance.now();

    // Send immediately when input changes, or keep-alive at ~12 Hz while moving
    const isMoving = rx !== 0 || rz !== 0;
    if (key === lastSentKey && (!isMoving || now - lastSentAt < 80)) return;

    lastSentKey = key;
    lastSentAt = now;
    socket.emit('player:input', { moveX: rx, moveZ: rz });
  }

  function interact() {
    if (socket?.connected) socket.emit('player:interact');
  }

  function solveRiddle(optionId) {
    return new Promise((resolve) => {
      if (!socket?.connected) return resolve({ ok: false });
      socket.emit('puzzle:solveRiddle', { optionId }, (res) => resolve(res || { ok: false }));
    });
  }

  function solveMemory(pattern) {
    return new Promise((resolve) => {
      if (!socket?.connected) return resolve({ ok: false });
      socket.emit('puzzle:solveMemory', { pattern }, (res) => resolve(res || { ok: false }));
    });
  }

  function npcAction(action) {
    if (socket?.connected) socket.emit('npc:action', { action });
  }

  function sendJump() {
    if (socket?.connected) socket.emit('player:jump');
  }

  function sendPing() {
    if (socket?.connected) socket.emit('player:ping');
  }

  function sendSignal(text) {
    if (socket?.connected) socket.emit('player:signal', { text });
  }

  function joinVoice() {
    if (socket?.connected) socket.emit('voice:join');
  }
  function leaveVoice() {
    if (socket?.connected) socket.emit('voice:leave');
  }
  function sendVoiceSpeaking(speaking) {
    if (socket?.connected) socket.emit('voice:speaking', { speaking: Boolean(speaking) });
  }
  function sendWebRtcOffer(to, sdp) {
    if (socket?.connected) socket.emit('webrtc:offer', { to, sdp });
  }
  function sendWebRtcAnswer(to, sdp) {
    if (socket?.connected) socket.emit('webrtc:answer', { to, sdp });
  }
  function sendWebRtcIce(to, candidate) {
    if (socket?.connected) socket.emit('webrtc:ice', { to, candidate });
  }

  function newRun() {
    if (socket?.connected) socket.emit('game:newRun');
  }

  function selectLevel(levelIndex) {
    if (socket?.connected) socket.emit('level:select', { levelIndex });
  }

  function resetLevel() {
    if (socket?.connected) socket.emit('level:reset');
  }

  function nextLevel() {
    if (socket?.connected) socket.emit('level:next');
  }

  return {
    createLobby,
    joinLobby,
    customize,
    startGame,
    leaveLobby,
    sendInput,
    sendJump,
    interact,
    solveRiddle,
    solveMemory,
    npcAction,
    sendPing,
    sendSignal,
    joinVoice,
    leaveVoice,
    sendVoiceSpeaking,
    sendWebRtcOffer,
    sendWebRtcAnswer,
    sendWebRtcIce,
    newRun,
    selectLevel,
    resetLevel,
    nextLevel
  };
}
