// === ANIMACIÓN DE INTRO Y PARTÍCULAS ===
(function iniciarIntroXIRO() {
  const intro = document.getElementById('intro');
  const canvasIntro = document.getElementById('introParticles');
  if (!intro || !canvasIntro) return;

  const ctxI = canvasIntro.getContext('2d');
  canvasIntro.width = window.innerWidth;
  canvasIntro.height = window.innerHeight;

  const particulas = Array.from({ length: 38 }, () => ({
    x: Math.random() * canvasIntro.width,
    y: Math.random() * canvasIntro.height,
    r: Math.random() * 2.2 + 0.8,
    vx: (Math.random() - 0.5) * 0.7,
    vy: (Math.random() - 0.5) * 0.7,
    alpha: Math.random() * 0.6 + 0.2
  }));

  let animActivo = true;
  function animarParticulas() {
    if (!animActivo) return;
    ctxI.clearRect(0, 0, canvasIntro.width, canvasIntro.height);
    for (const p of particulas) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > canvasIntro.width) p.vx *= -1;
      if (p.y < 0 || p.y > canvasIntro.height) p.vy *= -1;

      ctxI.beginPath();
      ctxI.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctxI.fillStyle = `rgba(56, 189, 248, ${p.alpha})`;
      ctxI.fill();
    }
    requestAnimationFrame(animarParticulas);
  }
  animarParticulas();

  // Desvanece la intro a los 2.5 segundos y limpia memoria después
  setTimeout(() => {
    intro.classList.add('salir');
    setTimeout(() => {
      animActivo = false;
      intro.remove();
    }, 850);
  }, 2500);

  // Brillo interactivo que sigue al cursor sobre la tarjeta del lobby
  const lobbyCard = document.querySelector('.lobby-card');
  if (lobbyCard) {
    lobbyCard.addEventListener('mousemove', (e) => {
      const rect = lobbyCard.getBoundingClientRect();
      lobbyCard.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      lobbyCard.style.setProperty('--my', `${e.clientY - rect.top}px`);
    });
  }
})();
const canvas = document.getElementById('pizarra');
const ctx = canvas.getContext('2d');

let paginas = [[]];
let paginaActual = 0;
// === CÁMARA DE PIZARRA INFINITA (PAN + ZOOM + PELLIZCO) ===
const camara = { x: 0, y: 0, zoom: 1 };
let espacioPresionado = false;
let paneando = false;
const punterosActivos = new Map();
let distPinchAnterior = 0;
let centroPinchAnterior = null;

function pantallaAMundo(clientX, clientY) {
  return {
    x: (clientX - camara.x) / camara.zoom,
    y: (clientY - camara.y) / camara.zoom
  };
}

function actualizarVistaCamara() {
  const ind = document.getElementById('zoomIndicator');
  if (ind) ind.textContent = Math.round(camara.zoom * 100) + '%';

  // Mueve solo la cuadrícula de puntitos sobre el canvas
  let paso = 28 * camara.zoom;
  while (paso < 20) paso *= 2;
  while (paso > 48) paso /= 2;

  canvas.style.backgroundSize = `${paso}px ${paso}px`;
  canvas.style.backgroundPosition = `${camara.x % paso}px ${camara.y % paso}px`;
  redibujarTodo();
}

function aplicarZoomEnPunto(nuevoZoom, screenX, screenY) {
  const zoomClamped = Math.min(4, Math.max(0.15, nuevoZoom));
  const mundoX = (screenX - camara.x) / camara.zoom;
  const mundoY = (screenY - camara.y) / camara.zoom;
  camara.zoom = zoomClamped;
  camara.x = screenX - mundoX * camara.zoom;
  camara.y = screenY - mundoY * camara.zoom;
  actualizarVistaCamara();
}

function zoomPaso(delta) {
  aplicarZoomEnPunto(camara.zoom + delta, canvas.width / 2, canvas.height / 2);
}

function resetearCamara() {
  camara.x = 0;
  camara.y = 0;
  camara.zoom = 1;
  actualizarVistaCamara();
}

let dibujando = false;
let modoActual = 'draw';
let colorActual = '#38BDF8';
let grosorActual = 3.5;
let lineaPunteada = false;
let autoShapeActivo = true;
let puntosActuales = [];

let objetoSeleccionado = null;
let prevMouseX = 0;
let prevMouseY = 0;

let ecuacionActual = null;
let coordsEcuacion = { x: 200, y: 200 };
let urlActualPip = '';

// --- SALAS GRUPALES EN VIVO (HASTA 5-6 COMPAÑEROS EN MALLA P2P) ---
const MAX_PARTICIPANTES = 6;
const PALETA_AVATARES = ['#C084FC', '#4ADE80', '#F472B6', '#FACC15', '#FB923C'];

let modoLobby = 'crear';
let codigoSalaActual = generarCodigoAleatorio();
let nombreUsuarioActual = 'Invitado';
let streamLocal = null;
let microfonoSilenciado = false;
let peer = null;
let soyAnfitrionSala = false;

// Mapa de conexiones activas: { peerId: { conn, nombre, color } }
const conexionesSala = {};
const llamadasVoz = {};

function generarCodigoAleatorio() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let res = 'XIRO-';
  for (let i = 0; i < 4; i++) res += chars[Math.floor(Math.random() * chars.length)];
  return res;
}

const genCodeEl = document.getElementById('generatedRoomCode');
if (genCodeEl) genCodeEl.textContent = codigoSalaActual;

function regenerarCodigoSala() {
  codigoSalaActual = generarCodigoAleatorio();
  document.getElementById('generatedRoomCode').textContent = codigoSalaActual;
}

function cambiarTabLobby(tab) {
  modoLobby = tab;
  document.getElementById('tabCrear').classList.toggle('activo', tab === 'crear');
  document.getElementById('tabUnirse').classList.toggle('activo', tab === 'unirse');
  document.getElementById('panelCrearSala').style.display = tab === 'crear' ? 'block' : 'none';
  document.getElementById('panelUnirseSala').style.display = tab === 'unirse' ? 'block' : 'none';
}

const lobbyInput = document.getElementById('lobbyUserName');
if (lobbyInput) {
  lobbyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') entrarASalaXiro();
  });
}

function entrarASalaXiro() {
  const inputNombre = document.getElementById('lobbyUserName').value.trim();
  nombreUsuarioActual = inputNombre || 'Invitado';

  if (modoLobby === 'unirse') {
    const code = document.getElementById('joinRoomInput').value.trim().toUpperCase();
    if (!code) {
      alert('Escribe el código de la sala a la que te quieres unir.');
      return;
    }
    codigoSalaActual = code.startsWith('XIRO-') ? code : 'XIRO-' + code;
  }

  const iniciales = nombreUsuarioActual.slice(0, 2).toUpperCase();
  document.getElementById('hudUserName').textContent = nombreUsuarioActual;
  document.getElementById('avatarLocal').textContent = iniciales;
  document.getElementById('hudRoomCode').textContent = `SALA: ${codigoSalaActual}`;

  const lobby = document.getElementById('lobbyOverlay');
  lobby.classList.add('saliendo');
  setTimeout(() => { lobby.style.display = 'none'; }, 450);

  mostrarToastBienvenida(`Hola, ${nombreUsuarioActual} • Conectando sala ${codigoSalaActual}...`);

  soyAnfitrionSala = (modoLobby === 'crear');
  iniciarSalaColaborativa(soyAnfitrionSala);
}

function mostrarToastBienvenida(texto) {
  const toast = document.getElementById('welcomeToast');
  document.getElementById('welcomeToastMsg').textContent = texto;
  toast.style.display = 'flex';
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { toast.style.display = 'none'; }, 3800);
}

function copiarCodigoSala() {
  navigator.clipboard.writeText(codigoSalaActual);
  mostrarToastBienvenida(`Código ${codigoSalaActual} copiado al portapapeles`);
}

// --- CONEXIÓN PEERJS MULTIUSUARIO (MALLA DE DATOS + VOZ GRUPAL) ---
async function iniciarSalaColaborativa(esAnfitrion) {
  try {
    streamLocal = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    iniciarVisualizadorVoz(streamLocal);
  } catch (err) {
    console.warn('Micrófono no disponible o permiso denegado:', err);
    document.getElementById('btnMic').classList.add('muted');
    document.getElementById('micIcon').textContent = '🔇';
  }

  if (typeof Peer === 'undefined') return;

  const idSalaPeer = 'XIROSTUDIO_' + codigoSalaActual.replace(/[^A-Z0-9]/g, '');

  if (esAnfitrion) {
    peer = new Peer(idSalaPeer);

    peer.on('open', () => {
      mostrarToastBienvenida(`Sala ${codigoSalaActual} activa • Invita hasta ${MAX_PARTICIPANTES - 1} compañeros`);
    });

    peer.on('connection', (conn) => {
      if (Object.keys(conexionesSala).length >= MAX_PARTICIPANTES - 1) {
        conn.on('open', () => {
          conn.send({ tipo: 'sala_llena' });
          setTimeout(() => conn.close(), 300);
        });
        return;
      }
      registrarConexionPeer(conn, true);
    });

    peer.on('call', (call) => {
      responderLlamadaVoz(call);
    });

    peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        mostrarToastBienvenida(`⚠️ El código ${codigoSalaActual} ya está en uso. Genera otro.`);
      } else {
        mostrarToastBienvenida(`⚠️ Error de red en sala: ${err.type}`);
      }
    });
  } else {
    peer = new Peer();

    peer.on('open', () => {
      // Conectar primero con el anfitrión
      conectarConOtroPeer(idSalaPeer, true);
    });

    peer.on('connection', (conn) => {
      // Recibir conexiones de los demás compañeros de la sala
      registrarConexionPeer(conn, false);
    });

    peer.on('call', (call) => {
      responderLlamadaVoz(call);
    });

    peer.on('error', (err) => {
      if (err.type === 'peer-unavailable') {
        mostrarToastBienvenida(`❌ La sala ${codigoSalaActual} no existe o el anfitrión aún no entra.`);
      } else {
        mostrarToastBienvenida(`⚠️ No se pudo conectar a la sala (${err.type}).`);
      }
    });
  }
}

