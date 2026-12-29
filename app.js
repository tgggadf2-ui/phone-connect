const $ = id => document.getElementById(id);
const shareTab = $("shareTab"), watchTab = $("watchTab");
const sharePane = $("sharePane"), watchPane = $("watchPane");
const statusEl = $("status"), viewerSection = $("viewerSection");
const video = $("remoteVideo"), placeholder = $("videoPlaceholder");
let socket, pc, localStream, role, roomCode, joined = false;

function status(message) { statusEl.textContent = message; }
function showPane(which) {
  const sharing = which === "share";
  sharePane.classList.toggle("hidden", !sharing);
  watchPane.classList.toggle("hidden", sharing);
  shareTab.classList.toggle("active", sharing);
  watchTab.classList.toggle("active", !sharing);
}
shareTab.onclick = () => showPane("share");
watchTab.onclick = () => showPane("watch");

function makeCode() { return String(Math.floor(100000 + Math.random() * 900000)); }
function send(data) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
}
function connectSignal(code, selectedRole) {
  return new Promise((resolve, reject) => {
    const scheme = location.protocol === "https:" ? "wss:" : "ws:";
    socket = new WebSocket(`${scheme}//${location.host}`);
    role = selectedRole; roomCode = code;
    socket.onopen = () => send({ type: "join", code, role: selectedRole });
    socket.onmessage = async event => {
      const msg = JSON.parse(event.data);
      if (msg.type === "joined") { joined = true; resolve(); status("Código conectado. Aguardando o outro dispositivo…"); }
      if (msg.type === "waiting") status("Aguardando o outro dispositivo entrar com o código…");
      if (msg.type === "peer-ready") await peerReady();
      if (msg.type === "signal") await handleSignal(msg.data);
      if (msg.type === "peer-left") status("O outro dispositivo desconectou.");
      if (msg.type === "error") { status(msg.message); reject(new Error(msg.message)); }
    };
    socket.onerror = () => { status("Não foi possível conectar ao servidor."); reject(new Error("Falha na conexão")); };
    socket.onclose = () => { joined = false; };
  });
}
async function createPeer() {
  if (pc) pc.close();
  pc = new RTCPeerConnection({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" }
    ]
  });
  pc.onicecandidate = event => { if (event.candidate) send({ type: "signal", data: { candidate: event.candidate } }); };
  pc.onconnectionstatechange = () => {
    if (pc && pc.connectionState === "connected") status("Conexão ao vivo estabelecida.");
    if (pc && ["disconnected","failed","closed"].includes(pc.connectionState)) status("A conexão foi encerrada ou interrompida.");
  };
  if (role === "sender" && localStream) localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
  if (role === "viewer") {
    pc.ontrack = event => {
      video.srcObject = event.streams[0];
      placeholder.classList.add("hidden");
      viewerSection.classList.remove("hidden");
      video.play().catch(() => {});
    };
  }
}
async function peerReady() {
  if (role === "viewer") {
    await createPeer();
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    send({ type: "signal", data: { description: pc.localDescription } });
    status("Solicitando a transmissão ao celular…");
  } else {
    status("Visualizador conectado. Preparando transmissão…");
  }
}
async function handleSignal(data) {
  if (!pc) await createPeer();
  if (data.description) {
    await pc.setRemoteDescription(data.description);
    if (data.description.type === "offer") {
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      send({ type: "signal", data: { description: pc.localDescription } });
    }
  } else if (data.candidate) {
    try { await pc.addIceCandidate(data.candidate); } catch (err) { console.warn(err); }
  }
}

$("createBtn").onclick = async () => {
  const code = makeCode();
  $("shareCode").textContent = code;
  $("shareCodeWrap").classList.remove("hidden");
  $("createBtn").disabled = true;
  try { await connectSignal(code, "sender"); }
  catch { $("createBtn").disabled = false; }
};
$("startShareBtn").onclick = async () => {
  if (!joined) { status("Crie um código e aguarde a conexão com o servidor."); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    status("Este navegador não oferece compartilhamento de tela pela web. Tente um navegador compatível ou use um app nativo.");
    return;
  }
  try {
    // O navegador/sistema operacional pede autorização explícita antes de capturar a tela.
    localStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
    if (pc) {
      localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      send({ type: "signal", data: { description: pc.localDescription } });
    }
    localStream.getVideoTracks()[0].addEventListener("ended", () => {
      status("O compartilhamento de tela foi interrompido no celular.");
      send({ type: "signal", data: { ended: true } });
    });
    status("Tela compartilhada. Você pode parar pelo controle do sistema.");
  } catch (err) {
    status(err.name === "NotAllowedError" ? "Compartilhamento cancelado. Nenhuma tela foi transmitida." : "Não foi possível iniciar o compartilhamento: " + err.message);
  }
};
$("joinBtn").onclick = async () => {
  const code = $("roomCode").value.replace(/\D/g, "");
  if (code.length !== 6) { status("Digite um código válido de 6 dígitos."); return; }
  $("joinBtn").disabled = true;
  viewerSection.classList.remove("hidden");
  placeholder.classList.remove("hidden");
  try { await connectSignal(code, "viewer"); }
  catch { $("joinBtn").disabled = false; }
};
$("disconnectBtn").onclick = disconnect;
function disconnect() {
  if (localStream) localStream.getTracks().forEach(t => t.stop());
  if (pc) pc.close();
  if (socket) socket.close();
  localStream = pc = socket = null; joined = false;
  video.srcObject = null;
  viewerSection.classList.add("hidden");
  placeholder.classList.remove("hidden");
  $("createBtn").disabled = false; $("joinBtn").disabled = false;
  $("shareCodeWrap").classList.add("hidden");
  status("Desconectado.");
}
$("fullscreenBtn").onclick = () => {
  if (video.requestFullscreen) video.requestFullscreen();
  else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
};
window.addEventListener("beforeunload", () => {
  if (localStream) localStream.getTracks().forEach(t => t.stop());
});
