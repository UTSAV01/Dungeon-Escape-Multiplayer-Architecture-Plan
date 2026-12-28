// Peer-to-peer WebRTC VOIP audio mesh (ideal for 2–4 player parties).
// Uses Socket.IO strictly for SDP/ICE signaling; audio streams directly between browsers.

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

export function createVoiceClient({ socketClient, onStatusChange } = {}) {
  let rtcConfig = { iceServers: DEFAULT_ICE_SERVERS };
  let iceConfigLoaded = false;
  let localStream = null;
  let joined = false;
  let muted = false;
  let speaking = false;
  let audioCtx = null;
  let analyser = null;
  let meterTimer = null;

  const peers = new Map();       // remoteSocketId -> RTCPeerConnection
  const audioEls = new Map();    // remoteSocketId -> HTMLAudioElement
  const pendingIce = new Map();  // remoteSocketId -> RTCIceCandidateInit[]

  function emitStatus(extra = {}) {
    if (typeof onStatusChange === 'function') {
      onStatusChange({ joined, muted, speaking, peerCount: peers.size, ...extra });
    }
  }

  function startSpeakingMeter(stream) {
    stopSpeakingMeter();
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioCtx = new AudioCtx();
      const src = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      meterTimer = setInterval(() => {
        if (!joined || muted || !analyser) {
          if (speaking) {
            speaking = false;
            socketClient.sendVoiceSpeaking(false);
            emitStatus();
          }
          return;
        }
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const nowSpeaking = avg > 16;
        if (nowSpeaking !== speaking) {
          speaking = nowSpeaking;
          socketClient.sendVoiceSpeaking(speaking);
          emitStatus();
        }
      }, 90);
    } catch {
      // Speaking meter is purely visual — voice chat still works without it
    }
  }

  function stopSpeakingMeter() {
    if (meterTimer) {
      clearInterval(meterTimer);
      meterTimer = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    analyser = null;
  }

  function attachRemoteAudio(remoteSocketId, stream) {
    let el = audioEls.get(remoteSocketId);
    if (!el) {
      el = document.createElement('audio');
      el.autoplay = true;
      el.playsInline = true; // crucial for Android & iOS mobile browsers
      el.style.display = 'none';
      document.body.appendChild(el);
      audioEls.set(remoteSocketId, el);
    }
    el.srcObject = stream;
    el.play().catch(() => {});
  }

  function cleanupPeer(remoteSocketId) {
    const pc = peers.get(remoteSocketId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      try { pc.close(); } catch { /* ignore */ }
      peers.delete(remoteSocketId);
    }
    const el = audioEls.get(remoteSocketId);
    if (el) {
      el.srcObject = null;
      el.remove();
      audioEls.delete(remoteSocketId);
    }
    pendingIce.delete(remoteSocketId);
    emitStatus();
  }

  async function loadIceServers() {
    if (iceConfigLoaded) return;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch('/api/ice-servers', { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
        rtcConfig = { iceServers: data.iceServers };
        iceConfigLoaded = true;
      }
    } catch {
      // Fallback cleanly to DEFAULT_ICE_SERVERS (Google STUN); will retry on next join
    }
  }

  function createPeerConnection(remoteSocketId) {
    if (peers.has(remoteSocketId)) return peers.get(remoteSocketId);

    const pc = new RTCPeerConnection(rtcConfig);
    peers.set(remoteSocketId, pc);

    if (localStream) {
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socketClient.sendWebRtcIce(remoteSocketId, event.candidate);
      }
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) attachRemoteAudio(remoteSocketId, stream);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        cleanupPeer(remoteSocketId);
      }
    };

    return pc;
  }

  async function flushPendingIce(remoteSocketId, pc) {
    const list = pendingIce.get(remoteSocketId);
    if (!list) return;
    pendingIce.delete(remoteSocketId);
    for (const cand of list) {
      try { await pc.addIceCandidate(cand); } catch { /* ignore */ }
    }
  }

  async function callPeer(remoteSocketId) {
    if (!joined || !localStream || peers.has(remoteSocketId)) return;
    const pc = createPeerConnection(remoteSocketId);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketClient.sendWebRtcOffer(remoteSocketId, pc.localDescription);
    } catch {
      cleanupPeer(remoteSocketId);
    }
  }

  async function handleOffer(from, sdp) {
    if (!joined || !localStream) return;
    const pc = createPeerConnection(from);
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce(from, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socketClient.sendWebRtcAnswer(from, pc.localDescription);
      emitStatus();
    } catch {
      cleanupPeer(from);
    }
  }

  async function handleAnswer(from, sdp) {
    const pc = peers.get(from);
    if (!pc) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce(from, pc);
      emitStatus();
    } catch {
      // ignore stale answers
    }
  }

  async function handleIce(from, candidate) {
    const pc = peers.get(from);
    if (!pc || !pc.remoteDescription) {
      const q = pendingIce.get(from) || [];
      q.push(candidate);
      pendingIce.set(from, q);
      return;
    }
    try {
      await pc.addIceCandidate(candidate);
    } catch {
      // ignore stale ICE
    }
  }

  async function joinVoice() {
    if (joined) return { ok: true };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return {
        ok: false,
        error: 'Microphone requires HTTPS (or localhost). Deploy via DEPLOY.md for Android voice chat!'
      };
    }
    try {
      await loadIceServers();
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });
      muted = false;
      joined = true;
      startSpeakingMeter(localStream);
      socketClient.joinVoice();
      emitStatus();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err?.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access in browser settings.'
          : 'Could not access microphone.'
      };
    }
  }

  function leaveVoice() {
    if (!joined && peers.size === 0 && !localStream) return;
    joined = false;
    muted = false;
    speaking = false;
    stopSpeakingMeter();
    [...peers.keys()].forEach(cleanupPeer);
    if (localStream) {
      localStream.getTracks().forEach((t) => t.stop());
      localStream = null;
    }
    socketClient.leaveVoice();
    emitStatus();
  }

  function toggleMute() {
    if (!joined || !localStream) return false;
    muted = !muted;
    localStream.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
    if (muted && speaking) {
      speaking = false;
      socketClient.sendVoiceSpeaking(false);
    }
    emitStatus();
    return muted;
  }

  return {
    joinVoice,
    leaveVoice,
    toggleMute,
    isJoined: () => joined,
    isMuted: () => muted,
    callPeer,
    handleOffer,
    handleAnswer,
    handleIce,
    handlePeers: (list) => (list || []).forEach((id) => callPeer(id)),
    handlePeerLeft: (id) => cleanupPeer(id)
  };
}