function conectarConOtroPeer(targetPeerId, esElAnfitrion = false) {
  if (!peer || targetPeerId === peer.id || conexionesSala[targetPeerId]) return;

  const conn = peer.connect(targetPeerId, { reliable: true });
  registrarConexionPeer(conn, false);

  if (streamLocal && !llamadasVoz[targetPeerId]) {
    const call = peer.call(targetPeerId, streamLocal);
    if (call) {
      llamadasVoz[targetPeerId] = call;
      call.on('stream', (remoteStream) => {
        asignarAudioRemoto(targetPeerId, remoteStream);
      });
    }
  }
}

function responderLlamadaVoz(call) {
  llamadasVoz[call.peer] = call;
  call.answer(streamLocal || undefined);
  call.on('stream', (remoteStream) => {
    asignarAudioRemoto(call.peer, remoteStream);
  });
}

function registrarConexionPeer(conn, soyHostDeEsteEnlace) {
  const remoteId = conn.peer;

  conn.on('open', () => {
    const colorAsignado = PALETA_AVATARES[Object.keys(conexionesSala).length % PALETA_AVATARES.length];
    conexionesSala[remoteId] = { conn, nombre: 'Compañero', color: colorAsignado };

    // Presentarnos con nuestro nombre
    conn.send({ tipo: 'hola', nombre: nombreUsuarioActual });

    // Si soy el anfitrión, le comparto el lienzo actual y la lista de compañeros conectados
    if (soyHostDeEsteEnlace) {
      conn.send({ tipo: 'sync_completo', paginas, paginaActual });
      const otrosIds = Object.keys(conexionesSala).filter(id => id !== remoteId);
      if (otrosIds.length > 0) {
        conn.send({ tipo: 'lista_peers', peers: otrosIds });
      }
    }
  });

  conn.on('data', (msg) => {
    if (!msg || !msg.tipo) return;

    if (msg.tipo === 'sala_llena') {
      mostrarToastBienvenida('⚠️ Esta sala ya alcanzó el límite de compañeros.');
      return;
      } else if (msg.tipo === 'laser') {
  if (typeof registrarPuntoLaserRemoto === 'function') {
    registrarPuntoLaserRemoto(remoteId, msg.x, msg.y, msg.color);
  }
    }

    if (msg.tipo === 'hola') {
      if (conexionesSala[remoteId]) {
        conexionesSala[remoteId].nombre = msg.nombre || 'Compañero';
      }
      actualizarAvataresRemotos();
      mostrarToastBienvenida(`🟢 ${msg.nombre} se unió a la sala`);
    } else if (msg.tipo === 'lista_peers') {
      // Conectar con los otros compañeros que ya estaban en la sala
      for (const peerId of msg.peers) {
        conectarConOtroPeer(peerId, false);
      }
    } else if (msg.tipo === 'sync_completo') {
      paginas = msg.paginas;
      paginaActual = msg.paginaActual || 0;
      actualizarIndicadorPagina();
      redibujarTodo();
      autoGuardar();
    } else if (msg.tipo === 'sync_hoja') {
      paginas[msg.pagina] = msg.items;
      if (msg.pagina === paginaActual) redibujarTodo();
      autoGuardar();
    } else if (msg.tipo === 'cambiar_pagina') {
      paginas = msg.paginas;
      paginaActual = msg.paginaActual;
      actualizarIndicadorPagina();
      redibujarTodo();
    } else if (msg.tipo === 'abrir_pip') {
      mostrarMiniVentana(msg.embedUrl, msg.originalUrl, msg.titulo, false);
    } else if (msg.tipo === 'cerrar_pip') {
      cerrarPip(false);
    }
  });

  conn.on('close', () => {
    const nombreSalio = conexionesSala[remoteId]?.nombre || 'Un compañero';
    delete conexionesSala[remoteId];
    delete llamadasVoz[remoteId];
    const audioEl = document.getElementById('audio_' + remoteId);
    if (audioEl) audioEl.remove();
    actualizarAvataresRemotos();
    mostrarToastBienvenida(`🔴 ${nombreSalio} salió de la sala`);
  });
}

function enviarATodos(payload) {
  for (const id in conexionesSala) {
    const c = conexionesSala[id].conn;
    if (c && c.open) {
      c.send(payload);
    }
  }
}

function actualizarAvataresRemotos() {
  const container = document.getElementById('remoteAvatarsContainer');
  if (!container) return;
  container.innerHTML = '';

  for (const id in conexionesSala) {
    const info = conexionesSala[id];
    const div = document.createElement('div');
    div.className = 'avatar peer-avatar';
    div.style.borderColor = info.color;
    div.style.color = info.color;
    div.title = info.nombre;
    div.textContent = (info.nombre || 'P').slice(0, 2).toUpperCase();
    container.appendChild(div);
  }
}

function asignarAudioRemoto(peerId, stream) {
  const container = document.getElementById('remoteAudiosContainer');
  if (!container) return;
  let audioEl = document.getElementById('audio_' + peerId);
  if (!audioEl) {
    audioEl = document.createElement('audio');
    audioEl.id = 'audio_' + peerId;
    audioEl.autoplay = true;
    container.appendChild(audioEl);
  }
  audioEl.srcObject = stream;
}

function transmitirHojaActual() {
  enviarATodos({
    tipo: 'sync_hoja',
    pagina: paginaActual,
    items: paginas[paginaActual]
  });
}

function transmitirCambioPagina() {
  enviarATodos({
    tipo: 'cambiar_pagina',
    paginas,
    paginaActual
  });
}

function iniciarVisualizadorVoz(stream) {
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  source.connect(analyser);

  const dataArray = new Uint8Array(analyser.frequencyBinCount);
  const bars = document.querySelectorAll('#voiceBars span');
  const avatar = document.getElementById('avatarLocal');

  function animarVoz() {
    requestAnimationFrame(animarVoz);
    if (microfonoSilenciado) {
      bars.forEach(b => b.style.height = '4px');
      avatar.classList.remove('speaking-now');
      return;
    }
    analyser.getByteFrequencyData(dataArray);
    const volumen = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;

    bars.forEach((bar, idx) => {
      const h = Math.min(14, Math.max(4, (dataArray[idx * 2] / 255) * 18));
      bar.style.height = h + 'px';
    });

    if (volumen > 18) avatar.classList.add('speaking-now');
    else avatar.classList.remove('speaking-now');
  }
  animarVoz();
}

async function toggleMicrofono() {
  if (!streamLocal) {
    try {
      streamLocal = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      iniciarVisualizadorVoz(streamLocal);
      document.getElementById('btnMic').classList.remove('muted');
      document.getElementById('micIcon').textContent = '🎙️';
      // Llamar por voz a los compañeros ya conectados
      for (const peerId in conexionesSala) {
        if (!llamadasVoz[peerId] && peer) {
          const call = peer.call(peerId, streamLocal);
          if (call) {
            llamadasVoz[peerId] = call;
            call.on('stream', (remoteStream) => asignarAudioRemoto(peerId, remoteStream));
          }
        }
      }
    } catch (e) {
      mostrarToastBienvenida('⚠️ No se detectó micrófono o falta permiso del navegador');
    }
    return;
  }
  microfonoSilenciado = !microfonoSilenciado;
  streamLocal.getAudioTracks().forEach(t => { t.enabled = !microfonoSilenciado; });
  const btn = document.getElementById('btnMic');
  btn.classList.toggle('muted', microfonoSilenciado);
  document.getElementById('micIcon').textContent = microfonoSilenciado ? '🔇' : '🎙️';
}

// --- AUTO-GUARDADO ---
function cargarDesdeLocalStorage() {
  const guardado = localStorage.getItem('xiro_sesion_pip_v2');
  if (guardado) {
    try {
      const data = JSON.parse(guardado);
      if (Array.isArray(data) && data.length > 0) paginas = data;
    } catch (e) {}
  }
}

function autoGuardar() {
  localStorage.setItem('xiro_sesion_pip_v2', JSON.stringify(paginas));
}

cargarDesdeLocalStorage();

function ajustarTamanoCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  redibujarTodo();
}
window.addEventListener('resize', ajustarTamanoCanvas);
ajustarTamanoCanvas();
actualizarIndicadorPagina();

function obtenerPizarronActual() { return paginas[paginaActual]; }
function actualizarIndicadorPagina() { document.getElementById('pageIndicator').textContent = `Hoja ${paginaActual + 1} / ${paginas.length}`; }

function nuevaPagina() {
  paginas.push([]); paginaActual = paginas.length - 1;
  actualizarIndicadorPagina(); cerrarTutor(); redibujarTodo(); autoGuardar(); transmitirCambioPagina();
}
function cambiarPagina(dir) {
  const dest = paginaActual + dir;
  if (dest >= 0 && dest < paginas.length) {
    paginaActual = dest; actualizarIndicadorPagina(); cerrarTutor(); redibujarTodo(); transmitirCambioPagina();
  }
}

