(() => {
  const AUDIO_URL = 'https://raw.githubusercontent.com/Padawan986/Background-Host-/main/977owo%2C%20nowayback%20-%20specialsadism%20%28hardstyle%29%20%28SPOTISAVER%29.mp3';

  function createAudioGate() {
    if (document.querySelector('[data-audio-gate]')) return;

    const audio = document.createElement('audio');
    audio.id = 'site-background-audio';
    audio.src = AUDIO_URL;
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.35;
    audio.setAttribute('aria-label', 'Background music');

    const gate = document.createElement('div');
    gate.className = 'audio-gate';
    gate.dataset.audioGate = '';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'audio-gate-title');
    gate.innerHTML = `
      <div class="audio-gate__backdrop" aria-hidden="true"></div>
      <div class="audio-gate__card">
        <div class="audio-gate__status" aria-hidden="true">
          <span class="audio-gate__dot"></span>
          <span class="audio-gate__line"></span>
          <span class="audio-gate__dot"></span>
        </div>
        <p class="audio-gate__eyebrow">Connection check</p>
        <h2 id="audio-gate-title">We are checking your connection</h2>
        <p class="audio-gate__copy">Please confirm that you are not a robot to continue to the website.</p>
        <button class="audio-gate__button" type="button">
          <span class="audio-gate__check" aria-hidden="true">✓</span>
          I am not a robot
        </button>
        <p class="audio-gate__hint">Audio will start after your confirmation.</p>
      </div>
    `;

    const player = document.createElement('div');
    player.className = 'audio-player';
    player.innerHTML = `
      <button class="audio-player__button" type="button" aria-label="Pause music" aria-pressed="true">
        <span class="audio-player__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="audio-player__label">Music on</span>
      </button>
    `;

    document.body.append(audio, gate, player);

    const button = gate.querySelector('.audio-gate__button');
    const playerButton = player.querySelector('.audio-player__button');
    const label = player.querySelector('.audio-player__label');

    button.addEventListener('click', async () => {
      button.disabled = true;
      button.classList.add('is-loading');
      button.innerHTML = '<span class="audio-gate__spinner" aria-hidden="true"></span> Connecting...';

      try {
        await audio.play();
        gate.classList.add('is-hidden');
        document.body.classList.add('audio-enabled');
        setTimeout(() => gate.remove(), 450);
      } catch (error) {
        button.disabled = false;
        button.classList.remove('is-loading');
        button.innerHTML = '<span class="audio-gate__check" aria-hidden="true">✓</span> Try again';
        gate.querySelector('.audio-gate__hint').textContent = 'Click again to enable the background audio.';
      }
    });

    playerButton.addEventListener('click', async () => {
      if (audio.paused) {
        await audio.play();
        playerButton.setAttribute('aria-pressed', 'true');
        playerButton.setAttribute('aria-label', 'Pause music');
        label.textContent = 'Music on';
        player.classList.remove('is-paused');
      } else {
        audio.pause();
        playerButton.setAttribute('aria-pressed', 'false');
        playerButton.setAttribute('aria-label', 'Play music');
        label.textContent = 'Music off';
        player.classList.add('is-paused');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createAudioGate, { once: true });
  } else {
    createAudioGate();
  }
})();