// --- PANTALLITA FLOTANTE SINCRONIZADA (PICTURE-IN-PICTURE + TÁCTIL) ---
const cmdInput = document.getElementById('xiroCommandInput');
cmdInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') abrirLinkEnMiniVentana(); });

function convertirAEmbedUrl(rawUrl) {
  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

  const skf = url.match(/sketchfab\.com\/(?:3d-models\/[^\/]+-|models\/)([a-f0-9]{32})/i);
  if (skf) {
    return {
      embed: `https://sketchfab.com/models/${skf[1]}/embed?autostart=1&preload=1&ui_theme=dark`,
      original: url,
      titulo: 'Sketchfab 3D'
    };
  }

  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (yt) {
    return {
      embed: `https://www.youtube.com/embed/${yt[1]}?autoplay=1`,
      original: url,
      titulo: 'YouTube Video'
    };
  }

  return { embed: url, original: url, titulo: new URL(url).hostname };
}

function mostrarMiniVentana(embedUrl, originalUrl, titulo, transmitir = true) {
  urlActualPip = originalUrl;
  document.getElementById('pipTitle').textContent = titulo;
  document.getElementById('pipIframe').src = embedUrl;
  document.getElementById('pipWindow').style.display = 'flex';

  if (transmitir) {
    enviarATodos({
      tipo: 'abrir_pip',
      embedUrl,
      originalUrl,
      titulo
    });
  }
}

function abrirLinkEnMiniVentana() {
  const raw = cmdInput.value.trim();
  if (!raw) return;
  try {
    const info = convertirAEmbedUrl(raw);
    mostrarMiniVentana(info.embed, info.original, info.titulo, true);
    cmdInput.value = '';
  } catch (e) {
    alert('Pega un enlace válido.');
  }
}

function abrirPreset(tipo) {
  if (tipo === 'corazon') {
    mostrarMiniVentana(
      'https://sketchfab.com/models/7bd71c98cd5e4b84a63a8d7c911865b0/embed?autostart=1&preload=1&ui_theme=dark',
      'https://sketchfab.com/3d-models/human-heart-7bd71c98cd5e4b84a63a8d7c911865b0',
      '🫀 Corazón Humano 3D',
      true
    );
  } else if (tipo === 'atlas') {
    mostrarMiniVentana(
      'https://atlas-anatomia.vercel.app',
      'https://atlas-anatomia.vercel.app',
      '🩻 Atlas Anatómico 3D',
      true
    );
  }
}

function cerrarPip(transmitir = true) {
  document.getElementById('pipIframe').src = '';
  document.getElementById('pipWindow').style.display = 'none';

  if (transmitir) {
    enviarATodos({ tipo: 'cerrar_pip' });
  }
}

function abrirEnPestanaNueva() {
  if (urlActualPip) window.open(urlActualPip, '_blank');
}

function cambiarTamanoPip(tam) {
  const pip = document.getElementById('pipWindow');
  if (tam === 'chico') { pip.style.width = '340px'; pip.style.height = '230px'; }
  else if (tam === 'mediano') { pip.style.width = '460px'; pip.style.height = '320px'; }
  else { pip.style.width = '680px'; pip.style.height = '460px'; }
}

const pipWindow = document.getElementById('pipWindow');
const pipHeader = document.getElementById('pipDragHeader');
let arrastrandoPip = false, pipOffX = 0, pipOffY = 0;

pipHeader.addEventListener('pointerdown', (e) => {
  if (e.target.tagName === 'BUTTON') return;
  arrastrandoPip = true;
  const rect = pipWindow.getBoundingClientRect();
  pipWindow.style.right = 'auto';
  pipWindow.style.left = rect.left + 'px';
  pipWindow.style.top = rect.top + 'px';
  pipOffX = e.clientX - rect.left;
  pipOffY = e.clientY - rect.top;
});

window.addEventListener('pointermove', (e) => {
  if (arrastrandoPip) {
    pipWindow.style.left = (e.clientX - pipOffX) + 'px';
    pipWindow.style.top = (e.clientY - pipOffY) + 'px';
  }
});
window.addEventListener('pointerup', () => { arrastrandoPip = false; });

// --- EXPORTAR E IMPORTAR ARCHIVOS ---
function guardarProyectoArchivo() {
  const blob = new Blob([JSON.stringify(paginas, null, 2)], { type: 'application/json' });
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = `XIRO_${codigoSalaActual}_${new Date().toISOString().slice(0, 10)}.json`;
  enlace.click();
}
function cargarProyectoArchivo(event) {
  const archivo = event.target.files[0];
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (Array.isArray(data) && data.length > 0) {
        paginas = data; paginaActual = 0; actualizarIndicadorPagina(); redibujarTodo(); autoGuardar(); transmitirCambioPagina();
      }
    } catch (err) { alert('Archivo inválido.'); }
  };
  lector.readAsText(archivo);
}
function exportarPNG() {
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = canvas.width; tempCanvas.height = canvas.height;
  const tCtx = tempCanvas.getContext('2d');
  tCtx.fillStyle = '#060B19'; tCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
  tCtx.drawImage(canvas, 0, 0);
  const enlace = document.createElement('a');
  enlace.href = tempCanvas.toDataURL('image/png');
  enlace.download = `XIRO_Hoja_${paginaActual + 1}.png`;
  enlace.click();
}

// --- MODOS, ESTILOS Y ATAJOS ---
function cambiarModo(nuevoModo) {
  modoActual = nuevoModo;
  document.querySelectorAll('#leftDock .tool-btn[id^="mode-"]').forEach(b => b.classList.remove('activo'));
  const btnActivo = document.getElementById('mode-' + nuevoModo);
  if (btnActivo) btnActivo.classList.add('activo');

  if (nuevoModo === 'text') canvas.style.cursor = 'text';
  else if (nuevoModo === 'erase') canvas.style.cursor = 'cell';
  else if (nuevoModo === 'move') canvas.style.cursor = 'grab';
  else canvas.style.cursor = 'crosshair';
}

function cambiarGrosor(valor, btn) {
  grosorActual = valor;
  document.querySelectorAll('.size-btn:not(#btnDashed)').forEach(b => b.classList.remove('activo'));
  btn.classList.add('activo');
}

function togglePunteado() {
  lineaPunteada = !lineaPunteada;
  document.getElementById('btnDashed').classList.toggle('activo', lineaPunteada);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { cerrarTutor(); return; }
  if (document.activeElement.tagName === 'INPUT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') deshacer();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); guardarProyectoArchivo(); }
  if (e.key === '/') { e.preventDefault(); cmdInput.focus(); }
  if (e.key.toLowerCase() === 'v') cambiarModo('move');
  if (e.key.toLowerCase() === 'd') cambiarModo('draw');
  if (e.key.toLowerCase() === 'h') cambiarModo('highlighter');
  if (e.key.toLowerCase() === 't') cambiarModo('text');
  if (e.key.toLowerCase() === 'e') cambiarModo('erase');
  if (e.key.toLowerCase() === 'l') seleccionarHerramienta('laser');
});
function deshacer() {
  obtenerPizarronActual().pop();
  redibujarTodo();
  autoGuardar();
  transmitirHojaActual();
}

// --- MOVER LETRAS Y FIGURAS ---
function encontrarObjetoEn(x, y) {
  const lista = obtenerPizarronActual();
  for (let i = lista.length - 1; i >= 0; i--) {
    const item = lista[i];
    if (item.tipo === 'texto') {
      const anchoEst = item.contenido.length * 13;
      if (x >= item.x - 15 && x <= item.x + anchoEst + 15 && y >= item.y - 30 && y <= item.y + 15) return item;
    } else if (item.tipo === 'rectangulo') {
      if (x >= item.x - 15 && x <= item.x + item.w + 15 && y >= item.y - 15 && y <= item.y + item.h + 15) return item;
    } else if (item.tipo === 'circulo' || item.tipo === 'rombo' || item.tipo === 'estrella') {
      const radio = item.radioExt || Math.max(item.rx || item.w / 2, item.ry || item.h / 2);
      if (Math.hypot(item.cx - x, item.cy - y) <= radio + 18) return item;
    } else if (item.tipo === 'triangulo') {
      const cx = (item.p1.x + item.p2.x + item.p3.x) / 3, cy = (item.p1.y + item.p2.y + item.p3.y) / 3;
      if (Math.hypot(cx - x, cy - y) <= 75) return item;
    } else if (item.tipo === 'linea' || item.tipo === 'flecha') {
      const cx = (item.x1 + item.x2) / 2, cy = (item.y1 + item.y2) / 2;
      if (Math.hypot(cx - x, cy - y) <= 65) return item;
    } else if (item.tipo === 'libre' || item.tipo === 'resaltador') {
      if (item.puntos.some(p => Math.hypot(p.x - x, p.y - y) < 25)) return item;
    } else if (item.tipo === 'imagen') {
      if (x >= item.x && x <= item.x + item.w && y >= item.y && y <= item.y + item.h) return item;
    }
  }
  return null;
}

function desplazarObjeto(item, dx, dy) {
  if (item.tipo === 'texto' || item.tipo === 'rectangulo' || item.tipo === 'imagen') { item.x += dx; item.y += dy; }
  else if (item.tipo === 'circulo' || item.tipo === 'rombo' || item.tipo === 'estrella') { item.cx += dx; item.cy += dy; }
  else if (item.tipo === 'triangulo') { item.p1.x += dx; item.p1.y += dy; item.p2.x += dx; item.p2.y += dy; item.p3.x += dx; item.p3.y += dy; }
  else if (item.tipo === 'linea' || item.tipo === 'flecha') { item.x1 += dx; item.y1 += dy; item.x2 += dx; item.y2 += dy; }
  else if (item.tipo === 'libre' || item.tipo === 'resaltador') { for (const p of item.puntos) { p.x += dx; p.y += dy; } }
}

// --- EVENTOS DEL LIENZO (MOUSE + TÁCTIL + PELLIZCO + PANEO) ---
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const sensibilidad = e.ctrlKey ? 0.01 : 0.0018;
  const factor = Math.exp(-e.deltaY * sensibilidad);
  aplicarZoomEnPunto(camara.zoom * factor, e.clientX, e.clientY);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT') {
    e.preventDefault();
    espacioPresionado = true;
    canvas.style.cursor = 'grab';
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    espacioPresionado = false;
    paneando = false;
    cambiarModo(modoActual);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  punterosActivos.set(e.pointerId, { x: e.clientX, y: e.clientY });

  // Si hay 2 dedos en pantalla: entra en modo pellizco + mover cámara
  if (punterosActivos.size === 2) {
    if (dibujando) { dibujando = false; puntosActuales = []; redibujarTodo(); }
    objetoSeleccionado = null;
    paneando = false;
    const [p1, p2] = Array.from(punterosActivos.values());
    distPinchAnterior = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    centroPinchAnterior = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    return;
  }

  if (modoActual === 'laser' && !espacioPresionado && e.button !== 1) return;
  canvas.setPointerCapture(e.pointerId);

  const pt = pantallaAMundo(e.clientX, e.clientY);

  // Paneo con Espacio, clic central, o herramienta Mover en espacio vacío
  if (espacioPresionado || e.button === 1) {
    paneando = true;
    prevMouseX = e.clientX;
    prevMouseY = e.clientY;
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (modoActual === 'move') {
    objetoSeleccionado = encontrarObjetoEn(pt.x, pt.y);
    prevMouseX = e.clientX;
    prevMouseY = e.clientY;
    if (objetoSeleccionado) {
      canvas.style.cursor = 'grabbing';
    } else {
      // Si arrastras en espacio vacío con Mover, mueve toda la pizarra
      paneando = true;
      canvas.style.cursor = 'grabbing';
    }
    return;
  }

  if (modoActual === 'text') { abrirInputFlotante(e.clientX, e.clientY); return; }
  if (modoActual === 'erase') { borrarCercaDe(pt.x, pt.y); dibujando = true; return; }

  dibujando = true;
  puntosActuales = [{ x: pt.x, y: pt.y }];
});

canvas.addEventListener('pointermove', (e) => {
  if (punterosActivos.has(e.pointerId)) {
    punterosActivos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  // Pellizco con 2 dedos (zoom + desplazamiento simultáneo)
  if (punterosActivos.size === 2) {
    const [p1, p2] = Array.from(punterosActivos.values());
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const centro = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

    if (distPinchAnterior > 0 && centroPinchAnterior) {
      camara.x += centro.x - centroPinchAnterior.x;
      camara.y += centro.y - centroPinchAnterior.y;
      aplicarZoomEnPunto(camara.zoom * (dist / distPinchAnterior), centro.x, centro.y);
    }
    distPinchAnterior = dist;
    centroPinchAnterior = centro;
    return;
  }

  if (paneando) {
    camara.x += e.clientX - prevMouseX;
    camara.y += e.clientY - prevMouseY;
    prevMouseX = e.clientX;
    prevMouseY = e.clientY;
    actualizarVistaCamara();
    return;
  }

  const pt = pantallaAMundo(e.clientX, e.clientY);

  if (modoActual === 'move') {
    if (objetoSeleccionado) {
      desplazarObjeto(
        objetoSeleccionado,
        (e.clientX - prevMouseX) / camara.zoom,
        (e.clientY - prevMouseY) / camara.zoom
      );
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
      redibujarTodo();
    } else {
      canvas.style.cursor = encontrarObjetoEn(pt.x, pt.y) ? 'grab' : 'default';
    }
    return;
  }

  if (!dibujando) return;
  if (modoActual === 'erase') { borrarCercaDe(pt.x, pt.y); return; }

  puntosActuales.push({ x: pt.x, y: pt.y });
  redibujarTodo();

  // Dibuja la vista previa respetando el zoom y posición de la cámara
  ctx.save();
  ctx.setTransform(camara.zoom, 0, 0, camara.zoom, camara.x, camara.y);
  if (modoActual === 'highlighter') dibujarResaltador(puntosActuales, colorActual);
  else dibujarTrazoLibre(puntosActuales, colorActual, grosorActual, lineaPunteada);
  ctx.restore();
});

function finalizarPuntero(e) {
  punterosActivos.delete(e.pointerId);
  if (punterosActivos.size < 2) {
    distPinchAnterior = 0;
    centroPinchAnterior = null;
  }
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);

  if (paneando) {
    paneando = false;
    canvas.style.cursor = espacioPresionado || modoActual === 'move' ? 'grab' : 'crosshair';
    return;
  }

  if (modoActual === 'move') {
    if (objetoSeleccionado) {
      autoGuardar();
      transmitirHojaActual();
    }
    objetoSeleccionado = null;
    canvas.style.cursor = 'grab';
    return;
  }

  if (!dibujando) return;
  dibujando = false;

  if (puntosActuales.length > 3) {
    const lista = obtenerPizarronActual();
    if (modoActual === 'highlighter') lista.push({ tipo: 'resaltador', puntos: puntosActuales, color: colorActual });
    else if (modoActual === 'draw') {
      const fig = autoShapeActivo
        ? detectarFigura(puntosActuales, colorActual, grosorActual, lineaPunteada)
        : { tipo: 'libre', puntos: puntosActuales, color: colorActual, grosor: grosorActual, punteado: lineaPunteada };
      lista.push(fig);
    }
    autoGuardar();
    transmitirHojaActual();
  }
  puntosActuales = [];
  redibujarTodo();
}

canvas.addEventListener('pointerup', finalizarPuntero);
canvas.addEventListener('pointercancel', finalizarPuntero);

function borrarCercaDe(x, y) {
  const r = 35;
  paginas[paginaActual] = obtenerPizarronActual().filter(item => {
    if (item.tipo === 'imagen') {
  const enBordeV = (Math.abs(x - item.x) < 22 || Math.abs(x - (item.x + item.w)) < 22) && y >= item.y - 15 && y <= item.y + item.h + 15;
  const enBordeH = (Math.abs(y - item.y) < 22 || Math.abs(y - (item.y + item.h)) < 22) && x >= item.x - 15 && x <= item.x + item.w + 15;
  return !(enBordeV || enBordeH);
}
    if (item.tipo === 'texto') return Math.hypot(item.x - x, item.y - y) > r + 25;
    if (item.tipo === 'circulo' || item.tipo === 'rombo' || item.tipo === 'estrella') return Math.hypot(item.cx - x, item.cy - y) > r;
    if (item.tipo === 'rectangulo') return Math.hypot((item.x + item.w / 2) - x, (item.y + item.h / 2) - y) > r;
    if (item.tipo === 'linea' || item.tipo === 'flecha') return Math.hypot((item.x1 + item.x2) / 2 - x, (item.y1 + item.y2) / 2 - y) > r;
    if (item.tipo === 'triangulo') return Math.hypot(item.p1.x - x, (item.p1.y + item.p2.y) / 2 - y) > r;
    if (item.tipo === 'libre' || item.tipo === 'resaltador') return !item.puntos.some(p => Math.hypot(p.x - x, p.y - y) < r);
    return true;
  });
  redibujarTodo();
  autoGuardar();
  transmitirHojaActual();
}

// --- TEXTO Y TUTOR MATEMÁTICO CON IA ---
const floatingBox = document.getElementById('floatingInputBox');
const smartInput = document.getElementById('smartTextInput');
let posTextoX = 0, posTextoY = 0;

function abrirInputFlotante(screenX, screenY) {
  const mundo = pantallaAMundo(screenX, screenY);
  posTextoX = mundo.x;
  posTextoY = mundo.y;
  floatingBox.style.left = screenX + 'px';
  floatingBox.style.top = (screenY - 20) + 'px';
  floatingBox.style.display = 'flex';
  smartInput.value = '';
  setTimeout(() => smartInput.focus(), 10);
}

smartInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') floatingBox.style.display = 'none';
  else if (e.key === 'Enter' && smartInput.value.trim() !== '') {
    const raw = smartInput.value.trim();
    floatingBox.style.display = 'none';
    procesarTextoOEcuacion(raw, posTextoX, posTextoY);
  }
});

function embellecerTextoMatematico(str) {
  return str.replace(/\*/g, ' · ').replace(/\//g, ' ÷ ').replace(/sqrt\(([^)]+)\)/gi, '√($1)')
    .replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/pi/gi, 'π').replace(/!=/g, '≠').replace(/<=/g, '≤').replace(/>=/g, '≥');
}

function procesarTextoOEcuacion(rawText, x, y) {
  const textoBonito = embellecerTextoMatematico(rawText);
  const esMatematica = /[0-9].*[\+\-\*\/\=\^]|sqrt|x/i.test(rawText) && /\d/.test(rawText);
  obtenerPizarronActual().push({ tipo: 'texto', contenido: textoBonito, x, y, esEcuacion: esMatematica, color: colorActual });
  redibujarTodo();
  autoGuardar();
  transmitirHojaActual();
  if (esMatematica) abrirTutorMatematico(rawText, textoBonito, x, y);
}

// Convierte un número a texto sin decimales largos (4 → "4", 2.3333 → "2.33")
function formatearNumero(n) {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

// Solucionador local (sin IA): sirve de respaldo si el servidor no responde
function analizarMatematica(expr) {
  const limpio = expr.replace(/\s+/g, '').toLowerCase();
  const matchLineal = limpio.match(/^([+-]?\d*)x([+-]\d+)?=([+-]?\d+)$/);
  if (matchLineal) {
    const aStr = matchLineal[1];
    const a = (aStr === '' || aStr === '+') ? 1 : (aStr === '-' ? -1 : parseFloat(aStr));
    const b = matchLineal[2] ? parseFloat(matchLineal[2]) : 0;
    const c = parseFloat(matchLineal[3]);

    if (a !== 0) {
      const xVal = (c - b) / a;
      const coef = a === 1 ? '' : (a === -1 ? '-' : a);
      const pasos = [`1. Ecuación: ${expr}`];
      let n = 2;

      if (b !== 0) {
        const accion = b > 0 ? 'Restamos' : 'Sumamos';
        pasos.push(`${n++}. ${accion} ${Math.abs(b)} a ambos lados: ${coef}x = ${c} ${b > 0 ? '-' : '+'} ${Math.abs(b)} = ${formatearNumero(c - b)}`);
      }
      if (a !== 1) {
        pasos.push(`${n++}. Dividimos ambos lados entre ${a}: x = ${formatearNumero(c - b)} ÷ ${a} = ${formatearNumero(xVal)}`);
      }
      pasos.push(`${n}. Resultado: x = ${formatearNumero(xVal)}`);
      return { resultado: `x = ${formatearNumero(xVal)}`, pasos: pasos.join('\n') };
    }
  }

  const sinIgual = limpio.replace(/=$/, '');
  if (/^[0-9+\-*/().]+$/.test(sinIgual)) {
    try {
      const val = Function('"use strict";return (' + sinIgual + ')')();
      const resFormateado = Number.isInteger(val) ? val : Number(val.toFixed(4));
      return { resultado: `= ${resFormateado}`, pasos: `1. Expresión: ${embellecerTextoMatematico(sinIgual)}\n2. Resultado: ${resFormateado}` };
    } catch (e) {}
  }

  // No supimos resolverla localmente: lo marcamos para avisar al usuario
  return { resultado: '', pasos: 'Todavía no sé resolver este tipo de ejercicio sin la IA.', sinResolver: true };
}

// --- Comunicación con el servidor de la IA (con límite de tiempo) ---
async function pedirATutorIA(cuerpo) {
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), 20000); // 20 s máximo
  try {
    const res = await fetch('/api/math-tutor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: controlador.signal
    });
    if (!res.ok) {
      console.warn('El tutor respondió con error HTTP', res.status);
      return null;
    }
    return await res.json();
  } catch (err) {
    console.warn('No se pudo contactar al tutor IA:', err);
    return null;
  } finally {
    clearTimeout(temporizador);
  }
}

// La IA a veces devuelve los pasos como lista; aquí los volvemos texto siempre
function normalizarPasos(pasos) {
  if (Array.isArray(pasos)) return pasos.join('\n');
  return String(pasos);
}

// --- Botones de elección: "Lo resuelvo yo" / "Muéstrame el procedimiento" ---
function mostrarOpcionesTutor() {
  const prompt = document.getElementById('tutorPrompt');
  if (!prompt) return;

  let caja = document.getElementById('tutorChoiceBox');
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'tutorChoiceBox';
    caja.className = 'tutor-choice-box';

    const btnYo = document.createElement('button');
    btnYo.type = 'button';
    btnYo.textContent = '✏️ Lo resuelvo yo';
    btnYo.addEventListener('click', activarPreguntaResultado);

    const btnProc = document.createElement('button');
    btnProc.type = 'button';
    btnProc.textContent = '📖 Muéstrame el procedimiento';
    btnProc.addEventListener('click', mostrarExplicacion);

    caja.append(btnYo, btnProc);
    prompt.after(caja);
  }

  prompt.textContent = '¿Quieres resolverlo tú o que te muestre el procedimiento?';
  caja.style.display = 'flex';
}

function ocultarOpcionesTutor() {
  const caja = document.getElementById('tutorChoiceBox');
  if (caja) caja.style.display = 'none';
}

let solicitudTutorId = 0; // evita que una respuesta lenta pise a una más nueva

async function abrirTutorMatematico(rawText, bonito, x, y) {
  coordsEcuacion = { x, y };
  const miSolicitud = ++solicitudTutorId;

  document.getElementById('tutorEquationPreview').textContent = bonito;
  document.getElementById('tutorPrompt').textContent = '⏳ Analizando expresión con IA...';
  document.getElementById('tutorQuizBox').style.display = 'none';
  document.getElementById('tutorExplanation').style.display = 'none';
  ocultarOpcionesTutor();
  document.getElementById('mathTutorCard').style.display = 'block';

  ecuacionActual = analizarMatematica(rawText);

  const iaData = await pedirATutorIA({ ecuacion: rawText });
  if (miSolicitud !== solicitudTutorId) return; // ya hay una solicitud más nueva

  if (iaData && iaData.resultado && iaData.pasos) {
    ecuacionActual = { resultado: String(iaData.resultado), pasos: normalizarPasos(iaData.pasos) };
  }

  if (ecuacionActual.sinResolver) {
    document.getElementById('tutorPrompt').textContent =
      '😕 No pude resolver esta ecuación ahora. Revisa cómo está escrita o inténtalo de nuevo.';
    return;
  }

  mostrarOpcionesTutor();
}

function cerrarTutor() {
  const card = document.getElementById('mathTutorCard');
  if (card) card.style.display = 'none';
}

function abrirTutorManual() {
  const card = document.getElementById('mathTutorCard');
  if (!card) return;

  // Interruptor: si ya está visible, lo cierra
  if (getComputedStyle(card).display !== 'none') {
    cerrarTutor();
    return;
  }

  // Abre la tarjeta vacía, lista para escribir una ecuación propia
  solicitudTutorId++;
  ecuacionActual = null;
  coordsEcuacion = pantallaAMundo(canvas.width / 2 - 80, canvas.height / 2);
  document.getElementById('tutorEquationPreview').textContent = '';
  document.getElementById('tutorPrompt').textContent = '✍️ Escribe una ecuación abajo y presiona Enter';
  document.getElementById('tutorQuizBox').style.display = 'none';
  document.getElementById('tutorExplanation').style.display = 'none';
  ocultarOpcionesTutor();
  card.style.display = 'block';

  const directInput = document.getElementById('tutorDirectInput');
  if (directInput) {
    directInput.value = '';
    setTimeout(() => directInput.focus(), 20);
  }
}

async function resolverDesdeTutor() {
  const directInput = document.getElementById('tutorDirectInput');
  if (!directInput) return;
  const raw = directInput.value.trim();
  if (!raw) return;
  const bonito = embellecerTextoMatematico(raw);
  await abrirTutorMatematico(raw, bonito, coordsEcuacion.x, coordsEcuacion.y);
  mostrarExplicacion();
}

const directInputEl = document.getElementById('tutorDirectInput');
if (directInputEl) {
  directInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') resolverDesdeTutor();
  });
}

function mostrarExplicacion() {
  const prompt = document.getElementById('tutorPrompt');
  const box = document.getElementById('tutorExplanation');
  if (!box) return;

  if (!ecuacionActual) {
    if (prompt) prompt.textContent = '✍️ Primero escribe una ecuación para poder explicártela.';
    return;
  }

  ocultarOpcionesTutor();
  document.getElementById('tutorQuizBox').style.display = 'none';
  if (prompt) prompt.textContent = '📖 Este es el procedimiento:';
  box.textContent = ecuacionActual.pasos;
  box.style.display = 'block';
}

function activarPreguntaResultado() {
  ocultarOpcionesTutor();
  document.getElementById('tutorExplanation').style.display = 'none';
  document.getElementById('tutorPrompt').textContent = '🤔 ¿Cuál crees que es el resultado?';
  document.getElementById('tutorQuizBox').style.display = 'flex';
  const campo = document.getElementById('userGuessInput');
  campo.value = '';
  campo.focus();
}

function verificarRespuestaUsuario() {
  if (!ecuacionActual) return;
  const intento = document.getElementById('userGuessInput').value.trim().toLowerCase().replace(/\s+/g, '');
  const correcto = ecuacionActual.resultado.toLowerCase().replace(/\s+/g, '');
  const soloNumero = correcto.replace(/^x=|=/, '');
  const box = document.getElementById('tutorExplanation');
  box.textContent = (intento === correcto || intento === soloNumero)
    ? `✅ ¡Exacto! ${ecuacionActual.resultado}.\n\n${ecuacionActual.pasos}`
    : `❌ No es "${intento}". Mira:\n\n${ecuacionActual.pasos}`;
  box.style.display = 'block';
}

function estamparSolucionEnPizarra() {
  if (!ecuacionActual) return;
  obtenerPizarronActual().push({ tipo: 'texto', contenido: `➔ ${ecuacionActual.resultado}`, x: coordsEcuacion.x + 20, y: coordsEcuacion.y + 38, esEcuacion: true, color: '#4ADE80' });
  redibujarTodo();
  autoGuardar();
  transmitirHojaActual();
  cerrarTutor();
}

// --- AUTO-SHAPE ---
function detectarFigura(puntos, color, grosor, punteado) {
  const inicio = puntos[0], fin = puntos[puntos.length - 1];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, puntoMasAlto = puntos[0];
  for (const p of puntos) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) { minY = p.y; puntoMasAlto = p; } if (p.y > maxY) maxY = p.y;
  }
  const ancho = maxX - minX, alto = maxY - minY, cx = minX + ancho / 2, cy = minY + alto / 2;
  const distanciaCierre = Math.hypot(fin.x - inicio.x, fin.y - inicio.y), diagonal = Math.hypot(ancho, alto);
  let longitudTrazo = 0;
  for (let i = 1; i < puntos.length; i++) longitudTrazo += Math.hypot(puntos[i].x - puntos[i - 1].x, puntos[i].y - puntos[i - 1].y);

  if (distanciaCierre > diagonal * 0.45 && diagonal > 35) {
    if (longitudTrazo < distanciaCierre * 1.25) return { tipo: 'linea', x1: inicio.x, y1: inicio.y, x2: fin.x, y2: fin.y, color, grosor, punteado };
    if (longitudTrazo >= distanciaCierre * 1.25 && longitudTrazo < distanciaCierre * 2.1) {
      let punta = fin, maxDist = 0;
      for (const p of puntos) { const d = Math.hypot(p.x - inicio.x, p.y - inicio.y); if (d > maxDist) { maxDist = d; punta = p; } }
      return { tipo: 'flecha', x1: inicio.x, y1: inicio.y, x2: punta.x, y2: punta.y, color, grosor, punteado };
    }
  }
  if (distanciaCierre < diagonal * 0.38 && diagonal > 35) {
    let picos = 0;
    const radios = puntos.map(p => Math.hypot(p.x - cx, p.y - cy));
    const radioPromedio = radios.reduce((a, b) => a + b, 0) / radios.length;
    let arriba = radios[0] > radioPromedio;
    for (const r of radios) { if ((r > radioPromedio) !== arriba) { picos++; arriba = r > radioPromedio; } }
    if (picos >= 8) return { tipo: 'estrella', cx, cy, radioExt: Math.min(ancho, alto) / 2, color, grosor, punteado };

    let area = 0;
    for (let i = 0; i < puntos.length; i++) { const j = (i + 1) % puntos.length; area += puntos[i].x * puntos[j].y - puntos[j].x * puntos[i].y; }
    area = Math.abs(area) / 2;
    const prop = area / (ancho * alto);
    if (prop < 0.63) {
      const centrado = Math.abs(puntoMasAlto.x - cx) < ancho * 0.25;
      let enCentro = 0;
      for (const p of puntos) if (Math.abs(p.y - cy) < alto * 0.15 && (Math.abs(p.x - minX) < ancho * 0.2 || Math.abs(p.x - maxX) < ancho * 0.2)) enCentro++;
      if (centrado && enCentro >= 2) return { tipo: 'rombo', cx, cy, w: ancho, h: alto, color, grosor, punteado };
      return { tipo: 'triangulo', p1: { x: puntoMasAlto.x, y: minY }, p2: { x: minX, y: maxY }, p3: { x: maxX, y: maxY }, color, grosor, punteado };
    }
    if (prop < 0.82) return { tipo: 'circulo', cx, cy, rx: ancho / 2, ry: alto / 2, color, grosor, punteado };
    return { tipo: 'rectangulo', x: minX, y: minY, w: ancho, h: alto, color, grosor, punteado };
  }
  return { tipo: 'libre', puntos, color, grosor, punteado };
}

function configurarEstiloNeon(color, grosor = 3.5, punteado = false) {
  ctx.globalAlpha = 1; ctx.lineWidth = grosor; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash(punteado ? [10, 10] : []);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.shadowBlur = 14; ctx.shadowColor = color;
}

function dibujarResaltador(puntos, color) {
  ctx.save(); ctx.globalAlpha = 0.28; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash([]); ctx.strokeStyle = color; ctx.shadowBlur = 8; ctx.shadowColor = color;
  ctx.beginPath(); ctx.moveTo(puntos[0].x, puntos[0].y);
  for (let i = 1; i < puntos.length; i++) ctx.lineTo(puntos[i].x, puntos[i].y);
  ctx.stroke(); ctx.restore();
}

function dibujarTrazoLibre(puntos, color, grosor = 3.5, punteado = false) {
  configurarEstiloNeon(color, grosor, punteado);
  ctx.beginPath(); ctx.moveTo(puntos[0].x, puntos[0].y);
  for (let i = 1; i < puntos.length; i++) ctx.lineTo(puntos[i].x, puntos[i].y);
  ctx.stroke();
}

function redibujarTodo() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.setTransform(camara.zoom, 0, 0, camara.zoom, camara.x, camara.y);

  for (const item of obtenerPizarronActual()) {
    if (item.tipo === 'imagen') continue;
    if (item.tipo === 'resaltador') { dibujarResaltador(item.puntos, item.color); continue; }
    configurarEstiloNeon(item.color, item.grosor || 3.5, item.punteado || false);
    ctx.beginPath();
    if (item.tipo === 'libre') dibujarTrazoLibre(item.puntos, item.color, item.grosor, item.punteado);
    else if (item.tipo === 'texto') {
      ctx.setLineDash([]);
      ctx.font = item.esEcuacion ? "italic 26px 'Cambria Math', 'Times New Roman', serif" : "600 22px 'Segoe UI', sans-serif";
      ctx.fillText(item.contenido, item.x, item.y);
    } else if (item.tipo === 'rectangulo') ctx.strokeRect(item.x, item.y, item.w, item.h);
    else if (item.tipo === 'circulo') { ctx.ellipse(item.cx, item.cy, item.rx, item.ry, 0, 0, Math.PI * 2); ctx.stroke(); }
    else if (item.tipo === 'triangulo') { ctx.moveTo(item.p1.x, item.p1.y); ctx.lineTo(item.p2.x, item.p2.y); ctx.lineTo(item.p3.x, item.p3.y); ctx.closePath(); ctx.stroke(); }
    else if (item.tipo === 'rombo') { ctx.moveTo(item.cx, item.cy - item.h / 2); ctx.lineTo(item.cx + item.w / 2, item.cy); ctx.lineTo(item.cx, item.cy + item.h / 2); ctx.lineTo(item.cx - item.w / 2, item.cy); ctx.closePath(); ctx.stroke(); }
    else if (item.tipo === 'estrella') {
      const puntas = 5, radioInt = item.radioExt * 0.42; let rot = (Math.PI / 2) * 3; const paso = Math.PI / puntas;
      ctx.moveTo(item.cx, item.cy - item.radioExt);
      for (let i = 0; i < puntas; i++) {
        ctx.lineTo(item.cx + Math.cos(rot) * item.radioExt, item.cy + Math.sin(rot) * item.radioExt); rot += paso;
        ctx.lineTo(item.cx + Math.cos(rot) * radioInt, item.cy + Math.sin(rot) * radioInt); rot += paso;
      }
      ctx.closePath(); ctx.stroke();
    } else if (item.tipo === 'linea') { ctx.moveTo(item.x1, item.y1); ctx.lineTo(item.x2, item.y2); ctx.stroke(); }
    else if (item.tipo === 'flecha') {
      const angulo = Math.atan2(item.y2 - item.y1, item.x2 - item.x1), largoPunta = 18;
      ctx.moveTo(item.x1, item.y1); ctx.lineTo(item.x2, item.y2);
      ctx.lineTo(item.x2 - largoPunta * Math.cos(angulo - Math.PI / 6), item.y2 - largoPunta * Math.sin(angulo - Math.PI / 6));
      ctx.moveTo(item.x2, item.y2);
      ctx.lineTo(item.x2 - largoPunta * Math.cos(angulo + Math.PI / 6), item.y2 - largoPunta * Math.sin(angulo + Math.PI / 6));
      ctx.stroke();
    }
  }

  ctx.restore();
}

// --- CONTROLES Y ACOPLAMIENTO INTELIGENTE (MOUSE + TÁCTIL) ---
function elegirColor(color, elemento) {
  colorActual = color;
  document.querySelectorAll('.color-btn').forEach(btn => btn.classList.remove('activo'));
  elemento.classList.add('activo');
}

function toggleAutoShape() {
  autoShapeActivo = !autoShapeActivo;
  document.getElementById('btnAutoShape').classList.toggle('magic-on', autoShapeActivo);
}

function limpiarPizarra() {
  paginas[paginaActual] = [];
  cerrarTutor();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  autoGuardar();
  transmitirHojaActual();
}






// === CONTROLES DE ESTUDIO PRO (POPOVER + LIENZO VACÍO) ===
function seleccionarHerramienta(nuevoModo, abrirEstilos = false) {
  cambiarModo(nuevoModo);
  const popover = document.getElementById('stylePopover');
  if (!popover) return;
  if (abrirEstilos) {
    popover.classList.add('abierto');
  } else {
    popover.classList.remove('abierto');
  }
}

function toggleStylePopover() {
  const popover = document.getElementById('stylePopover');
  if (popover) popover.classList.toggle('abierto');
}

function elegirColorStudio(hex, btn) {
  colorActual = hex;
  document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('activo'));
  if (btn) btn.classList.add('activo');

  const dot = document.getElementById('activeColorDot');
  if (dot) {
    dot.style.background = hex;
    dot.style.boxShadow = `0 0 10px ${hex}`;
  }
}

// Cierra el popover de estilos automáticamente al empezar a dibujar
canvas.addEventListener('pointerdown', () => {
  const popover = document.getElementById('stylePopover');
  if (popover) popover.classList.remove('abierto');
});

// Oculta el mensaje central cuando la hoja actual ya tiene contenido
const _redibujarOriginal = typeof redibujarTodo === 'function' ? redibujarTodo : null;
if (_redibujarOriginal) {
  redibujarTodo = function () {
    _redibujarOriginal();
    const hint = document.getElementById('emptyCanvasHint');
    if (hint) {
      const tieneCosas = (paginas[paginaActual] && paginas[paginaActual].length > 0) || dibujando;
      hint.classList.toggle('oculto', tieneCosas);
    }
  };
  redibujarTodo();
}
function toggleFileMenu(forzarEstado) {
  const menu = document.getElementById('fileMenuPopover');
  if (!menu) return;
  if (typeof forzarEstado === 'boolean') menu.classList.toggle('abierto', forzarEstado);
  else menu.classList.toggle('abierto');
}

canvas.addEventListener('pointerdown', () => toggleFileMenu(false)); 

  // === INSERTAR IMÁGENES EN PIZARRA (ARCHIVO O CTRL+V) ===
const cacheImagenesXiro = new Map();

function procesarArchivoImagen(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      // Comprime y limita tamaño para que sincronice rápido en P2P y no llene localStorage
      const maxDim = 820;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        const escala = Math.min(maxDim / w, maxDim / h);
        w = Math.round(w * escala);
        h = Math.round(h * escala);
      }

      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      off.getContext('2d').drawImage(img, 0, 0, w, h);
      const srcComprimido = off.toDataURL('image/jpeg', 0.8);

      const centro = pantallaAMundo(canvas.width / 2, canvas.height / 2);
      const x = Math.round(centro.x - w / 2);
      const y = Math.round(centro.y - h / 2);

      obtenerPizarronActual().push({ tipo: 'imagen', src: srcComprimido, x, y, w, h });
      redibujarTodo();
      autoGuardar();
      transmitirHojaActual();
      mostrarToastBienvenida('Imagen lista • Puedes rayar encima o moverla con (V)');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function insertarImagenPizarra(event) {
  const file = event.target.files[0];
  procesarArchivoImagen(file);
  event.target.value = '';
}

// Pegar capturas de pantalla directo con Ctrl+V
window.addEventListener('paste', (e) => {
  if (document.activeElement.tagName === 'INPUT') return;
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      procesarArchivoImagen(item.getAsFile());
      break;
    }
  }
});

// Dibuja todas las imágenes SIEMPRE debajo de los trazos (destination-over)
const _redibujarBaseImg = typeof redibujarTodo === 'function' ? redibujarTodo : null;
if (_redibujarBaseImg) {
  redibujarTodo = function () {
    _redibujarBaseImg();
    const lista = obtenerPizarronActual();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.setTransform(camara.zoom, 0, 0, camara.zoom, camara.x, camara.y);
    for (let i = lista.length - 1; i >= 0; i--) {
      const item = lista[i];
      if (item.tipo !== 'imagen') continue;
      let imgObj = cacheImagenesXiro.get(item.src);
      if (!imgObj) {
        imgObj = new Image();
        imgObj.onload = () => redibujarTodo();
        imgObj.src = item.src;
        cacheImagenesXiro.set(item.src, imgObj);
      }
      if (imgObj.complete && imgObj.naturalWidth > 0) {
        ctx.drawImage(imgObj, item.x, item.y, item.w, item.h);
      }
    }
    ctx.restore();
  };
  redibujarTodo();
}

// === PUNTERO LÁSER EFÍMERO + SINCRONIZACIÓN P2P ===
(function iniciarPunteroLaser() {
  const lCanvas = document.getElementById('laserCanvas');
  if (!lCanvas) return;
  const lCtx = lCanvas.getContext('2d');

  function ajustarLaserCanvas() {
    lCanvas.width = window.innerWidth;
    lCanvas.height = window.innerHeight;
  }
  window.addEventListener('resize', ajustarLaserCanvas);
  ajustarLaserCanvas();

  const DURACION_MS = 1200;
  const estelas = { local: [] };
  let laserPresionado = false;
  let ultimoEnvioLaser = 0;

  window.registrarPuntoLaserRemoto = function (peerId, x, y, color) {
    if (!estelas[peerId]) estelas[peerId] = [];
    estelas[peerId].push({ x, y, color: color || '#F43F5E', t: performance.now() });
  };

  function agregarPuntoLocal(x, y) {
    const ahora = performance.now();
    const colorLaser = colorActual || '#F43F5E';
    estelas.local.push({ x, y, color: colorLaser, t: ahora });

    if (ahora - ultimoEnvioLaser > 25) {
      ultimoEnvioLaser = ahora;
      enviarATodos({ tipo: 'laser', x, y, color: colorLaser });
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (modoActual !== 'laser') return;
    laserPresionado = true;
    estelas.local = [];
    agregarPuntoLocal(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (modoActual !== 'laser' || !laserPresionado) return;
    agregarPuntoLocal(e.clientX, e.clientY);
  });

  window.addEventListener('pointerup', () => {
    laserPresionado = false;
  });

  function renderizarLaser() {
    requestAnimationFrame(renderizarLaser);
    const ahora = performance.now();
    lCtx.clearRect(0, 0, lCanvas.width, lCanvas.height);

    for (const key in estelas) {
      const pts = estelas[key].filter(p => ahora - p.t < DURACION_MS);
      estelas[key] = pts;
      if (pts.length === 0) continue;

      // Estela desvaneciéndose
      for (let i = 1; i < pts.length; i++) {
        const p1 = pts[i - 1];
        const p2 = pts[i];
        if (p2.t - p1.t > 120) continue; // corta línea entre clics distintos
        const vida = 1 - (ahora - p2.t) / DURACION_MS;

        lCtx.save();
        lCtx.beginPath();
        lCtx.moveTo(p1.x, p1.y);
        lCtx.lineTo(p2.x, p2.y);
        lCtx.strokeStyle = p2.color;
        lCtx.globalAlpha = Math.max(0, vida * 0.9);
        lCtx.lineWidth = Math.max(1.5, vida * 7);
        lCtx.lineCap = 'round';
        lCtx.shadowColor = p2.color;
        lCtx.shadowBlur = 16;
        lCtx.stroke();
        lCtx.restore();
      }

      // Punta brillante del láser
      const ultimo = pts[pts.length - 1];
      const vidaPunta = 1 - (ahora - ultimo.t) / DURACION_MS;
      lCtx.save();
      lCtx.beginPath();
      lCtx.arc(ultimo.x, ultimo.y, 4.5 * vidaPunta + 1.5, 0, Math.PI * 2);
      lCtx.fillStyle = '#FFFFFF';
      lCtx.shadowColor = ultimo.color;
      lCtx.shadowBlur = 18;
      lCtx.globalAlpha = Math.max(0, vidaPunta);
      lCtx.fill();
      lCtx.restore();
    }
  }
  renderizarLaser();
})();
// Arrastrar y soltar imágenes directo en la pizarra
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  document.body.classList.add('arrastrando-archivo');
});

window.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null) document.body.classList.remove('arrastrando-archivo');
});

window.addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('arrastrando-archivo');
  const file = e.dataTransfer?.files?.[0];
  if (file && file.type.startsWith('image/')) {
    procesarArchivoImagen(file);
  }
});
// === DETECCIÓN AUTOMÁTICA DE ECUACIONES ESCRITAS A MANO EN EL PIZARRON ===
(function iniciarDetectorMatematicoMano() {
  let trazosRecientes = [];
  let timerAnalisis = null;
  let ultimoProcesado = null; // el último trazo que ya contamos

  function obtenerCajaTrazo(item) {
    if (item.tipo === 'libre' && item.puntos?.length) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of item.puntos) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      return { minX, maxX, minY, maxY };
    }
    if (item.tipo === 'linea') {
      return {
        minX: Math.min(item.x1, item.x2),
        maxX: Math.max(item.x1, item.x2),
        minY: Math.min(item.y1, item.y2),
        maxY: Math.max(item.y1, item.y2)
      };
    }
    if (item.tipo === 'circulo') {
      return {
        minX: item.cx - item.rx,
        maxX: item.cx + item.rx,
        minY: item.cy - item.ry,
        maxY: item.cy + item.ry
      };
    }
    return null;
  }

  async function analizarExpresionDibujada() {
    if (trazosRecientes.length < 2) {
      trazosRecientes = [];
      return;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of trazosRecientes) {
      if (c.minX < minX) minX = c.minX;
      if (c.maxX > maxX) maxX = c.maxX;
      if (c.minY < minY) minY = c.minY;
      if (c.maxY > maxY) maxY = c.maxY;
    }
    trazosRecientes = [];

    const anchoMundo = maxX - minX;
    const altoMundo = maxY - minY;
    // Ignora garabatos gigantes o diminutos
    if (anchoMundo < 35 || anchoMundo > 750 || altoMundo < 15 || altoMundo > 320) return;

    // Convierte coordenadas del mundo a pantalla para recortar el canvas
    const margen = 22;
    const sx = Math.max(0, (minX - margen) * camara.zoom + camara.x);
    const sy = Math.max(0, (minY - margen) * camara.zoom + camara.y);
    const sw = Math.min(canvas.width - sx, (anchoMundo + margen * 2) * camara.zoom);
    const sh = Math.min(canvas.height - sy, (altoMundo + margen * 2) * camara.zoom);
    if (sw <= 10 || sh <= 10) return;

    const recorte = document.createElement('canvas');
    recorte.width = sw;
    recorte.height = sh;
    const rCtx = recorte.getContext('2d');
    rCtx.fillStyle = '#060B19';
    rCtx.fillRect(0, 0, sw, sh);
    rCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const ia = await pedirATutorIA({ imagen: recorte.toDataURL('image/png') });
    if (!ia || !ia.esMatematica || !ia.ecuacionDetectada || !ia.resultado) return;

    solicitudTutorId++; // cancela cualquier análisis anterior pendiente
    coordsEcuacion = { x: minX, y: maxY };
    ecuacionActual = {
      resultado: String(ia.resultado),
      pasos: ia.pasos ? normalizarPasos(ia.pasos) : 'La IA no devolvió el procedimiento.'
    };

    document.getElementById('tutorEquationPreview').textContent = ia.ecuacionDetectada;
    document.getElementById('tutorQuizBox').style.display = 'none';
    document.getElementById('tutorExplanation').style.display = 'none';
    document.getElementById('mathTutorCard').style.display = 'block';
    mostrarOpcionesTutor();
  }

  canvas.addEventListener('pointerup', () => {
    if (modoActual !== 'draw') return;
    const lista = obtenerPizarronActual();
    const ultimo = lista[lista.length - 1];
    // Si es el mismo trazo de antes (p. ej. al soltar un pellizco), no lo contamos otra vez
    if (!ultimo || ultimo === ultimoProcesado) return;

    const caja = obtenerCajaTrazo(ultimo);
    if (!caja) return;

    ultimoProcesado = ultimo;
    trazosRecientes.push(caja);
    clearTimeout(timerAnalisis);

    // Espera 1.3 segundos después del último trazo para analizar toda la expresión junta
    timerAnalisis = setTimeout(analizarExpresionDibujada, 1300);
  });
})();

// === AJUSTES PARA CELULARES Y TABLETS ===
(function prepararParaCelular() {
  // 1. Sin esta etiqueta, el celular muestra la página "de escritorio" encogida
  if (!document.querySelector('meta[name="viewport"]')) {
    const meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    document.head.appendChild(meta);
  }

  // 2. Estilos: el navegador no debe hacer scroll/zoom al dibujar, y la tarjeta del tutor se acomoda abajo
  const estilo = document.createElement('style');
  estilo.textContent = `
    html, body { overscroll-behavior: none; }
    #pizarra {
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    .tutor-choice-box {
      display: flex; gap: 8px; flex-wrap: wrap; margin: 10px 0;
    }
    .tutor-choice-box button {
      flex: 1 1 140px; min-height: 44px; padding: 10px 12px;
      border-radius: 10px; border: 1px solid rgba(56, 189, 248, 0.5);
      background: rgba(56, 189, 248, 0.15); color: #E0F2FE;
      font: inherit; font-size: 14px; cursor: pointer;
    }
    .tutor-choice-box button:active { background: rgba(56, 189, 248, 0.35); }
    @media (max-width: 640px) {
      #mathTutorCard {
        left: 8px !important; right: 8px !important;
        top: auto !important; bottom: 8px !important;
        width: auto !important; max-width: none !important;
        max-height: 60vh; overflow-y: auto; transform: none !important;
      }
      #floatingInputBox { max-width: calc(100vw - 16px); }
    }
  `;
  document.head.appendChild(estilo);
})();
// === CURSORES EN VIVO, SEGUIMIENTO Y LIMPIEZA AL SALIR ===
(function iniciarPresenciaEnVivo() {
  const cursoresRemotos = {}; // { peerId: { x, y, nombre, color, dibujando, t } }
  let ultimoEnvioCursor = 0;

  // 1. Avisar al cerrar o recargar la pestaña para desaparecer al instante
  window.addEventListener('beforeunload', () => {
    enviarATodos({ tipo: 'salir' });
  });

  // 2. Función limpia para expulsar a un compañero desconectado
  function limpiarCompaneroDesconectado(remoteId) {
    if (!conexionesSala[remoteId] && !cursoresRemotos[remoteId]) return;
    const nombreSalio = conexionesSala[remoteId]?.nombre || 'Un compañero';
    delete conexionesSala[remoteId];
    delete llamadasVoz[remoteId];
    delete cursoresRemotos[remoteId];

    const audioEl = document.getElementById('audio_' + remoteId);
    if (audioEl) audioEl.remove();

    actualizarAvataresRemotos();
    mostrarToastBienvenida(`🔴 ${nombreSalio} salió de la sala`);
  }

  // 3. Extender conexiones para escuchar cursores, salidas y caídas de red WebRTC
  const _registrarOriginal = registrarConexionPeer;
  registrarConexionPeer = function (conn, soyHostDeEsteEnlace) {
    _registrarOriginal(conn, soyHostDeEsteEnlace);
    const remoteId = conn.peer;

    conn.on('data', (msg) => {
      if (!msg || !msg.tipo) return;

      if (msg.tipo === 'cursor') {
        const info = conexionesSala[remoteId] || { nombre: 'Compañero', color: '#C084FC' };
        cursoresRemotos[remoteId] = {
          x: msg.x,
          y: msg.y,
          dibujando: !!msg.dibujando,
          nombre: info.nombre,
          color: info.color,
          t: performance.now()
        };
      } else if (msg.tipo === 'salir') {
        limpiarCompaneroDesconectado(remoteId);
      }
    });

    // Detecta si cerró el navegador en celular/PC sin esperar timeout largo
    const revisarEstadoWebRTC = setInterval(() => {
      if (!conexionesSala[remoteId]) {
        clearInterval(revisarEstadoWebRTC);
        return;
      }
      const estadoIce = conn.peerConnection?.iceConnectionState;
      if (!conn.open || estadoIce === 'disconnected' || estadoIce === 'failed' || estadoIce === 'closed') {
        clearInterval(revisarEstadoWebRTC);
        limpiarCompaneroDesconectado(remoteId);
      }
    }, 2000);
  };

  // 4. Permitir tocar el avatar de un compañero arriba para saltar a donde está dibujando
  const _actualizarAvataresOriginal = actualizarAvataresRemotos;
  actualizarAvataresRemotos = function () {
    _actualizarAvataresOriginal();
    const container = document.getElementById('remoteAvatarsContainer');
    if (!container) return;

    const ids = Object.keys(conexionesSala);
    const botones = container.querySelectorAll('.peer-avatar');
    botones.forEach((btn, idx) => {
      const peerId = ids[idx];
      if (!peerId) return;
      btn.style.cursor = 'pointer';
      btn.title = `${conexionesSala[peerId].nombre} (Clic para ver dónde dibuja)`;
      btn.onclick = () => {
        const c = cursoresRemotos[peerId];
        if (!c) {
          mostrarToastBienvenida(`${conexionesSala[peerId].nombre} aún no mueve el cursor`);
          return;
        }
        camara.x = canvas.width / 2 - c.x * camara.zoom;
        camara.y = canvas.height / 2 - c.y * camara.zoom;
        actualizarVistaCamara();
        mostrarToastBienvenida(`👀 Viendo a ${c.nombre}`);
      };
    });
  };

  // 5. Transmitir tu posición en coordenadas del pizarrón (y si estás dibujando)
  window.addEventListener('pointermove', (e) => {
    if (Object.keys(conexionesSala).length === 0) return;
    const ahora = performance.now();
    if (ahora - ultimoEnvioCursor < 35) return;
    ultimoEnvioCursor = ahora;

    const mundo = pantallaAMundo(e.clientX, e.clientY);
    enviarATodos({
      tipo: 'cursor',
      x: Math.round(mundo.x),
      y: Math.round(mundo.y),
      dibujando: dibujando
    });
  });

  // 6. Dibujar los cursores y etiquetas de tus compañeros en tiempo real
  const lCanvas = document.getElementById('laserCanvas');
  if (!lCanvas) return;
  const lCtx = lCanvas.getContext('2d');

  function renderizarCursoresRemotos() {
    requestAnimationFrame(renderizarCursoresRemotos);
    const ahora = performance.now();

    for (const id in cursoresRemotos) {
      const c = cursoresRemotos[id];
      // Oculta el cursor si lleva más de 12 segundos inactivo
      if (ahora - c.t > 12000) continue;

      const sx = c.x * camara.zoom + camara.x;
      const sy = c.y * camara.zoom + camara.y;

      lCtx.save();

      // Aro pulsante si está dibujando en ese momento
      if (c.dibujando) {
        const pulso = 8 + Math.sin(ahora / 110) * 4;
        lCtx.beginPath();
        lCtx.arc(sx, sy, pulso, 0, Math.PI * 2);
        lCtx.strokeStyle = c.color;
        lCtx.lineWidth = 2;
        lCtx.globalAlpha = 0.75;
        lCtx.stroke();
        lCtx.globalAlpha = 1;
      }

      // Flechita del puntero
      lCtx.beginPath();
      lCtx.moveTo(sx, sy);
      lCtx.lineTo(sx + 4, sy + 15);
      lCtx.lineTo(sx + 8, sy + 10);
      lCtx.lineTo(sx + 14, sy + 9);
      lCtx.closePath();
      lCtx.fillStyle = c.color;
      lCtx.shadowColor = c.color;
      lCtx.shadowBlur = 10;
      lCtx.fill();

      // Etiqueta con el nombre (y lapicito si está trazando)
      const texto = c.dibujando ? `✏️ ${c.nombre}` : c.nombre;
      lCtx.font = 'bold 11px "Segoe UI", sans-serif';
      const anchoTexto = lCtx.measureText(texto).width + 14;

      lCtx.shadowBlur = 0;
      lCtx.fillStyle = 'rgba(6, 11, 25, 0.9)';
      lCtx.strokeStyle = c.color;
      lCtx.lineWidth = 1.2;
      lCtx.beginPath();
      lCtx.roundRect(sx + 12, sy + 12, anchoTexto, 20, 6);
      lCtx.fill();
      lCtx.stroke();

      lCtx.fillStyle = '#F8FAFC';
      lCtx.fillText(texto, sx + 19, sy + 25);

      lCtx.restore();
    }
  }
  renderizarCursoresRemotos();
})();
